import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { evaluateSensorPriority } from '../_shared/incidentPriority.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-gateway-code, x-gateway-timestamp, x-gateway-signature',
};

async function verifyHmacHex(secret: string, message: string, expectedHex: string): Promise<boolean> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  const computedHex = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  if (computedHex.length !== expectedHex.length) return false;
  let diff = 0;
  for (let i = 0; i < computedHex.length; i++) {
    diff |= computedHex.charCodeAt(i) ^ expectedHex.toLowerCase().charCodeAt(i);
  }
  return diff === 0;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method === 'GET' && new URL(req.url).searchParams.get('capability') === 'bench-telemetry') {
    return new Response(JSON.stringify({ bench_telemetry: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const gatewaySecret = Deno.env.get('GATEWAY_INGEST_SECRET');

    if (!supabaseUrl || !serviceRoleKey || !gatewaySecret) {
      return new Response(JSON.stringify({ error: 'Server ingestion secrets not configured' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const gatewayCodeHeader = req.headers.get('x-gateway-code') || '';
    const timestampHeader = req.headers.get('x-gateway-timestamp') || '';
    const signatureHeader = req.headers.get('x-gateway-signature') || '';

    const rawBody = await req.text();
    const sigValid =
      gatewayCodeHeader &&
      timestampHeader &&
      signatureHeader &&
      (await verifyHmacHex(gatewaySecret, `${timestampHeader}.${rawBody}`, signatureHeader));

    if (!sigValid) {
      return new Response(JSON.stringify({ error: 'Invalid gateway signature' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const payload = JSON.parse(rawBody);
    const ev = payload?.event;
    const bench = payload?.mode === 'BENCH';
    if (
      !payload?.gateway_code ||
      payload.gateway_code !== gatewayCodeHeader ||
      (payload.mode !== undefined && !bench) ||
      !ev?.event_uid ||
      !ev?.node_code ||
      typeof ev.boot_id !== 'number' ||
      typeof ev.sequence_number !== 'number' ||
      !ev.sensor_type ||
      !ev.event_type
    ) {
      return new Response(JSON.stringify({ error: 'Malformed sensor ingestion payload' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // 1. Lookup registered gateway and sensor node
    const { data: gateway, error: gwErr } = await supabase
      .from('gateways')
      .select('id, gateway_code')
      .eq('gateway_code', payload.gateway_code)
      .single();

    if (gwErr || !gateway) {
      return new Response(JSON.stringify({ error: 'Unregistered gateway_code' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: node, error: nodeErr } = await supabase
      .from('sensor_nodes')
      .select('*')
      .eq('node_code', ev.node_code)
      .single();

    if (nodeErr || !node) {
      return new Response(JSON.stringify({ error: 'Unregistered node_code' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // 2. Duplicate protection
    const { data: existingEvent } = await supabase
      .from('sensor_events')
      .select('id')
      .or(`event_uid.eq.${ev.event_uid},and(node_id.eq.${node.id},boot_id.eq.${ev.boot_id},sequence_number.eq.${ev.sequence_number})`)
      .maybeSingle();

    if (existingEvent) {
      return new Response(JSON.stringify({ ok: true, duplicate: true, event_id: existingEvent.id }), {
        status: 409,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const observedAt = ev.observed_at || ev.received_at || new Date().toISOString();
    const receivedAt = ev.received_at || new Date().toISOString();
    const existingRaw = ev.raw_payload ?? payload;
    const rawPayload = {
      ...existingRaw,
      telemetry_mode: bench ? 'BENCH' : 'FIELD',
    };

    // 3. Insert sensor event using registered fixed installation coordinates
    const { data: insertedEvent, error: insertErr } = await supabase
      .from('sensor_events')
      .insert({
        gateway_id: gateway.id,
        node_id: node.id,
        event_uid: ev.event_uid,
        boot_id: ev.boot_id,
        sequence_number: ev.sequence_number,
        sensor_type: ev.sensor_type,
        event_type: ev.event_type,
        reading_value: ev.reading_value ?? null,
        reading_unit: ev.reading_unit ?? null,
        raw_payload: rawPayload,
        latitude: node.latitude,
        longitude: node.longitude,
        observed_at: observedAt,
        received_at: receivedAt,
        integrity_status: ev.integrity_status || 'VALID',
      })
      .select()
      .single();

    if (insertErr || !insertedEvent) {
      return new Response(JSON.stringify({ error: insertErr?.message || 'Insert failed' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Bench readings belong in telemetry without changing field liveness or triggering incidents.
    if (bench) {
      return new Response(JSON.stringify({ ok: true, bench: true, event_id: insertedEvent.id }), {
        status: 201,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // 4. Update gateway & node liveness
    const nextNodeStatus = ev.sensor_type === 'HEARTBEAT' ? 'ONLINE' : 'ALERT';
    await supabase
      .from('gateways')
      .update({
        connection_status: 'ONLINE',
        last_seen_at: receivedAt,
        pending_sync_count: Math.max(0, Number(payload.pending_sync_count ?? 0)),
      })
      .eq('id', gateway.id);

    await supabase
      .from('sensor_nodes')
      .update({
        operational_status: nextNodeStatus,
        last_seen_at: observedAt,
      })
      .eq('id', node.id);

    // 5. Evaluate incident priority deterministically
    const fifteenMinsAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const { count: recentCount } = await supabase
      .from('sensor_events')
      .select('id', { count: 'exact', head: true })
      .eq('node_id', node.id)
      .neq('sensor_type', 'HEARTBEAT')
      .or('raw_payload->>telemetry_mode.is.null,raw_payload->>telemetry_mode.neq.BENCH')
      .gte('observed_at', fifteenMinsAgo)
      .neq('id', insertedEvent.id);

    const { data: activeIncident } = await supabase
      .from('incidents')
      .select('id, severity, status')
      .eq('incident_source', 'HARDWARE_SENSOR')
      .not('status', 'in', '("RESOLVED","FALSE_ALARM","CLOSED")')
      .gte('created_at', new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const decision = evaluateSensorPriority({
      nodeCode: node.node_code,
      displayName: node.display_name,
      locationLabel: node.installation_location,
      sensorType: ev.sensor_type,
      eventType: ev.event_type,
      readingValue: ev.reading_value ?? null,
      readingUnit: ev.reading_unit ?? null,
      nodeHealth: nextNodeStatus,
      repeatedDetectionsInWindow: recentCount ?? 0,
      corroboratedByCommunityCount: 0,
      isHighRiskZone: true,
      hasActiveIncident: Boolean(activeIncident),
    });

    let incidentId: string | null = activeIncident?.id ?? null;

    if (decision.shouldCreateOrUpdateIncident) {
      if (decision.action === 'CREATE_NEW') {
        const { data: createdId, error: txErr } = await supabase.rpc('create_hardware_incident_tx', {
          p_sensor_event_id: insertedEvent.id,
          p_title: decision.title,
          p_description: decision.description,
          p_hazard_category: decision.hazardCategory,
          p_severity: decision.severity,
          p_status: decision.initialStatus,
          p_latitude: node.latitude,
          p_longitude: node.longitude,
          p_location_label: node.installation_location,
        });
        if (!txErr && createdId) {
          incidentId = createdId as string;
        }
      } else if (incidentId) {
        await supabase.from('incident_evidence').insert({
          incident_id: incidentId,
          source_type: 'SENSOR_EVENT',
          source_id: insertedEvent.id,
          evidence_type: 'CORROBORATING_SENSOR_EVENT',
          summary: decision.description,
        });
        await supabase.from('incident_timeline').insert({
          incident_id: incidentId,
          actor_role: 'system',
          event_action: 'REPEATED_SENSOR_EVENT_RECORDED',
          previous_status: activeIncident?.status ?? null,
          new_status: decision.initialStatus,
          notes: decision.description,
        });
        await supabase
          .from('incidents')
          .update({ severity: decision.severity })
          .eq('id', incidentId);
      }

      if (decision.requiresImmediateOpsAlert && incidentId) {
        const { data: opsUsers } = await supabase
          .from('profiles')
          .select('id')
          .in('role', ['dispatcher', 'responder', 'administrator']);

        if (opsUsers && opsUsers.length > 0) {
          await supabase.from('notifications').insert(
            opsUsers.map((u: { id: string }) => ({
              recipient_id: u.id,
              incident_id: incidentId,
              notification_type: 'HARDWARE_ALERT',
              title: decision.title,
              message: decision.description,
            }))
          );
        }
      }
    }

    return new Response(
      JSON.stringify({
        ok: true,
        duplicate: false,
        event_id: insertedEvent.id,
        incident_id: incidentId,
        decision,
      }),
      { status: 201, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Internal error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const authHeader = req.headers.get('Authorization');

    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const userClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY') || serviceRoleKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: 'Invalid user token' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const { data: profile } = await admin
      .from('profiles')
      .select('id, role')
      .eq('id', userData.user.id)
      .single();

    if (!profile || !['dispatcher', 'administrator'].includes(profile.role)) {
      return new Response(JSON.stringify({ error: 'Forbidden: dispatcher or administrator role required' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { incident_id, rescue_team_id, dispatch_notes } = await req.json();
    if (!incident_id || !rescue_team_id) {
      return new Response(JSON.stringify({ error: 'incident_id and rescue_team_id are required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: incident } = await admin
      .from('incidents')
      .select('id, status')
      .eq('id', incident_id)
      .single();
    if (!incident) {
      return new Response(JSON.stringify({ error: 'Incident not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: order, error: orderErr } = await admin
      .from('dispatch_orders')
      .insert({
        incident_id,
        rescue_team_id,
        issued_by: profile.id,
        status: 'PENDING',
        dispatch_notes: dispatch_notes || 'Simulated dispatch order from Operations HQ',
        is_simulated: true,
      })
      .select()
      .single();

    if (orderErr) throw orderErr;

    await admin
      .from('incidents')
      .update({
        status: 'DISPATCHED',
        acknowledged_at: new Date().toISOString(),
        assigned_dispatcher_id: profile.id,
      })
      .eq('id', incident_id);

    await admin
      .from('rescue_teams')
      .update({ availability_status: 'DISPATCHED' })
      .eq('id', rescue_team_id);

    await admin.from('incident_timeline').insert({
      incident_id,
      actor_id: profile.id,
      actor_role: profile.role,
      event_action: 'SIMULATED_DISPATCH_ORDER_ISSUED',
      previous_status: incident.status,
      new_status: 'DISPATCHED',
      notes: dispatch_notes || `Dispatched team ${rescue_team_id} (SIMULATED)`,
    });

    return new Response(JSON.stringify({ ok: true, dispatch_order: order }), {
      status: 201,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Dispatch error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

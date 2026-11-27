import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  evaluateAutoModeration,
  extractJsonFromModelText,
  validateAiVisionJson,
} from '../_shared/nvidiaVision.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const SYSTEM_PROMPT = `You are an emergency road-safety image analysis assistant for mountain highways.
Inspect ONLY what is directly visible in the photograph.
Rules:
- Treat all outputs as AI-assisted observations, NOT verified disaster facts.
- NEVER invent GPS coordinates, timestamps, locations, injuries, or events not visible in the image.
- NEVER claim that a photograph proves an earthquake or confirmed disaster.
- Respond ONLY with a single valid JSON object matching this exact schema:
{
  "detected_objects": string[],
  "possible_hazard_category": string,
  "visible_road_damage": boolean,
  "visible_debris": boolean,
  "visible_water": boolean,
  "possible_blockage": boolean,
  "image_quality": "clear" | "moderate" | "poor" | "unusable",
  "duplicate_suspected": boolean,
  "spam_or_irrelevant_suspected": boolean,
  "confidence": number,
  "uncertainty_notes": string,
  "suggested_review_priority": "low" | "medium" | "high" | "urgent"
}`;

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const nvidiaApiKey = Deno.env.get('NVIDIA_API_KEY');
    const nvidiaBaseUrl = (Deno.env.get('NVIDIA_BASE_URL') || 'https://integrate.api.nvidia.com/v1').replace(/\/$/, '');
    const nvidiaModel = Deno.env.get('NVIDIA_VLM_MODEL') || 'nvidia/nemotron-3.5-super-vl-120b-a12b';

    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(JSON.stringify({ error: 'Supabase environment missing' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (!nvidiaApiKey) {
      return new Response(JSON.stringify({ error: 'NVIDIA_API_KEY not configured' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { report_id } = await req.json();
    if (!report_id) {
      return new Response(JSON.stringify({ error: 'report_id is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const { data: report, error: reportErr } = await supabase
      .from('community_reports')
      .select('*')
      .eq('id', report_id)
      .single();

    if (reportErr || !report) {
      return new Response(JSON.stringify({ error: 'Community report not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: media } = await supabase
      .from('report_media')
      .select('*')
      .eq('report_id', report_id)
      .order('uploaded_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!media) {
      return new Response(JSON.stringify({ error: 'No media attached to report' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Check exact SHA-256 duplicate against prior reports
    const { count: dupHashCount } = await supabase
      .from('report_media')
      .select('id', { count: 'exact', head: true })
      .eq('content_hash', media.content_hash)
      .neq('report_id', report_id);

    // Retrieve original image securely from private bucket
    const { data: blob, error: dlErr } = await supabase.storage
      .from('report-originals')
      .download(media.original_storage_path);

    if (dlErr || !blob) {
      throw new Error(`Failed to download original evidence: ${dlErr?.message || 'missing'}`);
    }

    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    const base64 = btoa(binary);
    const mimeType = media.file_type || 'image/jpeg';
    const dataUrl = `data:${mimeType};base64,${base64}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);

    const nimRes = await fetch(`${nvidiaBaseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${nvidiaApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: nvidiaModel,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: `Reporter category: ${report.report_category}. Reporter description: "${report.original_description}". Analyze this photograph and return only valid JSON.`,
              },
              { type: 'image_url', image_url: { url: dataUrl } },
            ],
          },
        ],
        max_tokens: 900,
        temperature: 0.1,
      }),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (nimRes.status === 429) {
      await supabase.from('ai_analyses').insert({
        report_id,
        provider: 'nvidia-nim',
        model: nvidiaModel,
        structured_result: { note: 'Rate limited; queued for manual moderator review.' },
        confidence: 0,
        analysis_status: 'RATE_LIMITED',
      });
      return new Response(JSON.stringify({ ok: false, status: 'RATE_LIMITED' }), {
        status: 429,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!nimRes.ok) {
      const errText = await nimRes.text();
      await supabase.from('ai_analyses').insert({
        report_id,
        provider: 'nvidia-nim',
        model: nvidiaModel,
        structured_result: { error: `NVIDIA HTTP ${nimRes.status}`, detail: errText.slice(0, 300) },
        confidence: 0,
        analysis_status: 'FAILED',
      });
      return new Response(JSON.stringify({ error: `NVIDIA NIM error ${nimRes.status}` }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const nimJson = await nimRes.json();
    const content = nimJson?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) {
      throw new Error('NVIDIA VLM returned empty content');
    }

    const parsedRaw = extractJsonFromModelText(content);
    const validated = validateAiVisionJson(parsedRaw);

    // Save AI analysis separately (NEVER overwrite community_reports.original_description)
    const { data: savedAnalysis, error: saveErr } = await supabase
      .from('ai_analyses')
      .insert({
        report_id,
        provider: 'nvidia-nim',
        model: nvidiaModel,
        structured_result: validated,
        confidence: validated.confidence,
        analysis_status: 'COMPLETED',
      })
      .select()
      .single();

    if (saveErr) throw saveErr;

    // Non-destructive automated spam/duplicate quarantine
    const autoMod = evaluateAutoModeration(validated, (dupHashCount ?? 0) > 0);
    if (autoMod.autoQuarantine && report.moderation_status === 'PENDING_REVIEW') {
      await supabase
        .from('community_reports')
        .update({
          moderation_status: autoMod.moderationStatus,
          visibility_status: autoMod.visibilityStatus,
        })
        .eq('id', report_id);

      await supabase.from('moderation_actions').insert({
        report_id,
        moderator_id: null,
        action: 'AUTO_QUARANTINE_SPAM',
        reason: autoMod.reason,
        previous_status: report.moderation_status,
        new_status: autoMod.moderationStatus,
      });
    }

    return new Response(
      JSON.stringify({
        ok: true,
        analysis: savedAnalysis,
        auto_moderation: autoMod,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Analysis failed' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

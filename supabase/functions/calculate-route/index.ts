import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  calculateValhallaSafeRoute,
  ConfirmedClosureInput,
  ValhallaProfile,
} from '../_shared/valhallaRouting.ts';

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
    const valhallaBaseUrl = Deno.env.get('VALHALLA_BASE_URL') || 'https://valhalla1.openstreetmap.de';

    const { origin, destination, vehicle_profile = 'auto' } = await req.json();
    if (
      !origin ||
      !destination ||
      typeof origin.lat !== 'number' ||
      typeof origin.lon !== 'number' ||
      typeof destination.lat !== 'number' ||
      typeof destination.lon !== 'number'
    ) {
      return new Response(JSON.stringify({ error: 'Valid origin and destination coordinates required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const { data: closureRows } = await supabase
      .from('road_closures')
      .select('id, road_name, geometry, closure_status, verification_status, confirmed_at, expires_at')
      .eq('verification_status', 'CONFIRMED')
      .in('closure_status', ['CLOSED', 'RESTRICTED']);

    const closures: ConfirmedClosureInput[] = (closureRows || []).map((r: any) => ({
      id: r.id,
      roadName: r.road_name,
      confirmedAt: r.confirmed_at,
      expiresAt: r.expires_at,
      verificationStatus: r.verification_status,
      closureStatus: r.closure_status,
      geometry: r.geometry,
    }));

    const result = await calculateValhallaSafeRoute({
      baseUrl: valhallaBaseUrl,
      origin,
      destination,
      vehicleProfile: vehicle_profile as ValhallaProfile,
      closures,
    });

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Routing error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

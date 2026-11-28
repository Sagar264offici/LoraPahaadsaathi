import { supabase } from '@/lib/supabase/client';
import { RoadClosure, RouteCalculationResult, VehicleProfile } from '@/types/domain';
import {
  calculateValhallaSafeRoute,
  ConfirmedClosureInput,
} from '../../../supabase/functions/_shared/valhallaRouting';

const VALHALLA_URL = process.env.EXPO_PUBLIC_VALHALLA_URL || 'https://valhalla1.openstreetmap.de';

export async function calculateEmergencyRoute(params: {
  origin: { lat: number; lon: number };
  destination: { lat: number; lon: number };
  vehicleProfile: VehicleProfile;
  confirmedClosures: RoadClosure[];
  preferBackendEdgeFunction?: boolean;
}): Promise<RouteCalculationResult> {
  if (params.preferBackendEdgeFunction !== false) {
    try {
      const { data, error } = await supabase.functions.invoke('calculate-route', {
        body: {
          origin: params.origin,
          destination: params.destination,
          vehicle_profile: params.vehicleProfile,
        },
      });
      if (!error && data && data.status) {
        return data as RouteCalculationResult;
      }
    } catch {
      // Fallback to direct configurable Valhalla endpoint with local confirmed closures
    }
  }

  const mappedClosures: ConfirmedClosureInput[] = params.confirmedClosures.map((c) => ({
    id: c.id,
    roadName: c.roadName,
    confirmedAt: c.confirmedAt,
    expiresAt: c.expiresAt,
    verificationStatus: c.verificationStatus,
    closureStatus: c.closureStatus,
    geometry: c.geometry,
  }));

  return calculateValhallaSafeRoute({
    baseUrl: VALHALLA_URL,
    origin: params.origin,
    destination: params.destination,
    vehicleProfile: params.vehicleProfile,
    closures: mappedClosures,
  });
}

/**
 * Valhalla Emergency Routing Engine + Mountain Road Closure Exclusion Logic
 * Shared by Edge Function `calculate-route` and mobile/test modules.
 */

export type ValhallaProfile = 'auto' | 'truck' | 'motorcycle' | 'pedestrian';

export interface LatLon {
  lat: number;
  lon: number;
}

export interface ConfirmedClosureInput {
  id: string;
  roadName: string;
  confirmedAt: string | null;
  expiresAt?: string | null;
  verificationStatus: string;
  closureStatus: string;
  geometry: {
    type: 'Point' | 'Polygon' | 'LineString';
    coordinates: number[] | number[][] | number[][][];
    radiusMeters?: number;
  };
}

export interface RouteManeuverOut {
  instruction: string;
  distanceMeters: number;
  durationSeconds: number;
  streetNames: string[];
}

export interface SafeRouteOutput {
  status: 'AVAILABLE' | 'ALTERNATE_AVAILABLE' | 'NO_SAFE_ROUTE' | 'UNAVAILABLE' | 'ERROR';
  vehicleProfile: ValhallaProfile;
  distanceMeters: number;
  durationSeconds: number;
  geometry: LatLon[];
  maneuvers: RouteManeuverOut[];
  excludedClosures: { id: string; roadName: string; confirmedAt: string | null }[];
  avoidanceReason: string | null;
  calculatedAt: string;
  errorMessage?: string;
}

export function decodePolyline6(encoded: string, precision = 1e6): LatLon[] {
  const points: LatLon[] = [];
  let index = 0;
  let lat = 0;
  let lon = 0;
  while (index < encoded.length) {
    let b: number;
    let shift = 0;
    let result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lon += result & 1 ? ~(result >> 1) : result >> 1;

    points.push({ lat: lat / precision, lon: lon / precision });
  }
  return points;
}

export function filterActiveConfirmedClosures(
  closures: ConfirmedClosureInput[],
  nowMs = Date.now()
): ConfirmedClosureInput[] {
  return closures.filter((c) => {
    if (c.verificationStatus !== 'CONFIRMED') return false;
    if (c.closureStatus !== 'CLOSED' && c.closureStatus !== 'RESTRICTED') return false;
    if (c.expiresAt) {
      const exp = Date.parse(c.expiresAt);
      if (!Number.isNaN(exp) && exp <= nowMs) return false;
    }
    return true;
  });
}

export function buildValhallaExclusions(closures: ConfirmedClosureInput[]): {
  exclude_locations: LatLon[];
  exclude_polygons: [number, number][][];
} {
  const exclude_locations: LatLon[] = [];
  const exclude_polygons: [number, number][][] = [];

  for (const c of closures) {
    if (c.geometry.type === 'Point') {
      const coords = c.geometry.coordinates as number[];
      if (coords.length >= 2) {
        const lon = coords[0];
        const lat = coords[1];
        exclude_locations.push({ lat, lon });
        // Also build a compact bounding box polygon around the closed road segment
        const delta = Math.max(0.0004, (c.geometry.radiusMeters ?? 150) / 111000);
        exclude_polygons.push([
          [lon - delta, lat - delta],
          [lon + delta, lat - delta],
          [lon + delta, lat + delta],
          [lon - delta, lat + delta],
          [lon - delta, lat - delta],
        ]);
      }
    } else if (c.geometry.type === 'Polygon') {
      const rings = c.geometry.coordinates as number[][][];
      if (rings[0] && rings[0].length >= 4) {
        exclude_polygons.push(rings[0].map((pt) => [pt[0], pt[1]]));
      }
    }
  }

  return { exclude_locations, exclude_polygons };
}

function pointNearPolyline(point: LatLon, polyline: LatLon[], thresholdMeters = 300): boolean {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  for (const p of polyline) {
    const dLat = toRad(p.lat - point.lat);
    const dLon = toRad(p.lon - point.lon);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(point.lat)) * Math.cos(toRad(p.lat)) * Math.sin(dLon / 2) ** 2;
    const dist = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    if (dist <= thresholdMeters) return true;
  }
  return false;
}

export async function calculateValhallaSafeRoute(params: {
  baseUrl: string;
  origin: LatLon;
  destination: LatLon;
  vehicleProfile: ValhallaProfile;
  closures: ConfirmedClosureInput[];
  fetchImpl?: typeof fetch;
}): Promise<SafeRouteOutput> {
  const fetchFn = params.fetchImpl ?? fetch;
  const nowIso = new Date().toISOString();
  const validProfiles: ValhallaProfile[] = ['auto', 'truck', 'motorcycle', 'pedestrian'];
  if (!validProfiles.includes(params.vehicleProfile)) {
    return {
      status: 'ERROR',
      vehicleProfile: params.vehicleProfile,
      distanceMeters: 0,
      durationSeconds: 0,
      geometry: [],
      maneuvers: [],
      excludedClosures: [],
      avoidanceReason: null,
      calculatedAt: nowIso,
      errorMessage: `Unsupported Valhalla costing profile: ${params.vehicleProfile}`,
    };
  }

  const activeClosures = filterActiveConfirmedClosures(params.closures);
  const { exclude_locations, exclude_polygons } = buildValhallaExclusions(activeClosures);

  const buildPayload = (withExclusions: boolean) => ({
    locations: [
      { lat: params.origin.lat, lon: params.origin.lon },
      { lat: params.destination.lat, lon: params.destination.lon },
    ],
    costing: params.vehicleProfile,
    ...(withExclusions && exclude_locations.length > 0 ? { exclude_locations } : {}),
    ...(withExclusions && exclude_polygons.length > 0 ? { exclude_polygons } : {}),
    directions_options: { units: 'kilometers' },
  });

  const cleanBase = params.baseUrl.replace(/\/$/, '');

  // Query route WITH confirmed closure exclusions
  const res = await fetchFn(`${cleanBase}/route`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(buildPayload(true)),
  });

  if (!res.ok) {
    const errBody = await res.text();
    // Valhalla returns 400 with "No path could be found" when closed roads sever all connections
    const isNoPath = res.status === 400 || errBody.toLowerCase().includes('no path');
    return {
      status: isNoPath ? 'NO_SAFE_ROUTE' : 'UNAVAILABLE',
      vehicleProfile: params.vehicleProfile,
      distanceMeters: 0,
      durationSeconds: 0,
      geometry: [],
      maneuvers: [],
      excludedClosures: activeClosures.map((c) => ({
        id: c.id,
        roadName: c.roadName,
        confirmedAt: c.confirmedAt,
      })),
      avoidanceReason:
        activeClosures.length > 0
          ? `No safe connected route found avoiding confirmed closure(s): ${activeClosures.map((c) => c.roadName).join(', ')}`
          : 'No connected mountain road route found between origin and destination.',
      calculatedAt: nowIso,
      errorMessage: errBody.slice(0, 240),
    };
  }

  const data = await res.json();
  const trip = data?.trip;
  if (!trip || !Array.isArray(trip.legs) || trip.legs.length === 0) {
    return {
      status: 'NO_SAFE_ROUTE',
      vehicleProfile: params.vehicleProfile,
      distanceMeters: 0,
      durationSeconds: 0,
      geometry: [],
      maneuvers: [],
      excludedClosures: [],
      avoidanceReason: 'Routing engine returned no valid road legs.',
      calculatedAt: nowIso,
    };
  }

  const geometry: LatLon[] = [];
  const maneuvers: RouteManeuverOut[] = [];
  for (const leg of trip.legs) {
    if (typeof leg.shape === 'string') {
      geometry.push(...decodePolyline6(leg.shape));
    }
    for (const m of leg.maneuvers || []) {
      maneuvers.push({
        instruction: m.instruction || 'Proceed',
        distanceMeters: Math.round((m.length || 0) * 1000),
        durationSeconds: Math.round(m.time || 0),
        streetNames: Array.isArray(m.street_names) ? m.street_names : [],
      });
    }
  }

  // Verify whether any active confirmed closure still touches the returned geometry
  const intersected = activeClosures.filter((c) => {
    if (c.geometry.type !== 'Point') return false;
    const coords = c.geometry.coordinates as number[];
    return pointNearPolyline({ lat: coords[1], lon: coords[0] }, geometry, c.geometry.radiusMeters ?? 200);
  });

  if (intersected.length > 0) {
    return {
      status: 'NO_SAFE_ROUTE',
      vehicleProfile: params.vehicleProfile,
      distanceMeters: 0,
      durationSeconds: 0,
      geometry: [],
      maneuvers: [],
      excludedClosures: intersected.map((c) => ({
        id: c.id,
        roadName: c.roadName,
        confirmedAt: c.confirmedAt,
      })),
      avoidanceReason: `Confirmed road closure on ${intersected.map((c) => c.roadName).join(', ')} blocks the only viable corridor.`,
      calculatedAt: nowIso,
    };
  }

  const isAlternate = activeClosures.length > 0;
  return {
    status: isAlternate ? 'ALTERNATE_AVAILABLE' : 'AVAILABLE',
    vehicleProfile: params.vehicleProfile,
    distanceMeters: Math.round((trip.summary?.length || 0) * 1000),
    durationSeconds: Math.round(trip.summary?.time || 0),
    geometry,
    maneuvers,
    excludedClosures: activeClosures.map((c) => ({
      id: c.id,
      roadName: c.roadName,
      confirmedAt: c.confirmedAt,
    })),
    avoidanceReason: isAlternate
      ? `Avoided ${activeClosures.length} confirmed closure(s): ${activeClosures.map((c) => c.roadName).join(', ')}`
      : null,
    calculatedAt: nowIso,
  };
}

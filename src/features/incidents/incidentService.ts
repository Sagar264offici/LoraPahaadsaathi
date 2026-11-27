import { supabase } from '@/lib/supabase/client';
import {
  DispatchOrder,
  Incident,
  IncidentEvidence,
  IncidentSeverity,
  IncidentStatus,
  RescueTeam,
  RoadClosure,
} from '@/types/domain';

export interface IncidentTimelineEntry {
  id: string;
  incidentId: string;
  actorId: string | null;
  actorRole: string;
  eventAction: string;
  previousStatus: string | null;
  newStatus: string | null;
  notes: string | null;
  createdAt: string;
}

export function mapIncidentRow(row: Record<string, any>): Incident {
  return {
    id: String(row.id),
    incidentReference: String(row.incident_reference),
    incidentSource: row.incident_source,
    primarySensorEventId: row.primary_sensor_event_id ?? null,
    title: String(row.title),
    description: String(row.description),
    hazardCategory: row.hazard_category,
    severity: row.severity as IncidentSeverity,
    status: row.status as IncidentStatus,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    locationLabel: row.location_label ?? undefined,
    createdAt: String(row.created_at),
    acknowledgedAt: row.acknowledged_at ?? null,
    resolvedAt: row.resolved_at ?? null,
    assignedDispatcherId: row.assigned_dispatcher_id ?? null,
  };
}

/**
 * Hardware-first ordering:
 * 1. Active hardware incidents first
 * 2. Severity (CRITICAL -> HIGH -> MEDIUM -> LOW)
 * 3. Most recent
 */
export function sortIncidentsHardwareFirst(list: Incident[]): Incident[] {
  const sevRank: Record<IncidentSeverity, number> = {
    CRITICAL: 4,
    HIGH: 3,
    MEDIUM: 2,
    LOW: 1,
  };
  return [...list].sort((a, b) => {
    const aClosed = a.status === 'RESOLVED' || a.status === 'FALSE_ALARM' || a.status === 'CLOSED';
    const bClosed = b.status === 'RESOLVED' || b.status === 'FALSE_ALARM' || b.status === 'CLOSED';
    if (aClosed !== bClosed) return aClosed ? 1 : -1;

    const aHw = a.incidentSource === 'HARDWARE_SENSOR' ? 1 : 0;
    const bHw = b.incidentSource === 'HARDWARE_SENSOR' ? 1 : 0;
    if (aHw !== bHw) return bHw - aHw;

    const sevDiff = sevRank[b.severity] - sevRank[a.severity];
    if (sevDiff !== 0) return sevDiff;

    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  });
}

export async function fetchIncidents(): Promise<Incident[]> {
  const { data, error } = await supabase
    .from('incidents')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return sortIncidentsHardwareFirst((data || []).map(mapIncidentRow));
}

export async function fetchIncidentDetail(incidentId: string): Promise<{
  incident: Incident | null;
  evidence: IncidentEvidence[];
  timeline: IncidentTimelineEntry[];
  dispatches: DispatchOrder[];
}> {
  const [incRes, evRes, tlRes, dispRes] = await Promise.all([
    supabase.from('incidents').select('*').eq('id', incidentId).maybeSingle(),
    supabase
      .from('incident_evidence')
      .select('*')
      .eq('incident_id', incidentId)
      .order('created_at', { ascending: true }),
    supabase
      .from('incident_timeline')
      .select('*')
      .eq('incident_id', incidentId)
      .order('created_at', { ascending: true }),
    supabase
      .from('dispatch_orders')
      .select('*')
      .eq('incident_id', incidentId)
      .order('dispatched_at', { ascending: false }),
  ]);

  if (incRes.error) throw incRes.error;

  return {
    incident: incRes.data ? mapIncidentRow(incRes.data) : null,
    evidence: (evRes.data || []).map((r: any) => ({
      id: r.id,
      incidentId: r.incident_id,
      sourceType: r.source_type,
      sourceId: r.source_id,
      evidenceType: r.evidence_type,
      summary: r.summary ?? undefined,
      createdAt: r.created_at,
    })),
    timeline: (tlRes.data || []).map((r: any) => ({
      id: r.id,
      incidentId: r.incident_id,
      actorId: r.actor_id ?? null,
      actorRole: r.actor_role,
      eventAction: r.event_action,
      previousStatus: r.previous_status ?? null,
      newStatus: r.new_status ?? null,
      notes: r.notes ?? null,
      createdAt: r.created_at,
    })),
    dispatches: (dispRes.data || []).map((r: any) => ({
      id: r.id,
      incidentId: r.incident_id,
      rescueTeamId: r.rescue_team_id,
      issuedBy: r.issued_by,
      status: r.status,
      dispatchNotes: r.dispatch_notes ?? null,
      isSimulated: Boolean(r.is_simulated),
      dispatchedAt: r.dispatched_at,
      acknowledgedAt: r.acknowledged_at ?? null,
      completedAt: r.completed_at ?? null,
    })),
  };
}

export async function fetchRoadClosures(): Promise<RoadClosure[]> {
  const { data, error } = await supabase
    .from('road_closures')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []).map((r: any) => ({
    id: r.id,
    incidentId: r.incident_id ?? null,
    roadName: r.road_name,
    geometry: r.geometry,
    closureStatus: r.closure_status,
    verificationStatus: r.verification_status,
    confirmedBy: r.confirmed_by ?? null,
    confirmedAt: r.confirmed_at ?? null,
    expiresAt: r.expires_at ?? null,
    createdAt: r.created_at,
  }));
}

export async function fetchRescueTeams(isStaff: boolean): Promise<RescueTeam[]> {
  const table = isStaff ? 'rescue_teams' : 'rescue_teams_status';
  const { data, error } = await supabase.from(table).select('*').order('team_name');
  if (error) throw error;
  return (data || []).map((r: any) => ({
    id: r.id,
    teamName: r.team_name,
    serviceArea: r.service_area,
    contactInformation: r.contact_information ?? null,
    availabilityStatus: r.availability_status,
    currentLat: r.current_lat ?? null,
    currentLon: r.current_lon ?? null,
    createdAt: r.created_at,
  }));
}

export async function updateIncidentStatusWithTimeline(params: {
  incidentId: string;
  actorId: string;
  actorRole: string;
  previousStatus: IncidentStatus;
  newStatus: IncidentStatus;
  notes: string;
}): Promise<void> {
  const patch: Record<string, unknown> = { status: params.newStatus };
  if (params.newStatus === 'UNDER_REVIEW' || params.newStatus === 'DISPATCH_PENDING') {
    patch.acknowledged_at = new Date().toISOString();
  }
  if (params.newStatus === 'RESOLVED' || params.newStatus === 'CLOSED') {
    patch.resolved_at = new Date().toISOString();
  }

  const { error: upErr } = await supabase
    .from('incidents')
    .update(patch)
    .eq('id', params.incidentId);
  if (upErr) throw upErr;

  const { error: tlErr } = await supabase.from('incident_timeline').insert({
    incident_id: params.incidentId,
    actor_id: params.actorId,
    actor_role: params.actorRole,
    event_action: `STATUS_${params.newStatus}`,
    previous_status: params.previousStatus,
    new_status: params.newStatus,
    notes: params.notes,
  });
  if (tlErr) throw tlErr;
}

export async function dispatchRescueTeam(params: {
  incidentId: string;
  rescueTeamId: string;
  dispatchNotes: string;
}): Promise<DispatchOrder> {
  const { data, error } = await supabase.functions.invoke('dispatch-rescue', {
    body: {
      incident_id: params.incidentId,
      rescue_team_id: params.rescueTeamId,
      dispatch_notes: params.dispatchNotes,
    },
  });
  if (error) throw error;
  if (!data?.ok || !data?.dispatch_order) {
    throw new Error(data?.error || 'Failed to issue dispatch order');
  }
  const r = data.dispatch_order;
  return {
    id: r.id,
    incidentId: r.incident_id,
    rescueTeamId: r.rescue_team_id,
    issuedBy: r.issued_by,
    status: r.status,
    dispatchNotes: r.dispatch_notes ?? null,
    isSimulated: Boolean(r.is_simulated),
    dispatchedAt: r.dispatched_at,
    acknowledgedAt: r.acknowledged_at ?? null,
    completedAt: r.completed_at ?? null,
  };
}

export async function confirmOfficialRoadClosure(params: {
  incidentId?: string | null;
  roadName: string;
  latitude: number;
  longitude: number;
  radiusMeters?: number;
  confirmedBy: string;
  hoursValid?: number;
}): Promise<void> {
  const now = new Date();
  const expires = new Date(now.getTime() + (params.hoursValid ?? 24) * 3600 * 1000);
  const { error } = await supabase.from('road_closures').insert({
    incident_id: params.incidentId ?? null,
    road_name: params.roadName.trim(),
    geometry: {
      type: 'Point',
      coordinates: [params.longitude, params.latitude],
      radiusMeters: params.radiusMeters ?? 250,
    },
    closure_status: 'CLOSED',
    verification_status: 'CONFIRMED',
    confirmed_by: params.confirmedBy,
    confirmed_at: now.toISOString(),
    expires_at: expires.toISOString(),
  });
  if (error) throw error;
}

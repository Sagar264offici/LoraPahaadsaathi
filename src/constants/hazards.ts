import { HazardCategory, IncidentSeverity, IncidentStatus, NodeOperationalStatus } from '@/types/domain';
import { SemanticTone } from '@/theme/tokens';

export const COMMUNITY_HAZARD_CATEGORIES: {
  id: HazardCategory;
  label: string;
  shortDesc: string;
}[] = [
  { id: 'landslide_rockfall', label: 'Landslide or Rockfall', shortDesc: 'Slope slip, boulders, or scree on road' },
  { id: 'road_blockage', label: 'Road Blockage', shortDesc: 'Obstruction preventing vehicle passage' },
  { id: 'flooding_waterlogging', label: 'Flooding or Waterlogging', shortDesc: 'Overflowing nullah or submerged carriageway' },
  { id: 'structural_damage', label: 'Structural Damage', shortDesc: 'Culvert washout, retaining wall or bridge crack' },
  { id: 'fire_smoke', label: 'Fire or Smoke', shortDesc: 'Forest fire, roadside fire, or heavy smoke' },
  { id: 'dangerous_road_conditions', label: 'Dangerous Road Conditions', shortDesc: 'Black ice, severe potholes, or visibility drop' },
  { id: 'fallen_trees', label: 'Fallen Trees', shortDesc: 'Uprooted trees or downed utility lines' },
  { id: 'other', label: 'Other Hazards', shortDesc: 'Other safety concern requiring attention' },
];

export const INCIDENT_STATUS_ORDER: IncidentStatus[] = [
  'RECEIVED',
  'TRIAGE_REQUIRED',
  'UNDER_REVIEW',
  'DISPATCH_PENDING',
  'DISPATCHED',
  'TEAM_EN_ROUTE',
  'TEAM_ON_SCENE',
  'RESOLVED',
  'FALSE_ALARM',
  'CLOSED',
];

export function severityToTone(severity: IncidentSeverity): SemanticTone {
  switch (severity) {
    case 'CRITICAL':
    case 'HIGH':
      return 'danger';
    case 'MEDIUM':
      return 'warning';
    case 'LOW':
      return 'info';
  }
}

export function nodeStatusToTone(status: NodeOperationalStatus): SemanticTone {
  switch (status) {
    case 'ONLINE':
      return 'safe';
    case 'ALERT':
      return 'danger';
    case 'STALE':
      return 'warning';
    case 'OFFLINE':
    case 'UNKNOWN':
    default:
      return 'unknown';
  }
}

export function incidentStatusToTone(status: IncidentStatus): SemanticTone {
  switch (status) {
    case 'RECEIVED':
    case 'TRIAGE_REQUIRED':
      return 'danger';
    case 'UNDER_REVIEW':
    case 'DISPATCH_PENDING':
      return 'warning';
    case 'DISPATCHED':
    case 'TEAM_EN_ROUTE':
    case 'TEAM_ON_SCENE':
      return 'info';
    case 'RESOLVED':
    case 'CLOSED':
      return 'safe';
    case 'FALSE_ALARM':
      return 'unknown';
  }
}

export function categoryLabel(category: HazardCategory | string): string {
  if (category === 'vibration_anomaly') return 'Vibration Sensor Event';
  return (
    COMMUNITY_HAZARD_CATEGORIES.find((c) => c.id === category)?.label ??
    category.replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase())
  );
}

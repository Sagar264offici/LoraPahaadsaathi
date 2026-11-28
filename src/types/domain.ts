/**
 * Canonical Domain Types for PahaadSaathi (Hardware-First Mountain Safety)
 */

export type UserRole =
  | 'citizen'
  | 'responder'
  | 'moderator'
  | 'dispatcher'
  | 'administrator';

export interface UserProfile {
  id: string;
  fullName: string;
  avatarPath: string | null;
  phone: string | null;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

export type ConnectionStatus = 'ONLINE' | 'DEGRADED' | 'OFFLINE' | 'UNKNOWN';
export type NodeOperationalStatus = 'ONLINE' | 'ALERT' | 'STALE' | 'OFFLINE' | 'UNKNOWN';

export interface Gateway {
  id: string;
  gatewayCode: string;
  name: string;
  installationLocation: string;
  connectionStatus: ConnectionStatus;
  lastSeenAt: string | null;
  firmwareVersion: string | null;
  pendingSyncCount?: number;
  createdAt: string;
}

export interface SensorNode {
  id: string;
  nodeCode: string;
  gatewayId: string;
  displayName: string;
  latitude: number;
  longitude: number;
  installationLocation: string;
  sensorConfiguration: {
    sensors: string[];
    protocolVersion: string;
    heartbeatIntervalSec: number;
  };
  operationalStatus: NodeOperationalStatus;
  lastSeenAt: string | null;
  createdAt: string;
}

export type IntegrityStatus = 'VALID' | 'CRC_MISMATCH' | 'DUPLICATE' | 'STALE' | 'MALFORMED';

export interface SensorEvent {
  id: string;
  gatewayId: string;
  nodeId: string;
  eventUid: string;
  sequenceNumber: number;
  sensorType: string;
  eventType: string;
  readingValue: number | null;
  readingUnit: string | null;
  rawPayload: Record<string, unknown>;
  latitude: number;
  longitude: number;
  observedAt: string;
  receivedAt: string;
  integrityStatus: IntegrityStatus;
  createdAt: string;
  sw420Triggered?: boolean;
  motionAnomaly?: boolean;
  mpu6050Ok?: boolean;
  acceleration?: { x: number; y: number; z: number } | null;
  gyroscope?: { x: number; y: number; z: number } | null;
  firmwareVersion?: string;
  verificationStatus?: 'RECEIVED' | 'UNDER_REVIEW' | 'CORROBORATED' | 'CONFIRMED' | 'DISMISSED' | 'RESOLVED';
}

export type IncidentSource = 'HARDWARE_SENSOR' | 'COMMUNITY_REPORT' | 'AUTHORITY_MANUAL';

export type IncidentSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type IncidentStatus =
  | 'RECEIVED'
  | 'TRIAGE_REQUIRED'
  | 'UNDER_REVIEW'
  | 'DISPATCH_PENDING'
  | 'DISPATCHED'
  | 'TEAM_EN_ROUTE'
  | 'TEAM_ON_SCENE'
  | 'RESOLVED'
  | 'FALSE_ALARM'
  | 'CLOSED';

export type HazardCategory =
  | 'landslide_rockfall'
  | 'road_blockage'
  | 'flooding_waterlogging'
  | 'structural_damage'
  | 'fire_smoke'
  | 'dangerous_road_conditions'
  | 'fallen_trees'
  | 'vibration_anomaly'
  | 'other';

export interface Incident {
  id: string;
  incidentReference: string;
  incidentSource: IncidentSource;
  primarySensorEventId: string | null;
  title: string;
  description: string;
  hazardCategory: HazardCategory;
  severity: IncidentSeverity;
  status: IncidentStatus;
  latitude: number;
  longitude: number;
  locationLabel?: string;
  createdAt: string;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  assignedDispatcherId: string | null;
  isStale?: boolean;
  localOnly?: boolean;
}

export interface IncidentEvidence {
  id: string;
  incidentId: string;
  sourceType: 'SENSOR_EVENT' | 'COMMUNITY_REPORT' | 'DISPATCH_NOTE' | 'AI_OBSERVATION';
  sourceId: string;
  evidenceType: string;
  createdAt: string;
  summary?: string;
}

export type ModerationStatus =
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'QUARANTINED'
  | 'REJECTED'
  | 'RESTORED';

export type VisibilityStatus = 'PUBLIC' | 'BLURRED_PREVIEW' | 'QUARANTINED_PRIVATE' | 'HIDDEN';

export interface CommunityReport {
  id: string;
  reporterId: string;
  reportCategory: HazardCategory;
  originalDescription: string;
  latitude: number;
  longitude: number;
  locationLabel: string | null;
  roadCondition?: string | null;
  occurredAt: string;
  createdAt: string;
  moderationStatus: ModerationStatus;
  visibilityStatus: VisibilityStatus;
  linkedIncidentId: string | null;
  duplicateOf: string | null;
  updatedAt: string;
  localQueueStatus?: 'QUEUED_LOCAL' | 'SYNCING' | 'SYNCED' | 'FAILED';
}

export interface ReportMedia {
  id: string;
  reportId: string;
  originalStoragePath: string;
  previewStoragePath: string | null;
  fileType: string;
  fileSize: number;
  contentHash: string;
  uploadedAt: string;
}

export interface AiStructuredAnalysis {
  detected_objects: string[];
  possible_hazard_category: string;
  visible_road_damage: boolean;
  visible_debris: boolean;
  visible_water: boolean;
  possible_blockage: boolean;
  image_quality: 'clear' | 'moderate' | 'poor' | 'unusable';
  duplicate_suspected: boolean;
  spam_or_irrelevant_suspected?: boolean;
  confidence: number;
  uncertainty_notes: string;
  suggested_review_priority: 'low' | 'medium' | 'high' | 'urgent';
}

export interface AiAnalysis {
  id: string;
  reportId: string;
  provider: string;
  model: string;
  structuredResult: AiStructuredAnalysis;
  confidence: number;
  analysisStatus: 'PENDING' | 'COMPLETED' | 'FAILED' | 'RATE_LIMITED';
  reviewedBy: string | null;
  createdAt: string;
}

export type TeamAvailability = 'AVAILABLE' | 'DISPATCHED' | 'ON_SCENE' | 'OFF_DUTY';

export interface RescueTeam {
  id: string;
  teamName: string;
  serviceArea: string;
  contactInformation: string | null; // Restricted by RLS for non-dispatchers
  availabilityStatus: TeamAvailability;
  currentLat?: number | null;
  currentLon?: number | null;
  createdAt: string;
}

export type DispatchStatus =
  | 'PENDING'
  | 'ACKNOWLEDGED'
  | 'EN_ROUTE'
  | 'ON_SCENE'
  | 'COMPLETED'
  | 'CANCELLED';

export interface DispatchOrder {
  id: string;
  incidentId: string;
  rescueTeamId: string;
  issuedBy: string;
  status: DispatchStatus;
  dispatchNotes: string | null;
  isSimulated: boolean;
  dispatchedAt: string;
  acknowledgedAt: string | null;
  completedAt: string | null;
}

export interface RoadClosure {
  id: string;
  incidentId: string | null;
  roadName: string;
  geometry: {
    type: 'Point' | 'Polygon' | 'LineString';
    coordinates: number[] | number[][] | number[][][];
    radiusMeters?: number;
  };
  closureStatus: 'CLOSED' | 'RESTRICTED' | 'REOPENED';
  verificationStatus: 'UNVERIFIED' | 'CONFIRMED' | 'EXPIRED';
  confirmedBy: string | null;
  confirmedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export type VehicleProfile = 'auto' | 'truck' | 'motorcycle' | 'pedestrian';

export interface RouteManeuver {
  instruction: string;
  distanceMeters: number;
  durationSeconds: number;
  streetNames: string[];
}

export interface RouteCalculationResult {
  status: 'AVAILABLE' | 'ALTERNATE_AVAILABLE' | 'NO_SAFE_ROUTE' | 'UNAVAILABLE' | 'ERROR';
  vehicleProfile: VehicleProfile;
  distanceMeters: number;
  durationSeconds: number;
  geometry: { lat: number; lon: number }[];
  maneuvers: RouteManeuver[];
  excludedClosures: {
    id: string;
    roadName: string;
    confirmedAt: string | null;
  }[];
  avoidanceReason: string | null;
  calculatedAt: string;
  errorMessage?: string;
}

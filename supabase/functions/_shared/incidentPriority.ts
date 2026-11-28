/**
 * Deterministic Hardware-First Incident Priority Engine
 * Shared by Supabase Edge Function `ingest-sensor-event` and unit tests.
 */

export type SensorEvalInput = {
  nodeCode: string;
  displayName: string;
  locationLabel: string;
  sensorType: string;
  eventType: string;
  readingValue: number | null;
  readingUnit: string | null;
  nodeHealth: 'ONLINE' | 'ALERT' | 'STALE' | 'OFFLINE' | 'UNKNOWN';
  repeatedDetectionsInWindow: number;
  corroboratedByCommunityCount: number;
  isHighRiskZone: boolean;
  hasActiveIncident: boolean;
};

export type SensorPriorityDecision = {
  shouldCreateOrUpdateIncident: boolean;
  action: 'NONE' | 'UPDATE_EXISTING' | 'CREATE_NEW';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  initialStatus: 'RECEIVED' | 'TRIAGE_REQUIRED' | 'DISPATCH_PENDING';
  hazardCategory: 'vibration_anomaly' | 'fire_smoke' | 'structural_damage' | 'other';
  requiresImmediateOpsAlert: boolean;
  allowAutoDispatchSimulation: boolean;
  title: string;
  description: string;
};

export function evaluateSensorPriority(input: SensorEvalInput): SensorPriorityDecision {
  // Heartbeat-only frames update node liveness without opening an incident
  if (input.sensorType === 'HEARTBEAT') {
    return {
      shouldCreateOrUpdateIncident: false,
      action: 'NONE',
      severity: 'LOW',
      initialStatus: 'RECEIVED',
      hazardCategory: 'other',
      requiresImmediateOpsAlert: false,
      allowAutoDispatchSimulation: false,
      title: `Heartbeat from ${input.displayName}`,
      description: 'Routine node health heartbeat received.',
    };
  }

  // SW-420 is a vibration switch, NEVER a confirmed landslide/earthquake on its own.
  if (input.sensorType === 'SW420') {
    const pulses = input.readingValue ?? 1;
    const isBurst = input.eventType === 'VIBRATION_BURST' || pulses >= 5;
    const repeated = input.repeatedDetectionsInWindow;
    const hasCommunityCorroboration = input.corroboratedByCommunityCount > 0;

    let severity: SensorPriorityDecision['severity'] = 'MEDIUM';
    let initialStatus: SensorPriorityDecision['initialStatus'] = 'TRIAGE_REQUIRED';

    if ((isBurst && repeated >= 2) || (repeated >= 2 && hasCommunityCorroboration)) {
      severity = input.isHighRiskZone || hasCommunityCorroboration ? 'CRITICAL' : 'HIGH';
      initialStatus = 'DISPATCH_PENDING';
    } else if (isBurst || repeated >= 1 || input.isHighRiskZone) {
      severity = 'HIGH';
      initialStatus = 'TRIAGE_REQUIRED';
    }

    return {
      shouldCreateOrUpdateIncident: true,
      action: input.hasActiveIncident ? 'UPDATE_EXISTING' : 'CREATE_NEW',
      severity,
      initialStatus,
      hazardCategory: 'vibration_anomaly',
      requiresImmediateOpsAlert: true,
      // Single unverified SW-420 reading NEVER triggers uncontrolled auto-dispatch
      allowAutoDispatchSimulation: false,
      title: `Vibration Event at ${input.displayName} (${input.nodeCode})`,
      description:
        `SW-420 vibration switch triggered (${pulses} ${input.readingUnit ?? 'pulses'}, state=${input.eventType}). ` +
        `Node location: ${input.locationLabel}. ` +
        `Note: SW-420 detects mechanical vibration only and requires operator verification or corroboration before confirming a slope failure.`,
    };
  }

  if (input.sensorType === 'BIMETAL') {
    const escalated = input.repeatedDetectionsInWindow >= 1 || input.corroboratedByCommunityCount > 0;
    return {
      shouldCreateOrUpdateIncident: true,
      action: input.hasActiveIncident ? 'UPDATE_EXISTING' : 'CREATE_NEW',
      severity: escalated ? 'HIGH' : 'MEDIUM',
      initialStatus: 'TRIAGE_REQUIRED',
      hazardCategory: 'fire_smoke',
      requiresImmediateOpsAlert: true,
      allowAutoDispatchSimulation: false,
      title: `High-Temperature Contact Triggered at ${input.displayName}`,
      description: `Bimetallic thermal switch exceeded threshold at ${input.locationLabel}. Requires visual or operator verification.`,
    };
  }

  if (input.sensorType === 'MPU6050_GYRO') {
    return {
      shouldCreateOrUpdateIncident: true,
      action: input.hasActiveIncident ? 'UPDATE_EXISTING' : 'CREATE_NEW',
      severity: input.repeatedDetectionsInWindow >= 2 ? 'HIGH' : 'MEDIUM',
      initialStatus: 'TRIAGE_REQUIRED',
      hazardCategory: 'vibration_anomaly',
      requiresImmediateOpsAlert: true,
      allowAutoDispatchSimulation: false,
      title: `Angular Rotation at ${input.displayName} (${input.nodeCode})`,
      description:
        `MPU6050 gyroscope measured ${input.readingValue ?? 'n/a'} ${input.readingUnit ?? 'dps'} ` +
        `(${input.eventType}) at ${input.locationLabel}. Requires operator verification.`,
    };
  }

  return {
    shouldCreateOrUpdateIncident: true,
    action: input.hasActiveIncident ? 'UPDATE_EXISTING' : 'CREATE_NEW',
    severity: 'MEDIUM',
    initialStatus: 'TRIAGE_REQUIRED',
    hazardCategory: 'structural_damage',
    requiresImmediateOpsAlert: true,
    allowAutoDispatchSimulation: false,
    title: `Sensor Alert (${input.sensorType}) at ${input.displayName}`,
    description: `${input.sensorType} reported ${input.eventType} (${input.readingValue ?? 'n/a'} ${input.readingUnit ?? ''}) at ${input.locationLabel}.`,
  };
}

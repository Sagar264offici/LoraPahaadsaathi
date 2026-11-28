import { supabase } from '@/lib/supabase/client';
import {
  ConnectionStatus,
  Gateway,
  NodeOperationalStatus,
  SensorEvent,
  SensorNode,
} from '@/types/domain';

/**
 * Evaluates telemetry freshness honestly.
 * Missing or stale telemetry MUST return UNKNOWN / STALE / OFFLINE, never SAFE/ONLINE.
 */
export function computeNodeOperationalStatus(
  storedStatus: NodeOperationalStatus,
  lastSeenAt: string | null,
  heartbeatIntervalSec = 60,
  nowMs = Date.now()
): NodeOperationalStatus {
  if (!lastSeenAt) return 'UNKNOWN';
  const lastMs = Date.parse(lastSeenAt);
  if (Number.isNaN(lastMs)) return 'UNKNOWN';
  const ageSec = (nowMs - lastMs) / 1000;
  if (ageSec > Math.max(300, heartbeatIntervalSec * 5)) return 'OFFLINE';
  if (ageSec > Math.max(120, heartbeatIntervalSec * 2)) return 'STALE';
  return storedStatus === 'UNKNOWN' ? 'ONLINE' : storedStatus;
}

export function computeGatewayConnectionStatus(
  storedStatus: ConnectionStatus,
  lastSeenAt: string | null,
  nowMs = Date.now()
): ConnectionStatus {
  if (!lastSeenAt) return 'UNKNOWN';
  const lastMs = Date.parse(lastSeenAt);
  if (Number.isNaN(lastMs)) return 'UNKNOWN';
  const ageSec = (nowMs - lastMs) / 1000;
  if (ageSec > 300) return 'OFFLINE';
  if (ageSec > 120) return 'DEGRADED';
  return storedStatus === 'UNKNOWN' ? 'ONLINE' : storedStatus;
}

export function mapGatewayRow(row: Record<string, any>): Gateway {
  const lastSeenAt = row.last_seen_at ?? null;
  return {
    id: String(row.id),
    gatewayCode: String(row.gateway_code),
    name: String(row.name),
    installationLocation: String(row.installation_location),
    connectionStatus: computeGatewayConnectionStatus(
      (row.connection_status || 'UNKNOWN') as ConnectionStatus,
      lastSeenAt
    ),
    lastSeenAt,
    firmwareVersion: row.firmware_version ?? null,
    pendingSyncCount: Number(row.pending_sync_count ?? 0),
    createdAt: String(row.created_at),
  };
}

export function mapSensorNodeRow(row: Record<string, any>): SensorNode {
  const cfg = (row.sensor_configuration || {}) as Record<string, any>;
  const heartbeatIntervalSec = Number(cfg.heartbeatIntervalSec ?? 60);
  const lastSeenAt = row.last_seen_at ?? null;
  return {
    id: String(row.id),
    nodeCode: String(row.node_code),
    gatewayId: String(row.gateway_id),
    displayName: String(row.display_name),
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    installationLocation: String(row.installation_location),
    sensorConfiguration: {
      sensors: Array.isArray(cfg.sensors) ? cfg.sensors : ['SW420'],
      protocolVersion: String(cfg.protocolVersion || 'PS1'),
      heartbeatIntervalSec,
    },
    operationalStatus: computeNodeOperationalStatus(
      (row.operational_status || 'UNKNOWN') as NodeOperationalStatus,
      lastSeenAt,
      heartbeatIntervalSec
    ),
    lastSeenAt,
    createdAt: String(row.created_at),
  };
}

export function mapSensorEventRow(row: Record<string, any>): SensorEvent {
  const raw = (row.raw_payload || {}) as Record<string, any>;
  const sensorObj = raw.sensor || {};
  const mpuMg = sensorObj.mpu6050_mg || raw.mpu6050_mg;
  const gyroDps = sensorObj.gyro_dps || raw.gyro_dps;

  return {
    id: String(row.id),
    gatewayId: String(row.gateway_id),
    nodeId: String(row.node_id),
    eventUid: String(row.event_uid),
    sequenceNumber: Number(row.sequence_number),
    sensorType: String(row.sensor_type),
    eventType: String(row.event_type),
    readingValue: row.reading_value !== null && row.reading_value !== undefined ? Number(row.reading_value) : null,
    readingUnit: row.reading_unit ?? null,
    rawPayload: raw,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    observedAt: String(row.observed_at),
    receivedAt: String(row.received_at),
    integrityStatus: row.integrity_status,
    createdAt: String(row.created_at),
    // Normalized sensor telemetry
    sw420Triggered: sensorObj.sw420_trigger ?? (row.sensor_type === 'SW420'),
    motionAnomaly: sensorObj.motion_anomaly ?? (row.sensor_type === 'MPU6050' || row.sensor_type === 'MPU6050_GYRO'),
    mpu6050Ok: sensorObj.mpu6050_ok ?? true,
    acceleration: mpuMg ? { x: Number(mpuMg.x ?? 0), y: Number(mpuMg.y ?? 0), z: Number(mpuMg.z ?? 1000) } : null,
    gyroscope: gyroDps ? { x: Number(gyroDps.x ?? 0), y: Number(gyroDps.y ?? 0), z: Number(gyroDps.z ?? 0) } : null,
    firmwareVersion: raw.firmware_version || 'v2.1',
  };
}

export async function fetchHardwareOverview(): Promise<{
  gateways: Gateway[];
  nodes: SensorNode[];
  recentEvents: SensorEvent[];
}> {
  const [gwRes, nodeRes, evRes] = await Promise.all([
    supabase.from('gateways').select('*').order('gateway_code'),
    supabase.from('sensor_nodes').select('*').order('node_code'),
    supabase
      .from('sensor_events')
      .select('*')
      .order('observed_at', { ascending: false })
      .limit(50),
  ]);

  if (gwRes.error) throw gwRes.error;
  if (nodeRes.error) throw nodeRes.error;
  if (evRes.error) throw evRes.error;

  return {
    gateways: (gwRes.data || []).map(mapGatewayRow),
    nodes: (nodeRes.data || []).map(mapSensorNodeRow),
    recentEvents: (evRes.data || []).map(mapSensorEventRow),
  };
}

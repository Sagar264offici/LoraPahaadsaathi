import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeGatewayConnectionStatus,
  computeNodeOperationalStatus,
} from '../../features/hardware/hardwareService.ts';
import { sortIncidentsHardwareFirst } from '../../features/incidents/incidentService.ts';
import {
  canDispatchRole,
  canModerateRole,
  isStaffRole,
} from '../../features/auth/authService.ts';
import { Incident } from '../../types/domain.ts';

test('Missing or stale node telemetry returns UNKNOWN, STALE, or OFFLINE — never SAFE/ONLINE', () => {
  const now = Date.parse('2026-11-27T12:00:00Z');
  assert.equal(computeNodeOperationalStatus('ONLINE', null, 60, now), 'UNKNOWN');
  assert.equal(
    computeNodeOperationalStatus('ONLINE', '2026-11-27T11:57:00Z', 60, now), // 180s ago (> 120s)
    'STALE'
  );
  assert.equal(
    computeNodeOperationalStatus('ONLINE', '2026-11-27T11:50:00Z', 60, now), // 600s ago (> 300s)
    'OFFLINE'
  );
  assert.equal(
    computeNodeOperationalStatus('ONLINE', '2026-11-27T11:59:30Z', 60, now), // 30s ago
    'ONLINE'
  );
  assert.equal(computeGatewayConnectionStatus('ONLINE', null, now), 'UNKNOWN');
});

test('Hardware incidents always sort ahead of community incidents of equal or higher status', () => {
  const base: Omit<Incident, 'id' | 'incidentReference' | 'incidentSource' | 'severity' | 'status'> = {
    primarySensorEventId: null,
    title: 'Test Incident',
    description: 'Desc',
    hazardCategory: 'landslide_rockfall',
    latitude: 30.5,
    longitude: 79.5,
    createdAt: '2026-11-27T10:00:00Z',
    acknowledgedAt: null,
    resolvedAt: null,
    assignedDispatcherId: null,
  };

  const communityCritical: Incident = {
    ...base,
    id: 'c1',
    incidentReference: 'PS-CR-1',
    incidentSource: 'COMMUNITY_REPORT',
    severity: 'CRITICAL',
    status: 'RECEIVED',
  };
  const hardwareMedium: Incident = {
    ...base,
    id: 'h1',
    incidentReference: 'PS-HW-1',
    incidentSource: 'HARDWARE_SENSOR',
    severity: 'MEDIUM',
    status: 'TRIAGE_REQUIRED',
  };
  const hardwareResolved: Incident = {
    ...base,
    id: 'h2',
    incidentReference: 'PS-HW-2',
    incidentSource: 'HARDWARE_SENSOR',
    severity: 'HIGH',
    status: 'RESOLVED',
  };

  const sorted = sortIncidentsHardwareFirst([communityCritical, hardwareResolved, hardwareMedium]);
  assert.equal(sorted[0].id, 'h1');
  assert.equal(sorted[1].id, 'c1');
  assert.equal(sorted[2].id, 'h2');
});

test('Role helpers restrict operations, moderation, and dispatch strictly', () => {
  assert.equal(isStaffRole('citizen'), false);
  assert.equal(isStaffRole('responder'), true);
  assert.equal(canModerateRole('responder'), false);
  assert.equal(canModerateRole('moderator'), true);
  assert.equal(canDispatchRole('moderator'), false);
  assert.equal(canDispatchRole('dispatcher'), true);
  assert.equal(canDispatchRole('administrator'), true);
});

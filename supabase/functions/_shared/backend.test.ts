import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateSensorPriority } from './incidentPriority.ts';
import {
  evaluateAutoModeration,
  extractJsonFromModelText,
  validateAiVisionJson,
} from './nvidiaVision.ts';
import {
  buildValhallaExclusions,
  calculateValhallaSafeRoute,
  filterActiveConfirmedClosures,
} from './valhallaRouting.ts';

test('SW-420 single trigger creates TRIAGE_REQUIRED vibration event and never auto-dispatches', () => {
  const decision = evaluateSensorPriority({
    nodeCode: 'PS-UNO-01',
    displayName: 'Helang Slope Node 01',
    locationLabel: 'NH-07 Helang Bend',
    sensorType: 'SW420',
    eventType: 'VIBRATION_TRIGGERED',
    readingValue: 2,
    readingUnit: 'pulses',
    nodeHealth: 'ONLINE',
    repeatedDetectionsInWindow: 0,
    corroboratedByCommunityCount: 0,
    isHighRiskZone: false,
    hasActiveIncident: false,
  });
  assert.equal(decision.shouldCreateOrUpdateIncident, true);
  assert.equal(decision.action, 'CREATE_NEW');
  assert.equal(decision.hazardCategory, 'vibration_anomaly');
  assert.equal(decision.initialStatus, 'TRIAGE_REQUIRED');
  assert.equal(decision.allowAutoDispatchSimulation, false);
});

test('Repeated SW-420 bursts with corroboration escalate to CRITICAL DISPATCH_PENDING', () => {
  const decision = evaluateSensorPriority({
    nodeCode: 'PS-UNO-01',
    displayName: 'Helang Slope Node 01',
    locationLabel: 'NH-07 Helang Bend',
    sensorType: 'SW420',
    eventType: 'VIBRATION_BURST',
    readingValue: 8,
    readingUnit: 'pulses',
    nodeHealth: 'ALERT',
    repeatedDetectionsInWindow: 3,
    corroboratedByCommunityCount: 2,
    isHighRiskZone: true,
    hasActiveIncident: true,
  });
  assert.equal(decision.action, 'UPDATE_EXISTING');
  assert.equal(decision.severity, 'CRITICAL');
  assert.equal(decision.initialStatus, 'DISPATCH_PENDING');
});

test('Heartbeat packets update liveness without creating incidents', () => {
  const decision = evaluateSensorPriority({
    nodeCode: 'PS-UNO-01',
    displayName: 'Helang Slope Node 01',
    locationLabel: 'NH-07 Helang Bend',
    sensorType: 'HEARTBEAT',
    eventType: 'HEARTBEAT_OK',
    readingValue: 1,
    readingUnit: 'ok',
    nodeHealth: 'ONLINE',
    repeatedDetectionsInWindow: 0,
    corroboratedByCommunityCount: 0,
    isHighRiskZone: true,
    hasActiveIncident: false,
  });
  assert.equal(decision.shouldCreateOrUpdateIncident, false);
  assert.equal(decision.action, 'NONE');
});

test('MPU6050 gyroscope rotation requires triage and never auto-dispatches', () => {
  const decision = evaluateSensorPriority({
    nodeCode: 'PS-UNO-01',
    displayName: 'Bench node',
    locationLabel: 'Hackathon bench',
    sensorType: 'MPU6050_GYRO',
    eventType: 'ANGULAR_ROTATION',
    readingValue: 82.5,
    readingUnit: 'dps',
    nodeHealth: 'ALERT',
    repeatedDetectionsInWindow: 0,
    corroboratedByCommunityCount: 0,
    isHighRiskZone: false,
    hasActiveIncident: false,
  });

  assert.equal(decision.hazardCategory, 'vibration_anomaly');
  assert.equal(decision.initialStatus, 'TRIAGE_REQUIRED');
  assert.equal(decision.allowAutoDispatchSimulation, false);
});

test('NVIDIA vision JSON parser validates strict fields and preserves uncertain emergencies', () => {
  const raw = '```json\n{"detected_objects":["rock","road"],"possible_hazard_category":"landslide_rockfall","visible_road_damage":false,"visible_debris":true,"visible_water":false,"possible_blockage":true,"image_quality":"poor","duplicate_suspected":false,"spam_or_irrelevant_suspected":false,"confidence":0.62,"uncertainty_notes":"Fog reduces clarity","suggested_review_priority":"high"}\n```';
  const parsed = validateAiVisionJson(extractJsonFromModelText(raw));
  assert.equal(parsed.visible_debris, true);
  assert.equal(parsed.image_quality, 'poor');
  const mod = evaluateAutoModeration(parsed, false);
  assert.equal(mod.autoQuarantine, false);
  assert.equal(mod.visibilityStatus, 'PUBLIC');
});

test('NVIDIA auto-moderation quarantines high-confidence irrelevant spam non-destructively', () => {
  const parsed = validateAiVisionJson({
    detected_objects: ['flyer', 'text'],
    possible_hazard_category: 'none',
    visible_road_damage: false,
    visible_debris: false,
    visible_water: false,
    possible_blockage: false,
    image_quality: 'clear',
    duplicate_suspected: false,
    spam_or_irrelevant_suspected: true,
    confidence: 0.96,
    uncertainty_notes: 'Advertisement poster, no road hazard visible.',
    suggested_review_priority: 'low',
  });
  const mod = evaluateAutoModeration(parsed, false);
  assert.equal(mod.autoQuarantine, true);
  assert.equal(mod.moderationStatus, 'QUARANTINED');
  assert.equal(mod.visibilityStatus, 'QUARANTINED_PRIVATE');
});

test('Valhalla routing excludes only active confirmed closures and returns NO_SAFE_ROUTE on severed corridor', async () => {
  const expiredAndUnverified = [
    {
      id: 'c-unverified',
      roadName: 'Unverified report',
      confirmedAt: null,
      verificationStatus: 'UNVERIFIED',
      closureStatus: 'CLOSED',
      geometry: { type: 'Point' as const, coordinates: [79.5, 30.5] },
    },
    {
      id: 'c-expired',
      roadName: 'Expired closure',
      confirmedAt: '2025-01-01T00:00:00Z',
      expiresAt: '2025-01-02T00:00:00Z',
      verificationStatus: 'CONFIRMED',
      closureStatus: 'CLOSED',
      geometry: { type: 'Point' as const, coordinates: [79.5, 30.5] },
    },
    {
      id: 'c-active',
      roadName: 'NH-07 Helang Closure',
      confirmedAt: '2026-11-27T08:00:00Z',
      verificationStatus: 'CONFIRMED',
      closureStatus: 'CLOSED',
      geometry: { type: 'Point' as const, coordinates: [79.5192, 30.5284], radiusMeters: 200 },
    },
  ];

  const active = filterActiveConfirmedClosures(expiredAndUnverified, Date.parse('2026-11-27T09:00:00Z'));
  assert.equal(active.length, 1);
  assert.equal(active[0].id, 'c-active');

  const exclusions = buildValhallaExclusions(active);
  assert.equal(exclusions.exclude_locations.length, 1);
  assert.equal(exclusions.exclude_polygons.length, 1);

  // Mock Valhalla returning 400 No path could be found (disconnected mountain road)
  const mockNoPathFetch = (async () =>
    new Response(JSON.stringify({ error: 'No path could be found for input' }), { status: 400 })) as typeof fetch;

  const noRoute = await calculateValhallaSafeRoute({
    baseUrl: 'https://valhalla.example.com',
    origin: { lat: 30.52, lon: 79.51 },
    destination: { lat: 30.55, lon: 79.56 },
    vehicleProfile: 'truck',
    closures: active,
    fetchImpl: mockNoPathFetch,
  });
  assert.equal(noRoute.status, 'NO_SAFE_ROUTE');
  assert.equal(noRoute.geometry.length, 0);
  assert.equal(noRoute.excludedClosures[0].roadName, 'NH-07 Helang Closure');
});

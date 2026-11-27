-- ============================================================
-- PahaadSaathi Development Seed & Test Fixtures
-- Run after migrations to register the Tinker Board gateway,
-- Arduino UNO R3 + HC-12 sensor node, rescue teams, and sample road closure.
-- ============================================================

INSERT INTO public.gateways (
  id, gateway_code, name, installation_location, connection_status, firmware_version, last_seen_at
) VALUES
  (
    '10000000-0000-0000-0000-000000000001',
    'PS-GW-TK-01',
    'Tinker Board Gateway #1 (Joshimath Sector)',
    'Joshimath Control Relay Station, NH-07 Chamoli',
    'UNKNOWN',
    'tinker-gw-1.0.0',
    NULL
  ),
  (
    '10000000-0000-0000-0000-000000000002',
    'PS-GW-ESP32-01',
    'ESP32 + HC-12 Gateway #1 (Joshimath Sector)',
    'Joshimath Control Relay Station, NH-07 Chamoli',
    'UNKNOWN',
    'esp32-hc12-gw-1.0.0',
    NULL
  )
ON CONFLICT (gateway_code) DO NOTHING;

INSERT INTO public.sensor_nodes (
  id,
  node_code,
  gateway_id,
  display_name,
  latitude,
  longitude,
  installation_location,
  sensor_configuration,
  operational_status,
  last_seen_at
) VALUES (
  '20000000-0000-0000-0000-000000000001',
  'PS-UNO-01',
  '10000000-0000-0000-0000-000000000001',
  'Helang Slope Node 01 (Arduino UNO + HC-12)',
  30.5284,
  79.5192,
  'NH-07 Helang Bend Slope Monitoring Post, Km 244',
  '{
    "board": "Arduino UNO R3",
    "radio": "HC-12 433MHz",
    "protocolVersion": "PS1",
    "heartbeatIntervalSec": 60,
    "sensors": ["SW420"]
  }'::jsonb,
  'UNKNOWN',
  NULL
) ON CONFLICT (node_code) DO NOTHING;

INSERT INTO public.rescue_teams (
  id, team_name, service_area, contact_information, availability_status, current_lat, current_lon
) VALUES
  (
    '30000000-0000-0000-0000-000000000001',
    'SDRF Chamoli Alpha Unit',
    'Joshimath - Helang - Pipalkoti (NH-07)',
    '+91-94111-12973 (SDRF Control)',
    'AVAILABLE',
    30.5564,
    79.5638
  ),
  (
    '30000000-0000-0000-0000-000000000002',
    'BRO Task Force Road Clearance 21',
    'Srinagar - Rudraprayag - Karnaprayag',
    '+91-1364-233201 (BRO Dispatch)',
    'AVAILABLE',
    30.2844,
    78.9811
  ),
  (
    '30000000-0000-0000-0000-000000000003',
    'District Medical Rapid Response 108',
    'Chamoli & Badrinath Approach',
    '108 / +91-1372-252108',
    'AVAILABLE',
    30.4021,
    79.3210
  )
ON CONFLICT (team_name) DO NOTHING;

-- Confirmed official closure fixture on NH-07 near Helang for Valhalla avoidance testing
INSERT INTO public.road_closures (
  id,
  road_name,
  geometry,
  closure_status,
  verification_status,
  confirmed_at,
  expires_at
) VALUES (
  '40000000-0000-0000-0000-000000000001',
  'NH-07 Helang Slide Zone (Fixture)',
  '{
    "type": "Point",
    "coordinates": [79.5192, 30.5284],
    "radiusMeters": 250
  }'::jsonb,
  'CLOSED',
  'CONFIRMED',
  timezone('utc', now()),
  timezone('utc', now()) + interval '24 hours'
) ON CONFLICT (id) DO NOTHING;

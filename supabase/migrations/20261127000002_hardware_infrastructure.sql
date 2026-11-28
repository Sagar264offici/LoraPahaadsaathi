-- ============================================================
-- 002: Hardware Infrastructure (Gateways, Sensor Nodes, Sensor Events)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.gateways (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gateway_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  installation_location TEXT NOT NULL,
  connection_status TEXT NOT NULL DEFAULT 'UNKNOWN' CHECK (
    connection_status IN ('ONLINE', 'DEGRADED', 'OFFLINE', 'UNKNOWN')
  ),
  last_seen_at TIMESTAMPTZ,
  firmware_version TEXT,
  pending_sync_count INTEGER NOT NULL DEFAULT 0 CHECK (pending_sync_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.sensor_nodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  node_code TEXT NOT NULL UNIQUE,
  gateway_id UUID NOT NULL REFERENCES public.gateways(id) ON DELETE RESTRICT,
  display_name TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  location GEOGRAPHY(Point, 4326) GENERATED ALWAYS AS (
    ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
  ) STORED,
  installation_location TEXT NOT NULL,
  sensor_configuration JSONB NOT NULL DEFAULT '{}'::jsonb,
  operational_status TEXT NOT NULL DEFAULT 'UNKNOWN' CHECK (
    operational_status IN ('ONLINE', 'ALERT', 'STALE', 'OFFLINE', 'UNKNOWN')
  ),
  last_seen_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_sensor_nodes_gateway ON public.sensor_nodes(gateway_id);
CREATE INDEX IF NOT EXISTS idx_sensor_nodes_geo ON public.sensor_nodes USING GIST(location);
CREATE INDEX IF NOT EXISTS idx_sensor_nodes_status ON public.sensor_nodes(operational_status);

CREATE TABLE IF NOT EXISTS public.sensor_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gateway_id UUID NOT NULL REFERENCES public.gateways(id) ON DELETE RESTRICT,
  node_id UUID NOT NULL REFERENCES public.sensor_nodes(id) ON DELETE RESTRICT,
  event_uid TEXT NOT NULL UNIQUE,
  boot_id BIGINT NOT NULL,
  sequence_number BIGINT NOT NULL CHECK (sequence_number >= 0),
  sensor_type TEXT NOT NULL,
  event_type TEXT NOT NULL,
  reading_value DOUBLE PRECISION,
  reading_unit TEXT,
  raw_payload JSONB NOT NULL,
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  observed_at TIMESTAMPTZ NOT NULL,
  received_at TIMESTAMPTZ NOT NULL,
  integrity_status TEXT NOT NULL DEFAULT 'VALID' CHECK (
    integrity_status IN ('VALID', 'CRC_MISMATCH', 'DUPLICATE', 'STALE', 'MALFORMED')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_sensor_events_node_boot_seq UNIQUE (node_id, boot_id, sequence_number)
);

CREATE INDEX IF NOT EXISTS idx_sensor_events_node_observed
  ON public.sensor_events(node_id, observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_sensor_events_gateway_received
  ON public.sensor_events(gateway_id, received_at DESC);

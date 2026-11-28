-- ============================================================
-- 003: Emergency Management (Incidents, Evidence, Rescue Teams, Dispatch, Closures)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_reference TEXT NOT NULL UNIQUE,
  incident_source TEXT NOT NULL CHECK (
    incident_source IN ('HARDWARE_SENSOR', 'COMMUNITY_REPORT', 'AUTHORITY_MANUAL')
  ),
  primary_sensor_event_id UUID REFERENCES public.sensor_events(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  hazard_category TEXT NOT NULL CHECK (
    hazard_category IN (
      'landslide_rockfall',
      'road_blockage',
      'flooding_waterlogging',
      'structural_damage',
      'fire_smoke',
      'dangerous_road_conditions',
      'fallen_trees',
      'vibration_anomaly',
      'other'
    )
  ),
  severity TEXT NOT NULL CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  status TEXT NOT NULL DEFAULT 'RECEIVED' CHECK (
    status IN (
      'RECEIVED',
      'TRIAGE_REQUIRED',
      'UNDER_REVIEW',
      'DISPATCH_PENDING',
      'DISPATCHED',
      'TEAM_EN_ROUTE',
      'TEAM_ON_SCENE',
      'RESOLVED',
      'FALSE_ALARM',
      'CLOSED'
    )
  ),
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  location GEOGRAPHY(Point, 4326) GENERATED ALWAYS AS (
    ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
  ) STORED,
  location_label TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  acknowledged_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,
  assigned_dispatcher_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_incidents_status_severity
  ON public.incidents(status, severity, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_source
  ON public.incidents(incident_source, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_geo
  ON public.incidents USING GIST(location);

CREATE TABLE IF NOT EXISTS public.incident_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL CHECK (
    source_type IN ('SENSOR_EVENT', 'COMMUNITY_REPORT', 'DISPATCH_NOTE', 'AI_OBSERVATION')
  ),
  source_id UUID NOT NULL,
  evidence_type TEXT NOT NULL,
  summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_incident_evidence_source UNIQUE (incident_id, source_type, source_id)
);

CREATE INDEX IF NOT EXISTS idx_incident_evidence_incident
  ON public.incident_evidence(incident_id, created_at ASC);

CREATE TABLE IF NOT EXISTS public.incident_timeline (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role TEXT NOT NULL DEFAULT 'system',
  event_action TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_incident_timeline_incident
  ON public.incident_timeline(incident_id, created_at ASC);

CREATE TABLE IF NOT EXISTS public.rescue_teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_name TEXT NOT NULL UNIQUE,
  service_area TEXT NOT NULL,
  contact_information TEXT NOT NULL,
  availability_status TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK (
    availability_status IN ('AVAILABLE', 'DISPATCHED', 'ON_SCENE', 'OFF_DUTY')
  ),
  current_lat DOUBLE PRECISION CHECK (current_lat IS NULL OR current_lat BETWEEN -90 AND 90),
  current_lon DOUBLE PRECISION CHECK (current_lon IS NULL OR current_lon BETWEEN -180 AND 180),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.rescue_team_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES public.rescue_teams(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  membership_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (
    membership_status IN ('ACTIVE', 'ON_LEAVE', 'INACTIVE')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_rescue_team_member UNIQUE (team_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.dispatch_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES public.incidents(id) ON DELETE RESTRICT,
  rescue_team_id UUID NOT NULL REFERENCES public.rescue_teams(id) ON DELETE RESTRICT,
  issued_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (
    status IN ('PENDING', 'ACKNOWLEDGED', 'EN_ROUTE', 'ON_SCENE', 'COMPLETED', 'CANCELLED')
  ),
  dispatch_notes TEXT,
  is_simulated BOOLEAN NOT NULL DEFAULT true,
  dispatched_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  acknowledged_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_dispatch_orders_incident
  ON public.dispatch_orders(incident_id, dispatched_at DESC);
CREATE INDEX IF NOT EXISTS idx_dispatch_orders_team
  ON public.dispatch_orders(rescue_team_id, status);

CREATE TABLE IF NOT EXISTS public.road_closures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID REFERENCES public.incidents(id) ON DELETE SET NULL,
  road_name TEXT NOT NULL,
  geometry JSONB NOT NULL,
  closure_status TEXT NOT NULL DEFAULT 'CLOSED' CHECK (
    closure_status IN ('CLOSED', 'RESTRICTED', 'REOPENED')
  ),
  verification_status TEXT NOT NULL DEFAULT 'UNVERIFIED' CHECK (
    verification_status IN ('UNVERIFIED', 'CONFIRMED', 'EXPIRED')
  ),
  confirmed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  confirmed_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_road_closures_active
  ON public.road_closures(closure_status, verification_status);

-- Transaction-safe hardware incident creation / update RPC
CREATE OR REPLACE FUNCTION public.create_hardware_incident_tx(
  p_sensor_event_id UUID,
  p_title TEXT,
  p_description TEXT,
  p_hazard_category TEXT,
  p_severity TEXT,
  p_status TEXT,
  p_latitude DOUBLE PRECISION,
  p_longitude DOUBLE PRECISION,
  p_location_label TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_incident_id UUID;
  v_ref TEXT;
BEGIN
  -- Generate human-readable reference e.g. PS-HW-20261127-A1B2
  v_ref := 'PS-HW-' || to_char(timezone('utc', now()), 'YYYYMMDD') || '-' || upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 4));

  INSERT INTO public.incidents (
    incident_reference,
    incident_source,
    primary_sensor_event_id,
    title,
    description,
    hazard_category,
    severity,
    status,
    latitude,
    longitude,
    location_label
  ) VALUES (
    v_ref,
    'HARDWARE_SENSOR',
    p_sensor_event_id,
    p_title,
    p_description,
    p_hazard_category,
    p_severity,
    p_status,
    p_latitude,
    p_longitude,
    p_location_label
  )
  RETURNING id INTO v_incident_id;

  INSERT INTO public.incident_evidence (
    incident_id,
    source_type,
    source_id,
    evidence_type,
    summary
  ) VALUES (
    v_incident_id,
    'SENSOR_EVENT',
    p_sensor_event_id,
    'PRIMARY_HARDWARE_TELEMETRY',
    p_description
  );

  INSERT INTO public.incident_timeline (
    incident_id,
    actor_role,
    event_action,
    new_status,
    notes
  ) VALUES (
    v_incident_id,
    'system',
    'INCIDENT_CREATED_FROM_SENSOR',
    p_status,
    p_description
  );

  RETURN v_incident_id;
END;
$$;

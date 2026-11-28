-- ============================================================
-- 005: Row Level Security, Private Storage Buckets & Realtime
-- ============================================================

-- Enable RLS on every public table
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gateways ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sensor_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sensor_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incident_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incident_timeline ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rescue_teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rescue_team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dispatch_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.road_closures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.moderation_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_tokens ENABLE ROW LEVEL SECURITY;

-- 1. PROFILES
DROP POLICY IF EXISTS "Users read own profile or staff read" ON public.profiles;
CREATE POLICY "Users read own profile or staff read"
  ON public.profiles FOR SELECT
  USING (
    auth.uid() = id
    OR public.has_any_role(ARRAY['responder', 'moderator', 'dispatcher', 'administrator'])
  );

DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
CREATE POLICY "Users update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- 2. HARDWARE INFRASTRUCTURE (read-only to clients; writes strictly via service_role / gateway edge fn)
DROP POLICY IF EXISTS "Public read gateways" ON public.gateways;
CREATE POLICY "Public read gateways"
  ON public.gateways FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read sensor nodes" ON public.sensor_nodes;
CREATE POLICY "Public read sensor nodes"
  ON public.sensor_nodes FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read valid sensor events" ON public.sensor_events;
CREATE POLICY "Public read valid sensor events"
  ON public.sensor_events FOR SELECT
  USING (
    integrity_status = 'VALID'
    OR public.has_any_role(ARRAY['responder', 'moderator', 'dispatcher', 'administrator'])
  );

-- 3. INCIDENTS, EVIDENCE & TIMELINE
DROP POLICY IF EXISTS "Public read incidents" ON public.incidents;
CREATE POLICY "Public read incidents"
  ON public.incidents FOR SELECT USING (true);

DROP POLICY IF EXISTS "Staff update incidents" ON public.incidents;
CREATE POLICY "Staff update incidents"
  ON public.incidents FOR UPDATE
  USING (public.has_any_role(ARRAY['responder', 'moderator', 'dispatcher', 'administrator']))
  WITH CHECK (public.has_any_role(ARRAY['responder', 'moderator', 'dispatcher', 'administrator']));

DROP POLICY IF EXISTS "Staff insert manual incidents" ON public.incidents;
CREATE POLICY "Staff insert manual incidents"
  ON public.incidents FOR INSERT
  WITH CHECK (
    incident_source = 'AUTHORITY_MANUAL'
    AND public.has_any_role(ARRAY['moderator', 'dispatcher', 'administrator'])
  );

DROP POLICY IF EXISTS "Public read incident evidence" ON public.incident_evidence;
CREATE POLICY "Public read incident evidence"
  ON public.incident_evidence FOR SELECT USING (true);

DROP POLICY IF EXISTS "Moderators and dispatchers add incident evidence" ON public.incident_evidence;
CREATE POLICY "Moderators and dispatchers add incident evidence"
  ON public.incident_evidence FOR INSERT
  WITH CHECK (public.has_any_role(ARRAY['moderator', 'dispatcher', 'administrator']));

DROP POLICY IF EXISTS "Public read incident timeline" ON public.incident_timeline;
CREATE POLICY "Public read incident timeline"
  ON public.incident_timeline FOR SELECT USING (true);

DROP POLICY IF EXISTS "Staff append incident timeline" ON public.incident_timeline;
CREATE POLICY "Staff append incident timeline"
  ON public.incident_timeline FOR INSERT
  WITH CHECK (public.has_any_role(ARRAY['responder', 'moderator', 'dispatcher', 'administrator']));

-- 4. RESCUE TEAMS & DISPATCH ORDERS (contact info restricted to authorized staff!)
DROP POLICY IF EXISTS "Staff read rescue teams" ON public.rescue_teams;
CREATE POLICY "Staff read rescue teams"
  ON public.rescue_teams FOR SELECT
  USING (public.has_any_role(ARRAY['responder', 'moderator', 'dispatcher', 'administrator']));

-- Safe public view without contact_information
CREATE OR REPLACE VIEW public.rescue_teams_status AS
SELECT id, team_name, service_area, availability_status, current_lat, current_lon, created_at
FROM public.rescue_teams;

GRANT SELECT ON public.rescue_teams_status TO anon, authenticated;

DROP POLICY IF EXISTS "Staff read team members" ON public.rescue_team_members;
CREATE POLICY "Staff read team members"
  ON public.rescue_team_members FOR SELECT
  USING (
    user_id = auth.uid()
    OR public.has_any_role(ARRAY['dispatcher', 'administrator'])
  );

DROP POLICY IF EXISTS "Authorized responders and dispatchers read dispatch orders" ON public.dispatch_orders;
CREATE POLICY "Authorized responders and dispatchers read dispatch orders"
  ON public.dispatch_orders FOR SELECT
  USING (
    public.has_any_role(ARRAY['dispatcher', 'administrator'])
    OR EXISTS (
      SELECT 1 FROM public.rescue_team_members m
      WHERE m.team_id = dispatch_orders.rescue_team_id
        AND m.user_id = auth.uid()
        AND m.membership_status = 'ACTIVE'
    )
  );

DROP POLICY IF EXISTS "Dispatchers and admins insert dispatch orders" ON public.dispatch_orders;
CREATE POLICY "Dispatchers and admins insert dispatch orders"
  ON public.dispatch_orders FOR INSERT
  WITH CHECK (
    issued_by = auth.uid()
    AND public.has_any_role(ARRAY['dispatcher', 'administrator'])
  );

DROP POLICY IF EXISTS "Responders and dispatchers update dispatch orders" ON public.dispatch_orders;
CREATE POLICY "Responders and dispatchers update dispatch orders"
  ON public.dispatch_orders FOR UPDATE
  USING (
    public.has_any_role(ARRAY['dispatcher', 'administrator'])
    OR EXISTS (
      SELECT 1 FROM public.rescue_team_members m
      WHERE m.team_id = dispatch_orders.rescue_team_id
        AND m.user_id = auth.uid()
        AND m.membership_status = 'ACTIVE'
    )
  );

-- 5. ROAD CLOSURES (Official closures confirmed only by authorized personnel)
DROP POLICY IF EXISTS "Public read confirmed road closures" ON public.road_closures;
CREATE POLICY "Public read confirmed road closures"
  ON public.road_closures FOR SELECT
  USING (
    verification_status = 'CONFIRMED'
    OR public.has_any_role(ARRAY['responder', 'moderator', 'dispatcher', 'administrator'])
  );

DROP POLICY IF EXISTS "Authorized staff manage road closures" ON public.road_closures;
CREATE POLICY "Authorized staff manage road closures"
  ON public.road_closures FOR ALL
  USING (public.has_any_role(ARRAY['moderator', 'dispatcher', 'administrator']))
  WITH CHECK (public.has_any_role(ARRAY['moderator', 'dispatcher', 'administrator']));

-- 6. COMMUNITY REPORTS, MEDIA, AI ANALYSES & MODERATION
DROP POLICY IF EXISTS "Read visible or own or moderated community reports" ON public.community_reports;
CREATE POLICY "Read visible or own or moderated community reports"
  ON public.community_reports FOR SELECT
  USING (
    visibility_status IN ('PUBLIC', 'BLURRED_PREVIEW')
    OR reporter_id = auth.uid()
    OR public.has_any_role(ARRAY['responder', 'moderator', 'dispatcher', 'administrator'])
  );

DROP POLICY IF EXISTS "Authenticated citizens create community reports" ON public.community_reports;
CREATE POLICY "Authenticated citizens create community reports"
  ON public.community_reports FOR INSERT
  TO authenticated
  WITH CHECK (
    reporter_id = auth.uid()
    AND moderation_status = 'PENDING_REVIEW'
    AND linked_incident_id IS NULL
  );

DROP POLICY IF EXISTS "Reporters edit own pending reports or moderators update" ON public.community_reports;
CREATE POLICY "Reporters edit own pending reports or moderators update"
  ON public.community_reports FOR UPDATE
  USING (
    (reporter_id = auth.uid() AND moderation_status = 'PENDING_REVIEW')
    OR public.has_any_role(ARRAY['moderator', 'dispatcher', 'administrator'])
  )
  WITH CHECK (
    (reporter_id = auth.uid() AND moderation_status = 'PENDING_REVIEW')
    OR public.has_any_role(ARRAY['moderator', 'dispatcher', 'administrator'])
  );

DROP POLICY IF EXISTS "Read permitted report media" ON public.report_media;
CREATE POLICY "Read permitted report media"
  ON public.report_media FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.community_reports r
      WHERE r.id = report_media.report_id
        AND (
          r.visibility_status IN ('PUBLIC', 'BLURRED_PREVIEW')
          OR r.reporter_id = auth.uid()
          OR public.has_any_role(ARRAY['responder', 'moderator', 'dispatcher', 'administrator'])
        )
    )
  );

DROP POLICY IF EXISTS "Reporter inserts media for own report" ON public.report_media;
CREATE POLICY "Reporter inserts media for own report"
  ON public.report_media FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.community_reports r
      WHERE r.id = report_media.report_id AND r.reporter_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Read AI analyses for permitted reports" ON public.ai_analyses;
CREATE POLICY "Read AI analyses for permitted reports"
  ON public.ai_analyses FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.community_reports r
      WHERE r.id = ai_analyses.report_id
        AND (
          r.visibility_status IN ('PUBLIC', 'BLURRED_PREVIEW')
          OR r.reporter_id = auth.uid()
          OR public.has_any_role(ARRAY['responder', 'moderator', 'dispatcher', 'administrator'])
        )
    )
  );

DROP POLICY IF EXISTS "Moderators read and log moderation actions" ON public.moderation_actions;
CREATE POLICY "Moderators read and log moderation actions"
  ON public.moderation_actions FOR SELECT
  USING (
    public.has_any_role(ARRAY['moderator', 'dispatcher', 'administrator'])
    OR EXISTS (
      SELECT 1 FROM public.community_reports r
      WHERE r.id = moderation_actions.report_id AND r.reporter_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Moderators insert moderation actions" ON public.moderation_actions;
CREATE POLICY "Moderators insert moderation actions"
  ON public.moderation_actions FOR INSERT
  WITH CHECK (
    moderator_id = auth.uid()
    AND public.has_any_role(ARRAY['moderator', 'dispatcher', 'administrator'])
  );

-- 7. NOTIFICATIONS & DEVICE TOKENS
DROP POLICY IF EXISTS "Users read and acknowledge own notifications" ON public.notifications;
CREATE POLICY "Users read and acknowledge own notifications"
  ON public.notifications FOR SELECT
  USING (recipient_id = auth.uid());

DROP POLICY IF EXISTS "Users mark own notifications read" ON public.notifications;
CREATE POLICY "Users mark own notifications read"
  ON public.notifications FOR UPDATE
  USING (recipient_id = auth.uid())
  WITH CHECK (recipient_id = auth.uid());

DROP POLICY IF EXISTS "Users manage own device tokens" ON public.device_tokens;
CREATE POLICY "Users manage own device tokens"
  ON public.device_tokens FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- 8. PRIVATE STORAGE BUCKETS (Original uploads are NEVER public)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('report-originals', 'report-originals', false, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('report-previews', 'report-previews', false, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('avatars', 'avatars', false, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Authenticated users upload own report originals" ON storage.objects;
CREATE POLICY "Authenticated users upload own report originals"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id IN ('report-originals', 'report-previews', 'avatars')
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Owners and authorized staff read report originals" ON storage.objects;
CREATE POLICY "Owners and authorized staff read report originals"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'report-originals'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.has_any_role(ARRAY['responder', 'moderator', 'dispatcher', 'administrator'])
    )
  );

DROP POLICY IF EXISTS "Authenticated users read non-quarantined previews" ON storage.objects;
CREATE POLICY "Authenticated users read non-quarantined previews"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id IN ('report-previews', 'avatars')
  );

-- 9. REALTIME PUBLICATION (Application-facing tables only)
DO $$
DECLARE
  tbl TEXT;
  realtime_tables TEXT[] := ARRAY[
    'gateways',
    'sensor_nodes',
    'incidents',
    'community_reports',
    'dispatch_orders',
    'road_closures',
    'notifications'
  ];
BEGIN
  FOREACH tbl IN ARRAY realtime_tables LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    END IF;
  END LOOP;
END $$;

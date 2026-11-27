-- ============================================================
-- 004: Community Reporting, AI Analyses, Moderation & Notifications
-- ============================================================

CREATE TABLE IF NOT EXISTS public.community_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  report_category TEXT NOT NULL CHECK (
    report_category IN (
      'landslide_rockfall',
      'road_blockage',
      'flooding_waterlogging',
      'structural_damage',
      'fire_smoke',
      'dangerous_road_conditions',
      'fallen_trees',
      'other'
    )
  ),
  original_description TEXT NOT NULL CHECK (char_length(trim(original_description)) >= 4),
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  location GEOGRAPHY(Point, 4326) GENERATED ALWAYS AS (
    ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
  ) STORED,
  location_label TEXT,
  road_condition TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  moderation_status TEXT NOT NULL DEFAULT 'PENDING_REVIEW' CHECK (
    moderation_status IN ('PENDING_REVIEW', 'APPROVED', 'QUARANTINED', 'REJECTED', 'RESTORED')
  ),
  visibility_status TEXT NOT NULL DEFAULT 'PUBLIC' CHECK (
    visibility_status IN ('PUBLIC', 'BLURRED_PREVIEW', 'QUARANTINED_PRIVATE', 'HIDDEN')
  ),
  linked_incident_id UUID REFERENCES public.incidents(id) ON DELETE SET NULL,
  duplicate_of UUID REFERENCES public.community_reports(id) ON DELETE SET NULL,
  client_idempotency_key TEXT UNIQUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_community_reports_status
  ON public.community_reports(moderation_status, visibility_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_community_reports_incident
  ON public.community_reports(linked_incident_id);
CREATE INDEX IF NOT EXISTS idx_community_reports_geo
  ON public.community_reports USING GIST(location);

DROP TRIGGER IF EXISTS trg_community_reports_updated_at ON public.community_reports;
CREATE TRIGGER trg_community_reports_updated_at
  BEFORE UPDATE ON public.community_reports
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.report_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.community_reports(id) ON DELETE CASCADE,
  original_storage_path TEXT NOT NULL,
  preview_storage_path TEXT,
  file_type TEXT NOT NULL,
  file_size BIGINT NOT NULL CHECK (file_size >= 0),
  content_hash TEXT NOT NULL,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_report_media_report ON public.report_media(report_id);
CREATE INDEX IF NOT EXISTS idx_report_media_hash ON public.report_media(content_hash);

CREATE TABLE IF NOT EXISTS public.ai_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.community_reports(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  structured_result JSONB NOT NULL,
  confidence DOUBLE PRECISION NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  analysis_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (
    analysis_status IN ('PENDING', 'COMPLETED', 'FAILED', 'RATE_LIMITED')
  ),
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_ai_analyses_report ON public.ai_analyses(report_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.moderation_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.community_reports(id) ON DELETE CASCADE,
  moderator_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (
    action IN ('APPROVE', 'QUARANTINE', 'REJECT', 'RESTORE', 'BLUR_PREVIEW', 'LINK_INCIDENT', 'AUTO_QUARANTINE_SPAM')
  ),
  reason TEXT,
  previous_status TEXT NOT NULL,
  new_status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_moderation_actions_report
  ON public.moderation_actions(report_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  incident_id UUID REFERENCES public.incidents(id) ON DELETE CASCADE,
  notification_type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient
  ON public.notifications(recipient_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.device_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  device_token TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'expo',
  platform TEXT NOT NULL CHECK (platform IN ('ios', 'android', 'web')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_device_token UNIQUE (user_id, device_token)
);

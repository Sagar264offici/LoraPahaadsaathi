# API & Security Documentation — PahaadSaathi

## 1. Supabase Edge Functions

### `POST /functions/v1/ingest-sensor-event`
- **Auth**: HMAC-SHA256 (`X-Gateway-Code`, `X-Gateway-Timestamp`, `X-Gateway-Signature = hmac_sha256(GATEWAY_INGEST_SECRET, timestamp + "." + rawBody)`).
- **Behavior**:
  1. Verifies gateway registration (`gateways.gateway_code`) and node registration (`sensor_nodes.node_code`).
  2. Rejects duplicates (`409`) via `event_uid` and `(node_id, boot_id, sequence_number)`.
  3. Stamps registered coordinates from `sensor_nodes`.
  4. Runs deterministic priority evaluation (`evaluateSensorPriority`).
  5. Atomically creates or updates a `HARDWARE_SENSOR` incident via `create_hardware_incident_tx` and creates `notifications` for `dispatcher`, `responder`, and `administrator` profiles.

### `POST /functions/v1/analyze-report-image`
- **Auth**: Authenticated Supabase JWT.
- **Behavior**:
  1. Downloads original photo privately from `report-originals` bucket (service role).
  2. Computes/checks exact SHA-256 duplicate against prior `report_media`.
  3. Calls `NVIDIA_BASE_URL/chat/completions` using `NVIDIA_VLM_MODEL` (`nvidia/nemotron-3.5-super-vl-120b-a12b`).
  4. Validates strict JSON schema before saving to `ai_analyses`.
  5. Never overwrites `community_reports.original_description` or original storage paths.
  6. Quarantines only high-confidence (`>= 0.90`) spam/irrelevant or SHA-256 duplicate media into `QUARANTINED_PRIVATE` with an audit row in `moderation_actions`.

### `POST /functions/v1/dispatch-rescue`
- **Auth**: Authenticated JWT with `profiles.role IN ('dispatcher', 'administrator')`.
- **Behavior**: Creates `dispatch_orders` (`is_simulated = true`), updates incident status to `DISPATCHED`, marks `rescue_teams.availability_status = 'DISPATCHED'`, and records an entry in `incident_timeline`.

### `POST /functions/v1/calculate-route`
- **Auth**: Public or authenticated.
- **Inputs**: `{ origin: { lat, lon }, destination: { lat, lon }, vehicle_profile: "auto" | "truck" | "motorcycle" | "pedestrian" }`
- **Behavior**: Fetches active **CONFIRMED** closures (`road_closures.verification_status = 'CONFIRMED'`), builds Valhalla `exclude_locations` and `exclude_polygons`, calls `VALHALLA_BASE_URL/route`, and returns `AVAILABLE`, `ALTERNATE_AVAILABLE`, or `NO_SAFE_ROUTE` (never invents an alternate mountain route).

---

## 2. RLS & Private Media Rules

- `profiles.role` cannot be escalated by client updates (`prevent_role_escalation` trigger).
- `rescue_teams.contact_information` is restricted to `responder`, `moderator`, `dispatcher`, `administrator`; citizens read `rescue_teams_status` view without contact details.
- `report-originals` bucket is **private** (`public = false`); authorized access uses short-lived signed URLs (`300s`).

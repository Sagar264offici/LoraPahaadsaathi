# PahaadSaathi — Hardware-First Mountain Safety & Emergency Response System

**PahaadSaathi** is a hardware-first mountain safety, hazard intelligence, community fallback reporting, and emergency response platform engineered for Himalayan road corridors.

> **Operational Priority**:
> 1. **Hardware Sensor Network** (Arduino UNO R3 + SW-420 + HC-12 433 MHz → ASUS Tinker Board RK3288 Gateway → Supabase)
> 2. **Central Operations HQ & Rescue Dispatch**
> 3. **Authority Verification & Official Road Closures** (Valhalla avoidance routing)
> 4. **Community Fallback & Corroboration** (Private storage + NVIDIA NIM VLM analysis + non-destructive moderation)

---

## 1. Repository Layout

- `src/` — React Native + Expo SDK 58 + TypeScript + Expo Router mobile application (Expo Go compatible)
  - `src/app/` — Citizen screens (`index`, `map`, `report`, `community`, `profile`, `emergency`, `incident/[id]`) and role-gated Operations HQ (`ops/index`)
  - `src/components/ui/` — Minimal field-ready UI component library (`Button`, `StatusBadge`, `SurfaceCard`, `SectionHeader`, `ConnectivityBar`, `EmptyState`, `ErrorBoundary`, `TextField`)
  - `src/features/` — Domain services (`auth`, `hardware`, `incidents`, `reporting`)
  - `src/lib/` — Supabase client, `expo-sqlite` offline cache & retry queue, Valhalla routing wrapper
  - `src/theme/tokens.ts` — Design tokens (`#F6F5EF` warm off-white, `#174B3A` forest green, `#B45309` amber, `#B91C1C` danger red, 8-pt spacing)
- `hardware/` — Arduino UNO R3 + HC-12 transmitter sketch & canonical `PS1` protocol specification
- `gateway/` — ASUS Tinker Board RK3288 Python Linux service (`pyserial` + SQLite WAL + HMAC-SHA256 cloud sync + systemd unit + unit tests)
- `supabase/` — Additive SQL migrations (`001`–`005`), `seed.sql`, `config.toml`, and Deno Edge Functions (`ingest-sensor-event`, `analyze-report-image`, `dispatch-rescue`, `calculate-route`)
- `docs/` — Hardware integration guide & API reference

---

## 2. Setup & Installation

### A. Mobile Application (Expo Go)

```bash
cp .env.example .env
# Populate EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, EXPO_PUBLIC_VALHALLA_URL
npm install
npx expo start
```

Scan the QR code in **Expo Go** on iOS or Android (or press `w` for web preview).

### B. Supabase Database, Storage & Edge Functions

Project ID: `jboraykyklpzttnteobc` (`https://jboraykyklpzttnteobc.supabase.co`)

1. Apply all version-controlled additive migrations (without resetting existing data):

```bash
npx supabase login
npx supabase link --project-ref jboraykyklpzttnteobc
npx supabase db push
```

*(Alternatively, execute `supabase/migrations/20261127000001_core_extensions_and_profiles.sql` through `20261127000005_rls_storage_and_realtime.sql` in order in the Supabase SQL Editor, followed by `supabase/seed.sql`.)*

2. Set Edge Function secrets (never expose these in `.env` / mobile source):

```bash
npx supabase secrets set \
  GATEWAY_INGEST_SECRET="<strong-random-secret>" \
  NVIDIA_API_KEY="<your-nvidia-api-key>" \
  NVIDIA_BASE_URL="https://integrate.api.nvidia.com/v1" \
  NVIDIA_VLM_MODEL="nvidia/nemotron-3.5-super-vl-120b-a12b" \
  VALHALLA_BASE_URL="https://valhalla1.openstreetmap.de"
```

3. Deploy Edge Functions:

```bash
npx supabase functions deploy ingest-sensor-event --no-verify-jwt
npx supabase functions deploy analyze-report-image
npx supabase functions deploy dispatch-rescue
npx supabase functions deploy calculate-route --no-verify-jwt
```

### C. ASUS Tinker Board RK3288 Python Gateway

```bash
cd gateway
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export GATEWAY_CODE="PS-GW-TK-01"
export GATEWAY_INGEST_URL="https://jboraykyklpzttnteobc.supabase.co/functions/v1/ingest-sensor-event"
export GATEWAY_INGEST_SECRET="<must-match-edge-function-secret>"
export GATEWAY_SERIAL_PORT="/dev/ttyUSB0"
export GATEWAY_DB_PATH="/var/lib/pahaadsaathi/gateway.db"
python -m pahaadsaathi_gateway.service
```

See [docs/HARDWARE_INTEGRATION.md](docs/HARDWARE_INTEGRATION.md) for wiring, `systemd` service setup, and `arduino` flashing.

---

## 3. Running Tests

```bash
# TypeScript & Lint
npm run typecheck
npm run lint

# Mobile & Backend TypeScript Unit Tests
npm test

# Python Tinker Board Gateway Unit Tests
cd gateway && python3 -m unittest discover -s tests -v
```

---

## 4. Honest Implementation Status Report

| Component | Status | Verification / Notes |
|---|---|---|
| Expo TypeScript Mobile App | **IMPLEMENTED** | Expo SDK 58 + Expo Go compatible packages; typechecked & linted |
| Design Tokens & UI Library | **IMPLEMENTED** | Warm off-white / forest green 8-pt system; zero gradients/emojis |
| SQLite Offline Cache & Queue | **IMPLEMENTED** | `expo-sqlite` WAL cache + idempotent report retry queue |
| Arduino UNO + HC-12 Firmware | **IMPLEMENTED** | `PS1` CRC-16 protocol + SW-420 + ACK/retry; not flashed to physical board from this macOS host |
| Tinker Board Python Gateway | **IMPLEMENTED & TESTED** | 5/5 Python `unittest` cases pass (CRC, dedup, SQLite offline recovery, stale/offline watchdog) |
| Supabase SQL Migrations & RLS | **AUTHORED & BUCKETS CREATED** | Private buckets (`report-originals`, `report-previews`, `avatars`) live on `jboraykyklpzttnteobc`; SQL migrations ready to push once `SUPABASE_ACCESS_TOKEN` / DB password is supplied |
| Supabase Edge Functions | **AUTHORED & LOGIC TESTED** | 6/6 unit tests pass for priority engine, NVIDIA JSON validation, and Valhalla exclusion routing; requires `supabase functions deploy` with `SUPABASE_ACCESS_TOKEN` |
| NVIDIA VLM Integration | **VERIFIED LIVE** | Verified `nvidia/nemotron-3.5-super-vl-120b-a12b` on `integrate.api.nvidia.com` with image input returning valid JSON (`max_tokens >= 800`) |
| Valhalla Routing Engine | **VERIFIED LIVE** | Verified `auto`, `truck`, `motorcycle`, `pedestrian` on `https://valhalla1.openstreetmap.de/route` |
| Rescue Dispatch Integration | **SIMULATED** | Dispatch orders are explicitly flagged `is_simulated = true` in DB & UI; no external SMS/radio gateway integration claimed |
| Push Notifications in Expo Go | **LIMITED BY EXPO GO** | Remote APNs/FCM push requires a development/production build; in-app Supabase Realtime alerts operate when connected |

# LoraPahaadsaathi

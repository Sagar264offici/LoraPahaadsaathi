#!/usr/bin/env python3
"""
PahaadSaathi End-to-End Test
Monitors both ESP32 serial output and checks Supabase for new sensor events.
Run AFTER both devices are powered and Wi-Fi is active.
"""
import sys, os, time, threading
sys.path.insert(0, os.path.dirname(__file__) + "/../gateway")

try:
    import serial
    HAS_SERIAL = True
except ImportError:
    HAS_SERIAL = False

try:
    import httpx
    HAS_HTTPX = True
except ImportError:
    HAS_HTTPX = False

SUPABASE_URL = "https://jboraykyklpzttnteobc.supabase.co"
SERVICE_KEY  = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Impib3JheWt5a2xwenR0bnRlb2JjIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc0ODMxNDMwMiwiZXhwIjoyMDYzODkwMzAyfQ.sC9Pl94y1aTK-gUV02YSBu6XhbJ1LV9bY4W6ADijIgM"

ESP32_PORT = "/dev/cu.usbserial-0001"
ESP32_BAUD = 115200

def monitor_esp32():
    if not HAS_SERIAL:
        print("[E2E] No pyserial, skipping ESP32 serial monitor")
        return
    try:
        with serial.Serial(ESP32_PORT, ESP32_BAUD, timeout=1) as s:
            print(f"[ESP32] Connected on {ESP32_PORT}")
            while True:
                line = s.readline()
                if line:
                    print(f"[ESP32] {line.decode('utf-8', errors='replace').rstrip()}")
    except Exception as e:
        print(f"[ESP32] Serial error: {e}")

def poll_supabase():
    if not HAS_HTTPX:
        print("[DB] No httpx, skipping Supabase poll")
        return
    seen_ids = set()
    headers = {
        "apikey": SERVICE_KEY,
        "Authorization": f"Bearer {SERVICE_KEY}",
        "Content-Type": "application/json",
    }
    print("[DB] Polling Supabase sensor_events every 5s...")
    while True:
        try:
            r = httpx.get(
                f"{SUPABASE_URL}/rest/v1/sensor_events?order=received_at.desc&limit=5",
                headers=headers, timeout=10
            )
            if r.status_code == 200:
                rows = r.json()
                for row in rows:
                    rid = row.get("id")
                    if rid and rid not in seen_ids:
                        seen_ids.add(rid)
                        print(f"[DB] 🆕 sensor_event: node={row.get('node_id')} sensor={row.get('sensor_type')} state={row.get('event_type')} at={row.get('observed_at')}")
            else:
                print(f"[DB] HTTP {r.status_code}: {r.text[:200]}")
        except Exception as e:
            print(f"[DB] Error: {e}")
        time.sleep(5)

if __name__ == "__main__":
    print("=== PahaadSaathi E2E Test ===")
    print("Watching ESP32 serial + Supabase for live sensor events.")
    print("Tap/vibrate the SW-420 on the Arduino UNO to trigger an event.")
    print("Press Ctrl+C to stop.\n")

    t1 = threading.Thread(target=monitor_esp32, daemon=True)
    t2 = threading.Thread(target=poll_supabase, daemon=True)
    t1.start()
    t2.start()
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        print("\nDone.")

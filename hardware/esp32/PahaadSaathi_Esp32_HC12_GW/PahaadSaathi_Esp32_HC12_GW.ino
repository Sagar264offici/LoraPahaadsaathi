/*
  PAHAADSAATHI — ESP32 / ESP8266 + HC-12 Receiver & Cloud Gateway
  Replaces the Tinker Board Python gateway using the exact same canonical PS1 protocol.

  Workflow:
  1. Receives $PS1|node|boot|seq|sensor|state|val|unit|uptime*CRC16 over HC-12 UART.
  2. Verifies CRC-16/CCITT-FALSE and rejects duplicates by (node_id, boot_id, seq).
  3. Persists event durably to LittleFS (/ps_queue.jsonl) before acknowledging.
  4. Sends $ACK1|node|boot|seq|OK|DUP*CRC16 back to the Arduino UNO over HC-12.
  5. Syncs queued events via HTTPS POST + HMAC-SHA256 (X-Gateway-Signature)
     to Supabase Edge Function `ingest-sensor-event` whenever Wi-Fi is available.
*/

#include <Arduino.h>
#include <LittleFS.h>
#include <ArduinoJson.h>
#include <time.h>
#if defined(ESP8266)
#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClientSecureBearSSL.h>
#include <SoftwareSerial.h>
#include "PahaadSaathi_TlsRoot.h"
#else
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <Preferences.h>
#include <mbedtls/md.h>
#endif
#include "PahaadSaathi_Gw_Config.h"

#if defined(ESP8266)
  SoftwareSerial hc12Serial(HC12_RX_PIN, HC12_TX_PIN);
#elif defined(CONFIG_IDF_TARGET_ESP32C3)
  HardwareSerial& hc12Serial = Serial1;
#else
  HardwareSerial& hc12Serial = Serial2;
#endif

struct ParsedFrame {
  String nodeId;
  uint32_t bootId;
  uint32_t seq;
  String sensorType;
  String eventState;
  String readingVal;
  String readingUnit;
  uint32_t uptimeMs;
  String rawLine;
};

struct DedupEntry {
  String nodeId;
  uint32_t bootId;
  uint32_t seq;
};

static const size_t MAX_DEDUP_NODES = 8;
static DedupEntry dedupTable[MAX_DEDUP_NODES];
static size_t dedupCount = 0;

static uint32_t lastSyncAttemptMs = 0;
static uint32_t lastWifiAttemptMs = 0;
static String rxBuffer = "";
static String usbCmdBuffer = "";
#if !defined(ESP8266)
static Preferences wifiPrefs;
#endif
static String activeWifiSsid = "";
static String activeWifiPass = "";

// CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF)
static uint16_t computeCrc16(const char* data, size_t len) {
  uint16_t crc = 0xFFFF;
  for (size_t i = 0; i < len; i++) {
    crc ^= ((uint16_t)(uint8_t)data[i]) << 8;
    for (uint8_t b = 0; b < 8; b++) {
      if (crc & 0x8000) {
        crc = (crc << 1) ^ 0x1021;
      } else {
        crc <<= 1;
      }
    }
  }
  return crc;
}

static String hmacSha256Hex(const String& secret, const String& message) {
  uint8_t digest[32];
#if defined(ESP8266)
  br_hmac_key_context key;
  br_hmac_key_init(&key, &br_sha256_vtable, secret.c_str(), secret.length());
  br_hmac_context ctx;
  br_hmac_init(&ctx, &key, sizeof(digest));
  br_hmac_update(&ctx, message.c_str(), message.length());
  br_hmac_out(&ctx, digest);
#else
  mbedtls_md_context_t ctx;
  mbedtls_md_init(&ctx);
  mbedtls_md_setup(&ctx, mbedtls_md_info_from_type(MBEDTLS_MD_SHA256), 1);
  mbedtls_md_hmac_starts(&ctx, (const unsigned char*)secret.c_str(), secret.length());
  mbedtls_md_hmac_update(&ctx, (const unsigned char*)message.c_str(), message.length());
  mbedtls_md_hmac_finish(&ctx, digest);
  mbedtls_md_free(&ctx);
#endif

  char hex[65];
  for (int i = 0; i < 32; i++) {
    snprintf(hex + i * 2, 3, "%02x", digest[i]);
  }
  hex[64] = '\0';
  return String(hex);
}

static String currentIsoTimestamp() {
#if defined(ESP8266)
  const time_t now = time(nullptr);
  struct tm timeinfo;
  if (now > 1700000000 && gmtime_r(&now, &timeinfo)) {
#else
  struct tm timeinfo;
  if (getLocalTime(&timeinfo, 50)) {
#endif
    char buf[32];
    strftime(buf, sizeof(buf), "%Y-%m-%dT%H:%M:%SZ", &timeinfo);
    return String(buf);
  }
  // Fallback uptime marker if NTP has not synced yet
  return String("1970-01-01T00:00:00Z");
}

static bool hasNtpTime() {
  time_t now = 0;
  time(&now);
  return now > 1700000000; // After Nov 2023
}

static void sendAck(const String& nodeId, uint32_t bootId, uint32_t seq, const char* status) {
  char body[96];
  int len = snprintf(
    body,
    sizeof(body),
    "ACK1|%s|%lu|%lu|%s",
    nodeId.c_str(),
    (unsigned long)bootId,
    (unsigned long)seq,
    status
  );
  if (len <= 0 || len >= (int)sizeof(body)) return;

  uint16_t crc = computeCrc16(body, (size_t)len);
  char frame[112];
  snprintf(frame, sizeof(frame), "$%s*%04X\n", body, crc);
  hc12Serial.print(frame);
  hc12Serial.flush();
}

static bool parsePs1Frame(const String& raw, ParsedFrame& out) {
  String line = raw;
  line.trim();
  if (!line.startsWith("$")) return false;
  int starIdx = line.lastIndexOf('*');
  if (starIdx <= 1 || line.length() - starIdx - 1 != 4) return false;

  String body = line.substring(1, starIdx);
  String crcHex = line.substring(starIdx + 1);
  uint16_t recvCrc = (uint16_t)strtoul(crcHex.c_str(), nullptr, 16);
  uint16_t calcCrc = computeCrc16(body.c_str(), body.length());
  if (recvCrc != calcCrc) {
    Serial.printf("CRC mismatch: expected %04X got %04X\n", calcCrc, recvCrc);
    return false;
  }

  // Split 9 pipe-delimited fields
  String fields[9];
  int fIdx = 0;
  int start = 0;
  for (int i = 0; i <= (int)body.length() && fIdx < 9; i++) {
    if (i == (int)body.length() || body[i] == '|') {
      fields[fIdx++] = body.substring(start, i);
      start = i + 1;
    }
  }
  if (fIdx != 9 || fields[0] != "PS1") return false;

  out.nodeId = fields[1];
  out.bootId = (uint32_t)strtoul(fields[2].c_str(), nullptr, 10);
  out.seq = (uint32_t)strtoul(fields[3].c_str(), nullptr, 10);
  out.sensorType = fields[4];
  out.eventState = fields[5];
  out.readingVal = fields[6];
  out.readingUnit = fields[7];
  out.uptimeMs = (uint32_t)strtoul(fields[8].c_str(), nullptr, 10);
  out.rawLine = line;
  return out.nodeId.length() > 0;
}

static bool parseJsonSensorPacket(const String& raw, ParsedFrame& out) {
  JsonDocument doc;
  DeserializationError err = deserializeJson(doc, raw);
  if (err) return false;

  const char* nodeId = doc["node_id"] | "PS-UNO-01";
  out.nodeId = String(nodeId);
  out.bootId = 1;
  out.seq = doc["sequence"] | 0UL;
  const char* eventType = doc["event_type"] | "sensor_observation";
  out.eventState = String(eventType);
  out.uptimeMs = (doc["uptime_s"] | 0UL) * 1000UL;

  bool sw420 = doc["sensor"]["sw420_trigger"] | false;
  bool motion = doc["sensor"]["motion_anomaly"] | false;
  if (sw420 && motion) {
    out.sensorType = "IMU_VIBRATION";
  } else if (sw420) {
    out.sensorType = "SW420";
  } else if (motion) {
    out.sensorType = "MPU6050";
  } else {
    out.sensorType = "HEARTBEAT";
  }

  int az = doc["sensor"]["mpu6050_mg"]["z"] | 1000;
  out.readingVal = String(az);
  out.readingUnit = "mg";
  out.rawLine = raw;
  return out.nodeId.length() > 0;
}

static bool isDuplicatePacket(const ParsedFrame& f) {
  for (size_t i = 0; i < dedupCount; i++) {
    if (dedupTable[i].nodeId == f.nodeId) {
      if (dedupTable[i].bootId == f.bootId && f.seq <= dedupTable[i].seq) {
        return true;
      }
      dedupTable[i].bootId = f.bootId;
      dedupTable[i].seq = f.seq;
      return false;
    }
  }
  if (dedupCount < MAX_DEDUP_NODES) {
    dedupTable[dedupCount++] = { f.nodeId, f.bootId, f.seq };
  }
  return false;
}

static size_t countQueuedLines() {
  if (!LittleFS.exists(QUEUE_FILE_PATH)) return 0;
  File f = LittleFS.open(QUEUE_FILE_PATH, "r");
  if (!f) return 0;
  size_t count = 0;
  while (f.available()) {
    if (f.readStringUntil('\n').length() > 0) count++;
  }
  f.close();
  return count;
}

static bool appendEventToQueue(const ParsedFrame& p, const String& receivedAtIso) {
  if (countQueuedLines() >= MAX_QUEUED_EVENTS) {
    Serial.println("WARN: LittleFS offline queue full; oldest events must sync first.");
    return false;
  }

  String eventUid = p.nodeId + ":" + String(p.bootId) + ":" + String(p.seq);
  String jsonLine = "{";
  jsonLine += "\"event_uid\":\"" + eventUid + "\",";
  jsonLine += "\"node_code\":\"" + p.nodeId + "\",";
  jsonLine += "\"boot_id\":" + String(p.bootId) + ",";
  jsonLine += "\"sequence_number\":" + String(p.seq) + ",";
  jsonLine += "\"sensor_type\":\"" + p.sensorType + "\",";
  jsonLine += "\"event_type\":\"" + p.eventState + "\",";
  jsonLine += "\"reading_value\":" + p.readingVal + ",";
  jsonLine += "\"reading_unit\":\"" + p.readingUnit + "\",";
  jsonLine += "\"uptime_ms\":" + String(p.uptimeMs) + ",";
  jsonLine += "\"observed_at\":\"" + receivedAtIso + "\",";
  jsonLine += "\"received_at\":\"" + receivedAtIso + "\",";
  jsonLine += "\"integrity_status\":\"VALID\",";
  if (p.rawLine.startsWith("{")) {
    jsonLine += "\"raw_payload\":" + p.rawLine;
  } else {
    jsonLine += "\"raw_payload\":{\"frame\":\"" + p.rawLine + "\",\"protocol\":\"PS1\"}";
  }
  jsonLine += "}";

  File f = LittleFS.open(QUEUE_FILE_PATH, "a");
  if (!f) return false;
  f.println(jsonLine);
  f.close();
  return true;
}

static void syncQueuedEvents() {
  if (WiFi.status() != WL_CONNECTED) return;
  if (!hasNtpTime()) return;
  if (!LittleFS.exists(QUEUE_FILE_PATH)) return;

  File f = LittleFS.open(QUEUE_FILE_PATH, "r");
  if (!f) return;

  String remaining[MAX_QUEUED_EVENTS];
  size_t totalLines = 0;
  while (f.available() && totalLines < MAX_QUEUED_EVENTS) {
    String line = f.readStringUntil('\n');
    line.trim();
    if (line.length() > 0) {
      remaining[totalLines++] = line;
    }
  }
  f.close();
  if (totalLines == 0) return;

  size_t firstUnsynced = 0;
#if defined(ESP8266)
  static BearSSL::X509List trustAnchor(SUPABASE_TLS_ROOT);
  BearSSL::WiFiClientSecure client;
  client.setTrustAnchors(&trustAnchor);
#else
  WiFiClientSecure client;
  client.setInsecure(); // Standard root CA bundle optional; TLS still encrypts transport
#endif

  for (size_t i = 0; i < totalLines; i++) {
    String eventJson = remaining[i];
    // Extract received_at or stamp fresh timestamp if stored before NTP lock
    String ts = currentIsoTimestamp();
    if (eventJson.indexOf("1970-01-01T00:00:00Z") >= 0) {
      eventJson.replace("1970-01-01T00:00:00Z", ts);
    } else {
      int idx = eventJson.indexOf("\"received_at\":\"");
      if (idx >= 0) {
        int valStart = idx + 15;
        int valEnd = eventJson.indexOf('"', valStart);
        if (valEnd > valStart) ts = eventJson.substring(valStart, valEnd);
      }
    }

    String body = "{\"gateway_code\":\"";
    body += GATEWAY_CODE;
    body += "\",\"pending_sync_count\":";
    body += String(totalLines - i - 1);
    body += ",\"event\":";
    body += eventJson;
    body += "}";

    String signature = hmacSha256Hex(String(GATEWAY_INGEST_SECRET), ts + "." + body);

    HTTPClient http;
    if (!http.begin(client, GATEWAY_INGEST_URL)) {
      break;
    }
    http.addHeader("Content-Type", "application/json");
    http.addHeader("X-Gateway-Code", GATEWAY_CODE);
    http.addHeader("X-Gateway-Timestamp", ts);
    http.addHeader("X-Gateway-Signature", signature);

    int code = http.POST(body);
    String resp = http.getString();
    http.end();

    if (code == 200 || code == 201 || code == 409) {
      Serial.printf("Cloud sync OK (HTTP %d) item %u/%u\n", code, (unsigned)(i + 1), (unsigned)totalLines);
      firstUnsynced = i + 1;
    } else {
      Serial.printf("Cloud sync deferred (HTTP %d): %s\n", code, resp.c_str());
      break;
    }
  }

  if (firstUnsynced > 0) {
    File out = LittleFS.open(QUEUE_FILE_PATH, "w");
    if (out) {
      for (size_t i = firstUnsynced; i < totalLines; i++) {
        out.println(remaining[i]);
      }
      out.close();
    }
  }
}

static void loadWifiCredentials() {
#if defined(ESP8266)
  WiFi.persistent(true);
  String savedSsid = WiFi.SSID();
  String savedPass = WiFi.psk();
  WiFi.persistent(false);
#else
  wifiPrefs.begin("ps_wifi", true);
  String savedSsid = wifiPrefs.getString("ssid", "");
  String savedPass = wifiPrefs.getString("pass", "");
  wifiPrefs.end();
#endif

  if (savedSsid.length() > 0) {
    activeWifiSsid = savedSsid;
    activeWifiPass = savedPass;
  } else if (String(WIFI_SSID) != "YOUR_WIFI_SSID") {
    activeWifiSsid = String(WIFI_SSID);
    activeWifiPass = String(WIFI_PASSWORD);
  }
}

static void handleUsbSerialCommands() {
  while (Serial.available() > 0) {
    char c = (char)Serial.read();
    if (c == '\r') continue;
    if (c == '\n') {
      usbCmdBuffer.trim();
      if (usbCmdBuffer.startsWith("SETWIFI|")) {
        int sep = usbCmdBuffer.indexOf('|', 8);
        if (sep > 8) {
          String ssid = usbCmdBuffer.substring(8, sep);
          String pass = usbCmdBuffer.substring(sep + 1);
#if defined(ESP8266)
          WiFi.persistent(true);
          WiFi.begin(ssid.c_str(), pass.c_str());
          WiFi.persistent(false);
#else
          wifiPrefs.begin("ps_wifi", false);
          wifiPrefs.putString("ssid", ssid);
          wifiPrefs.putString("pass", pass);
          wifiPrefs.end();
#endif
          activeWifiSsid = ssid;
          activeWifiPass = pass;
          lastWifiAttemptMs = 0;
#if !defined(ESP8266)
          WiFi.disconnect(true);
#endif
          Serial.println("Saved Wi-Fi credentials. Reconnecting...");
        }
      }
      usbCmdBuffer = "";
    } else if (usbCmdBuffer.length() < 128) {
      usbCmdBuffer += c;
    }
  }
}

static bool wifiWasConnected = false;

static void ensureWifiAndTime() {
  if (WiFi.status() == WL_CONNECTED) {
    if (!wifiWasConnected) {
      wifiWasConnected = true;
      Serial.print("Wi-Fi CONNECTED! IP: ");
      Serial.println(WiFi.localIP());
    }
    return;
  }
  wifiWasConnected = false;
  uint32_t now = millis();
  if (now - lastWifiAttemptMs < WIFI_RETRY_INTERVAL_MS && lastWifiAttemptMs != 0) return;
  lastWifiAttemptMs = now;

  if (activeWifiSsid.length() == 0) return;

  Serial.printf("Connecting to Wi-Fi %s...\n", activeWifiSsid.c_str());
  WiFi.mode(WIFI_STA);
  WiFi.begin(activeWifiSsid.c_str(), activeWifiPass.c_str());
}

static void gatewayBuzzer(uint8_t count, uint16_t onMs = 80, uint16_t offMs = 50) {
#if defined(ENABLE_BUZZER) && ENABLE_BUZZER
  for (uint8_t i = 0; i < count; i++) {
    digitalWrite(GATEWAY_BUZZER_PIN, HIGH);
    delay(onMs);
    digitalWrite(GATEWAY_BUZZER_PIN, LOW);
    if (i + 1 < count) delay(offMs);
  }
#endif
}

void setup() {
  Serial.begin(115200);
  delay(500);
#if defined(ENABLE_BUZZER) && ENABLE_BUZZER
  pinMode(GATEWAY_BUZZER_PIN, OUTPUT);
  digitalWrite(GATEWAY_BUZZER_PIN, LOW);
  gatewayBuzzer(1, 100, 0); // Startup confirmation chime
#endif
#if defined(ESP8266)
  Serial.println("\n=== PahaadSaathi ESP8266 + HC-12 Gateway ===");
  LittleFSConfig fsConfig;
  fsConfig.setAutoFormat(true);
  LittleFS.setConfig(fsConfig);
#else
  Serial.println("\n=== PahaadSaathi ESP32 + HC-12 Gateway ===");
#endif
  Serial.println("Tip: send SETWIFI|<ssid>|<password> over Serial to update Wi-Fi anytime.");

#if defined(ESP8266)
  const bool mounted = LittleFS.begin();
#else
  const bool mounted = LittleFS.begin(true);
#endif
  if (!mounted) {
    Serial.println("FATAL: LittleFS mount failed!");
  } else {
    Serial.printf("LittleFS mounted. Queued offline events: %u\n", (unsigned)countQueuedLines());
  }

  loadWifiCredentials();
#if defined(ESP8266)
  hc12Serial.begin(HC12_BAUD);
#else
  hc12Serial.begin(HC12_BAUD, SERIAL_8N1, HC12_RX_PIN, HC12_TX_PIN);
#endif
  Serial.printf("HC-12 UART ready on RX=%d TX=%d at %lu bps\n", HC12_RX_PIN, HC12_TX_PIN, (unsigned long)HC12_BAUD);

  configTime(0, 0, "pool.ntp.org", "time.nist.gov");
  ensureWifiAndTime();
}

void loop() {
  handleUsbSerialCommands();
  ensureWifiAndTime();

  while (hc12Serial.available() > 0) {
    char c = (char)hc12Serial.read();
    if (c == '\r') continue;
    if (c == '\n') {
      if (rxBuffer.length() > 0) {
        ParsedFrame frame;
        bool valid = false;
        if (rxBuffer.startsWith("{")) {
          valid = parseJsonSensorPacket(rxBuffer, frame);
        } else {
          valid = parsePs1Frame(rxBuffer, frame);
        }

        if (valid) {
          if (isDuplicatePacket(frame)) {
            Serial.printf("DUP packet %s seq=%lu -> ACK DUP\n", frame.nodeId.c_str(), (unsigned long)frame.seq);
            sendAck(frame.nodeId, frame.bootId, frame.seq, "DUP");
          } else {
            String ts = currentIsoTimestamp();
            if (appendEventToQueue(frame, ts)) {
              if (frame.eventState == "combined_sensor_event" || frame.sensorType == "IMU_VIBRATION") {
                gatewayBuzzer(3, 100, 50); // Urgent hazard alert
              } else {
                gatewayBuzzer(1, 80, 0);   // Normal event reception beep
              }
              Serial.printf(
                "RX %s (%s) seq=%lu state=%s val=%s -> ACK OK\n",
                frame.nodeId.c_str(),
                frame.sensorType.c_str(),
                (unsigned long)frame.seq,
                frame.eventState.c_str(),
                frame.readingVal.c_str()
              );
              sendAck(frame.nodeId, frame.bootId, frame.seq, "OK");
            }
          }
        } else {
          Serial.printf("Ignored malformed/CRC frame: %s\n", rxBuffer.c_str());
        }
        rxBuffer = "";
      }
    } else if (rxBuffer.length() < 512) {
      rxBuffer += c;
    } else {
      rxBuffer = "";
    }
  }

  uint32_t now = millis();
  if (now - lastSyncAttemptMs >= SYNC_INTERVAL_MS) {
    lastSyncAttemptMs = now;
    syncQueuedEvents();
  }

  delay(5);
}

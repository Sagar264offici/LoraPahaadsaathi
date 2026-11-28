/*
  PAHAADSAATHI — Arduino UNO R3 + HC-12 433 MHz + SW-420 + MPU6050 Transmitter
  Canonical Protocol: PS1 ($PS1|node|boot|seq|sensor|state|val|unit|uptime*CRC16)

  Physical Wiring:
  - HC-12:   VCC->5V, GND->GND, TXD->D10, RXD->D11
  - SW-420:  VCC->5V, GND->GND, DO->D2 (vibration switch, NOT a confirmed disaster)
  - MPU6050: VCC->5V, GND->GND, SCL->A5, SDA->A4, AD0->GND (0x68)
*/

#include <Arduino.h>
#include <EEPROM.h>
#include <SoftwareSerial.h>
#include <Wire.h>
#include <math.h>
#include "PahaadSaathi_Config.h"

SoftwareSerial hc12(HC12_RX_PIN, HC12_TX_PIN);

static uint32_t bootId = 1;
static uint32_t seqNum = 0;
static uint32_t lastHeartbeatMs = 0;
static uint32_t lastVibrationSentMs = 0;
static uint32_t lastMpuSampleMs = 0;
#if defined(PAHAADSAATHI_USB_DEMO)
static uint32_t lastMotionReportMs = 0;
static float peakAcceleration = 0.0f;
static float peakRotation = 0.0f;
#else
static uint32_t lastMpuAlertMs = 0;
static uint32_t lastGyroAlertMs = 0;
#endif
static volatile uint16_t vibrationIsrCount = 0;
static bool mpuReady = false;

#if defined(ENABLE_BUZZER) && ENABLE_BUZZER
static const uint16_t BUZZER_DURATION_MS = 2000;
static uint32_t buzzerStartedMs = 0;
static bool buzzerSounding = false;

static void updateBuzzer() {
  if (buzzerSounding && millis() - buzzerStartedMs >= BUZZER_DURATION_MS) {
    buzzerSounding = false;
    if (!BUZZER_IS_PASSIVE) digitalWrite(BUZZER_PIN, LOW);
  }
}

static void buzzerAlert() {
  updateBuzzer();
  if (buzzerSounding) return;
  buzzerStartedMs = millis();
  buzzerSounding = true;
  if (BUZZER_IS_PASSIVE) {
    tone(BUZZER_PIN, 2000, BUZZER_DURATION_MS);
  } else {
    digitalWrite(BUZZER_PIN, HIGH);
  }
}
#else
static inline void updateBuzzer() {}
static inline void buzzerAlert() {}
#endif

void onSw420Edge() {
  if (digitalRead(SW420_PIN) == SW420_ACTIVE_STATE) {
    vibrationIsrCount++;
  }
}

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

static uint32_t loadAndIncrementBootId() {
  uint16_t magic = 0;
  EEPROM.get(EEPROM_MAGIC_ADDR, magic);
  uint32_t storedBoot = 0;
  if (magic == EEPROM_MAGIC) {
    EEPROM.get(EEPROM_BOOT_ADDR, storedBoot);
  } else {
    EEPROM.put(EEPROM_MAGIC_ADDR, EEPROM_MAGIC);
  }
  storedBoot += 1;
  EEPROM.put(EEPROM_BOOT_ADDR, storedBoot);
  return storedBoot;
}

static bool initMpu6050() {
#if ENABLE_MPU6050
  Wire.begin();
  // Keep the radio heartbeat running if a sensor holds the I2C bus low.
#if defined(ARDUINO_ARCH_AVR)
  Wire.setWireTimeout(25000, true);
#endif
  Wire.beginTransmission(MPU6050_ADDR);
  Wire.write(0x6B); // PWR_MGMT_1
  Wire.write(0x00); // Wake up MPU6050
  if (Wire.endTransmission(true) != 0) {
    return false;
  }
  delay(20);
  // Verify WHO_AM_I register (0x75 -> 0x68)
  Wire.beginTransmission(MPU6050_ADDR);
  Wire.write(0x75);
  if (Wire.endTransmission(false) != 0) return false;
  if (Wire.requestFrom((int)MPU6050_ADDR, 1, (int)true) != 1) return false;
  uint8_t who = Wire.read();
  return (who == 0x68 || who == 0x70 || who == 0x72);
#else
  return false;
#endif
}

static int16_t readMpuAxis() {
  const uint16_t highByte = Wire.read();
  const uint8_t lowByte = Wire.read();
  return (int16_t)((highByte << 8) | lowByte);
}

static bool readMpuMotion(float& outDeltaMps2, float& outAngularSpeedDps) {
#if ENABLE_MPU6050
  if (!mpuReady) return false;
  Wire.beginTransmission(MPU6050_ADDR);
  Wire.write(0x3B); // ACCEL_XOUT_H
  if (Wire.endTransmission(false) != 0) return false;
  // Read accelerometer, temperature, and gyroscope registers in one I2C transaction.
  if (Wire.requestFrom((int)MPU6050_ADDR, 14, (int)true) != 14) return false;

  int16_t axRaw = readMpuAxis();
  int16_t ayRaw = readMpuAxis();
  int16_t azRaw = readMpuAxis();
  Wire.read(); // TEMP_OUT_H
  Wire.read(); // TEMP_OUT_L
  int16_t gxRaw = readMpuAxis();
  int16_t gyRaw = readMpuAxis();
  int16_t gzRaw = readMpuAxis();

  const float scale = 9.80665f / 16384.0f; // +-2g full scale
  float ax = axRaw * scale;
  float ay = ayRaw * scale;
  float az = azRaw * scale;
  float mag = sqrtf(ax * ax + ay * ay + az * az);
  outDeltaMps2 = fabsf(mag - 9.80665f);

  const float gyroScale = 1.0f / 131.0f; // degrees/second at the default +-250 dps range
  float gx = gxRaw * gyroScale;
  float gy = gyRaw * gyroScale;
  float gz = gzRaw * gyroScale;
  outAngularSpeedDps = sqrtf(gx * gx + gy * gy + gz * gz);
  return true;
#else
  (void)outDeltaMps2;
  (void)outAngularSpeedDps;
  return false;
#endif
}

static bool verifyAckLine(const char* line, uint32_t expectedSeq) {
  if (line[0] != '$') return false;
  const char* star = strchr(line, '*');
  if (!star || strlen(star + 1) < 4) return false;

  const size_t bodyLen = (size_t)(star - (line + 1));
  const uint16_t calcCrc = computeCrc16(line + 1, bodyLen);
  const uint16_t recvCrc = (uint16_t)strtoul(star + 1, nullptr, 16);
  if (calcCrc != recvCrc) return false;

  char expectedPrefix[64];
  snprintf(
    expectedPrefix,
    sizeof(expectedPrefix),
    "ACK1|%s|%lu|%lu|",
    PS_NODE_ID,
    (unsigned long)bootId,
    (unsigned long)expectedSeq
  );
  if (strncmp(line + 1, expectedPrefix, strlen(expectedPrefix)) != 0) {
    return false;
  }

  const char* status = line + 1 + strlen(expectedPrefix);
  return strncmp(status, "OK", 2) == 0 || strncmp(status, "DUP", 3) == 0;
}

static bool waitForAck(uint32_t expectedSeq, uint32_t timeoutMs) {
  char buf[96];
  size_t idx = 0;
  const uint32_t start = millis();
  while (millis() - start < timeoutMs) {
    updateBuzzer();
    while (hc12.available() > 0) {
      char c = (char)hc12.read();
      if (c == '\r') continue;
      if (c == '\n') {
        buf[idx] = '\0';
        if (idx > 0 && verifyAckLine(buf, expectedSeq)) {
          return true;
        }
        idx = 0;
      } else if (idx < sizeof(buf) - 1) {
        buf[idx++] = c;
      }
    }
    delay(5);
  }
  return false;
}

static bool transmitFrameWithAck(
  const char* sensorType,
  const char* eventState,
  const char* readingVal,
  const char* readingUnit
) {
  const uint32_t currentSeq = seqNum++;
  const uint32_t uptimeMs = millis();

  char body[112];
  const int bodyLen = snprintf(
    body,
    sizeof(body),
    "%s|%s|%lu|%lu|%s|%s|%s|%s|%lu",
    PS_PROTOCOL_VERSION,
    PS_NODE_ID,
    (unsigned long)bootId,
    (unsigned long)currentSeq,
    sensorType,
    eventState,
    readingVal,
    readingUnit,
    (unsigned long)uptimeMs
  );

  if (bodyLen <= 0 || bodyLen >= (int)sizeof(body)) {
    return false;
  }

  const uint16_t crc = computeCrc16(body, (size_t)bodyLen);
  char frame[128];
  snprintf(frame, sizeof(frame), "$%s*%04X\n", body, crc);

#if defined(PAHAADSAATHI_USB_DEMO)
  Serial.print(frame);
  return true;
#else
  for (uint8_t attempt = 0; attempt <= MAX_TX_RETRIES; attempt++) {
    while (hc12.available() > 0) hc12.read();

    hc12.print(frame);
    Serial.print(F("TX [attempt "));
    Serial.print(attempt + 1);
    Serial.print(F("]: "));
    Serial.print(frame);

    if (waitForAck(currentSeq, ACK_TIMEOUT_MS)) {
      Serial.print(F("ACK OK seq="));
      Serial.println(currentSeq);
      return true;
    }

    if (attempt < MAX_TX_RETRIES) {
      const uint32_t retryStartedMs = millis();
      const uint32_t retryDelayMs = 600 + random(0, 300);
      while (millis() - retryStartedMs < retryDelayMs) {
        updateBuzzer();
        delay(1);
      }
    }
  }

  Serial.print(F("WARN: No ACK received for seq="));
  Serial.println(currentSeq);
  return false;
#endif
}

void setup() {
  Serial.begin(9600);
#if defined(PAHAADSAATHI_USB_DEMO)
  Serial.println(F("PahaadSaathi USB demo mode"));
#else
  Serial.println(F("PahaadSaathi wireless mode"));
  if (HC12_SET_PIN >= 0) {
    pinMode((uint8_t)HC12_SET_PIN, OUTPUT);
    digitalWrite((uint8_t)HC12_SET_PIN, HIGH);
  }
  hc12.begin(HC12_BAUD);
#endif

  pinMode(SW420_PIN, INPUT);
  attachInterrupt(digitalPinToInterrupt(SW420_PIN), onSw420Edge, CHANGE);
  pinMode(LED_BUILTIN, OUTPUT);
  digitalWrite(LED_BUILTIN, LOW);

#if defined(ENABLE_BUZZER) && ENABLE_BUZZER
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);
  // Silent at startup: buzzer only sounds when a real hazard is detected
#endif

  mpuReady = initMpu6050();
  randomSeed(analogRead(A1));
  bootId = loadAndIncrementBootId();

  Serial.println(F("PahaadSaathi Arduino UNO + HC-12 Node Ready"));
  Serial.print(F("Node="));
  Serial.print(PS_NODE_ID);
  Serial.print(F(" Boot="));
  Serial.print(bootId);
  Serial.print(F(" MPU6050="));
  Serial.println(mpuReady ? F("OK") : F("NOT_DETECTED"));

  transmitFrameWithAck("HEARTBEAT", "NODE_BOOT", "1", "boot");
  lastHeartbeatMs = millis();
}

void loop() {
  updateBuzzer();
  const uint32_t now = millis();

  // Test beep command via Serial Monitor: send 'b' or 't'
  while (Serial.available() > 0) {
    char cmd = (char)Serial.read();
    if (cmd == 'b' || cmd == 'B' || cmd == 't' || cmd == 'T') {
      Serial.println(F(">> BUZZER TEST: BEEPING! <<"));
      buzzerAlert();
    }
  }

  // Check SW-420 vibration trigger pulses
  noInterrupts();
  uint16_t pulses = vibrationIsrCount;
  if (digitalRead(SW420_PIN) == SW420_ACTIVE_STATE && pulses == 0) {
    pulses = 1;
  }
  interrupts();

  if (pulses > 0 && (now - lastVibrationSentMs >= VIBRATION_COOLDOWN_MS)) {
    noInterrupts();
    uint16_t sendPulses = vibrationIsrCount > 0 ? vibrationIsrCount : 1;
    vibrationIsrCount = 0;
    interrupts();

    digitalWrite(LED_BUILTIN, HIGH);
    buzzerAlert();
    char valBuf[12];
    snprintf(valBuf, sizeof(valBuf), "%u", sendPulses);
    const char* state = (sendPulses >= 5) ? "VIBRATION_BURST" : "VIBRATION_TRIGGERED";
    transmitFrameWithAck("SW420", state, valBuf, "pulses");
    digitalWrite(LED_BUILTIN, LOW);
    lastVibrationSentMs = millis();
#if !defined(PAHAADSAATHI_USB_DEMO)
    lastHeartbeatMs = millis();
#endif
  }

  // Sample MPU6050 dynamic acceleration and gyroscope angular speed.
  if (mpuReady && (now - lastMpuSampleMs >= MPU_SAMPLE_INTERVAL_MS)) {
    lastMpuSampleMs = now;
    float deltaMps2 = 0.0f;
    float angularSpeedDps = 0.0f;
    if (readMpuMotion(deltaMps2, angularSpeedDps)) {
#if defined(PAHAADSAATHI_USB_DEMO)
      // Keep a short rotation or jolt visible across the app's five-second poll.
      static bool motionWasAboveThreshold = false;
      const bool motionAboveThreshold =
          deltaMps2 >= MPU_DELTA_ALERT_MPS2 || angularSpeedDps >= MPU_GYRO_ALERT_DPS;
      if (motionAboveThreshold && !motionWasAboveThreshold) buzzerAlert();
      motionWasAboveThreshold = motionAboveThreshold;
      peakAcceleration = max(peakAcceleration, deltaMps2);
      peakRotation = max(peakRotation, angularSpeedDps);
      if (now - lastMotionReportMs >= 5000UL) {
        char value[16];
        dtostrf(peakAcceleration, 1, 2, value);
        transmitFrameWithAck("MPU6050", peakAcceleration >= MPU_DELTA_ALERT_MPS2 ? "ACCEL_JOLT" : "ACCEL_PEAK", value, "mps2");
        dtostrf(peakRotation, 1, 2, value);
        transmitFrameWithAck("MPU6050_GYRO", peakRotation >= MPU_GYRO_ALERT_DPS ? "ANGULAR_ROTATION" : "ROTATION_PEAK", value, "dps");
        peakAcceleration = 0.0f;
        peakRotation = 0.0f;
        lastMotionReportMs = now;
      }
#else
      if (deltaMps2 >= MPU_DELTA_ALERT_MPS2 && now - lastMpuAlertMs >= MPU_COOLDOWN_MS) {
        buzzerAlert();
        char valBuf[16];
        dtostrf(deltaMps2, 1, 2, valBuf);
        transmitFrameWithAck("MPU6050", "ACCEL_JOLT", valBuf, "mps2");
        lastMpuAlertMs = millis();
        lastHeartbeatMs = millis();
      }

      if (angularSpeedDps >= MPU_GYRO_ALERT_DPS && now - lastGyroAlertMs >= MPU_GYRO_COOLDOWN_MS) {
        buzzerAlert();
        char valBuf[16];
        dtostrf(angularSpeedDps, 1, 2, valBuf);
        transmitFrameWithAck("MPU6050_GYRO", "ANGULAR_ROTATION", valBuf, "dps");
        lastGyroAlertMs = millis();
        lastHeartbeatMs = millis();
      }
#endif
    }
  }

  // Periodic health heartbeat
  if (millis() - lastHeartbeatMs >= HEARTBEAT_INTERVAL_MS) {
    transmitFrameWithAck("HEARTBEAT", "HEARTBEAT_OK", "1", "ok");
    lastHeartbeatMs = millis();
  }

  delay(15);
}

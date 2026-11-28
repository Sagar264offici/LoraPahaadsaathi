#pragma once
#include <Arduino.h>

// ============================================================
// PahaadSaathi Arduino UNO R3 + HC-12 + SW-420 + MPU6050 Config
// Exact Physical Wiring:
//   HC-12:  VCC->5V, GND->GND, TXD->D10 (RX), RXD->D11 (TX)
//   SW-420: VCC->5V, GND->GND, DO->D2
//   MPU6050: VCC->5V, GND->GND, SCL->A5, SDA->A4, AD0->GND (0x68)
// ============================================================

#define PS_PROTOCOL_VERSION "PS1"
#define PS_NODE_ID "PS-UNO-01"

// HC-12 UART pins on Arduino UNO R3 (SoftwareSerial)
static const uint8_t HC12_RX_PIN = 10; // Connect to HC-12 TXD
static const uint8_t HC12_TX_PIN = 11; // Connect to HC-12 RXD
static const int8_t HC12_SET_PIN = -1; // -1 if SET is not wired to a GPIO (defaults to data mode)
static const uint32_t HC12_BAUD = 9600;

// SW-420 Vibration Switch digital output -> UNO D2 (INT0)
static const uint8_t SW420_PIN = 2;
static const uint8_t SW420_ACTIVE_STATE = HIGH;

// Audible Alert Buzzer on Arduino UNO (Digital D8)
// Use D8 for the buzzer signal and share Arduino GND.
#define ENABLE_BUZZER 1
static const uint8_t BUZZER_PIN = 8;
static const bool BUZZER_IS_PASSIVE = false; // Set true for a passive piezo buzzer.

// MPU6050 I2C (A4=SDA, A5=SCL, AD0=GND -> 0x68)
#define ENABLE_MPU6050 1
static const uint8_t MPU6050_ADDR = 0x68;
// Dynamic acceleration delta above 1g (m/s^2) to flag an acceleration anomaly
static const float MPU_DELTA_ALERT_MPS2 = 2.5f;
// Resultant angular speed above this value reports a deliberate rotation event.
// Normal MPU6050 bias/noise remains well below this hand-motion threshold.
static const float MPU_GYRO_ALERT_DPS = 35.0f;

// Timing & retry parameters
static const uint32_t HEARTBEAT_INTERVAL_MS = 30000UL;
#if defined(PAHAADSAATHI_USB_DEMO)
  static const uint32_t MPU_SAMPLE_INTERVAL_MS = 40UL;
#else
  static const uint32_t MPU_SAMPLE_INTERVAL_MS = 250UL;
#endif
static const uint32_t MPU_COOLDOWN_MS = 5000UL;
static const uint32_t MPU_GYRO_COOLDOWN_MS = 2000UL;
static const uint32_t VIBRATION_COOLDOWN_MS = 3000UL;
static const uint32_t ACK_TIMEOUT_MS = 1500UL;
static const uint8_t MAX_TX_RETRIES = 3;

// EEPROM address for persistent boot counter
static const int EEPROM_MAGIC_ADDR = 0;
static const int EEPROM_BOOT_ADDR = 2;
static const uint16_t EEPROM_MAGIC = 0x5053; // 'PS'

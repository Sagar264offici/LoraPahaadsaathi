#pragma once
#include <Arduino.h>

// Copy this file to PahaadSaathi_Gw_Config.h and fill in device-local values.
// The real config is ignored by Git because it contains credentials.
static const char WIFI_SSID[] = "YOUR_WIFI_SSID";
static const char WIFI_PASSWORD[] = "YOUR_WIFI_PASSWORD";

static const char GATEWAY_CODE[] = "PS-GW-ESP32-01";
static const char GATEWAY_INGEST_URL[] =
  "https://YOUR_PROJECT_REF.supabase.co/functions/v1/ingest-sensor-event";
static const char GATEWAY_INGEST_SECRET[] = "YOUR_GATEWAY_HMAC_SECRET";

static const int HC12_RX_PIN = 16; // HC-12 TXD -> ESP32 RX2
static const int HC12_TX_PIN = 17; // HC-12 RXD -> ESP32 TX2
static const uint32_t HC12_BAUD = 9600;
static const uint32_t WIFI_RETRY_INTERVAL_MS = 10000UL;

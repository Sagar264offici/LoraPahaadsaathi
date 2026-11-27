# Hardware Integration Guide — PahaadSaathi

## 1. Active Physical Hardware Setup

- **1 × Arduino UNO R3** (Field sensor transmitter node `PS-UNO-01`)
- **1 × ESP32** (Wi-Fi + HC-12 receiver & cloud gateway `PS-GW-ESP32-01`)
- **2 × HC-12 433 MHz wireless modules** + **2 × Antennas** (point-to-point link; **no repeater node**)
- **1 × SW-420 Vibration Sensor Module**
- **1 × MPU6050 6-Axis IMU**

*(The legacy Python Linux gateway for Tinker Board RK3288 remains available in `gateway/` if you switch back later; both use the exact same `PS1` protocol and HMAC-SHA256 ingestion API.)*

---

## 2. Wiring Reference

### A. Arduino UNO R3 Transmitter (`PS-UNO-01`)

| Module | Module Pin | Arduino UNO R3 Pin | Notes |
|---|---|---|---|
| **HC-12 #1** | `VCC` | `5V` | Attach antenna before powering |
| **HC-12 #1** | `GND` | `GND` | Common ground |
| **HC-12 #1** | `TXD` | `D10` | `SoftwareSerial` RX (`9600` bps) |
| **HC-12 #1** | `RXD` | `D11` | `SoftwareSerial` TX (`9600` bps) |
| **SW-420** | `VCC` | `5V` | |
| **SW-420** | `GND` | `GND` | |
| **SW-420** | `DO` | `D2` | `INT0` hardware interrupt digital trigger |
| **MPU6050** | `VCC` | `5V` | |
| **MPU6050** | `GND` | `GND` | |
| **MPU6050** | `SCL` | `A5` | I2C clock |
| **MPU6050** | `SDA` | `A4` | I2C data |
| **MPU6050** | `AD0` | `GND` | Selects I2C address `0x68` |

### B. ESP32 Receiver & Cloud Gateway (`PS-GW-ESP32-01`)

| Module | Module Pin | ESP32 DevKit Pin | ESP32-C3 Pin | Notes |
|---|---|---|---|---|
| **HC-12 #2** | `VCC` | `3V3` (or `VIN/5V` with divider) | `3V3` | `3.3V` power keeps HC-12 UART at safe 3.3V logic for ESP32; attach antenna first |
| **HC-12 #2** | `GND` | `GND` | `GND` | Common ground |
| **HC-12 #2** | `TXD` | `GPIO16` (`RX2`) | `GPIO4` | HardwareSerial RX (`9600` bps) |
| **HC-12 #2** | `RXD` | `GPIO17` (`TX2`) | `GPIO5` | HardwareSerial TX (`9600` bps) |

---

## 3. Flashing & Connecting the ESP32 Gateway

1. Open [PahaadSaathi_Esp32_HC12_GW.ino](../hardware/esp32/PahaadSaathi_Esp32_HC12_GW/PahaadSaathi_Esp32_HC12_GW.ino) and [PahaadSaathi_Gw_Config.h](../hardware/esp32/PahaadSaathi_Esp32_HC12_GW/PahaadSaathi_Gw_Config.h) in Arduino IDE.
2. Edit `WIFI_SSID` and `WIFI_PASSWORD` in `PahaadSaathi_Gw_Config.h` (the Supabase URL, `PS-GW-ESP32-01`, and `GATEWAY_INGEST_SECRET` are already pre-filled to match your deployed Edge Function!).
3. Select your ESP32 board (`ESP32 Dev Module` or `ESP32C3 Dev Module`) and click **Upload**.
4. Open Serial Monitor at `115200` baud to verify:
   - `LittleFS mounted`
   - `HC-12 UART ready on RX=16 TX=17 at 9600 bps`
   - `RX PS-UNO-01 (SW420) seq=... -> ACK OK`
   - `Cloud sync OK (HTTP 201)`

---

## 4. Canonical Protocol & Semantics

See [hardware/protocol/PROTOCOL.md](../hardware/protocol/PROTOCOL.md) for the exact `$PS1|...*CRC16` and `$ACK1|...*CRC16` specification.

- **SW-420 Semantics**: Reports mechanical vibration triggers (`VIBRATION_TRIGGERED`, `VIBRATION_BURST`). It is **not** a calibrated earthquake or landslide detector.
- **MPU6050 Semantics**: Reports local acceleration delta (`ACCEL_JOLT` in `m/s²`), not a confirmed earthquake.
- **Offline Persistence**: Events received while Wi-Fi is down are stored in ESP32 LittleFS (`/ps_queue.jsonl`) and flushed with HMAC-SHA256 signatures upon Wi-Fi reconnection.
- **Missing Telemetry**: If heartbeats stop for `> 120s`, node status becomes `STALE`; `> 300s` becomes `OFFLINE`; never `SAFE`.

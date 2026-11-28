# PahaadSaathi Canonical HC-12 Hardware Protocol (`PS1`)

Shared by:
- **Arduino UNO R3 Transmitter** (`hardware/arduino/PahaadSaathi_Uno_HC12_TX/`)
- **ASUS Tinker Board RK3288 Python Gateway** (`gateway/pahaadsaathi_gateway/`)

---

## 1. Physical Layer & Radio Parameters

- Radio: **HC-12 433 MHz** UART transceiver (2 modules, 2 antennas; no intermediate repeater)
- UART Baud Rate: `9600 bps`, `8N1`, newline (`\n`) terminated ASCII frames
- Max Frame Size: `<= 128 bytes` (safe within SoftwareSerial 64–128 byte RX buffer and Arduino UNO 2 KB SRAM)
- Coordinates: **Not transmitted over radio** because the Arduino sensor tower has no GPS module. The gateway & Supabase `sensor_nodes` registry map `node_id` -> registered installation coordinates `(latitude, longitude)`.

---

## 2. Telemetry Frame Format (`Arduino -> Tinker Board`)

```
$PS1|<node_id>|<boot_id>|<seq>|<sensor_type>|<event_state>|<reading_val>|<reading_unit>|<uptime_ms>*<crc16_hex>\n
```

### Fields

| # | Field | Example | Description |
|---:|---|---|---|
| 0 | Header | `$PS1` | Protocol version `1` (`PS1`) |
| 1 | `node_id` | `PS-UNO-01` | Registered node identifier |
| 2 | `boot_id` | `1042` | Persistent monotonic boot counter (EEPROM) + entropy |
| 3 | `seq` | `17` | Monotonic per-boot sequence number (`0, 1, 2, ...`) |
| 4 | `sensor_type` | `SW420` | `SW420`, `MPU6050`, `MPU6050_GYRO`, `SOIL`, `BIMETAL`, `HEARTBEAT` |
| 5 | `event_state` | `VIBRATION_TRIGGERED` | `VIBRATION_TRIGGERED`, `VIBRATION_BURST`, `ACCEL_JOLT`, `ANGULAR_ROTATION`, `THRESHOLD_HIGH`, `HEARTBEAT_OK` |
| 6 | `reading_val` | `1` or `14.50` | Numeric reading (`1` for digital trigger, pulse count for burst, `0` for heartbeat) |
| 7 | `reading_unit` | `bool` / `pulses` / `ok` | Unit string |
| 8 | `uptime_ms` | `48210` | Arduino `millis()` at observation |
| * | `crc16_hex` | `A3F1` | Uppercase 4-hex-digit CRC-16/CCITT-FALSE over substring after `$` and before `*` |

> **CRC-16/CCITT-FALSE**: polynomial `0x1021`, initial `0xFFFF`, xorOut `0x0000`, computed over ASCII bytes between `$` and `*` (i.e. `PS1|PS-UNO-01|...|<uptime_ms>`).

---

## 3. Acknowledgement Frame Format (`Tinker Board -> Arduino`)

```
$ACK1|<node_id>|<boot_id>|<seq>|<ack_status>*<crc16_hex>\n
```

`ack_status`:
- `OK`: Valid frame persisted to Tinker Board SQLite durable storage.
- `DUP`: Duplicate `(node_id, boot_id, seq)` already persisted; Arduino may stop retrying.
- `ERR`: Malformed/CRC error (logged; not ACKed as `OK`).

---

## 4. Duplicate Detection, Retries & Freshness

1. **Deduplication Key**: `(node_id, boot_id, seq)` — enforced in Tinker Board SQLite (`UNIQUE(node_id, boot_id, seq)`) AND Supabase `sensor_events`.
2. **ACK & Retry**: Arduino waits up to `1500 ms` for matching `$ACK1|<node_id>|<boot_id>|<seq>|OK|DUP*<crc>`. If no ACK arrives, it retries up to `3` times with `600 ms + random(0..300) ms` backoff, keeping the original `seq` and `uptime_ms`.
3. **Packet Freshness & Node Health**:
   - Gateway stamps UTC `received_at` immediately upon serial read and estimates `observed_at` from `received_at` (or retry delta).
   - If a node misses `> 2 * heartbeat_interval` (`120 s` default), status transitions to `STALE`; `> 5 * heartbeat_interval` (`300 s`) transitions to `OFFLINE`.
   - Missing or stale telemetry is **never** reported as `SAFE`; it is represented as `UNKNOWN`, `STALE`, or `OFFLINE`.
4. **Physical Semantics**:
   - `SW-420` is a vibration switch, **not** a calibrated seismometer or landslide detector. Its events are recorded as `vibration_anomaly` / `VIBRATION_TRIGGERED` until corroborated or verified by an operator.
   - `MPU6050_GYRO` reports resultant angular speed in degrees per second (`dps`). `ANGULAR_ROTATION` requires operator verification.

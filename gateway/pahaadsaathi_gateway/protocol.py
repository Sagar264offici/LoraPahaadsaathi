"""Canonical PahaadSaathi HC-12 (PS1) protocol parser, CRC16, and ACK encoder."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
import re
from typing import Optional

PROTOCOL_VERSION = "PS1"
ACK_VERSION = "ACK1"
VALID_SENSOR_TYPES = {"SW420", "MPU6050", "MPU6050_GYRO", "SOIL", "BIMETAL", "HEARTBEAT"}
NODE_ID_RE = re.compile(r"^[A-Z0-9_-]{3,32}$")


def crc16_ccitt_false(data: bytes) -> int:
    """Compute CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF)."""
    crc = 0xFFFF
    for byte in data:
        crc ^= byte << 8
        for _ in range(8):
            if crc & 0x8000:
                crc = ((crc << 1) ^ 0x1021) & 0xFFFF
            else:
                crc = (crc << 1) & 0xFFFF
    return crc


@dataclass(frozen=True)
class ParsedSensorPacket:
    protocol_version: str
    node_id: str
    boot_id: int
    sequence_number: int
    sensor_type: str
    event_state: str
    reading_value: float
    reading_unit: str
    uptime_ms: int
    crc_hex: str
    raw_line: str
    received_at: str

    @property
    def event_uid(self) -> str:
        return f"{self.node_id}:{self.boot_id}:{self.sequence_number}"


class ProtocolError(ValueError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def encode_telemetry_frame(
    node_id: str,
    boot_id: int,
    seq: int,
    sensor_type: str,
    event_state: str,
    reading_value: float | int | str,
    reading_unit: str,
    uptime_ms: int,
) -> str:
    body = (
        f"{PROTOCOL_VERSION}|{node_id}|{boot_id}|{seq}|"
        f"{sensor_type}|{event_state}|{reading_value}|{reading_unit}|{uptime_ms}"
    )
    crc = crc16_ccitt_false(body.encode("ascii"))
    return f"${body}*{crc:04X}\n"


def encode_ack_frame(node_id: str, boot_id: int, seq: int, status: str) -> str:
    body = f"{ACK_VERSION}|{node_id}|{boot_id}|{seq}|{status}"
    crc = crc16_ccitt_false(body.encode("ascii"))
    return f"${body}*{crc:04X}\n"


def parse_telemetry_frame(
    raw_line: str, received_at: Optional[str] = None
) -> ParsedSensorPacket:
    """Parse and CRC-verify a PS1 HC-12 telemetry frame."""
    line = raw_line.strip()
    if not line.startswith("$") or "*" not in line:
        raise ProtocolError("MALFORMED", "Missing '$' header or '*' CRC delimiter")

    payload_part, crc_part = line[1:].rsplit("*", 1)
    if len(crc_part) != 4:
        raise ProtocolError("MALFORMED", "Invalid CRC length")

    try:
        received_crc = int(crc_part, 16)
    except ValueError as exc:
        raise ProtocolError("MALFORMED", "Non-hex CRC") from exc

    computed_crc = crc16_ccitt_false(payload_part.encode("ascii", errors="strict"))
    if received_crc != computed_crc:
        raise ProtocolError(
            "CRC_MISMATCH",
            f"CRC mismatch: expected {computed_crc:04X}, got {received_crc:04X}",
        )

    fields = payload_part.split("|")
    if len(fields) != 9:
        raise ProtocolError("MALFORMED", f"Expected 9 fields, got {len(fields)}")

    ver, node_id, boot_s, seq_s, sensor_type, event_state, val_s, unit, uptime_s = fields
    if ver != PROTOCOL_VERSION:
        raise ProtocolError("MALFORMED", f"Unsupported protocol version: {ver}")
    if not NODE_ID_RE.match(node_id):
        raise ProtocolError("MALFORMED", f"Invalid node_id: {node_id}")
    if sensor_type not in VALID_SENSOR_TYPES:
        raise ProtocolError("MALFORMED", f"Unknown sensor_type: {sensor_type}")

    try:
        boot_id = int(boot_s)
        seq = int(seq_s)
        reading_value = float(val_s)
        uptime_ms = int(uptime_s)
    except ValueError as exc:
        raise ProtocolError("MALFORMED", "Invalid numeric field") from exc

    if boot_id < 0 or seq < 0 or uptime_ms < 0:
        raise ProtocolError("MALFORMED", "Negative counter value not allowed")

    ts = received_at or datetime.now(timezone.utc).isoformat()
    return ParsedSensorPacket(
        protocol_version=ver,
        node_id=node_id,
        boot_id=boot_id,
        sequence_number=seq,
        sensor_type=sensor_type,
        event_state=event_state,
        reading_value=reading_value,
        reading_unit=unit,
        uptime_ms=uptime_ms,
        crc_hex=crc_part.upper(),
        raw_line=line,
        received_at=ts,
    )

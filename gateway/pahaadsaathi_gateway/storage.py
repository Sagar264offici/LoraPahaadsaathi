"""Durable SQLite persistence and deduplication for the Tinker Board gateway."""

from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from .protocol import ParsedSensorPacket


SCHEMA_SQL = """
PRAGMA journal_mode=WAL;
PRAGMA synchronous=FULL;

CREATE TABLE IF NOT EXISTS received_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_uid TEXT NOT NULL UNIQUE,
  node_id TEXT NOT NULL,
  boot_id INTEGER NOT NULL,
  sequence_number INTEGER NOT NULL,
  sensor_type TEXT NOT NULL,
  event_state TEXT NOT NULL,
  reading_value REAL NOT NULL,
  reading_unit TEXT NOT NULL,
  uptime_ms INTEGER NOT NULL,
  raw_frame TEXT NOT NULL,
  observed_at TEXT NOT NULL,
  received_at TEXT NOT NULL,
  integrity_status TEXT NOT NULL DEFAULT 'VALID',
  sync_status TEXT NOT NULL DEFAULT 'PENDING',
  retry_count INTEGER NOT NULL DEFAULT 0,
  next_retry_at TEXT,
  last_error TEXT,
  synced_at TEXT,
  UNIQUE(node_id, boot_id, sequence_number)
);

CREATE INDEX IF NOT EXISTS idx_received_events_sync
  ON received_events(sync_status, next_retry_at);

CREATE TABLE IF NOT EXISTS node_registry (
  node_id TEXT PRIMARY KEY,
  last_boot_id INTEGER,
  last_seq INTEGER,
  last_seen_at TEXT,
  operational_status TEXT NOT NULL DEFAULT 'UNKNOWN'
);
"""


class GatewayStore:
    def __init__(self, db_path: str | Path):
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._conn = sqlite3.connect(str(self.db_path), check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._conn.executescript(SCHEMA_SQL)

    def close(self) -> None:
        self._conn.close()

    def record_valid_packet(self, packet: ParsedSensorPacket) -> str:
        """Persist packet atomically. Returns 'OK' if inserted or 'DUP' if duplicate."""
        with self._conn:
            existing = self._conn.execute(
                "SELECT 1 FROM received_events WHERE node_id = ? AND boot_id = ? AND sequence_number = ?",
                (packet.node_id, packet.boot_id, packet.sequence_number),
            ).fetchone()
            if existing is not None:
                return "DUP"

            # Reject stale/out-of-order sequences within the same boot session
            node_row = self._conn.execute(
                "SELECT last_boot_id, last_seq FROM node_registry WHERE node_id = ?",
                (packet.node_id,),
            ).fetchone()
            if (
                node_row is not None
                and node_row["last_boot_id"] == packet.boot_id
                and packet.sequence_number <= node_row["last_seq"]
            ):
                return "DUP"

            self._conn.execute(
                """
                INSERT INTO received_events (
                  event_uid, node_id, boot_id, sequence_number, sensor_type,
                  event_state, reading_value, reading_unit, uptime_ms,
                  raw_frame, observed_at, received_at, integrity_status, sync_status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'VALID', 'PENDING')
                """,
                (
                    packet.event_uid,
                    packet.node_id,
                    packet.boot_id,
                    packet.sequence_number,
                    packet.sensor_type,
                    packet.event_state,
                    packet.reading_value,
                    packet.reading_unit,
                    packet.uptime_ms,
                    packet.raw_line,
                    packet.received_at,
                    packet.received_at,
                ),
            )

            next_status = (
                "ALERT"
                if packet.sensor_type == "SW420" and packet.event_state.startswith("VIBRATION")
                else "ONLINE"
            )
            self._conn.execute(
                """
                INSERT INTO node_registry (node_id, last_boot_id, last_seq, last_seen_at, operational_status)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(node_id) DO UPDATE SET
                  last_boot_id = excluded.last_boot_id,
                  last_seq = excluded.last_seq,
                  last_seen_at = excluded.last_seen_at,
                  operational_status = excluded.operational_status
                """,
                (
                    packet.node_id,
                    packet.boot_id,
                    packet.sequence_number,
                    packet.received_at,
                    next_status,
                ),
            )
            return "OK"

    def get_pending_events(self, limit: int = 25, now_iso: Optional[str] = None) -> List[Dict[str, Any]]:
        now = now_iso or datetime.now(timezone.utc).isoformat()
        rows = self._conn.execute(
            """
            SELECT * FROM received_events
            WHERE sync_status IN ('PENDING', 'RETRY')
              AND (next_retry_at IS NULL OR next_retry_at <= ?)
            ORDER BY id ASC
            LIMIT ?
            """,
            (now, limit),
        ).fetchall()
        return [dict(r) for r in rows]

    def mark_synced(self, event_uid: str) -> None:
        now = datetime.now(timezone.utc).isoformat()
        with self._conn:
            self._conn.execute(
                "UPDATE received_events SET sync_status = 'SYNCED', synced_at = ?, last_error = NULL WHERE event_uid = ?",
                (now, event_uid),
            )

    def mark_sync_failed(self, event_uid: str, error_msg: str, backoff_seconds: int) -> None:
        now_dt = datetime.now(timezone.utc)
        next_retry = datetime.fromtimestamp(
            now_dt.timestamp() + backoff_seconds, tz=timezone.utc
        ).isoformat()
        with self._conn:
            self._conn.execute(
                """
                UPDATE received_events
                SET sync_status = 'RETRY',
                    retry_count = retry_count + 1,
                    next_retry_at = ?,
                    last_error = ?
                WHERE event_uid = ?
                """,
                (next_retry, error_msg[:300], event_uid),
            )

    def pending_count(self) -> int:
        row = self._conn.execute(
            "SELECT COUNT(*) AS cnt FROM received_events WHERE sync_status != 'SYNCED'"
        ).fetchone()
        return int(row["cnt"]) if row else 0

    def evaluate_node_freshness(
        self, stale_after_sec: int = 120, offline_after_sec: int = 300, now_ts: Optional[float] = None
    ) -> List[Dict[str, Any]]:
        now = now_ts or datetime.now(timezone.utc).timestamp()
        updated: List[Dict[str, Any]] = []
        rows = self._conn.execute("SELECT * FROM node_registry").fetchall()
        with self._conn:
            for r in rows:
                last_seen = r["last_seen_at"]
                if not last_seen:
                    status = "UNKNOWN"
                else:
                    age = now - datetime.fromisoformat(last_seen).timestamp()
                    if age > offline_after_sec:
                        status = "OFFLINE"
                    elif age > stale_after_sec:
                        status = "STALE"
                    else:
                        status = r["operational_status"]
                if status != r["operational_status"]:
                    self._conn.execute(
                        "UPDATE node_registry SET operational_status = ? WHERE node_id = ?",
                        (status, r["node_id"]),
                    )
                updated.append({"node_id": r["node_id"], "operational_status": status, "last_seen_at": last_seen})
        return updated

"""Secured HTTPS sync client from Tinker Board gateway to Supabase Edge Function."""

from __future__ import annotations

import hashlib
import hmac
import json
import urllib.error
import urllib.request
from typing import Any, Dict, Tuple


def sign_gateway_payload(secret: str, timestamp: str, body_bytes: bytes) -> str:
    """Create HMAC-SHA256 signature over '<timestamp>.<body>'."""
    mac = hmac.new(secret.encode("utf-8"), digestmod=hashlib.sha256)
    mac.update(timestamp.encode("utf-8"))
    mac.update(b".")
    mac.update(body_bytes)
    return mac.hexdigest()


class CloudIngestClient:
    def __init__(
        self,
        ingest_url: str,
        gateway_code: str,
        gateway_secret: str,
        timeout_sec: int = 10,
    ):
        self.ingest_url = ingest_url
        self.gateway_code = gateway_code
        self.gateway_secret = gateway_secret
        self.timeout_sec = timeout_sec

    def push_event(self, event_row: Dict[str, Any], pending_count: int) -> Tuple[bool, str]:
        payload = {
            "gateway_code": self.gateway_code,
            "pending_sync_count": pending_count,
            "event": {
                "event_uid": event_row["event_uid"],
                "node_code": event_row["node_id"],
                "boot_id": event_row["boot_id"],
                "sequence_number": event_row["sequence_number"],
                "sensor_type": event_row["sensor_type"],
                "event_type": event_row["event_state"],
                "reading_value": event_row["reading_value"],
                "reading_unit": event_row["reading_unit"],
                "uptime_ms": event_row["uptime_ms"],
                "observed_at": event_row["observed_at"],
                "received_at": event_row["received_at"],
                "integrity_status": event_row["integrity_status"],
                "raw_payload": {
                    "frame": event_row["raw_frame"],
                    "protocol": "PS1",
                },
            },
        }
        body_bytes = json.dumps(payload, separators=(",", ":")).encode("utf-8")
        timestamp = str(event_row["received_at"])
        signature = sign_gateway_payload(self.gateway_secret, timestamp, body_bytes)

        req = urllib.request.Request(
            self.ingest_url,
            data=body_bytes,
            method="POST",
            headers={
                "Content-Type": "application/json",
                "X-Gateway-Code": self.gateway_code,
                "X-Gateway-Timestamp": timestamp,
                "X-Gateway-Signature": signature,
            },
        )

        try:
            with urllib.request.urlopen(req, timeout=self.timeout_sec) as resp:
                if 200 <= resp.status < 300:
                    return True, "synced"
                return False, f"HTTP {resp.status}"
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", errors="ignore")
            if exc.code == 409:
                # Duplicate already safely stored on cloud
                return True, "duplicate_acknowledged"
            return False, f"HTTP {exc.code}: {body[:200]}"
        except Exception as exc:
            return False, str(exc)

"""ASUS Tinker Board RK3288 HC-12 Gateway Linux Service."""

from __future__ import annotations

import argparse
import logging
import os
import time
from typing import Optional

from .protocol import ProtocolError, encode_ack_frame, encode_telemetry_frame, parse_telemetry_frame
from .storage import GatewayStore
from .sync_client import CloudIngestClient

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("pahaadsaathi.gateway")


class GatewayService:
    def __init__(
        self,
        store: GatewayStore,
        cloud_client: Optional[CloudIngestClient] = None,
    ):
        self.store = store
        self.cloud_client = cloud_client

    def handle_serial_line(self, raw_line: str) -> Optional[str]:
        """Validate HC-12 frame, persist locally, and return ACK frame string if valid."""
        try:
            packet = parse_telemetry_frame(raw_line)
        except ProtocolError as err:
            logger.warning("Rejected frame (%s): %s | raw=%r", err.code, err, raw_line.strip())
            return None

        status = self.store.record_valid_packet(packet)
        ack = encode_ack_frame(packet.node_id, packet.boot_id, packet.sequence_number, status)
        logger.info(
            "RX %s (%s) seq=%d state=%s val=%s -> ACK %s",
            packet.node_id,
            packet.sensor_type,
            packet.sequence_number,
            packet.event_state,
            packet.reading_value,
            status,
        )
        return ack

    def sync_pending(self, limit: int = 20) -> int:
        """Flush queued SQLite events to Supabase Edge Function."""
        if not self.cloud_client:
            return 0
        pending = self.store.get_pending_events(limit=limit)
        synced = 0
        total_pending = self.store.pending_count()
        for row in pending:
            ok, msg = self.cloud_client.push_event(row, max(0, total_pending - synced - 1))
            if ok:
                self.store.mark_synced(row["event_uid"])
                synced += 1
            else:
                backoff = min(300, 5 * (2 ** min(row["retry_count"], 6)))
                self.store.mark_sync_failed(row["event_uid"], msg, backoff)
                logger.warning("Cloud sync deferred for %s: %s (retry in %ds)", row["event_uid"], msg, backoff)
                break
        return synced


def run_uart_loop(service: GatewayService, port: str, baud: int) -> None:
    import serial  # type: ignore

    logger.info("Opening HC-12 UART on %s at %d bps", port, baud)
    with serial.Serial(port, baudrate=baud, timeout=0.5) as ser:
        last_sync = 0.0
        last_watchdog = 0.0
        while True:
            raw = ser.readline()
            if raw:
                line = raw.decode("ascii", errors="ignore")
                ack = service.handle_serial_line(line)
                if ack:
                    ser.write(ack.encode("ascii"))
                    ser.flush()

            now = time.monotonic()
            if now - last_sync >= 3.0:
                service.sync_pending()
                last_sync = now
            if now - last_watchdog >= 15.0:
                service.store.evaluate_node_freshness()
                last_watchdog = now


def main() -> None:
    parser = argparse.ArgumentParser(description="PahaadSaathi Tinker Board HC-12 Gateway")
    parser.add_argument("--port", default=os.getenv("GATEWAY_SERIAL_PORT", "/dev/ttyUSB0"))
    parser.add_argument("--baud", type=int, default=int(os.getenv("GATEWAY_SERIAL_BAUD", "9600")))
    parser.add_argument("--db", default=os.getenv("GATEWAY_DB_PATH", "./gateway.db"))
    parser.add_argument("--simulate-once", action="store_true", help="Inject one simulated SW-420 frame and exit")
    args = parser.parse_args()

    store = GatewayStore(args.db)
    ingest_url = os.getenv("GATEWAY_INGEST_URL", "")
    gateway_code = os.getenv("GATEWAY_CODE", "PS-GW-TK-01")
    gateway_secret = os.getenv("GATEWAY_INGEST_SECRET", "")

    cloud = (
        CloudIngestClient(ingest_url, gateway_code, gateway_secret)
        if ingest_url and gateway_secret
        else None
    )
    service = GatewayService(store, cloud)

    try:
        if args.simulate_once:
            frame = encode_telemetry_frame(
                "PS-UNO-01", 1, int(time.time()) % 100000, "SW420", "VIBRATION_TRIGGERED", 3, "pulses", 12500
            )
            ack = service.handle_serial_line(frame)
            print("Simulated ACK:", ack)
            print("Synced count:", service.sync_pending())
        else:
            run_uart_loop(service, args.port, args.baud)
    finally:
        store.close()


if __name__ == "__main__":
    main()

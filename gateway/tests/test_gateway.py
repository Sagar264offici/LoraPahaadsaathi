import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock

from pahaadsaathi_gateway.protocol import (
    ProtocolError,
    encode_ack_frame,
    encode_telemetry_frame,
    parse_telemetry_frame,
)
from pahaadsaathi_gateway.service import GatewayService
from pahaadsaathi_gateway.storage import GatewayStore


class GatewayProtocolAndStorageTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp.name) / "gateway.db"
        self.store = GatewayStore(self.db_path)

    def tearDown(self) -> None:
        self.store.close()
        self.tmp.cleanup()

    def test_valid_frame_parse_and_ack(self) -> None:
        frame = encode_telemetry_frame("PS-UNO-01", 4, 12, "SW420", "VIBRATION_TRIGGERED", 3, "pulses", 45000)
        svc = GatewayService(self.store)
        ack = svc.handle_serial_line(frame)
        self.assertIsNotNone(ack)
        assert ack is not None
        self.assertIn("ACK1|PS-UNO-01|4|12|OK*", ack)
        self.assertEqual(self.store.pending_count(), 1)

    def test_mpu6050_gyroscope_frame(self) -> None:
        frame = encode_telemetry_frame(
            "PS-UNO-01", 7, 4, "MPU6050_GYRO", "ANGULAR_ROTATION", 82.5, "dps", 9100
        )
        packet = parse_telemetry_frame(frame)
        self.assertEqual(packet.sensor_type, "MPU6050_GYRO")
        self.assertEqual(packet.event_state, "ANGULAR_ROTATION")
        self.assertEqual(packet.reading_value, 82.5)
        self.assertEqual(packet.reading_unit, "dps")

    def test_crc_mismatch_rejected(self) -> None:
        frame = encode_telemetry_frame("PS-UNO-01", 4, 13, "SW420", "VIBRATION_TRIGGERED", 1, "pulses", 46000)
        corrupted = frame[:-3] + "FF\n"
        with self.assertRaises(ProtocolError) as ctx:
            parse_telemetry_frame(corrupted)
        self.assertEqual(ctx.exception.code, "CRC_MISMATCH")

    def test_duplicate_packet_rejected_and_returns_dup_ack(self) -> None:
        frame = encode_telemetry_frame("PS-UNO-01", 4, 15, "SW420", "VIBRATION_TRIGGERED", 2, "pulses", 50000)
        svc = GatewayService(self.store)
        ack1 = svc.handle_serial_line(frame)
        ack2 = svc.handle_serial_line(frame)
        self.assertIn("|OK*", ack1 or "")
        self.assertIn("|DUP*", ack2 or "")
        self.assertEqual(self.store.pending_count(), 1)

    def test_offline_persistence_and_reconnection_sync(self) -> None:
        cloud = MagicMock()
        # First offline attempt fails
        cloud.push_event.return_value = (False, "Network unreachable")
        svc = GatewayService(self.store, cloud)
        frame1 = encode_telemetry_frame("PS-UNO-01", 5, 0, "HEARTBEAT", "NODE_BOOT", 1, "boot", 500)
        frame2 = encode_telemetry_frame("PS-UNO-01", 5, 1, "SW420", "VIBRATION_BURST", 6, "pulses", 4200)
        svc.handle_serial_line(frame1)
        svc.handle_serial_line(frame2)

        self.assertEqual(svc.sync_pending(), 0)
        self.assertEqual(self.store.pending_count(), 2)

        # Simulate restart from same SQLite DB and internet recovery
        self.store.close()
        reopened = GatewayStore(self.db_path)
        self.store = reopened
        cloud.push_event.return_value = (True, "synced")
        svc2 = GatewayService(reopened, cloud)
        # Clear retry backoff timestamp for immediate test flush
        reopened._conn.execute("UPDATE received_events SET next_retry_at = NULL")
        reopened._conn.commit()
        synced = svc2.sync_pending()
        self.assertEqual(synced, 2)
        self.assertEqual(reopened.pending_count(), 0)

    def test_freshness_marks_missing_telemetry_stale_and_offline(self) -> None:
        from datetime import datetime
        packet = parse_telemetry_frame(
            encode_telemetry_frame("PS-UNO-01", 6, 0, "HEARTBEAT", "HEARTBEAT_OK", 1, "ok", 1000),
            received_at="2026-11-27T00:00:00+00:00",
        )
        self.store.record_valid_packet(packet)
        base_ts = datetime.fromisoformat("2026-11-27T00:00:00+00:00").timestamp()
        res_stale = self.store.evaluate_node_freshness(120, 300, now_ts=base_ts + 200)
        self.assertEqual(res_stale[0]["operational_status"], "STALE")
        res_off = self.store.evaluate_node_freshness(120, 300, now_ts=base_ts + 400)
        self.assertEqual(res_off[0]["operational_status"], "OFFLINE")


if __name__ == "__main__":
    unittest.main()

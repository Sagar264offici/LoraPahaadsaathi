"""Serve CRC-verified Uno telemetry to a local PahaadSaathi preview."""

import argparse
import json
import math
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
from threading import Lock, Thread
from time import sleep

import serial

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "gateway"))
from pahaadsaathi_gateway.protocol import ProtocolError, parse_telemetry_frame


lock = Lock()
latest = None
readings = {}


def read_uno(port):
    global latest
    while True:
        try:
            with serial.Serial(port, 9600, timeout=0.5) as device:
                print(f"Reading Uno on {port}", flush=True)
                while True:
                    line = device.read_until(size=256)
                    start = line.find(b"$PS1|")
                    if start < 0 or not line.endswith(b"\n"):
                        continue
                    try:
                        packet = parse_telemetry_frame(line[start:].decode("ascii"))
                    except (ProtocolError, UnicodeError):
                        continue
                    if not math.isfinite(packet.reading_value):
                        continue
                    with lock:
                        if latest and latest.event_uid == packet.event_uid:
                            continue
                        if latest and latest.boot_id != packet.boot_id:
                            readings.clear()
                        latest = packet
                        if packet.sensor_type in {"MPU6050", "MPU6050_GYRO", "SW420"}:
                            readings[packet.sensor_type] = packet
                    print(f"{packet.node_id} {packet.sensor_type} {packet.event_state} seq={packet.sequence_number}", flush=True)
        except (OSError, serial.SerialException) as error:
            print(f"Waiting for Uno USB: {error}", flush=True)
            sleep(2)


def describe(packet):
    if packet is None:
        return None
    return {
        "node": packet.node_id,
        "sensor": packet.sensor_type,
        "event": packet.event_state,
        "value": packet.reading_value,
        "unit": packet.reading_unit,
        "sequence": packet.sequence_number,
        "receivedAt": packet.received_at,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--serial-port", required=True)
    parser.add_argument("--origin", default="http://localhost:8083")
    args = parser.parse_args()

    class TelemetryHandler(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path != "/telemetry":
                self.send_error(404)
                return
            origin = self.headers.get("Origin")
            if origin is not None and origin != args.origin:
                self.send_error(403)
                return
            with lock:
                body = json.dumps({
                    "latest": describe(latest),
                    "readings": {sensor: describe(packet) for sensor, packet in readings.items()},
                }).encode()
            self.send_response(200)
            self.send_header("Access-Control-Allow-Origin", args.origin)
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, _format, *_args):
            pass

    with ThreadingHTTPServer(("127.0.0.1", 8787), TelemetryHandler) as server:
        Thread(target=read_uno, args=(args.serial_port,), daemon=True).start()
        server.serve_forever()


if __name__ == "__main__":
    main()

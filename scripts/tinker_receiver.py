"""Receive and acknowledge PahaadSaathi PS1 frames on TinkerOS Python 3.5."""

import argparse
import binascii
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import math
import re
import sqlite3
from threading import Lock, Thread
from time import sleep

import serial

FRAME = re.compile(rb'\$(PS1\|[A-Z0-9_-]{3,32}\|\d+\|\d+\|[A-Z0-9_]+\|[A-Z0-9_]+\|[+-]?[\d.]+\|[A-Za-z0-9_-]+\|\d+)\*([0-9A-Fa-f]{4})')


def parse_frame(line):
    match = FRAME.fullmatch(line.strip())
    if not match:
        return None
    body, checksum = match.groups()
    if binascii.crc_hqx(body, 0xFFFF) != int(checksum, 16):
        return None
    _, node, boot, sequence, sensor, event, value, unit, _ = body.decode('ascii').split('|')
    try:
        value = float(value)
    except ValueError:
        return None
    if not math.isfinite(value):
        return None
    return (node, int(boot), int(sequence)), {
        'node': node, 'sensor': sensor, 'event': event, 'value': value,
        'unit': unit, 'sequence': int(sequence),
        'receivedAt': datetime.now(timezone.utc).isoformat(),
    }


def acknowledge(key, status):
    body = 'ACK1|{}|{}|{}|{}'.format(*key, status).encode('ascii')
    return b'$' + body + ('*{:04X}\n'.format(binascii.crc_hqx(body, 0xFFFF))).encode('ascii')


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--port', default='/dev/ttyS1')
    args.add_argument('--db', default='ps1-telemetry.sqlite')
    settings = args.parse_args()
    lock = Lock()
    snapshot = {'latest': None, 'readings': {}}

    class TelemetryHandler(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path != '/telemetry':
                self.send_error(404)
                return
            with lock:
                payload = json.dumps(snapshot).encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Length', str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)

        def log_message(self, *args):
            pass

    server = HTTPServer(('127.0.0.1', 8787), TelemetryHandler)
    Thread(target=server.serve_forever, daemon=True).start()
    with sqlite3.connect(settings.db) as db:
        db.execute('CREATE TABLE IF NOT EXISTS packets (node TEXT, boot INTEGER, sequence INTEGER, payload TEXT, PRIMARY KEY (node, boot, sequence))')
        db.commit()
        while True:
            try:
                with serial.Serial(settings.port, 9600, timeout=0.5) as radio:
                    print('Listening on {} at 9600 baud'.format(settings.port), flush=True)
                    while True:
                        line = radio.readline(256)
                        start = line.find(b'$PS1|')
                        if start < 0 or not line.endswith(b'\n'):
                            continue
                        result = parse_frame(line[start:])
                        if result is None:
                            continue
                        key, packet = result
                        with db:
                            saved = db.execute('INSERT OR IGNORE INTO packets VALUES (?, ?, ?, ?)', key + (json.dumps(packet),)).rowcount
                        radio.write(acknowledge(key, 'OK' if saved else 'DUP'))
                        if not saved:
                            continue
                        with lock:
                            snapshot['latest'] = packet
                            if packet['sensor'] in ('MPU6050', 'MPU6050_GYRO', 'SW420'):
                                snapshot['readings'][packet['sensor']] = packet
                        print('RX {} {} {} seq={}'.format(packet['node'], packet['sensor'], packet['event'], packet['sequence']), flush=True)
            except (OSError, serial.SerialException) as error:
                print('Waiting for serial port: {}'.format(error), flush=True)
                sleep(2)


if __name__ == '__main__':
    main()

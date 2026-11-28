"""Forward verified Tinker Board readings to the authenticated bench telemetry endpoint."""

import argparse
from datetime import datetime, timezone
import hashlib
import hmac
import json
import sqlite3
import ssl
from time import sleep
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, HTTPSHandler, Request, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def post_packet(opener, config, row):
    node, boot, sequence, stored = row
    packet = json.loads(stored)
    timestamp = datetime.now(timezone.utc).isoformat()
    gateway = config['gateway_code']
    payload = {
        'gateway_code': gateway,
        'mode': 'BENCH',
        'event': {
            'event_uid': '{}:{}:{}'.format(node, boot, sequence),
            'node_code': node,
            'boot_id': boot,
            'sequence_number': sequence,
            'sensor_type': packet['sensor'],
            'event_type': packet['event'],
            'reading_value': packet['value'],
            'reading_unit': packet['unit'],
            'observed_at': packet['receivedAt'],
            'received_at': packet['receivedAt'],
            'raw_payload': {'source': 'TINKER_USB', 'protocol': 'PS1'},
        },
    }
    body = json.dumps(payload, separators=(',', ':')).encode('utf-8')
    signature = hmac.new(config['secret'].encode('utf-8'), timestamp.encode('ascii') + b'.' + body, hashlib.sha256).hexdigest()
    req = Request(config['url'], data=body, headers={
        'Content-Type': 'application/json', 'X-Gateway-Code': gateway,
        'X-Gateway-Timestamp': timestamp, 'X-Gateway-Signature': signature,
    })
    try:
        with opener.open(req, timeout=10) as response:
            result = json.loads(response.read().decode('utf-8'))
            return response.getcode() == 201 and result.get('bench') is True
    except HTTPError as error:
        result = json.loads(error.read().decode('utf-8')) if error.code == 409 else {}
        if error.code == 409 and result.get('duplicate') is True:
            return True
        raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--config', required=True)
    parser.add_argument('--ca', required=True)
    parser.add_argument('--db', required=True)
    args = parser.parse_args()
    with open(args.config) as file:
        config = json.load(file)
    url = urlsplit(config['url'])
    if url.scheme != 'https' or url.query or url.username or url.path != '/functions/v1/ingest-sensor-event':
        parser.error('Expected the HTTPS Supabase ingest function URL')
    opener = build_opener(NoRedirect(), HTTPSHandler(context=ssl.create_default_context(cafile=args.ca)))
    capability = config['url'] + '?capability=bench-telemetry'

    with sqlite3.connect(args.db, timeout=5) as db:
        db.execute('CREATE TABLE IF NOT EXISTS bench_sync_cursor (id INTEGER PRIMARY KEY, last_row INTEGER NOT NULL)')
        db.execute('INSERT OR IGNORE INTO bench_sync_cursor SELECT 1, COALESCE(MAX(rowid), 0) FROM packets')
        db.commit()
        while True:
            try:
                with opener.open(capability, timeout=8) as response:
                    available = json.loads(response.read().decode('utf-8')).get('bench_telemetry') is True
                if not available:
                    raise ValueError('Production endpoint did not confirm bench support')
                rows = db.execute('''SELECT rowid, node, boot, sequence, payload FROM packets
                                     WHERE rowid > (SELECT last_row FROM bench_sync_cursor WHERE id=1)
                                     ORDER BY rowid LIMIT 20''').fetchall()
                for row in rows:
                    if not post_packet(opener, config, row[1:]):
                        raise ValueError('Supabase did not acknowledge the packet as bench telemetry')
                    with db:
                        db.execute('UPDATE bench_sync_cursor SET last_row = ? WHERE id=1', (row[0],))
                    print('Cloud accepted {} boot={} sequence={} as bench telemetry'.format(*row[1:4]), flush=True)
                sleep(4)
            except (OSError, HTTPError, URLError, ValueError, sqlite3.Error) as error:
                print('Bench sync waiting: {}'.format(error), flush=True)
                sleep(10)


if __name__ == '__main__':
    main()

#!/usr/bin/env python3
"""Monitor Arduino UNO serial output at 9600 baud."""
import sys, serial, time

port = sys.argv[1] if len(sys.argv) > 1 else "/dev/cu.usbserial-10"
baud = int(sys.argv[2]) if len(sys.argv) > 2 else 9600

print(f"Monitoring {port} at {baud} baud (Ctrl+C to stop)...")
with serial.Serial(port, baud, timeout=1) as s:
    while True:
        line = s.readline()
        if line:
            print(f"[UNO] {line.decode('utf-8', errors='replace').rstrip()}")

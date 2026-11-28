#!/usr/bin/env bash
# PahaadSaathi — Arduino UNO Auto-Flash Script
set -e

ARDUINO_CLI="/Applications/Arduino IDE.app/Contents/Resources/app/lib/backend/resources/arduino-cli"
HEX="/Users/ashupathak/Documents/Arduino/Lora/hardware/arduino/PahaadSaathi_Uno_HC12_TX/PahaadSaathi_Uno_HC12_TX.ino.hex"
FQBN="arduino:avr:uno"

echo "============================================="
echo "  PahaadSaathi Arduino UNO SMD Flasher"
echo "============================================="
echo "Waiting for Arduino UNO port to be detected..."

while true; do
  PORTS=$(ls /dev/cu.usbserial-* /dev/cu.usbmodem* /dev/cu.wch* 2>/dev/null || true)

  for p in $PORTS; do
    if [ "$p" != "/dev/cu.usbserial-0001" ]; then
      echo "Found potential Uno port: $p"
      echo "Flashing Arduino UNO firmware to $p..."
      if "$ARDUINO_CLI" upload -p "$p" --fqbn "$FQBN" --input-file "$HEX" 2>&1; then
        echo ""
        echo "============================================="
        echo "  ✅ ARDUINO UNO FLASH SUCCESSFUL ON $p!"
        echo "============================================="
        exit 0
      else
        echo "Upload failed on $p, continuing to watch..."
      fi
    fi
  done
  sleep 1
done

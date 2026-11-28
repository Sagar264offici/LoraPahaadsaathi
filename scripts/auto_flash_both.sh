#!/usr/bin/env bash
# PahaadSaathi — Auto Flasher for Arduino Uno SMD & ESP32 Gateway
set -e

ARDUINO_CLI="/Applications/Arduino IDE.app/Contents/Resources/app/lib/backend/resources/arduino-cli"
UNO_HEX="/Users/ashupathak/Documents/Arduino/Lora/hardware/arduino/PahaadSaathi_Uno_HC12_TX/build/arduino.avr.uno/PahaadSaathi_Uno_HC12_TX.ino.hex"
ESP32_DIR="/Users/ashupathak/Documents/Arduino/Lora/hardware/esp32/PahaadSaathi_Esp32_HC12_GW"

echo "=========================================================="
echo "  PAHAADSAATHI DUAL HARDWARE AUTO-FLASHER"
echo "  Monitoring for Arduino Uno and ESP32 USB ports..."
echo "=========================================================="

UNO_FLASHED=false
ESP32_FLASHED=false

while true; do
  PORTS=$(ls /dev/cu.usbserial* /dev/cu.usbmodem* /dev/cu.wch* /dev/cu.SLAB* 2>/dev/null || true)

  for p in $PORTS; do
    # Check if this port is ESP32 (typically usbserial)
    if [[ "$p" == *"usbserial"* ]] && [ "$ESP32_FLASHED" = false ]; then
      echo "⚡ Found ESP32 candidate port: $p"
      echo "Flashing ESP32 Gateway firmware to $p..."
      if "$ARDUINO_CLI" upload -p "$p" --fqbn esp32:esp32:esp32 "$ESP32_DIR" 2>&1; then
        echo "✅ ESP32 GATEWAY FLASHED SUCCESSFULLY ON $p!"
        ESP32_FLASHED=true
      else
        echo "ESP32 upload attempted on $p (will retry if needed)"
      fi
    fi

    # Check if this port is Arduino Uno (typically usbmodem or wch or usbserial)
    if [[ "$p" == *"usbmodem"* || "$p" == *"wch"* ]] && [ "$UNO_FLASHED" = false ]; then
      echo "⚡ Found Arduino Uno candidate port: $p"
      echo "Flashing Arduino Uno firmware to $p..."
      if "$ARDUINO_CLI" upload -p "$p" --fqbn arduino:avr:uno --input-file "$UNO_HEX" 2>&1; then
        echo "✅ ARDUINO UNO FLASHED SUCCESSFULLY ON $p!"
        UNO_FLASHED=true
      else
        echo "Uno upload attempted on $p (will retry if needed)"
      fi
    fi
  done

  if [ "$UNO_FLASHED" = true ] && [ "$ESP32_FLASHED" = true ]; then
    echo "=========================================================="
    echo "🎉 ALL BOARDS FLASHED AND ACTIVE!"
    echo "=========================================================="
    exit 0
  fi

  sleep 2
done

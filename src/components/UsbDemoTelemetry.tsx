import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import Constants from 'expo-constants';
import { NativeModules, Platform, StyleSheet, Text, View } from 'react-native';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SurfaceCard } from '@/components/ui/SurfaceCard';
import { Colors, Spacing, Typography } from '@/theme/tokens';

type UsbPacket = {
  node: string;
  sensor: string;
  event: string;
  value: number;
  unit: string;
  sequence: number;
  receivedAt: string;
};

const sensors = [
  { key: 'MPU6050', name: 'MPU6050 · Acceleration' },
  { key: 'MPU6050_GYRO', name: 'MPU6050 · Gyroscope' },
  { key: 'SW420', name: 'SW-420 · Vibration' },
] as const;
type UsbSensor = typeof sensors[number]['key'];
type UsbTelemetry = { latest: UsbPacket | null; readings?: Partial<Record<UsbSensor, UsbPacket>> };
type UsbSnapshot = { telemetry: UsbTelemetry; checkedAt: number };

const usbPath = '/__pahaadsaathi_usb/telemetry';

function getUsbUrl() {
  if (process.env.EXPO_PUBLIC_USB_DEMO_MODE !== '1') {
    return Platform.OS === 'web' ? process.env.EXPO_PUBLIC_USB_DEMO_URL : undefined;
  }
  if (Platform.OS === 'web') return usbPath;

  // The native bundle and telemetry are served by the same Metro host.
  const host = Constants.expoConfig?.hostUri;
  const scriptUrl = NativeModules.SourceCode?.scriptURL as string | undefined;
  const base = scriptUrl?.startsWith('http') ? scriptUrl : host && `http://${host}`;
  if (base) {
    try {
      return new URL(usbPath, base).toString();
    } catch {
      return undefined;
    }
  }
  return undefined;
}

const usbUrl = getUsbUrl();
const freshForMs = 75_000;
const UsbTelemetryContext = createContext<UsbSnapshot | null>(null);

export function UsbTelemetryProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<UsbSnapshot | null>(null);

  useEffect(() => {
    if (!usbUrl) return;
    const endpoint = usbUrl;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let request: AbortController;

    async function poll() {
      request = new AbortController();
      const timeout = setTimeout(() => request.abort(), 2500);
      try {
        const response = await fetch(endpoint, { signal: request.signal });
        if (!response.ok) throw new Error(`USB reader HTTP ${response.status}`);
        const data: UsbTelemetry = await response.json();
        if (!stopped) setSnapshot({ telemetry: data, checkedAt: Date.now() });
      } catch {
        if (!stopped) setSnapshot(null);
      } finally {
        clearTimeout(timeout);
        if (!stopped) timer = setTimeout(poll, 2000);
      }
    }

    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
      request.abort();
    };
  }, []);

  return <UsbTelemetryContext.Provider value={snapshot}>{children}</UsbTelemetryContext.Provider>;
}

export function UsbDemoTelemetry() {
  const snapshot = useContext(UsbTelemetryContext);
  if (!usbUrl) return null;
  const packet = snapshot?.telemetry.latest;
  const isLive = snapshot && packet && snapshot.checkedAt - Date.parse(packet.receivedAt) < freshForMs;
  const status = isLive ? 'USB LIVE' : packet ? 'USB STALE' : 'WAITING FOR UNO';

  return (
    <SurfaceCard style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>Uno USB Telemetry</Text>
        <StatusBadge label={status} tone={isLive ? 'info' : 'unknown'} />
      </View>
      {packet ? (
        <>
          <Text style={styles.detail}>{packet.node} · {packet.event.replaceAll('_', ' ')} · Sequence {packet.sequence}</Text>
          <Text style={styles.detail}>Last packet {new Date(packet.receivedAt).toLocaleTimeString()}</Text>
        </>
      ) : (
        <Text style={styles.detail}>Waiting for a verified packet from the USB-connected Uno.</Text>
      )}
      {sensors.map(({ key, name }) => {
        const reading = snapshot?.telemetry.readings?.[key];
        const recent = snapshot && reading && snapshot.checkedAt - Date.parse(reading.receivedAt) < 15_000;
        return (
          <View key={key} style={styles.sensor}>
            <View style={styles.header}>
              <Text style={styles.title}>{name}</Text>
              {recent ? <StatusBadge label="DETECTED" tone="warning" /> : null}
            </View>
            <Text style={styles.detail}>
              {reading ? `${reading.event.replaceAll('_', ' ')} · ${reading.value} ${reading.unit} · ${new Date(reading.receivedAt).toLocaleTimeString()}` : 'Waiting for a detection'}
            </Text>
          </View>
        );
      })}
      <Text style={styles.detail}>Local USB feed from the Mac</Text>
    </SurfaceCard>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: Spacing.md },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.sm },
  sensor: { marginTop: Spacing.sm },
  title: { fontSize: Typography.size.subhead, fontWeight: Typography.weight.semibold, color: Colors.textPrimary },
  detail: { fontSize: Typography.size.body, color: Colors.textSecondary, marginTop: Spacing.xs },
});

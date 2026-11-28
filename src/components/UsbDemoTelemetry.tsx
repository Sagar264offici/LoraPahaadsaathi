import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import Constants from 'expo-constants';
import { AppText as Text } from '@/components/ui/AppText';
import { NativeModules, Platform, StyleSheet, View } from 'react-native';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ContentSection } from '@/components/ui/ContentSection';
import { useTheme } from '@/theme/ThemeContext';
import { Spacing, Typography } from '@/theme/tokens';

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
        if (!response.ok) throw new Error(`Reader HTTP ${response.status}`);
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
  const { colors } = useTheme();
  const snapshot = useContext(UsbTelemetryContext);
  if (!usbUrl) return null;
  const packet = snapshot?.telemetry.latest;
  const isLive = snapshot && packet && snapshot.checkedAt - Date.parse(packet.receivedAt) < freshForMs;
  const status = isLive ? 'GATEWAY LIVE' : packet ? 'GATEWAY STALE' : 'AWAITING PACKET';

  return (
    <ContentSection style={styles.card}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Node Direct Telemetry</Text>
        <StatusBadge label={status} tone={isLive ? 'info' : 'unknown'} />
      </View>
      {packet ? (
        <>
          <Text style={[styles.detail, { color: colors.textSecondary }]}>
            {packet.node} · {packet.event.replaceAll('_', ' ')} · Sequence {packet.sequence}
          </Text>
          <Text style={[styles.detail, { color: colors.textSecondary }]}>
            Last packet {new Date(packet.receivedAt).toLocaleTimeString()}
          </Text>
        </>
      ) : (
        <Text style={[styles.detail, { color: colors.textSecondary }]}>
          Awaiting a verified telemetry packet from sensor node.
        </Text>
      )}
      {sensors.map(({ key, name }) => {
        const reading = snapshot?.telemetry.readings?.[key];
        const recent = snapshot && reading && snapshot.checkedAt - Date.parse(reading.receivedAt) < 15_000;
        return (
          <View key={key} style={styles.sensor}>
            <View style={styles.header}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>{name}</Text>
              {recent ? <StatusBadge label="DETECTED" tone="warning" /> : null}
            </View>
            <Text style={[styles.detail, { color: colors.textSecondary }]}>
              {reading
                ? `${reading.event.replaceAll('_', ' ')} · ${reading.value} ${reading.unit} · ${new Date(reading.receivedAt).toLocaleTimeString()}`
                : 'Waiting for a detection'}
            </Text>
          </View>
        );
      })}
    </ContentSection>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: Spacing.md },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.sm },
  sensor: { marginTop: Spacing.sm },
  title: { fontSize: Typography.size.subhead, fontWeight: Typography.weight.semibold },
  detail: { fontSize: Typography.size.body, marginTop: Spacing.xs },
});

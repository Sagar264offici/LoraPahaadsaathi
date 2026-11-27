import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SurfaceCard } from '@/components/ui/SurfaceCard';
import { supabase } from '@/lib/supabase/client';
import { Colors, Spacing, Typography } from '@/theme/tokens';

type CloudReading = {
  sensor_type: string;
  event_type: string;
  reading_value: number | null;
  reading_unit: string | null;
  received_at: string;
};

const sensors = [
  ['MPU6050', 'MPU6050 · Acceleration'],
  ['MPU6050_GYRO', 'MPU6050 · Gyroscope'],
  ['SW420', 'SW-420 · Vibration'],
] as const;

export function CloudBenchTelemetry() {
  const [snapshot, setSnapshot] = useState<{ readings: CloudReading[]; checkedAt: number } | null>(null);

  useEffect(() => {
    let closed = false;
    let timer: ReturnType<typeof setTimeout>;
    let request: AbortController;
    async function poll() {
      request = new AbortController();
      const timeout = setTimeout(() => request.abort(), 6000);
      try {
        const { data, error } = await supabase.from('sensor_events')
          .select('sensor_type,event_type,reading_value,reading_unit,received_at')
          .contains('raw_payload', { telemetry_mode: 'BENCH' })
          .order('received_at', { ascending: false })
          .limit(100)
          .abortSignal(request.signal);
        if (closed) return;
        const checkedAt = Date.now();
        if (error) throw error;
        setSnapshot({ readings: data ?? [], checkedAt });
      } catch {
        if (!closed) {
          setSnapshot((previous) => previous && { ...previous, checkedAt: Date.now() });
        }
      } finally {
        clearTimeout(timeout);
        if (!closed) timer = setTimeout(poll, 5000);
      }
    }
    void poll();
    return () => {
      closed = true;
      clearTimeout(timer);
      request.abort();
    };
  }, []);

  const latest = snapshot?.readings[0];
  if (!latest) return null;
  const live = snapshot.checkedAt - Date.parse(latest.received_at) < 90_000;

  return (
    <SurfaceCard style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>Uno Bench Telemetry</Text>
        <StatusBadge label={live ? 'SUPABASE LIVE' : 'SUPABASE STALE'} tone={live ? 'info' : 'unknown'} />
      </View>
      <Text style={styles.detail}>Tinker Board · Last packet {new Date(latest.received_at).toLocaleTimeString()}</Text>
      {sensors.map(([type, label]) => {
        const sample = snapshot.readings.find((reading) => reading.sensor_type === type);
        return (
          <View key={type} style={styles.sensor}>
            <Text style={styles.title}>{label}</Text>
            <Text style={styles.detail}>
              {sample ? `${sample.event_type.replaceAll('_', ' ')} · ${sample.reading_value ?? '—'} ${sample.reading_unit ?? ''} · ${new Date(sample.received_at).toLocaleTimeString()}` : 'Waiting for a cloud reading'}
            </Text>
          </View>
        );
      })}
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

import { ScreenHeader } from '@/components/ui/ScreenHeader';
import React, { useMemo } from 'react';
import { AppText as Text } from '@/components/ui/AppText';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Compass,
  Cpu,
  ShieldAlert,
  Zap,
} from 'lucide-react-native';
import { IconSizes, Spacing, Typography } from '@/theme/tokens';
import { useOperationalFeed, usePahaadSaathiSession } from '@/hooks/usePahaadSaathiData';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState } from '@/components/ui/EmptyState';
import { ContentSection } from '@/components/ui/ContentSection';
import { TelemetryVectorMeter } from '@/components/ui/TelemetryVectorMeter';
import { ThemeColors, useTheme } from '@/theme/ThemeContext';
import { nodeStatusToTone } from '@/constants/hazards';
import { formatCoords, formatRelativeTime } from '@/utils/formatting';

export default function NodeDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = usePahaadSaathiSession();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const { nodes, gateways, recentEvents, loading } = useOperationalFeed(profile?.id);

  const node = useMemo(
    () => nodes.find((n) => n.id === id || n.nodeCode === id),
    [nodes, id]
  );

  const gateway = useMemo(
    () => (node ? gateways.find((g) => g.id === node.gatewayId) : null),
    [gateways, node]
  );

  const nodeEvents = useMemo(
    () =>
      node
        ? recentEvents.filter((e) => e.nodeId === node.id || e.eventUid.startsWith(node.nodeCode))
        : [],
    [recentEvents, node]
  );

  const latestEvent = nodeEvents[0] || null;

  if (!node && !loading) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <ScreenHeader title="Sensor node" onBack={() => router.back()} />
        <View style={{ padding: Spacing.md }}>
          <EmptyState
            icon={<ShieldAlert size={IconSizes.lg} color={colors.textTertiary} />}
            title="Node Not Found"
            description={`No registered hardware node found for ID: ${id}`}
            actionLabel="Back to Safety Network"
            onAction={() => router.back()}
          />
        </View>
      </SafeAreaView>
    );
  }

  const sw420Health = latestEvent?.sw420Triggered == null ? 'Unknown' : latestEvent.sw420Triggered ? 'Vibration detected' : 'No trigger';
  const mpuHealth = latestEvent?.mpu6050Ok == null ? 'Unknown' : latestEvent.mpu6050Ok ? 'Sensor responding' : 'Sensor fault';
  const accel = latestEvent?.acceleration;
  const gyro = latestEvent?.gyroscope;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScreenHeader
        title="Sensor node"
        subtitle={node?.nodeCode}
        onBack={() => router.back()}
      />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        {node ? (
          <>
            {/* Node Hero Card */}
            <ContentSection style={styles.heroCard}>
              <StatusBadge label={node.operationalStatus} tone={nodeStatusToTone(node.operationalStatus)} />
              <View style={styles.nodeCodeLine}>
                <View style={styles.nodeIconWrap}>
                  <Cpu size={18} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.nodeCodeMono}>{node.nodeCode}</Text>
                  <Text style={styles.nodeLocation}>{node.installationLocation}</Text>
                </View>
              </View>
              <Text style={styles.nodeCoordsMono}>
                {formatCoords(node.latitude, node.longitude)}
              </Text>

              {/* Hardware Spec Matrix */}
              <View style={styles.nodeFacts}>
                <View style={styles.factRow}>
                  <Text style={styles.specLabel}>GATEWAY</Text>
                  <Text style={styles.specValMono} numberOfLines={1}>
                    {gateway?.gatewayCode ?? 'Unknown'}
                  </Text>
                  <Text style={styles.specSub}>HC-12 433 MHz</Text>
                </View>
                <View style={styles.factRow}>
                  <Text style={styles.specLabel}>LAST PACKET</Text>
                  <Text style={styles.specValMono} numberOfLines={1}>
                    {node.lastSeenAt ? formatRelativeTime(node.lastSeenAt) : 'Not recorded'}
                  </Text>
                  <Text style={styles.specSub}>Seq #{latestEvent?.sequenceNumber ?? '—'}</Text>
                </View>
              </View>
            </ContentSection>

            {/* Transducer Health Card */}
            <ContentSection style={styles.sectionCard}>
              <Text style={styles.sectionHeading}>PHYSICAL TRANSDUCER HEALTH</Text>

              <View style={styles.transducerRow}>
                <View style={styles.transducerIconBox}>
                  <Zap
                    size={16}
                    color={latestEvent?.sw420Triggered ? colors.warning : colors.safe}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.transducerName}>SW-420 Vibration Switch</Text>
                  <Text style={styles.transducerSub}>
                    Interrupt INT0 on D2 · Threshold 350 mg
                  </Text>
                </View>
                <StatusBadge
                  label={sw420Health}
                  tone={latestEvent?.sw420Triggered == null ? 'unknown' : latestEvent.sw420Triggered ? 'warning' : 'safe'}
                />
              </View>

              <View style={[styles.transducerRow, { borderBottomWidth: 0, paddingBottom: 0 }]}>
                <View style={styles.transducerIconBox}>
                  <Compass size={16} color={colors.safe} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.transducerName}>MPU6050 6-DOF IMU</Text>
                  <Text style={styles.transducerSub}>I2C Bus A4/A5 (0x68) · 100 Hz</Text>
                </View>
                <StatusBadge label={mpuHealth} tone={latestEvent?.mpu6050Ok == null ? 'unknown' : latestEvent.mpu6050Ok ? 'safe' : 'danger'} />
              </View>
            </ContentSection>

            {/* Calibrated Telemetry Vectors */}
            <ContentSection style={styles.sectionCard}>
              <Text style={styles.sectionHeading}>CALIBRATED SENSOR TELEMETRY</Text>

              <Text style={styles.vectorTypeHeading}>ACCELERATION VECTORS (mg)</Text>
              {accel ? (
                <View style={styles.vectorWell}>
                <TelemetryVectorMeter
                  axis="X"
                  value={accel.x}
                  unit="mg"
                  min={-1500}
                  max={1500}
                  nominal={0}
                  threshold={300}
                />
                <View style={styles.axisDivider} />
                <TelemetryVectorMeter
                  axis="Y"
                  value={accel.y}
                  unit="mg"
                  min={-1500}
                  max={1500}
                  nominal={0}
                  threshold={300}
                />
                <View style={styles.axisDivider} />
                <TelemetryVectorMeter
                  axis="Z"
                  value={accel.z}
                  unit="mg"
                  min={0}
                  max={2000}
                  nominal={1000}
                  threshold={350}
                />
              </View>
              ) : <Text style={styles.emptyText}>No readings in the latest packet.</Text>}

              <Text style={[styles.vectorTypeHeading, { marginTop: Spacing.md }]}>
                ANGULAR VELOCITY / GYROSCOPE (dps)
              </Text>
              {gyro ? (
                <View style={styles.vectorWell}>
                <TelemetryVectorMeter
                  axis="X"
                  value={gyro.x}
                  unit="dps"
                  min={-150}
                  max={150}
                  nominal={0}
                  threshold={25}
                />
                <View style={styles.axisDivider} />
                <TelemetryVectorMeter
                  axis="Y"
                  value={gyro.y}
                  unit="dps"
                  min={-150}
                  max={150}
                  nominal={0}
                  threshold={25}
                />
                <View style={styles.axisDivider} />
                <TelemetryVectorMeter
                  axis="Z"
                  value={gyro.z}
                  unit="dps"
                  min={-150}
                  max={150}
                  nominal={0}
                  threshold={25}
                />
              </View>
              ) : <Text style={styles.emptyText}>No readings in the latest packet.</Text>}
            </ContentSection>

            {/* Node Event History */}
            <ContentSection style={styles.sectionCard}>
              <Text style={styles.sectionHeading}>
                HISTORICAL EVENT STREAM ({nodeEvents.length})
              </Text>

              {nodeEvents.length === 0 ? (
                <Text style={styles.emptyText}>
                  No recent anomaly packets logged for this node. Periodic heartbeats maintain the RF uplink.
                </Text>
              ) : (
                nodeEvents.slice(0, 10).map((ev, idx) => (
                  <View
                    key={ev.id}
                    style={[
                      styles.historyRow,
                      idx === Math.min(nodeEvents.length, 10) - 1 && { borderBottomWidth: 0 },
                    ]}
                  >
                    <View style={{ flex: 2 }}>
                      <Text style={styles.historyEventType}>{ev.eventType.replace(/_/g, ' ')}</Text>
                      <Text style={styles.historyVal}>
                        Value: {ev.readingValue ?? '—'} {ev.readingUnit ?? ''} · CRC:{' '}
                        {ev.integrityStatus}
                      </Text>
                    </View>
                    <View style={{ flex: 1, alignItems: 'flex-end' }}>
                      <Text style={styles.historyTimeMono}>
                        {new Date(ev.receivedAt).toLocaleTimeString()}
                      </Text>
                      <Text style={styles.historySeq}>Seq #{ev.sequenceNumber}</Text>
                    </View>
                  </View>
                ))
              )}
            </ContentSection>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors, _isDark: boolean) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    scroll: { flex: 1 },
    content: { width: '100%', maxWidth: 1120, alignSelf: 'center', padding: Spacing.md, paddingBottom: Spacing.xxxl },
    heroCard: {
      position: 'relative',
      overflow: 'hidden',
      marginBottom: Spacing.md,
    },
    nodeCodeLine: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginBottom: 8,
    },
    nodeIconWrap: {
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
    },
    nodeCodeMono: {
      fontFamily: Typography.fontFamily.mono,
      fontSize: Typography.size.title,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
    },
    nodeLocation: {
      fontSize: Typography.size.bodySm,
      fontWeight: Typography.weight.semibold,
      color: colors.textSecondary,
      marginTop: 1,
    },
    nodeCoordsMono: {
      fontFamily: Typography.fontFamily.mono,
      fontSize: Typography.size.caption,
      color: colors.textTertiary,
      marginBottom: Spacing.md,
      ...Typography.tabular,
    },
    nodeFacts: { gap: Spacing.sm },
    factRow: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      paddingTop: Spacing.sm,
    },
    specLabel: {
      fontSize: 9,
      fontWeight: Typography.weight.bold,
      color: colors.textTertiary,
      letterSpacing: 0.6,
    },
    specValMono: {
      fontFamily: Typography.fontFamily.mono,
      fontSize: Typography.size.bodySm,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
      marginTop: 2,
    },
    specSub: {
      fontSize: 10,
      color: colors.textSecondary,
      marginTop: 1,
    },
    sectionCard: {
      marginBottom: Spacing.md,
    },
    sectionHeading: {
      fontSize: 10,
      fontWeight: Typography.weight.bold,
      letterSpacing: 0.8,
      color: colors.textTertiary,
      marginBottom: Spacing.sm,
    },
    transducerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: Spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    transducerIconBox: {
      width: 34,
      height: 34,
      alignItems: 'center',
      justifyContent: 'center',
    },
    transducerName: {
      fontSize: Typography.size.bodySm,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
    },
    transducerSub: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 2,
    },
    vectorTypeHeading: {
      fontSize: 10,
      fontWeight: Typography.weight.bold,
      color: colors.textSecondary,
      letterSpacing: 0.7,
      marginBottom: 6,
    },
    vectorWell: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: Spacing.sm,
      paddingHorizontal: Spacing.xxs,
    },
    axisDivider: {
      width: 1,
      height: 34,
      backgroundColor: colors.border,
    },
    emptyText: {
      fontSize: Typography.size.caption,
      color: colors.textSecondary,
      lineHeight: 18,
    },
    historyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: Spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    historyEventType: {
      fontSize: Typography.size.bodySm,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
      textTransform: 'capitalize',
    },
    historyVal: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 2,
    },
    historyTimeMono: {
      fontFamily: Typography.fontFamily.mono,
      fontSize: Typography.size.caption,
      color: colors.textPrimary,
      ...Typography.tabular,
    },
    historySeq: {
      fontFamily: Typography.fontFamily.mono,
      fontSize: 10,
      color: colors.textTertiary,
      marginTop: 2,
    },
  });
}

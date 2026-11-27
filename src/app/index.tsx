import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import {
  AlertTriangle,
  Cpu,
  PhoneCall,
  Radio,
  ShieldCheck,
  ShieldAlert,
} from 'lucide-react-native';
import { Colors, IconSizes, Radii, Spacing, Typography } from '@/theme/tokens';
import { useOperationalFeed, usePahaadSaathiSession } from '@/hooks/usePahaadSaathiData';
import { ConnectivityBar } from '@/components/ui/ConnectivityBar';
import { SurfaceCard } from '@/components/ui/SurfaceCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Button } from '@/components/ui/Button';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { IncidentCard } from '@/components/incidents/IncidentCard';
import { BottomTabBar } from '@/components/navigation/BottomTabBar';
import { UsbDemoTelemetry } from '@/components/UsbDemoTelemetry';
import { CloudBenchTelemetry } from '@/components/CloudBenchTelemetry';
import { isStaffRole } from '@/features/auth/authService';
import { nodeStatusToTone } from '@/constants/hazards';
import { formatRelativeTime } from '@/utils/formatting';

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export default function HomeScreen() {
  const router = useRouter();
  const { profile } = usePahaadSaathiSession();
  const {
    incidents,
    gateways,
    nodes,
    pendingQueueCount,
    lastSyncedAt,
    isOnline,
    isStale,
    loading,
    error,
    refresh,
  } = useOperationalFeed(profile?.id);

  const [userLoc, setUserLoc] = useState<{ lat: number; lon: number } | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          const pos = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          setUserLoc({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        }
      } catch {
        // Coordinates optional
      }
    })();
  }, []);

  const activeIncidents = useMemo(
    () =>
      incidents.filter(
        (i) => i.status !== 'RESOLVED' && i.status !== 'FALSE_ALARM' && i.status !== 'CLOSED'
      ),
    [incidents]
  );

  const latestHardwareAlert = useMemo(
    () => activeIncidents.find((i) => i.incidentSource === 'HARDWARE_SENSOR') ?? null,
    [activeIncidents]
  );

  const nearestIncident = useMemo(() => {
    if (activeIncidents.length === 0) return null;
    if (!userLoc) return { incident: activeIncidents[0], distance: null };
    let best = activeIncidents[0];
    let bestDist = haversineMeters(userLoc.lat, userLoc.lon, best.latitude, best.longitude);
    for (const item of activeIncidents.slice(1)) {
      const d = haversineMeters(userLoc.lat, userLoc.lon, item.latitude, item.longitude);
      if (d < bestDist) {
        best = item;
        bestDist = d;
      }
    }
    return { incident: best, distance: bestDist };
  }, [activeIncidents, userLoc]);

  // Honest area safety determination: never report SAFE when hardware telemetry is missing/offline
  const areaStatus = useMemo(() => {
    if (latestHardwareAlert) {
      return {
        tone: 'danger' as const,
        label: 'HARDWARE ALERT ACTIVE',
        summary: latestHardwareAlert.title,
      };
    }
    if (activeIncidents.length > 0) {
      return {
        tone: 'warning' as const,
        label: 'ADVISORY ACTIVE',
        summary: `${activeIncidents.length} active corridor incident(s) under review.`,
      };
    }
    const onlineNodes = nodes.filter((n) => n.operationalStatus === 'ONLINE');
    if (nodes.length === 0 || onlineNodes.length === 0) {
      return {
        tone: 'unknown' as const,
        label: 'CLOUD TELEMETRY OFFLINE',
        summary:
          'No recent sensor heartbeat has reached the cloud gateway. Use community reports and visual caution.',
      };
    }
    return {
      tone: 'safe' as const,
      label: 'CORRIDOR SENSORS NOMINAL',
      summary: `${onlineNodes.length}/${nodes.length} sensor node(s) online with recent heartbeats.`,
    };
  }, [activeIncidents.length, latestHardwareAlert, nodes]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ConnectivityBar
        isOnline={isOnline}
        lastSyncedAt={lastSyncedAt}
        pendingOutboxCount={pendingQueueCount}
        isStale={isStale}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={refresh} tintColor={Colors.primary} />
        }
      >
        {/* Minimal Editorial Top Header */}
        <View style={styles.brandRow}>
          <View style={styles.brandLeft}>
            <Image
              source={require('../../assets/images/splash-icon.png')}
              style={styles.logo}
              accessibilityLabel="PahaadSaathi logo"
            />
            <View>
              <Text style={styles.brandTitle}>PahaadSaathi</Text>
              <Text style={styles.brandSubtitle}>Mountain Sensor & Rescue Network</Text>
            </View>
          </View>
          {isStaffRole(profile?.role) ? (
            <Button
              label="Ops HQ"
              onPress={() => router.push('/ops' as any)}
              variant="secondary"
              size="compact"
              icon={<Radio size={IconSizes.xs} color={Colors.primary} />}
            />
          ) : null}
        </View>

        {error ? (
          <SurfaceCard tone="warning" padding="sm" style={styles.blockGap}>
            <Text style={styles.errorNote}>{error}</Text>
          </SurfaceCard>
        ) : null}

        <UsbDemoTelemetry />
        <CloudBenchTelemetry />

        {/* Area Safety Status */}
        <SurfaceCard
          tone={areaStatus.tone === 'danger' ? 'danger' : areaStatus.tone === 'warning' ? 'warning' : 'default'}
          style={styles.blockGap}
        >
          <View style={styles.statusHeader}>
            <StatusBadge label={areaStatus.label} tone={areaStatus.tone} />
            {areaStatus.tone === 'safe' ? (
              <ShieldCheck size={IconSizes.md} color={Colors.safe} />
            ) : (
              <ShieldAlert
                size={IconSizes.md}
                color={areaStatus.tone === 'danger' ? Colors.danger : Colors.warning}
              />
            )}
          </View>
          <Text style={styles.areaSummary}>{areaStatus.summary}</Text>

          <View style={styles.telemetryStrip}>
            <View style={styles.telemetryCell}>
              <Text style={styles.telemetryLabel}>GATEWAYS</Text>
              <Text style={styles.telemetryValue}>
                {gateways.filter((g) => g.connectionStatus === 'ONLINE').length}/{gateways.length} online
              </Text>
            </View>
            <View style={styles.telemetryDivider} />
            <View style={styles.telemetryCell}>
              <Text style={styles.telemetryLabel}>SENSOR NODES</Text>
              <Text style={styles.telemetryValue}>
                {nodes.filter((n) => n.operationalStatus === 'ONLINE' || n.operationalStatus === 'ALERT').length}/
                {nodes.length} reporting
              </Text>
            </View>
          </View>
        </SurfaceCard>

        {/* Primary Emergency & Fallback Actions */}
        <View style={styles.actionRow}>
          <Button
            label="Emergency Help"
            onPress={() => router.push('/emergency' as any)}
            variant="danger"
            size="critical"
            style={styles.actionFlex}
            icon={<PhoneCall size={IconSizes.sm} color={Colors.textInverse} />}
          />
          <Button
            label="Report Hazard"
            onPress={() => router.push('/report' as any)}
            variant="primary"
            size="critical"
            style={styles.actionFlex}
            icon={<AlertTriangle size={IconSizes.sm} color={Colors.textInverse} />}
          />
        </View>

        {/* Latest Hardware Alert */}
        <SectionHeader
          title="Hardware Sensor Telemetry"
          subtitle="Arduino Uno sensor nodes registered with the cloud gateway"
          actionLabel="View Map"
          onAction={() => router.push('/map' as any)}
        />

        {latestHardwareAlert ? (
          <IncidentCard
            incident={latestHardwareAlert}
            distanceMeters={
              userLoc
                ? haversineMeters(
                    userLoc.lat,
                    userLoc.lon,
                    latestHardwareAlert.latitude,
                    latestHardwareAlert.longitude
                  )
                : null
            }
            onPress={() => router.push(`/incident/${latestHardwareAlert.id}` as any)}
          />
        ) : (
          <SurfaceCard padding="md" style={styles.blockGap}>
            {nodes.length === 0 ? (
              <Text style={styles.mutedBody}>
                No registered sensor nodes fetched yet. Pull to refresh or check connectivity.
              </Text>
            ) : (
              nodes.map((node) => (
                <View key={node.id} style={styles.nodeRow}>
                  <View style={styles.nodeLeft}>
                    <Cpu size={IconSizes.sm} color={Colors.textSecondary} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.nodeTitle}>{node.displayName}</Text>
                      <Text style={styles.nodeSub}>
                        {node.nodeCode} · Last telemetry {formatRelativeTime(node.lastSeenAt)}
                      </Text>
                    </View>
                  </View>
                  <StatusBadge label={node.operationalStatus} tone={nodeStatusToTone(node.operationalStatus)} />
                </View>
              ))
            )}
          </SurfaceCard>
        )}

        {/* Nearest Active Incident */}
        {nearestIncident && nearestIncident.incident.id !== latestHardwareAlert?.id ? (
          <>
            <SectionHeader title="Nearest Active Incident" />
            <IncidentCard
              incident={nearestIncident.incident}
              distanceMeters={nearestIncident.distance}
              onPress={() => router.push(`/incident/${nearestIncident.incident.id}` as any)}
            />
          </>
        ) : null}

        {/* Active Incident Feed */}
        <SectionHeader
          title="Active Corridor Incidents"
          subtitle="Hardware detections prioritized over community fallback reports"
          actionLabel="Community Feed"
          onAction={() => router.push('/community' as any)}
        />

        {activeIncidents.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck size={IconSizes.lg} color={Colors.textTertiary} />}
            title="No Active Incidents"
            description="When sensor telemetry triggers or travellers submit verified fallback reports, incidents appear here in priority order."
          />
        ) : (
          activeIncidents.slice(0, 8).map((item) => (
            <IncidentCard
              key={item.id}
              incident={item}
              distanceMeters={
                userLoc ? haversineMeters(userLoc.lat, userLoc.lon, item.latitude, item.longitude) : null
              }
              onPress={() => router.push(`/incident/${item.id}` as any)}
            />
          ))
        )}
      </ScrollView>

      <BottomTabBar role={profile?.role} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  scroll: { flex: 1 },
  content: { padding: Spacing.md, paddingBottom: Spacing.xl },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  brandLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  logo: {
    width: 36,
    height: 36,
    borderRadius: Radii.sm,
  },
  brandTitle: {
    fontSize: Typography.size.title,
    fontWeight: Typography.weight.bold,
    color: Colors.textPrimary,
    letterSpacing: -0.3,
  },
  brandSubtitle: {
    fontSize: Typography.size.caption,
    color: Colors.textSecondary,
  },
  blockGap: {
    marginBottom: Spacing.md,
  },
  errorNote: {
    fontSize: Typography.size.bodySm,
    color: Colors.warning,
  },
  statusHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
  areaSummary: {
    fontSize: Typography.size.body,
    lineHeight: Typography.lineHeight.body,
    color: Colors.textPrimary,
    fontWeight: Typography.weight.medium,
  },
  telemetryStrip: {
    flexDirection: 'row',
    marginTop: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  telemetryCell: {
    flex: 1,
  },
  telemetryDivider: {
    width: 1,
    backgroundColor: Colors.border,
    marginHorizontal: Spacing.md,
  },
  telemetryLabel: {
    fontSize: Typography.size.micro,
    fontWeight: Typography.weight.bold,
    color: Colors.textTertiary,
    letterSpacing: 0.6,
  },
  telemetryValue: {
    fontSize: Typography.size.bodySm,
    fontWeight: Typography.weight.semibold,
    color: Colors.textPrimary,
    marginTop: 2,
  },
  actionRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  actionFlex: {
    flex: 1,
  },
  nodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  nodeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    flex: 1,
  },
  nodeTitle: {
    fontSize: Typography.size.bodySm,
    fontWeight: Typography.weight.semibold,
    color: Colors.textPrimary,
  },
  nodeSub: {
    fontSize: Typography.size.caption,
    color: Colors.textSecondary,
  },
  mutedBody: {
    fontSize: Typography.size.bodySm,
    color: Colors.textSecondary,
  },
});

import { ScreenHeader } from '@/components/ui/ScreenHeader';
import React, { useMemo } from 'react';
import { AppText as Text } from '@/components/ui/AppText';
import {
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  AlertTriangle,
  ChevronRight,
  Cpu,
  ArrowUpRight,
  PhoneCall,
  Users,
} from 'lucide-react-native';
import { Spacing, Typography } from '@/theme/tokens';
import { useOperationalFeed, usePahaadSaathiSession } from '@/hooks/usePahaadSaathiData';
import { ConnectivityBar } from '@/components/ui/ConnectivityBar';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { BottomTabBar } from '@/components/navigation/BottomTabBar';
import { EventStreamRow } from '@/components/incidents/EventStreamRow';
import { SensorNodeTableRow } from '@/components/ui/SensorNodeTableRow';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { LiveBeacon } from '@/components/ui/LiveBeacon';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { ThemeColors, useTheme } from '@/theme/ThemeContext';
import { isStaffRole } from '@/features/auth/authService';

export default function HomeScreen() {
  const router = useRouter();
  const { profile } = usePahaadSaathiSession();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {
    incidents,
    nodes,
    recentEvents,
    pendingQueueCount,
    lastSyncedAt,
    isOnline,
    isStale,
    loading,
    refresh,
  } = useOperationalFeed(profile?.id);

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

  const areaStatus = useMemo(() => {
    if (latestHardwareAlert) {
      return {
        tone: 'danger' as const,
        label: 'Sensor alert',
        summary: `${latestHardwareAlert.title} is awaiting verification.`,
      };
    }
    if (activeIncidents.length > 0) {
      return {
        tone: 'warning' as const,
        label: 'Active advisory',
        summary: `${activeIncidents.length} open corridor incidents.`,
      };
    }
    const onlineNodes = nodes.filter((n) => n.operationalStatus === 'ONLINE');
    if (nodes.length === 0 || onlineNodes.length === 0) {
      return {
        tone: 'unknown' as const,
        label: 'Sensor data unavailable',
        summary:
          'No recent sensor updates are available for this corridor.',
      };
    }
    return {
      tone: 'safe' as const,
      label: 'Sensors reporting',
      summary: `${onlineNodes.length} of ${nodes.length} sensors are online.`,
    };
  }, [activeIncidents.length, latestHardwareAlert, nodes]);

  const communityIncidents = useMemo(
    () => incidents.filter((i) => i.incidentSource === 'COMMUNITY_REPORT'),
    [incidents]
  );

  const statusBackground = areaStatus.tone === 'unknown' ? colors.surfaceMuted : colors[`${areaStatus.tone}Soft`];
  const statusColor = areaStatus.tone === 'unknown' ? colors.textPrimary : colors[areaStatus.tone];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader brand title="PahaadSaathi" subtitle="Garhwal Himalayas · NH-58" />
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
          <RefreshControl refreshing={loading} onRefresh={refresh} tintColor={colors.primary} />
        }
      >
        <View style={styles.overview}>
          <Text accessibilityRole="header" style={styles.heroTitle}>Corridor status</Text>
          <View style={[styles.statusBand, { backgroundColor: statusBackground, borderLeftColor: statusColor }]}>
            <LiveBeacon tone={areaStatus.tone === 'unknown' ? 'default' : areaStatus.tone} size="sm" />
            <View style={styles.statusCopy}>
              <Text style={[styles.statusTitle, { color: statusColor }]}>{areaStatus.label}</Text>
              <Text style={styles.heroSub}>{areaStatus.summary}</Text>
            </View>
          </View>
          {latestHardwareAlert ? (
            <AnimatedPressable
              onPress={() => router.push(`/incident/${latestHardwareAlert.id}`)}
              style={styles.emergencyAlertBanner}
            >
              <Text style={styles.alertBannerHeading}>View sensor alert</Text>
              <ChevronRight size={18} color={colors.danger} />
            </AnimatedPressable>
          ) : null}
        </View>

        {/* 4. Tactical Operations Bar */}
        <View style={styles.actionRow}>
          <AnimatedPressable
            onPress={() => router.push('/emergency' as any)}
            style={styles.emergencyBtn}
            accessibilityRole="button"
          >
            <PhoneCall size={14} color="#FFFFFF" />
            <Text style={styles.emergencyBtnText}>Emergency help</Text>
          </AnimatedPressable>

          <AnimatedPressable
            onPress={() => router.push('/report' as any)}
            style={styles.reportBtn}
            accessibilityRole="button"
          >
            <AlertTriangle size={14} color={colors.textPrimary} />
            <Text style={styles.reportBtnText}>Report a hazard</Text>
          </AnimatedPressable>
        </View>

        <AnimatedPressable
          onPress={() => router.push('/map')}
          accessibilityLabel="Open corridor map"
          accessibilityHint="View road closures and plan a detour. The landscape image is illustrative."
          style={styles.mapFeature}
        >
          <Image source={require('../../assets/images/garhwal-road.jpg')} accessible={false} resizeMode="cover" style={styles.corridorPhoto} />
          <View style={styles.mapFeatureCaption}>
            <View style={styles.statusCopy}>
              <Text style={styles.mapBannerTitle}>Corridor map</Text>
              <Text style={styles.mapBannerSub}>Road closures, sensors and detours</Text>
            </View>
            <View style={styles.mapArrow}><ArrowUpRight size={21} color={colors.primary} /></View>
          </View>
        </AnimatedPressable>

        <View style={styles.sectionBlock}>
          <View style={styles.sectionPadHeader}>
            <SectionHeader
              title="Sensor activity"
              icon={<Cpu size={14} color={colors.primary} />}
              actionLabel="Inspect Nodes"
              onAction={() =>
                router.push(
                  isStaffRole(profile?.role)
                    ? ('/ops' as any)
                    : nodes[0]
                      ? (`/node/${nodes[0].id}` as any)
                      : ('/map' as any)
                )
              }
            />
          </View>

          {recentEvents.length > 0 ? (
            recentEvents.slice(0, 1).map((ev) => {
              const matchedNode = nodes.find(
                (n) => n.id === ev.nodeId || n.nodeCode === ev.nodeId
              );
              const matchingIncident = incidents.find(
                (i) =>
                  i.primarySensorEventId === ev.id ||
                  (i.locationLabel && matchedNode && i.locationLabel.includes(matchedNode.nodeCode))
              );

              return (
                <EventStreamRow
                  key={ev.id}
                  event={ev}
                  nodeCode={matchedNode?.nodeCode || ev.nodeId || 'Unknown sensor'}
                  locationLabel={matchedNode?.installationLocation || 'Location unavailable'}
                  verificationStatus={
                    matchingIncident ? matchingIncident.status.replace(/_/g, ' ') : 'UNDER REVIEW'
                  }
                  onInspect={matchingIncident || matchedNode ? () => {
                    if (matchingIncident) {
                      router.push(`/incident/${matchingIncident.id}` as any);
                    } else if (matchedNode) {
                      router.push(`/node/${matchedNode.id}` as any);
                    }
                  } : undefined}
                />
              );
            })
          ) : null}

          {/* Always surface active node hardware telemetry cards */}
          {nodes.length > 0 && recentEvents.length === 0 ? (
            nodes.slice(0, 1).map((node) => (
              <SensorNodeTableRow
                key={node.id}
                node={node}
                onPress={() => router.push(`/node/${node.id}` as any)}
              />
            ))
          ) : recentEvents.length === 0 ? (
            <View style={styles.nominalTelemetryRow}>
              <View style={styles.nominalLeft}>
                <View style={styles.nominalCodeRow}>
                  <Text style={styles.nominalNodeMono}>Sensor feed</Text>
                  <StatusBadge label="AWAITING UPLINK" tone="unknown" />
                </View>
                <Text style={styles.nominalDesc}>
                  There are no recent sensor updates.
                </Text>
              </View>
            </View>
          ) : null}
        </View>

        {/* 7. Community Reports (Secondary Fallback) */}
        {communityIncidents.length > 0 ? (
          <View style={styles.sectionBlock}>
            <View style={styles.sectionPadHeader}>
              <SectionHeader
                title="Community reports"
                icon={<Users size={14} color={colors.warning} />}
                actionLabel="All Reports"
                onAction={() => router.push('/community' as any)}
              />
            </View>

            {communityIncidents.slice(0, 2).map((inc) => (
              <AnimatedPressable
                key={inc.id}
                onPress={() => router.push(`/incident/${inc.id}` as any)}
                style={styles.communityRow}
              >
                <View style={{ flex: 1, paddingRight: Spacing.sm }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.commRef}>{inc.incidentReference}</Text>
                    <StatusBadge label="CITIZEN FALLBACK" tone="warning" showDot={false} />
                  </View>
                  <Text style={styles.commTitle} numberOfLines={1}>
                    {inc.title}
                  </Text>
                  <Text style={styles.commDesc} numberOfLines={2}>
                    {inc.description}
                  </Text>
                </View>
                <View style={styles.commInspectBtn}>
                  <Text style={styles.commInspectText}>Review</Text>
                  <ChevronRight size={14} color={colors.primary} />
                </View>
              </AnimatedPressable>
            ))}
          </View>
        ) : null}
      </ScrollView>

      <BottomTabBar role={profile?.role} />
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: colors.background,
    },
    scroll: {
      flex: 1,
    },
    content: {
      alignSelf: 'center',
      width: '100%',
      maxWidth: 760,
      paddingBottom: Spacing.xl,
    },
    overview: { paddingHorizontal: Spacing.md, paddingTop: Spacing.lg, gap: Spacing.sm },
    heroTitle: {
      fontSize: 33,
      lineHeight: 39,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
      letterSpacing: -1.3,
    },
    statusBand: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: Spacing.sm,
      padding: Spacing.sm,
      borderRadius: 12,
      borderLeftWidth: 4,
      borderLeftColor: colors.primary,
    },
    statusCopy: { flex: 1 },
    statusTitle: { fontSize: 15, fontWeight: Typography.weight.bold, marginBottom: 2 },
    heroSub: {
      fontSize: Typography.size.body,
      color: colors.textSecondary,
      lineHeight: 22,
    },
    emergencyAlertBanner: { flexDirection: 'row', minHeight: 44, alignItems: 'center', justifyContent: 'space-between' },
    alertBannerHeading: { fontSize: 14, fontWeight: Typography.weight.bold, color: colors.danger },
    actionRow: {
      flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs,
      marginHorizontal: Spacing.md, marginVertical: Spacing.md,
    },
    emergencyBtn: {
      flex: 1, minWidth: 140, minHeight: 48, flexDirection: 'row',
      alignItems: 'center', justifyContent: 'center', gap: 6, padding: Spacing.xs,
      backgroundColor: colors.dangerSolid, borderRadius: 24,
    },
    emergencyBtnText: { fontSize: 14, fontWeight: Typography.weight.bold, color: '#FFFFFF', flexShrink: 1 },
    reportBtn: {
      flex: 1, minWidth: 140, minHeight: 48, flexDirection: 'row',
      alignItems: 'center', justifyContent: 'center', gap: 6, padding: Spacing.xs,
      borderWidth: 1, borderColor: colors.primaryBorder, borderRadius: 24,
    },
    reportBtnText: { fontSize: 14, fontWeight: Typography.weight.bold, color: colors.textPrimary, flexShrink: 1 },
    sectionBlock: {
      marginTop: Spacing.lg,
      paddingTop: Spacing.md,
      borderTopWidth: 1,
      borderTopColor: colors.divider,
    },
    sectionPadHeader: {
      paddingHorizontal: Spacing.md,
    },
    nominalTelemetryRow: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.divider,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginHorizontal: Spacing.md,
      padding: Spacing.md,
    },
    nominalLeft: {
      flex: 1,
    },
    nominalCodeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.xs,
      marginBottom: 6,
    },
    nominalNodeMono: {
      fontFamily: Typography.fontFamily.mono,
      fontSize: Typography.size.bodySm,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
    },
    nominalDesc: {
      fontSize: Typography.size.caption,
      color: colors.textSecondary,
      lineHeight: 18,
    },
    mapFeature: { marginHorizontal: Spacing.md, paddingBottom: Spacing.md, borderBottomWidth: 1, borderBottomColor: colors.divider },
    corridorPhoto: { width: '100%', height: 160, borderRadius: 16 },
    mapFeatureCaption: {
      flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.sm,
    },
    mapBannerTitle: { fontSize: 19, fontWeight: Typography.weight.bold, color: colors.textPrimary },
    mapBannerSub: { fontSize: Typography.size.caption, color: colors.textSecondary, marginTop: 3 },
    mapArrow: {
      width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
      backgroundColor: colors.primarySoft,
    },
    communityRow: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.divider,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginHorizontal: Spacing.md,
      marginBottom: Spacing.xs,
      padding: Spacing.sm,
    },
    commRef: {
      fontFamily: Typography.fontFamily.mono,
      fontSize: Typography.size.micro,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
    },
    commTitle: {
      fontSize: Typography.size.bodySm,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
      marginTop: 4,
    },
    commDesc: {
      fontSize: Typography.size.caption,
      color: colors.textSecondary,
      marginTop: 2,
      lineHeight: 16,
    },
    commInspectBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      paddingHorizontal: 10,
      paddingVertical: 7,
    },
    commInspectText: {
      fontSize: 11,
      fontWeight: Typography.weight.bold,
      color: colors.primary,
    },
  });
}

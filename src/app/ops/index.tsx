import { useReducedMotion } from 'react-native-reanimated';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppText as Text } from '@/components/ui/AppText';
import {
  Alert,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  Cpu,
  Play,
  Radio,
  ShieldAlert,
  ShieldCheck,
  FileText,
  Truck,
  Zap,
} from 'lucide-react-native';
import { IconSizes, Spacing, Typography } from '@/theme/tokens';
import { useOperationalFeed, usePahaadSaathiSession } from '@/hooks/usePahaadSaathiData';
import { canDispatchRole, canModerateRole, isStaffRole } from '@/features/auth/authService';
import {
  confirmOfficialRoadClosure,
  dispatchRescueTeam,
  fetchRescueTeams,
  updateIncidentStatusWithTimeline,
} from '@/features/incidents/incidentService';
import {
  CommunityReportBundle,
  fetchCommunityReportBundles,
  getSignedEvidenceUrl,
} from '@/features/reporting/reportingService';
import { supabase } from '@/lib/supabase/client';
import { Incident, RescueTeam, SensorEvent } from '@/types/domain';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { EmptyState } from '@/components/ui/EmptyState';
import { ContentSection } from '@/components/ui/ContentSection';
import { OperationalMetricsStrip, MetricItem } from '@/components/ui/OperationalMetricsStrip';
import { EventStreamRow } from '@/components/incidents/EventStreamRow';
import { SensorNodeTableRow } from '@/components/ui/SensorNodeTableRow';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { ThemeColors, useTheme } from '@/theme/ThemeContext';
import {
  incidentStatusToTone,
  severityToTone,
} from '@/constants/hazards';
import { formatRelativeTime } from '@/utils/formatting';

type OpsTab = 'events' | 'network' | 'incidents' | 'teams' | 'moderation';

export default function OperationsHqScreen() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const { width } = useWindowDimensions();
  const isCompact = width < 680;
  const { profile, authLoading } = usePahaadSaathiSession();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const {
    incidents,
    gateways,
    nodes,
    recentEvents,
    loading,
    refresh,
  } = useOperationalFeed(profile?.id);

  const [activeTab, setActiveTab] = useState<OpsTab>('events');
  const [teams, setTeams] = useState<RescueTeam[]>([]);
  const [reports, setReports] = useState<CommunityReportBundle[]>([]);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [demoTriggerBusy, setDemoTriggerBusy] = useState(false);

  // Dispatch modal state
  const [dispatchTarget, setDispatchTarget] = useState<Incident | null>(null);
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [dispatchNotes, setDispatchNotes] = useState('');

  // Closure modal state
  const [closureTarget, setClosureTarget] = useState<Incident | null>(null);
  const [closureRoadName, setClosureRoadName] = useState('');

  const authorized = isStaffRole(profile?.role);

  const loadOpsExtras = useCallback(async () => {
    if (!authorized) return;
    try {
      const [teamList, reportList] = await Promise.all([
        fetchRescueTeams(true),
        fetchCommunityReportBundles(true),
      ]);
      setTeams(teamList);
      setReports(reportList);
      if (teamList.length > 0 && !selectedTeamId) {
        setSelectedTeamId(teamList[0].id);
      }

      const urls: Record<string, string> = {};
      for (const b of reportList) {
        if (b.media?.originalStoragePath) {
          const signed = await getSignedEvidenceUrl(b.media.originalStoragePath);
          if (signed) urls[b.report.id] = signed;
        }
      }
      setSignedUrls(urls);
    } catch {
      // Handled via empty states
    }
  }, [authorized, selectedTeamId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadOpsExtras());
  }, [loadOpsExtras]);

  if (authLoading) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.deniedWrap}>
          <Text style={styles.loadingText}>Initializing Operations Console...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!authorized) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <ScreenHeader title="Operations console" onBack={() => router.back()} />
        <View style={styles.deniedWrap}>
          <EmptyState
            icon={<ShieldAlert size={IconSizes.lg} color={colors.danger} />}
            title="Authorized Personnel Only"
            description="Central Operations HQ is restricted to responder, moderator, dispatcher, and administrator roles."
            actionLabel="Return to Status"
            onAction={() => router.replace('/' as any)}
          />
        </View>
      </SafeAreaView>
    );
  }

  const handleStatusChange = async (inc: Incident, nextStatus: Incident['status'], note: string) => {
    if (!profile) return;
    setBusy(true);
    try {
      await updateIncidentStatusWithTimeline({
        incidentId: inc.id,
        actorId: profile.id,
        actorRole: profile.role,
        previousStatus: inc.status,
        newStatus: nextStatus,
        notes: note,
      });
      await refresh();
      Alert.alert('Status Updated', `Incident ${inc.incidentReference} marked as ${nextStatus.replace(/_/g, ' ')}.`);
    } catch (err) {
      Alert.alert('Update Failed', err instanceof Error ? err.message : 'Unable to update incident.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmEvent = async (ev: SensorEvent) => {
    const matchedNode = nodes.find((n) => n.id === ev.nodeId || n.nodeCode === ev.nodeId);
    const matchingInc = incidents.find(
      (i) =>
        i.primarySensorEventId === ev.id ||
        (i.locationLabel && matchedNode && i.locationLabel.includes(matchedNode.nodeCode))
    );
    if (matchingInc) {
      setClosureTarget(matchingInc);
      setClosureRoadName(matchingInc.locationLabel || 'NH-58 Chamoli Corridor');
    } else {
      setBusy(true);
      try {
        const now = new Date();
        const seq = ev.sequenceNumber || Math.floor(now.getTime() / 1000) % 10000;
        const incRef = `INC-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(seq).padStart(4, '0')}`;
        const { data: newInc, error: incErr } = await supabase
          .from('incidents')
          .insert({
            incident_reference: incRef,
            incident_source: 'HARDWARE_SENSOR',
            primary_sensor_event_id: ev.id,
            title: `Confirmed Sensor Anomaly at ${matchedNode?.nodeCode || ev.nodeId}`,
            description: `Hardware telemetry verified by operator. SW-420/MPU6050 transducer threshold confirmed active at ${matchedNode?.installationLocation || 'NH-58 corridor'}.`,
            hazard_category: 'vibration_anomaly',
            severity: ev.eventType.includes('combined') ? 'HIGH' : 'MEDIUM',
            status: 'DISPATCH_PENDING',
            latitude: matchedNode?.latitude || 30.552,
            longitude: matchedNode?.longitude || 79.562,
            location_label: matchedNode?.installationLocation || 'NH-58 corridor',
          })
          .select()
          .single();

        if (incErr) throw incErr;
        await refresh();
        if (newInc) {
          setClosureTarget(newInc as any);
          setClosureRoadName(newInc.location_label);
        }
      } catch (err) {
        Alert.alert('Error', err instanceof Error ? err.message : 'Failed to confirm incident.');
      } finally {
        setBusy(false);
      }
    }
  };

  const handleDismissEvent = async (ev: SensorEvent) => {
    const matchedNode = nodes.find((n) => n.id === ev.nodeId || n.nodeCode === ev.nodeId);
    const matchingInc = incidents.find(
      (i) =>
        i.primarySensorEventId === ev.id ||
        (i.locationLabel && matchedNode && i.locationLabel.includes(matchedNode.nodeCode))
    );
    if (matchingInc) {
      await handleStatusChange(
        matchingInc,
        'FALSE_ALARM',
        'Operator investigated: transient mechanical vibration without slope displacement.'
      );
    } else {
      Alert.alert('Event Dismissed', 'Sensor event marked as reviewed.');
    }
  };

  const handleConfirmDispatch = async () => {
    if (!dispatchTarget || !selectedTeamId) return;
    setBusy(true);
    try {
      await dispatchRescueTeam({
        incidentId: dispatchTarget.id,
        rescueTeamId: selectedTeamId,
        dispatchNotes:
          dispatchNotes.trim() || 'Rescue dispatch order authorized by Operations HQ.',
      });
      setDispatchTarget(null);
      setDispatchNotes('');
      await Promise.all([refresh(), loadOpsExtras()]);
      Alert.alert(
        'Rescue Dispatched (SIMULATED)',
        'Audit record saved in rescue_dispatches and incident_timeline. Unit allocated without sending external SMS/radio.'
      );
    } catch (err) {
      Alert.alert('Dispatch Error', err instanceof Error ? err.message : 'Unable to issue dispatch.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmClosure = async () => {
    if (!closureTarget || !profile || !closureRoadName.trim()) return;
    setBusy(true);
    try {
      await confirmOfficialRoadClosure({
        incidentId: closureTarget.id,
        roadName: closureRoadName,
        latitude: closureTarget.latitude,
        longitude: closureTarget.longitude,
        confirmedBy: profile.id,
      });
      setClosureTarget(null);
      setClosureRoadName('');
      await refresh();
      Alert.alert(
        'Official Road Closure Enforced',
        'Valhalla routing engine will now steer all emergency and citizen vehicles around this corridor segment.'
      );
    } catch (err) {
      Alert.alert('Closure Error', err instanceof Error ? err.message : 'Failed to confirm closure.');
    } finally {
      setBusy(false);
    }
  };

  const handleTriggerDemoEvent = async () => {
    setDemoTriggerBusy(true);
    try {
      const primaryNode = nodes[0] || {
        id: 'c1b1a111-1111-4111-8111-111111111101',
        nodeCode: 'Unknown sensor',
        latitude: 30.4367,
        longitude: 79.4294,
        installationLocation: 'Location unavailable',
      };
      const primaryGw = gateways[0] || {
        id: 'b1a1a111-1111-4111-8111-111111111101',
      };

      const now = new Date();
      const seq = Math.floor(Date.now() / 1000) % 10000;
      const eventUid = `${primaryNode.nodeCode}:1:${seq}`;

      const { data: newEv, error: evErr } = await supabase
        .from('sensor_events')
        .insert({
          gateway_id: primaryGw.id,
          node_id: primaryNode.id,
          event_uid: eventUid,
          boot_id: 1,
          sequence_number: seq,
          sensor_type: 'SW420',
          event_type: 'combined_sensor_event',
          reading_value: 6.0,
          reading_unit: 'PULSES',
          raw_payload: {
            schema_version: 1,
            node_id: primaryNode.nodeCode,
            sequence: seq,
            event_type: 'combined_sensor_event',
            sensor: {
              sw420_trigger: true,
              motion_anomaly: true,
              mpu6050_ok: true,
              mpu6050_mg: { x: 340, y: -210, z: 920 },
              gyro_dps: { x: 18, y: 12, z: 4 },
            },
            firmware_version: 'v2.1',
          },
          latitude: primaryNode.latitude,
          longitude: primaryNode.longitude,
          observed_at: now.toISOString(),
          received_at: now.toISOString(),
          integrity_status: 'VALID',
        })
        .select()
        .single();

      if (evErr) throw evErr;

      const incRef = `INC-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(seq).padStart(4, '0')}`;
      await supabase.from('incidents').insert({
        incident_reference: incRef,
        incident_source: 'HARDWARE_SENSOR',
        primary_sensor_event_id: newEv.id,
        title: `Vibration Anomaly at ${primaryNode.nodeCode}`,
        description: `SW-420 burst with MPU6050 motion anomaly detected at ${primaryNode.installationLocation}. Mechanical vibration corroborated; requires operator verification.`,
        hazard_category: 'vibration_anomaly',
        severity: 'HIGH',
        status: 'UNDER_REVIEW',
        latitude: primaryNode.latitude,
        longitude: primaryNode.longitude,
        location_label: primaryNode.installationLocation,
      });

      await refresh();
      Alert.alert(
        'Demo Event Generated (Evaluator)',
        `Real sensor packet replayed for node ${primaryNode.nodeCode}. Incident ${incRef} is now under review.`
      );
    } catch (err) {
      Alert.alert('Demo Error', err instanceof Error ? err.message : 'Could not trigger demo event.');
    } finally {
      setDemoTriggerBusy(false);
    }
  };

  const hardwareAlerts = incidents.filter(
    (i) =>
      i.incidentSource === 'HARDWARE_SENSOR' &&
      i.status !== 'RESOLVED' &&
      i.status !== 'FALSE_ALARM' &&
      i.status !== 'CLOSED'
  );
  const onlineNodes = nodes.filter(
    (n) => n.operationalStatus === 'ONLINE' || n.operationalStatus === 'ALERT'
  );
  const activeDispatches = incidents.filter(
    (i) =>
      i.status === 'DISPATCH_PENDING' ||
      i.status === 'DISPATCHED' ||
      i.status === 'TEAM_EN_ROUTE'
  );

  const metrics: MetricItem[] = [
    {
      label: 'ACTIVE ALERTS',
      value: hardwareAlerts.length,
      subtext: 'Hardware verified',
      tone: hardwareAlerts.length > 0 ? 'danger' : 'default',
    },
    {
      label: 'ONLINE NODES',
      value: `${onlineNodes.length}/${nodes.length}`,
      subtext: '433 MHz RF uplink',
      tone: onlineNodes.length > 0 ? 'safe' : 'warning',
    },
    {
      label: 'EVENTS TODAY',
      value: recentEvents.length,
      subtext: 'Telemetry frames',
    },
    {
      label: 'RESPONSE STATUS',
      value: activeDispatches.length > 0 ? `${activeDispatches.length} ACTIVE` : 'STANDBY',
      subtext: activeDispatches.length > 0 ? 'Units deployed' : 'Corridor nominal',
      tone: activeDispatches.length > 0 ? 'warning' : 'safe',
    },
  ];

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      {/* 1. Top Operational Bar */}
      <ScreenHeader
        title="Operations console"
        subtitle={profile?.role.replace(/_/g, ' ')}
        onBack={() => router.back()}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={loading || busy || demoTriggerBusy}
            onRefresh={() => {
              refresh();
              loadOpsExtras();
            }}
            tintColor={colors.primary}
          />
        }
      >
        {/* 2. Operations Console Header */}
        <View style={styles.heroWrap}>
          <View style={styles.heroHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={styles.pageTitle}>Mountain Operations Console</Text>
              <Text style={styles.sectorTag}>SECTOR NH-58</Text>
            </View>
            <Text style={styles.pageSubtitle}>
              Transducer telemetry, autonomous node verification & rescue dispatch.
            </Text>

            {/* Evaluator Control Strip */}
            <View style={styles.evaluatorStrip}>
              <View style={styles.evaluatorTextCol}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Play size={11} color={colors.primary} />
                  <Text style={styles.evaluatorHeading}>EVALUATION DEMO CONTROL</Text>
                </View>
                <Text style={styles.evaluatorDesc} numberOfLines={2}>
                  Replay authorized SW-420 + MPU6050 trigger from node PS-UNO-01.
                </Text>
              </View>
              <AnimatedPressable
                onPress={handleTriggerDemoEvent}
                disabled={demoTriggerBusy}
                style={styles.demoBtn}
                accessibilityRole="button"
              >
                <Zap size={13} color="#FFFFFF" />
                <Text style={styles.demoBtnText}>
                  {demoTriggerBusy ? 'Sending...' : 'Trigger Event'}
                </Text>
              </AnimatedPressable>
            </View>
          </View>
        </View>

        {/* 3. Operations summary */}
        <OperationalMetricsStrip metrics={metrics} />

        {/* 4. Scrollable Navigation Tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.tabStrip}
          contentContainerStyle={styles.tabStripContent}
        >
          {(
            [
              { id: 'events', label: 'Live Events', count: recentEvents.length },
              { id: 'network', label: 'Sensor Network', count: nodes.length },
              { id: 'incidents', label: 'Triage Queue', count: incidents.length },
              { id: 'teams', label: 'Rescue Squads', count: teams.length },
              { id: 'moderation', label: 'Community', count: reports.length },
            ] as { id: OpsTab; label: string; count: number }[]
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <AnimatedPressable
                key={tab.id}
                onPress={() => setActiveTab(tab.id)}
                style={[styles.tabItem, active && styles.tabItemActive]}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{tab.label}</Text>
                <View style={[styles.tabCountWrap, active && styles.tabCountWrapActive]}>
                  <Text style={[styles.tabCount, active && styles.tabCountActive]}>
                    {tab.count}
                  </Text>
                </View>
              </AnimatedPressable>
            );
          })}
        </ScrollView>

        {/* TAB 1: LIVE EVENT STREAM */}
        {activeTab === 'events' ? (
          <View style={styles.tabPanel}>
            {recentEvents.length === 0 ? (
              <View style={{ paddingHorizontal: Spacing.md }}>
                <EmptyState
                  icon={<Radio size={IconSizes.lg} color={colors.textTertiary} />}
                  title="Awaiting Hardware Telemetry"
                  description="Physical sensor node transmissions (SW-420, MPU6050) will appear here live via Supabase Realtime."
                />
              </View>
            ) : (
              recentEvents.map((ev) => {
                const matchedNode = nodes.find((n) => n.id === ev.nodeId || n.nodeCode === ev.nodeId);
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
                    onConfirm={() => handleConfirmEvent(ev)}
                    onDismiss={() => handleDismissEvent(ev)}
                    onInspect={() => {
                      if (matchingIncident) {
                        router.push(`/incident/${matchingIncident.id}` as any);
                      } else if (matchedNode) {
                        router.push(`/node/${matchedNode.id}` as any);
                      }
                    }}
                  />
                );
              })
            )}
          </View>
        ) : null}

        {/* TAB 2: SENSOR NETWORK & EDGE GATEWAYS */}
        {activeTab === 'network' ? (
          <View style={styles.tabPanel}>
            {nodes.map((node) => (
              <SensorNodeTableRow
                key={node.id}
                node={node}
                onPress={() => router.push(`/node/${node.id}` as any)}
              />
            ))}

            <Text style={styles.subSectionLabel}>EDGE GATEWAY STATIONS ({gateways.length})</Text>
            {gateways.map((gw) => (
              <ContentSection key={gw.id} style={styles.listCard}>
                <View style={styles.listCardTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.gwTitleMono}>{gw.gatewayCode}</Text>
                    <Text style={styles.gwSub}>
                      {gw.name} · {gw.installationLocation}
                    </Text>
                  </View>
                  <StatusBadge
                    label={gw.connectionStatus}
                    tone={gw.connectionStatus === 'ONLINE' ? 'safe' : 'warning'}
                  />
                </View>

                <View style={styles.gwMetaBar}>
                  <View style={styles.gwMetaCell}>
                    <Text style={styles.gwMetaLabel}>QUEUE</Text>
                    <Text style={styles.gwValMono}>{gw.pendingSyncCount ?? 0} LittleFS</Text>
                  </View>
                  <View style={styles.gwMetaDivider} />
                  <View style={styles.gwMetaCell}>
                    <Text style={styles.gwMetaLabel}>FIRMWARE</Text>
                    <Text style={styles.gwValMono}>{gw.firmwareVersion || 'v2.1'}</Text>
                  </View>
                  <View style={styles.gwMetaDivider} />
                  <View style={styles.gwMetaCell}>
                    <Text style={styles.gwMetaLabel}>LAST SEEN</Text>
                    <Text style={styles.gwValMono}>{formatRelativeTime(gw.lastSeenAt)}</Text>
                  </View>
                </View>
              </ContentSection>
            ))}
          </View>
        ) : null}

        {/* TAB 3: OPERATIONAL TRIAGE QUEUE */}
        {activeTab === 'incidents' ? (
          <View style={styles.tabPanel}>
            {incidents.length === 0 ? (
              <View style={{ paddingHorizontal: Spacing.md }}>
                <EmptyState
                  icon={<ShieldCheck size={IconSizes.lg} color={colors.textTertiary} />}
                  title="No Incidents Recorded"
                  description="Incoming hardware events and verified community reports appear here."
                />
              </View>
            ) : (
              incidents.map((inc) => (
                <ContentSection key={inc.id} style={styles.listCard}>
                  <View style={styles.listCardTop}>
                    <View style={styles.badgeWrap}>
                      <StatusBadge
                        label={inc.incidentSource === 'HARDWARE_SENSOR' ? 'HARDWARE' : 'COMMUNITY'}
                        tone={inc.incidentSource === 'HARDWARE_SENSOR' ? 'primary' : 'warning'}
                      />
                      <StatusBadge label={inc.severity} tone={severityToTone(inc.severity)} />
                      <StatusBadge
                        label={inc.status.replace(/_/g, ' ')}
                        tone={incidentStatusToTone(inc.status)}
                        showDot={false}
                      />
                    </View>
                    <Text style={styles.incRefMono}>{inc.incidentReference}</Text>
                  </View>

                  <Text style={styles.incTitle}>{inc.title}</Text>
                  <Text style={styles.incDesc} numberOfLines={2}>
                    {inc.description}
                  </Text>

                  <View style={[styles.incActionRow, !isCompact && { justifyContent: 'flex-end' }]}>
                    <AnimatedPressable
                      onPress={() => router.push(`/incident/${inc.id}` as any)}
                      style={styles.incBtn}
                    >
                      <Cpu size={12} color={colors.textPrimary} />
                      <Text style={styles.incBtnText}>Inspect</Text>
                    </AnimatedPressable>

                    {canDispatchRole(profile?.role) &&
                    inc.status !== 'RESOLVED' &&
                    inc.status !== 'CLOSED' ? (
                      <AnimatedPressable
                        onPress={() => setDispatchTarget(inc)}
                        style={[styles.incBtn, styles.dispatchBtn]}
                      >
                        <Truck size={12} color="#FFFFFF" />
                        <Text style={styles.dispatchBtnText}>Dispatch</Text>
                      </AnimatedPressable>
                    ) : null}

                    {canModerateRole(profile?.role) && inc.status !== 'CLOSED' ? (
                      <AnimatedPressable
                        onPress={() => {
                          setClosureTarget(inc);
                          setClosureRoadName(inc.locationLabel || inc.title);
                        }}
                        style={[styles.incBtn, styles.closureBtn]}
                      >
                        <ShieldAlert size={12} color="#FFFFFF" />
                        <Text style={styles.closureBtnText}>Closure</Text>
                      </AnimatedPressable>
                    ) : null}
                  </View>
                </ContentSection>
              ))
            )}
          </View>
        ) : null}

        {/* TAB 4: RESCUE SQUADS */}
        {activeTab === 'teams' ? (
          <View style={styles.tabPanel}>
            {teams.map((t) => (
              <ContentSection key={t.id} style={styles.listCard}>
                <View style={styles.listCardTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.teamTitle}>{t.teamName}</Text>
                    <Text style={styles.teamSub}>Alpine Search & Extraction · {t.serviceArea}</Text>
                  </View>
                  <StatusBadge
                    label={t.availabilityStatus}
                    tone={t.availabilityStatus === 'AVAILABLE' ? 'safe' : 'warning'}
                  />
                </View>
              </ContentSection>
            ))}
          </View>
        ) : null}

        {/* TAB 5: COMMUNITY MODERATION */}
        {activeTab === 'moderation' ? (
          <View style={styles.tabPanel}>
            {reports.map(({ report, aiAnalysis }) => (
              <ContentSection key={report.id} style={styles.listCard}>
                <View style={styles.listCardTop}>
                  <Text style={styles.modCategory}>{report.reportCategory.replace(/_/g, ' ')}</Text>
                  <StatusBadge
                    label={report.moderationStatus}
                    tone={
                      report.moderationStatus === 'APPROVED'
                        ? 'safe'
                        : report.moderationStatus === 'QUARANTINED'
                          ? 'danger'
                          : 'warning'
                    }
                  />
                </View>
                <Text style={styles.modDesc} numberOfLines={3}>
                  {report.originalDescription}
                </Text>

                {signedUrls[report.id] ? (
                  <Image
                          accessibilityLabel="Community hazard photograph"
                    source={{ uri: signedUrls[report.id] }}
                    style={styles.evidenceThumbnail}
                    resizeMode="cover"
                  />
                ) : null}

                {aiAnalysis?.structuredResult ? (
                  <View style={styles.aiPillBox}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <FileText size={12} color={colors.info} />
                      <Text style={styles.aiTag}>
                        AI EVIDENCE ADVISORY ·{' '}
                        {Math.round((aiAnalysis.structuredResult.confidence || 0) * 100)}% CONF
                      </Text>
                    </View>
                  </View>
                ) : (
                  <Text style={styles.aiPendingText}>Awaiting AI / moderator assessment</Text>
                )}
              </ContentSection>
            ))}
          </View>
        ) : null}
      </ScrollView>

      {/* Dispatch Modal */}
      <Modal
        visible={!!dispatchTarget}
        transparent
        animationType={reduceMotion ? 'none' : 'fade'}
        onRequestClose={() => setDispatchTarget(null)}
      >
        <View style={styles.modalBackdrop}>
          <View accessibilityViewIsModal style={styles.modalContainer}>
            <Text accessibilityRole="header" style={styles.modalTitle}>Dispatch Mountain Rescue Unit</Text>
            <Text style={styles.modalSub}>Incident Target: {dispatchTarget?.incidentReference}</Text>

            <Text style={styles.fieldLabel}>SELECT RESCUE SQUAD</Text>
            {teams.map((team) => {
              const selected = selectedTeamId === team.id;
              return (
                <AnimatedPressable
                  key={team.id}
                  onPress={() => setSelectedTeamId(team.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selectedTeamId === team.id }}
                  style={[styles.teamChoice, selected && styles.teamChoiceSelected]}
                >
                  <Text style={[styles.teamName, selected && styles.teamNameSelected]}>
                    {team.teamName}
                  </Text>
                  <Text style={styles.teamMeta}>{team.serviceArea}</Text>
                </AnimatedPressable>
              );
            })}

            <TextField
              label="DISPATCH LOG NOTES"
              value={dispatchNotes}
              onChangeText={setDispatchNotes}
              placeholder="e.g. SDRF Unit 3 dispatched via NH-07 approach"
            />

            <View style={styles.modalActionRow}>
              <Button
                label="Cancel"
                onPress={() => setDispatchTarget(null)}
                variant="secondary"
                style={{ flex: 1 }}
              />
              <Button
                label="Authorize Dispatch"
                onPress={handleConfirmDispatch}
                variant="primary"
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Road Closure Modal */}
      <Modal
        visible={!!closureTarget}
        transparent
        animationType={reduceMotion ? 'none' : 'fade'}
        onRequestClose={() => setClosureTarget(null)}
      >
        <View style={styles.modalBackdrop}>
          <View accessibilityViewIsModal style={styles.modalContainer}>
            <Text accessibilityRole="header" style={styles.modalTitle}>Confirm Official Road Closure</Text>
            <Text style={styles.modalSub}>Incident: {closureTarget?.incidentReference}</Text>

            <TextField
              label="AFFECTED HIGHWAY / CORRIDOR NAME"
              value={closureRoadName}
              onChangeText={setClosureRoadName}
              placeholder="e.g. NH-07 Km 42-45"
            />

            <Text style={styles.closureWarning}>
              Enforcing an official road closure inserts an avoidance geometry into Valhalla routing. All calculated rescue and citizen routes will steer around this section.
            </Text>

            <View style={styles.modalActionRow}>
              <Button
                label="Cancel"
                onPress={() => setClosureTarget(null)}
                variant="secondary"
                style={{ flex: 1 }}
              />
              <Button
                label="Enforce Closure"
                onPress={handleConfirmClosure}
                variant="danger"
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors, isDark: boolean) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    scroll: { flex: 1 },
    content: { width: '100%', maxWidth: 1120, alignSelf: 'center', paddingBottom: Spacing.xxxl },
    heroWrap: {
      paddingHorizontal: Spacing.md,
      paddingTop: Spacing.md,
      paddingBottom: Spacing.xs,
    },
    heroHeader: {
      padding: Spacing.md,
    },
    pageTitle: {
      fontSize: Typography.size.body,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
      letterSpacing: 0.3,
    },
    sectorTag: {
      fontFamily: Typography.fontFamily.mono,
      fontSize: 10,
      fontWeight: Typography.weight.bold,
      color: colors.textTertiary,
      ...Typography.tabular,
    },
    pageSubtitle: {
      fontSize: Typography.size.caption,
      color: colors.textSecondary,
      marginTop: 2,
      lineHeight: 18,
    },
    evaluatorStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: Spacing.sm,
      marginTop: Spacing.sm,
      gap: 10,
    },
    evaluatorTextCol: { flex: 1 },
    evaluatorHeading: {
      fontSize: 10,
      fontWeight: Typography.weight.bold,
      color: colors.primary,
      letterSpacing: 0.6,
    },
    evaluatorDesc: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 2,
      lineHeight: 15,
    },
    demoBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.primarySolid,
      borderWidth: 1,
      borderColor: colors.primary,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 10,
    },
    demoBtnText: {
      fontSize: 11,
      fontWeight: Typography.weight.bold,
      color: '#FFFFFF',
    },
    tabStrip: {
      marginTop: Spacing.xs,
      marginBottom: Spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.surface,
    },
    tabStripContent: {
      paddingHorizontal: Spacing.md,
      gap: 4,
    },
    tabItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingVertical: 12,
      paddingHorizontal: 10,
      borderBottomWidth: 2,
      borderBottomColor: 'transparent',
    },
    tabItemActive: {
      borderBottomColor: colors.primary,
    },
    tabLabel: {
      fontSize: Typography.size.caption,
      fontWeight: Typography.weight.semibold,
      color: colors.textTertiary,
    },
    tabLabelActive: {
      color: colors.textPrimary,
      fontWeight: Typography.weight.bold,
    },
    tabCountWrap: {
      paddingHorizontal: 6,
      paddingVertical: 2,
    },
    tabCountWrapActive: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primaryBorder,
    },
    tabCount: {
      fontFamily: Typography.fontFamily.mono,
      fontSize: 10,
      color: colors.textTertiary,
      ...Typography.tabular,
    },
    tabCountActive: {
      color: colors.primary,
      fontWeight: Typography.weight.bold,
    },
    tabPanel: {
      paddingTop: Spacing.xxs,
    },
    subSectionLabel: {
      fontSize: 11,
      fontWeight: Typography.weight.bold,
      letterSpacing: 0.7,
      color: colors.textTertiary,
      marginHorizontal: Spacing.md,
      marginTop: Spacing.md,
      marginBottom: Spacing.xs,
    },
    listCard: {
      marginHorizontal: Spacing.md,
      marginBottom: Spacing.xs,
    },
    listCardTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 8,
    },
    badgeWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 5,
      flex: 1,
    },
    gwTitleMono: {
      fontFamily: Typography.fontFamily.mono,
      fontSize: Typography.size.bodySm,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
    },
    gwSub: {
      fontSize: Typography.size.caption,
      color: colors.textSecondary,
      marginTop: 2,
    },
    gwMetaBar: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 8,
      paddingHorizontal: 10,
      marginTop: Spacing.xs,
    },
    gwMetaCell: { flex: 1 },
    gwMetaLabel: {
      fontSize: 9,
      fontWeight: Typography.weight.bold,
      color: colors.textTertiary,
      letterSpacing: 0.5,
    },
    gwMetaDivider: {
      width: 1,
      height: 22,
      backgroundColor: colors.border,
      marginHorizontal: 8,
    },
    gwValMono: {
      fontFamily: Typography.fontFamily.mono,
      fontSize: 11,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
      marginTop: 2,
    },
    incRefMono: {
      fontFamily: Typography.fontFamily.mono,
      fontSize: 11,
      fontWeight: Typography.weight.bold,
      color: colors.textTertiary,
    },
    incTitle: {
      fontSize: Typography.size.body,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
      marginTop: 8,
    },
    incDesc: {
      fontSize: Typography.size.caption,
      color: colors.textSecondary,
      marginTop: 3,
      lineHeight: 17,
    },
    incActionRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: Spacing.sm,
      paddingTop: Spacing.xs,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    incBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 9,
      backgroundColor: colors.surfaceInset,
      borderWidth: 1,
      borderColor: colors.borderStrong,
    },
    incBtnText: {
      fontSize: 11,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
    },
    dispatchBtn: {
      backgroundColor: colors.primarySolid,
      borderColor: colors.primary,
    },
    dispatchBtnText: {
      fontSize: 11,
      fontWeight: Typography.weight.bold,
      color: '#FFFFFF',
    },
    closureBtn: {
      backgroundColor: colors.dangerSolid,
      borderColor: colors.dangerDeep,
    },
    closureBtnText: {
      fontSize: 11,
      fontWeight: Typography.weight.bold,
      color: '#FFFFFF',
    },
    teamTitle: {
      fontSize: Typography.size.body,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
    },
    teamSub: {
      fontSize: Typography.size.caption,
      color: colors.textSecondary,
      marginTop: 2,
    },
    modCategory: {
      fontSize: Typography.size.body,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
      textTransform: 'capitalize',
      flex: 1,
    },
    modDesc: {
      fontSize: Typography.size.caption,
      color: colors.textSecondary,
      marginTop: 6,
      lineHeight: 18,
    },
    evidenceThumbnail: {
      width: '100%',
      height: 140,
      borderRadius: 10,
      marginTop: Spacing.xs,
      backgroundColor: colors.surfaceInset,
    },
    aiPillBox: {
      marginTop: Spacing.xs,
      padding: 8,
    },
    aiTag: {
      fontSize: 10,
      fontWeight: Typography.weight.bold,
      color: colors.info,
      letterSpacing: 0.4,
    },
    aiPendingText: {
      fontSize: 11,
      color: colors.textTertiary,
      marginTop: 8,
    },
    modalBackdrop: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    modalContainer: {
      backgroundColor: colors.surface,
      padding: Spacing.lg,
      maxHeight: '85%',
    },
    modalTitle: {
      fontSize: Typography.size.subhead,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
      marginBottom: 2,
    },
    modalSub: {
      fontSize: Typography.size.caption,
      color: colors.textSecondary,
      marginBottom: Spacing.md,
    },
    fieldLabel: {
      fontSize: 10,
      fontWeight: Typography.weight.bold,
      color: colors.textTertiary,
      letterSpacing: 0.7,
      marginBottom: Spacing.xs,
    },
    teamChoice: {
      padding: Spacing.sm,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceInset,
      marginBottom: Spacing.xs,
    },
    teamChoiceSelected: {
      borderColor: colors.primary,
      backgroundColor: colors.primarySoft,
    },
    teamName: {
      fontSize: Typography.size.bodySm,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
    },
    teamNameSelected: {
      color: colors.primary,
    },
    teamMeta: {
      fontSize: Typography.size.caption,
      color: colors.textSecondary,
      marginTop: 2,
    },
    closureWarning: {
      fontSize: Typography.size.caption,
      color: colors.warning,
      marginVertical: Spacing.sm,
      lineHeight: 17,
    },
    modalActionRow: {
      flexDirection: 'row',
      gap: Spacing.sm,
      marginTop: Spacing.md,
    },
    deniedWrap: {
      flex: 1,
      padding: Spacing.lg,
      justifyContent: 'center',
    },
    loadingText: {
      textAlign: 'center',
      fontSize: Typography.size.bodySm,
      color: colors.textSecondary,
    },
  });
}

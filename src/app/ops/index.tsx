import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  ChevronLeft,
  Cpu,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react-native';
import { Colors, IconSizes, Radii, Spacing, Typography } from '@/theme/tokens';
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
  linkReportToIncident,
  moderateReportAction,
} from '@/features/reporting/reportingService';
import { Incident, RescueTeam } from '@/types/domain';
import { SurfaceCard } from '@/components/ui/SurfaceCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  incidentStatusToTone,
  nodeStatusToTone,
  severityToTone,
} from '@/constants/hazards';
import { formatRelativeTime } from '@/utils/formatting';

type OpsTab = 'incidents' | 'hardware' | 'teams' | 'moderation';

export default function OperationsHqScreen() {
  const router = useRouter();
  const { profile, authLoading } = usePahaadSaathiSession();
  const { incidents, gateways, nodes, recentEvents, closures, loading, refresh } =
    useOperationalFeed(profile?.id);

  const [activeTab, setActiveTab] = useState<OpsTab>('incidents');
  const [teams, setTeams] = useState<RescueTeam[]>([]);
  const [reports, setReports] = useState<CommunityReportBundle[]>([]);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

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

  if (!authLoading && !authorized) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={12}>
            <ChevronLeft size={IconSizes.md} color={Colors.textPrimary} />
          </Pressable>
          <Text style={styles.headerTitle}>Operations HQ</Text>
          <View style={{ width: 36 }} />
        </View>
        <View style={styles.deniedWrap}>
          <EmptyState
            icon={<ShieldAlert size={IconSizes.lg} color={Colors.danger} />}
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
    } catch (err) {
      Alert.alert('Update Failed', err instanceof Error ? err.message : 'Unable to update incident.');
    } finally {
      setBusy(false);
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
          dispatchNotes.trim() ||
          'Simulated rescue dispatch order authorized by Operations HQ.',
      });
      setDispatchTarget(null);
      setDispatchNotes('');
      await Promise.all([refresh(), loadOpsExtras()]);
      Alert.alert(
        'Dispatch Order Recorded (SIMULATED)',
        'Audit record saved in dispatch_orders and incident_timeline. No external SMS/radio alert is sent in simulation mode.'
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
      Alert.alert('Official Closure Confirmed', 'Valhalla routing will now exclude this road segment.');
    } catch (err) {
      Alert.alert('Closure Error', err instanceof Error ? err.message : 'Failed to confirm closure.');
    } finally {
      setBusy(false);
    }
  };

  const hardwareAlerts = incidents.filter(
    (i) =>
      i.incidentSource === 'HARDWARE_SENSOR' &&
      i.status !== 'RESOLVED' &&
      i.status !== 'FALSE_ALARM' &&
      i.status !== 'CLOSED'
  );
  const offlineNodes = nodes.filter(
    (n) => n.operationalStatus === 'OFFLINE' || n.operationalStatus === 'STALE' || n.operationalStatus === 'UNKNOWN'
  );
  const pendingReports = reports.filter((r) => r.report.moderationStatus === 'PENDING_REVIEW');

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={12}>
          <ChevronLeft size={IconSizes.md} color={Colors.textPrimary} />
        </Pressable>
        <View style={{ alignItems: 'center' }}>
          <Text style={styles.headerTitle}>Operations HQ</Text>
          <Text style={styles.headerRole}>{profile?.role.toUpperCase()}</Text>
        </View>
        <Radio size={IconSizes.md} color={Colors.primary} />
      </View>

      {/* Ops Summary Strip */}
      <View style={styles.kpiRow}>
        <View style={styles.kpiCell}>
          <Text style={[styles.kpiNum, hardwareAlerts.length > 0 && { color: Colors.danger }]}>
            {hardwareAlerts.length}
          </Text>
          <Text style={styles.kpiLabel}>HW ALERTS</Text>
        </View>
        <View style={styles.kpiCell}>
          <Text style={styles.kpiNum}>{nodes.length - offlineNodes.length}/{nodes.length}</Text>
          <Text style={styles.kpiLabel}>NODES LIVE</Text>
        </View>
        <View style={styles.kpiCell}>
          <Text style={styles.kpiNum}>{closures.filter((c) => c.verificationStatus === 'CONFIRMED').length}</Text>
          <Text style={styles.kpiLabel}>CLOSURES</Text>
        </View>
        <View style={styles.kpiCell}>
          <Text style={styles.kpiNum}>{pendingReports.length}</Text>
          <Text style={styles.kpiLabel}>MOD QUEUE</Text>
        </View>
      </View>

      {/* Ops Tabs */}
      <View style={styles.tabRow}>
        {(
          [
            { id: 'incidents', label: 'Incidents' },
            { id: 'hardware', label: 'Hardware' },
            { id: 'teams', label: 'Rescue' },
            { id: 'moderation', label: 'Moderation' },
          ] as { id: OpsTab; label: string }[]
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setActiveTab(tab.id)}
              style={[styles.tabBtn, active && styles.tabBtnActive]}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={loading || busy}
            onRefresh={() => {
              refresh();
              loadOpsExtras();
            }}
            tintColor={Colors.primary}
          />
        }
      >
        {activeTab === 'incidents' ? (
          <>
            <SectionHeader title="Hardware-Prioritized Incident Queue" />
            {incidents.length === 0 ? (
              <EmptyState
                icon={<ShieldCheck size={IconSizes.lg} color={Colors.textTertiary} />}
                title="No Incidents Recorded"
                description="Incoming hardware events and escalated community incidents appear here."
              />
            ) : (
              incidents.map((inc) => (
                <SurfaceCard
                  key={inc.id}
                  tone={inc.incidentSource === 'HARDWARE_SENSOR' ? 'primary' : 'default'}
                  style={{ marginBottom: Spacing.sm }}
                >
                  <View style={styles.cardTop}>
                    <StatusBadge
                      label={inc.incidentSource === 'HARDWARE_SENSOR' ? 'HARDWARE' : 'COMMUNITY'}
                      tone={inc.incidentSource === 'HARDWARE_SENSOR' ? 'primary' : 'warning'}
                    />
                    <StatusBadge label={inc.severity} tone={severityToTone(inc.severity)} />
                    <StatusBadge label={inc.status} tone={incidentStatusToTone(inc.status)} />
                  </View>

                  <Text style={styles.cardTitle}>{inc.title}</Text>
                  <Text style={styles.cardSub}>
                    {inc.incidentReference} · {formatRelativeTime(inc.createdAt)}
                  </Text>
                  <Text style={styles.cardBody}>{inc.description}</Text>

                  <View style={styles.opsActionRow}>
                    <Button
                      label="Inspect"
                      onPress={() => router.push(`/incident/${inc.id}` as any)}
                      variant="ghost"
                      size="compact"
                    />
                    {inc.status === 'RECEIVED' || inc.status === 'TRIAGE_REQUIRED' ? (
                      <Button
                        label="Acknowledge"
                        onPress={() =>
                          handleStatusChange(inc, 'UNDER_REVIEW', 'Acknowledged by Operations HQ')
                        }
                        variant="secondary"
                        size="compact"
                      />
                    ) : null}
                    {canDispatchRole(profile?.role) &&
                    inc.status !== 'RESOLVED' &&
                    inc.status !== 'CLOSED' ? (
                      <Button
                        label="Dispatch Team"
                        onPress={() => setDispatchTarget(inc)}
                        size="compact"
                        icon={<Truck size={IconSizes.xs} color={Colors.textInverse} />}
                      />
                    ) : null}
                    {canModerateRole(profile?.role) && inc.status !== 'CLOSED' ? (
                      <Button
                        label="Confirm Closure"
                        onPress={() => {
                          setClosureTarget(inc);
                          setClosureRoadName(inc.locationLabel || inc.title);
                        }}
                        variant="danger"
                        size="compact"
                      />
                    ) : null}
                  </View>
                </SurfaceCard>
              ))
            )}
          </>
        ) : null}

        {activeTab === 'hardware' ? (
          <>
            <SectionHeader title="Tinker Board Gateways" />
            {gateways.map((gw) => (
              <SurfaceCard key={gw.id} style={{ marginBottom: Spacing.sm }}>
                <View style={styles.cardTop}>
                  <Text style={styles.cardTitle}>{gw.name}</Text>
                  <StatusBadge
                    label={gw.connectionStatus}
                    tone={gw.connectionStatus === 'ONLINE' ? 'safe' : gw.connectionStatus === 'DEGRADED' ? 'warning' : 'unknown'}
                  />
                </View>
                <Text style={styles.cardSub}>
                  {gw.gatewayCode} · {gw.installationLocation}
                </Text>
                <Text style={styles.cardBody}>
                  Last seen: {formatRelativeTime(gw.lastSeenAt)} · Pending SQLite sync: {gw.pendingSyncCount ?? 0}
                </Text>
              </SurfaceCard>
            ))}

            <SectionHeader title="Registered Arduino UNO + HC-12 Nodes" />
            {nodes.map((node) => (
              <SurfaceCard key={node.id} style={{ marginBottom: Spacing.sm }}>
                <View style={styles.cardTop}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                    <Cpu size={IconSizes.sm} color={Colors.primary} />
                    <Text style={styles.cardTitle}>{node.displayName}</Text>
                  </View>
                  <StatusBadge label={node.operationalStatus} tone={nodeStatusToTone(node.operationalStatus)} />
                </View>
                <Text style={styles.cardSub}>
                  {node.nodeCode} · {node.installationLocation}
                </Text>
                <Text style={styles.cardBody}>
                  Sensors: {node.sensorConfiguration.sensors.join(', ')} · Last telemetry: {formatRelativeTime(node.lastSeenAt)}
                </Text>
              </SurfaceCard>
            ))}

            <SectionHeader title="Recent Raw Sensor Events" />
            {recentEvents.map((ev) => (
              <SurfaceCard key={ev.id} padding="sm" style={{ marginBottom: Spacing.xs }}>
                <Text style={styles.cardTitle}>
                  {ev.sensorType} · {ev.eventType} ({ev.readingValue ?? 'n/a'} {ev.readingUnit ?? ''})
                </Text>
                <Text style={styles.cardSub}>
                  {ev.eventUid} · {ev.integrityStatus} · {new Date(ev.observedAt).toLocaleString()}
                </Text>
              </SurfaceCard>
            ))}
          </>
        ) : null}

        {activeTab === 'teams' ? (
          <>
            <SectionHeader title="Registered Rescue Teams" />
            {teams.map((t) => (
              <SurfaceCard key={t.id} style={{ marginBottom: Spacing.sm }}>
                <View style={styles.cardTop}>
                  <Text style={styles.cardTitle}>{t.teamName}</Text>
                  <StatusBadge
                    label={t.availabilityStatus}
                    tone={t.availabilityStatus === 'AVAILABLE' ? 'safe' : 'warning'}
                  />
                </View>
                <Text style={styles.cardSub}>{t.serviceArea}</Text>
                {t.contactInformation ? (
                  <Text style={styles.cardBody}>Restricted Contact: {t.contactInformation}</Text>
                ) : null}
              </SurfaceCard>
            ))}
          </>
        ) : null}

        {activeTab === 'moderation' ? (
          <>
            <SectionHeader title="Community Evidence Review & Corroboration" />
            {reports.map(({ report, aiAnalysis }) => (
              <SurfaceCard key={report.id} style={{ marginBottom: Spacing.sm }}>
                <View style={styles.cardTop}>
                  <StatusBadge
                    label={report.moderationStatus}
                    tone={report.moderationStatus === 'APPROVED' ? 'safe' : report.moderationStatus === 'QUARANTINED' ? 'danger' : 'warning'}
                  />
                  <StatusBadge label={report.visibilityStatus} tone="info" showDot={false} />
                </View>

                <Text style={styles.cardTitle}>{report.reportCategory.replace(/_/g, ' ')}</Text>
                <Text style={styles.cardBody}>Original Description: {report.originalDescription}</Text>

                {signedUrls[report.id] ? (
                  <Image source={{ uri: signedUrls[report.id] }} style={styles.modImg} resizeMode="cover" />
                ) : null}

                {aiAnalysis ? (
                  <SurfaceCard tone="muted" padding="sm" style={{ marginTop: Spacing.xs }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Sparkles size={13} color={Colors.info} />
                      <Text style={styles.aiTag}>
                        AI OBSERVATION ({aiAnalysis.model} · {Math.round(aiAnalysis.confidence * 100)}%)
                      </Text>
                    </View>
                    <Text style={styles.cardSub}>{aiAnalysis.structuredResult.uncertainty_notes}</Text>
                  </SurfaceCard>
                ) : null}

                {canModerateRole(profile?.role) ? (
                  <View style={styles.opsActionRow}>
                    <Button
                      label="Approve"
                      onPress={async () => {
                        await moderateReportAction({
                          reportId: report.id,
                          moderatorId: profile!.id,
                          previousStatus: report.moderationStatus,
                          action: 'APPROVE',
                          reason: 'Verified by Operations moderator',
                        });
                        loadOpsExtras();
                      }}
                      size="compact"
                    />
                    {report.moderationStatus === 'QUARANTINED' ? (
                      <Button
                        label="Restore"
                        onPress={async () => {
                          await moderateReportAction({
                            reportId: report.id,
                            moderatorId: profile!.id,
                            previousStatus: report.moderationStatus,
                            action: 'RESTORE',
                            reason: 'Restored after human review',
                          });
                          loadOpsExtras();
                        }}
                        variant="secondary"
                        size="compact"
                      />
                    ) : (
                      <Button
                        label="Quarantine"
                        onPress={async () => {
                          await moderateReportAction({
                            reportId: report.id,
                            moderatorId: profile!.id,
                            previousStatus: report.moderationStatus,
                            action: 'QUARANTINE',
                            reason: 'Quarantined pending audit',
                          });
                          loadOpsExtras();
                        }}
                        variant="danger"
                        size="compact"
                      />
                    )}
                    {hardwareAlerts[0] && !report.linkedIncidentId ? (
                      <Button
                        label={`Link ${hardwareAlerts[0].incidentReference}`}
                        onPress={async () => {
                          await linkReportToIncident({
                            reportId: report.id,
                            incidentId: hardwareAlerts[0].id,
                            moderatorId: profile!.id,
                            summary: report.originalDescription,
                          });
                          loadOpsExtras();
                          refresh();
                        }}
                        variant="ghost"
                        size="compact"
                      />
                    ) : null}
                  </View>
                ) : null}
              </SurfaceCard>
            ))}
          </>
        ) : null}
      </ScrollView>

      {/* Simulated Dispatch Confirmation Modal */}
      <Modal visible={Boolean(dispatchTarget)} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <SurfaceCard style={styles.modalCard}>
            <StatusBadge label="DISPATCH CONFIRMATION (SIMULATED)" tone="warning" style={{ marginBottom: 8 }} />
            <Text style={styles.modalTitle}>Dispatch Rescue Team</Text>
            <Text style={styles.cardSub}>{dispatchTarget?.title}</Text>

            <Text style={[styles.kpiLabel, { marginTop: Spacing.sm, marginBottom: 6 }]}>SELECT TEAM</Text>
            {teams.map((t) => {
              const selected = selectedTeamId === t.id;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => setSelectedTeamId(t.id)}
                  style={[styles.teamPick, selected && styles.teamPickSelected]}
                >
                  <Text style={styles.teamPickText}>
                    {t.teamName} ({t.availabilityStatus})
                  </Text>
                </Pressable>
              );
            })}

            <View style={{ marginTop: Spacing.sm }}>
              <TextField
                label="Dispatch Notes"
                value={dispatchNotes}
                onChangeText={setDispatchNotes}
                placeholder="Instructions for response team..."
              />
            </View>

            <View style={styles.opsActionRow}>
              <Button
                label="Cancel"
                onPress={() => setDispatchTarget(null)}
                variant="ghost"
                style={{ flex: 1 }}
              />
              <Button
                label="Confirm Dispatch"
                onPress={handleConfirmDispatch}
                loading={busy}
                style={{ flex: 1 }}
              />
            </View>
          </SurfaceCard>
        </View>
      </Modal>

      {/* Official Road Closure Modal */}
      <Modal visible={Boolean(closureTarget)} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <SurfaceCard style={styles.modalCard}>
            <StatusBadge label="OFFICIAL VALHALLA EXCLUSION" tone="danger" style={{ marginBottom: 8 }} />
            <Text style={styles.modalTitle}>Confirm Official Road Closure</Text>
            <TextField
              label="Road / Segment Name"
              value={closureRoadName}
              onChangeText={setClosureRoadName}
              placeholder="e.g. NH-07 Helang Km 244"
            />
            <View style={styles.opsActionRow}>
              <Button label="Cancel" onPress={() => setClosureTarget(null)} variant="ghost" style={{ flex: 1 }} />
              <Button label="Confirm Closure" onPress={handleConfirmClosure} variant="danger" loading={busy} style={{ flex: 1 }} />
            </View>
          </SurfaceCard>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: Typography.size.subhead, fontWeight: Typography.weight.bold, color: Colors.textPrimary },
  headerRole: { fontSize: Typography.size.micro, color: Colors.primary, fontWeight: Typography.weight.bold },
  deniedWrap: { flex: 1, justifyContent: 'center', padding: Spacing.md },
  kpiRow: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingVertical: Spacing.sm,
  },
  kpiCell: { flex: 1, alignItems: 'center' },
  kpiNum: { fontSize: Typography.size.title, fontWeight: Typography.weight.bold, color: Colors.textPrimary },
  kpiLabel: { fontSize: Typography.size.micro, fontWeight: Typography.weight.bold, color: Colors.textTertiary },
  tabRow: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    gap: Spacing.xs,
    backgroundColor: Colors.background,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  tabBtnActive: { backgroundColor: Colors.primarySoft, borderColor: Colors.primary },
  tabText: { fontSize: Typography.size.caption, fontWeight: Typography.weight.semibold, color: Colors.textSecondary },
  tabTextActive: { color: Colors.primary, fontWeight: Typography.weight.bold },
  scroll: { flex: 1 },
  content: { padding: Spacing.md, paddingBottom: Spacing.xl },
  cardTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 6 },
  cardTitle: { fontSize: Typography.size.body, fontWeight: Typography.weight.bold, color: Colors.textPrimary },
  cardSub: { fontSize: Typography.size.caption, color: Colors.textSecondary, marginTop: 2 },
  cardBody: { fontSize: Typography.size.bodySm, color: Colors.textPrimary, marginTop: 6 },
  opsActionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs, marginTop: Spacing.sm },
  modImg: { width: '100%', height: 160, borderRadius: Radii.sm, marginTop: Spacing.xs, backgroundColor: Colors.surfaceMuted },
  aiTag: { fontSize: Typography.size.micro, fontWeight: Typography.weight.bold, color: Colors.info },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 36, 30, 0.55)',
    justifyContent: 'center',
    padding: Spacing.md,
  },
  modalCard: { maxHeight: '85%' },
  modalTitle: { fontSize: Typography.size.title, fontWeight: Typography.weight.bold, color: Colors.textPrimary },
  teamPick: {
    padding: Spacing.sm,
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 6,
  },
  teamPickSelected: { backgroundColor: Colors.primarySoft, borderColor: Colors.primary },
  teamPickText: { fontSize: Typography.size.bodySm, fontWeight: Typography.weight.semibold, color: Colors.textPrimary },
});

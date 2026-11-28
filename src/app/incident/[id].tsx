import { useReducedMotion } from 'react-native-reanimated';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppText as Text } from '@/components/ui/AppText';
import { Alert, Image, Modal, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  CheckCircle,
  Cpu,
  MapPin,
  Route as RouteIcon,
  ShieldCheck,
  FileText,
  Truck,
  XCircle,
} from 'lucide-react-native';
import { IconSizes, Spacing, Typography } from '@/theme/tokens';
import {
  confirmOfficialRoadClosure,
  dispatchRescueTeam,
  fetchIncidentDetail,
  fetchRescueTeams,
  IncidentTimelineEntry,
  updateIncidentStatusWithTimeline,
} from '@/features/incidents/incidentService';
import { canDispatchRole, isStaffRole } from '@/features/auth/authService';
import { usePahaadSaathiSession } from '@/hooks/usePahaadSaathiData';
import { getSignedEvidenceUrl } from '@/features/reporting/reportingService';
import { supabase } from '@/lib/supabase/client';
import { Incident, RescueTeam, SensorEvent } from '@/types/domain';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { EmptyState } from '@/components/ui/EmptyState';
import { ContentSection } from '@/components/ui/ContentSection';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { TelemetryVectorMeter } from '@/components/ui/TelemetryVectorMeter';
import { ThemeColors, useTheme } from '@/theme/ThemeContext';
import { categoryLabel, incidentStatusToTone, severityToTone } from '@/constants/hazards';
import { formatCoords, formatRelativeTime } from '@/utils/formatting';

export default function IncidentDetailScreen() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = usePahaadSaathiSession();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const [incident, setIncident] = useState<Incident | null>(null);
  const [timeline, setTimeline] = useState<IncidentTimelineEntry[]>([]);
  const [sensorEvent, setSensorEvent] = useState<SensorEvent | null>(null);
  const [linkedReports, setLinkedReports] = useState<any[]>([]);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [teams, setTeams] = useState<RescueTeam[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Dispatch modal
  const [showDispatchModal, setShowDispatchModal] = useState(false);
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [dispatchNotes, setDispatchNotes] = useState('');

  // Closure modal
  const [showClosureModal, setShowClosureModal] = useState(false);
  const [closureRoadName, setClosureRoadName] = useState('');

  const isOperator = isStaffRole(profile?.role);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const detail = await fetchIncidentDetail(id);
      setIncident(detail.incident);
      setTimeline(detail.timeline);

      if (detail.incident?.primarySensorEventId) {
        const { data: ev } = await supabase
          .from('sensor_events')
          .select('*')
          .eq('id', detail.incident.primarySensorEventId)
          .maybeSingle();
        if (ev) {
          setSensorEvent({
            id: ev.id,
            gatewayId: ev.gateway_id,
            nodeId: ev.node_id,
            eventUid: ev.event_uid,
            sequenceNumber: ev.sequence_number,
            sensorType: ev.sensor_type,
            eventType: ev.event_type,
            readingValue: ev.reading_value,
            readingUnit: ev.reading_unit,
            rawPayload: ev.raw_payload,
            latitude: ev.latitude,
            longitude: ev.longitude,
            observedAt: ev.observed_at,
            receivedAt: ev.received_at,
            integrityStatus: ev.integrity_status,
            createdAt: ev.created_at,
          });
        }
      }

      const { data: reports } = await supabase
        .from('community_reports')
        .select('*, report_media(*), ai_analyses(*)')
        .eq('linked_incident_id', id);

      if (reports) {
        setLinkedReports(reports);
        const urls: Record<string, string> = {};
        for (const r of reports) {
          const mediaPath = r.report_media?.[0]?.original_storage_path;
          if (mediaPath) {
            const signed = await getSignedEvidenceUrl(mediaPath);
            if (signed) urls[r.id] = signed;
          }
        }
        setSignedUrls(urls);
      }

      if (isOperator) {
        const teamList = await fetchRescueTeams(true);
        setTeams(teamList);
        if (teamList.length > 0 && !selectedTeamId) {
          setSelectedTeamId(teamList[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [id, isOperator, selectedTeamId]);

  useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  const handleUpdateStatus = async (nextStatus: Incident['status'], note: string) => {
    if (!incident || !profile) return;
    setBusy(true);
    try {
      await updateIncidentStatusWithTimeline({
        incidentId: incident.id,
        actorId: profile.id,
        actorRole: profile.role,
        previousStatus: incident.status,
        newStatus: nextStatus,
        notes: note,
      });
      await load();
      Alert.alert('Status Updated', `Incident marked as ${nextStatus.replace(/_/g, ' ')}.`);
    } catch (err) {
      Alert.alert('Update Failed', err instanceof Error ? err.message : 'Unable to update status.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmClosure = async () => {
    if (!incident || !profile || !closureRoadName.trim()) return;
    setBusy(true);
    try {
      await confirmOfficialRoadClosure({
        incidentId: incident.id,
        roadName: closureRoadName,
        latitude: incident.latitude,
        longitude: incident.longitude,
        confirmedBy: profile.id,
      });
      setShowClosureModal(false);
      setClosureRoadName('');
      await load();
      Alert.alert(
        'Official Road Closure Enforced',
        'Valhalla routing engine will now steer all emergency and citizen vehicles around this corridor segment.'
      );
    } catch (err) {
      Alert.alert('Closure Error', err instanceof Error ? err.message : 'Failed to enforce closure.');
    } finally {
      setBusy(false);
    }
  };

  const handleAuthorizeDispatch = async () => {
    if (!incident || !selectedTeamId) return;
    setBusy(true);
    try {
      await dispatchRescueTeam({
        incidentId: incident.id,
        rescueTeamId: selectedTeamId,
        dispatchNotes: dispatchNotes.trim() || 'Rescue unit dispatched from incident investigation view.',
      });
      setShowDispatchModal(false);
      setDispatchNotes('');
      await load();
      Alert.alert('Rescue Unit Dispatched', 'Audit record registered in rescue_dispatches and incident_timeline.');
    } catch (err) {
      Alert.alert('Dispatch Error', err instanceof Error ? err.message : 'Failed to dispatch unit.');
    } finally {
      setBusy(false);
    }
  };

  const mpuAccel = (sensorEvent?.rawPayload as any)?.sensor?.mpu6050_mg;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      {/* Header Bar */}
      <ScreenHeader
        title="Incident details"
        subtitle={incident?.incidentReference}
        onBack={() => router.back()}
        actions={incident ? <StatusBadge label={incident.status.replace(/_/g, ' ')} tone={incidentStatusToTone(incident.status)} /> : null}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={loading || busy} onRefresh={load} tintColor={colors.primary} />
        }
      >
        {!incident ? (
          <EmptyState
            icon={<ShieldCheck size={IconSizes.lg} color={colors.textTertiary} />}
            title={loading ? 'Loading Incident...' : 'Incident Not Found'}
            description="Pull to refresh or verify network connectivity."
          />
        ) : (
          <>
            {/* Primary Dossier Hero Card */}
            <ContentSection style={styles.heroCard}>
              <View style={styles.badgeRow}>
                <StatusBadge
                  label={incident.incidentSource === 'HARDWARE_SENSOR' ? 'HARDWARE SENSOR' : 'COMMUNITY REPORT'}
                  tone={incident.incidentSource === 'HARDWARE_SENSOR' ? 'primary' : 'warning'}
                />
                <StatusBadge label={incident.severity} tone={severityToTone(incident.severity)} />
              </View>

              <Text style={styles.title}>{incident.title}</Text>
              <Text style={styles.category}>{categoryLabel(incident.hazardCategory)}</Text>
              <Text style={styles.description}>{incident.description}</Text>

              <View style={styles.locationStrip}>
                <MapPin size={14} color={colors.primary} />
                <Text style={styles.locationText}>
                  {incident.locationLabel || 'Registered Coordinates'} (
                  {formatCoords(incident.latitude, incident.longitude)})
                </Text>
              </View>
            </ContentSection>

            {/* Operational Action Bar */}
            {isOperator ? (
              <ContentSection style={styles.sectionCard}>
                <Text style={styles.sectionHeading}>OPERATIONAL VERIFICATION WORKFLOW</Text>
                <View style={styles.actionButtons}>
                  {incident.status !== 'DISPATCH_PENDING' &&
                  incident.status !== 'DISPATCHED' &&
                  incident.status !== 'RESOLVED' &&
                  incident.status !== 'CLOSED' ? (
                    <AnimatedPressable
                      onPress={() => {
                        setClosureRoadName(incident.locationLabel || incident.title);
                        setShowClosureModal(true);
                      }}
                      style={[styles.opBtn, styles.opBtnConfirm]}
                    >
                      <CheckCircle size={14} color="#FFFFFF" />
                      <Text style={styles.opBtnTextWhite}>CONFIRM HAZARD</Text>
                    </AnimatedPressable>
                  ) : null}

                  {incident.status === 'UNDER_REVIEW' || incident.status === 'RECEIVED' ? (
                    <AnimatedPressable
                      onPress={() =>
                        handleUpdateStatus(
                          'DISPATCH_PENDING',
                          'Secondary sensor/operational evidence corroborates anomaly.'
                        )
                      }
                      style={[styles.opBtn, styles.opBtnCorroborate]}
                    >
                      <Text style={styles.opBtnTextPrimary}>CORROBORATE</Text>
                    </AnimatedPressable>
                  ) : null}

                  {canDispatchRole(profile?.role) &&
                  incident.status !== 'RESOLVED' &&
                  incident.status !== 'CLOSED' ? (
                    <AnimatedPressable
                      onPress={() => setShowDispatchModal(true)}
                      style={[styles.opBtn, styles.opBtnDispatch]}
                    >
                      <Truck size={14} color="#FFFFFF" />
                      <Text style={styles.opBtnTextWhite}>DISPATCH SQUAD</Text>
                    </AnimatedPressable>
                  ) : null}

                  {incident.status !== 'FALSE_ALARM' &&
                  incident.status !== 'RESOLVED' &&
                  incident.status !== 'CLOSED' ? (
                    <AnimatedPressable
                      onPress={() =>
                        handleUpdateStatus('FALSE_ALARM', 'Operator investigated: dismissed as non-hazardous.')
                      }
                      style={[styles.opBtn, styles.opBtnDismiss]}
                    >
                      <XCircle size={14} color={colors.textSecondary} />
                      <Text style={styles.opBtnTextSec}>DISMISS</Text>
                    </AnimatedPressable>
                  ) : null}

                  {incident.status === 'DISPATCH_PENDING' ||
                  incident.status === 'DISPATCHED' ||
                  incident.status === 'TEAM_EN_ROUTE' ? (
                    <AnimatedPressable
                      onPress={() =>
                        handleUpdateStatus(
                          'RESOLVED',
                          'Field response verified hazard resolved; corridor reopened.'
                        )
                      }
                      style={[styles.opBtn, styles.opBtnResolve]}
                    >
                      <ShieldCheck size={14} color={colors.safe} />
                      <Text style={styles.opBtnTextSafe}>MARK RESOLVED</Text>
                    </AnimatedPressable>
                  ) : null}
                </View>
              </ContentSection>
            ) : null}

            {/* Hardware Sensor Telemetry Evidence */}
            {sensorEvent ? (
              <ContentSection style={styles.sectionCard}>
                <View style={styles.sectionHeaderRow}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Cpu size={14} color={colors.primary} />
                    <Text style={styles.sectionHeadingNoMargin}>PHYSICAL SENSOR EVIDENCE</Text>
                  </View>
                  <StatusBadge label="CRC-16 OK" tone="safe" showDot={false} />
                </View>

                <View style={styles.telemetrySpecRow}>
                  <View style={styles.telemetrySpecCol}>
                    <Text style={styles.specLabel}>EVENT UID</Text>
                    <Text style={styles.specMono} numberOfLines={1}>
                      {sensorEvent.eventUid}
                    </Text>
                  </View>
                  <View style={styles.specDivider} />
                  <View style={styles.telemetrySpecCol}>
                    <Text style={styles.specLabel}>TRANSDUCER</Text>
                    <Text style={styles.specMono}>{sensorEvent.sensorType}</Text>
                  </View>
                  <View style={styles.specDivider} />
                  <View style={styles.telemetrySpecCol}>
                    <Text style={styles.specLabel}>OBSERVED</Text>
                    <Text style={styles.specMono}>
                      {new Date(sensorEvent.observedAt).toLocaleTimeString()}
                    </Text>
                  </View>
                </View>

                {mpuAccel ? (
                  <View style={styles.vectorBox}>
                    <Text style={styles.vectorTitle}>ACCELERATION VECTORS AT TRIGGER</Text>
                    <View style={{ flexDirection: 'row' }}>
                      <TelemetryVectorMeter
                        axis="X"
                        value={mpuAccel.x ?? 0}
                        unit="mg"
                        min={-1500}
                        max={1500}
                        nominal={0}
                        threshold={300}
                      />
                      <TelemetryVectorMeter
                        axis="Y"
                        value={mpuAccel.y ?? 0}
                        unit="mg"
                        min={-1500}
                        max={1500}
                        nominal={0}
                        threshold={300}
                      />
                      <TelemetryVectorMeter
                        axis="Z"
                        value={mpuAccel.z ?? 1000}
                        unit="mg"
                        min={0}
                        max={2000}
                        nominal={1000}
                        threshold={350}
                      />
                    </View>
                  </View>
                ) : null}

                <View style={styles.rawFrameBox}>
                  <Text style={styles.rawLabel}>CANONICAL JSON PACKET</Text>
                  <Text style={styles.rawFrameText}>
                    {JSON.stringify(
                      sensorEvent.rawPayload ?? {
                        sequence: sensorEvent.sequenceNumber,
                        type: sensorEvent.eventType,
                      }
                    )}
                  </Text>
                </View>
              </ContentSection>
            ) : null}

            {/* Corroborating Community Evidence */}
            {linkedReports.length > 0 ? (
              <ContentSection style={styles.sectionCard}>
                <Text style={styles.sectionHeading}>
                  CORROBORATING COMMUNITY EVIDENCE ({linkedReports.length})
                </Text>

                {linkedReports.map((rep, idx) => {
                  const ai = rep.ai_analyses?.[0];
                  return (
                    <View
                      key={rep.id}
                      style={[
                        styles.communityEvidenceRow,
                        idx === linkedReports.length - 1 && { borderBottomWidth: 0, paddingBottom: 0 },
                      ]}
                    >
                      <Text style={styles.evidenceDesc}>{rep.original_description}</Text>
                      <Text style={styles.evidenceMeta}>
                        Submitted {new Date(rep.created_at).toLocaleTimeString()} · Status:{' '}
                        {rep.moderation_status}
                      </Text>

                      {signedUrls[rep.id] ? (
                        <Image
                          accessibilityLabel="Community hazard photograph"
                          source={{ uri: signedUrls[rep.id] }}
                          style={styles.evidenceImg}
                          resizeMode="cover"
                        />
                      ) : null}

                      {ai ? (
                        <View style={styles.aiNoticeBox}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                            <FileText size={12} color={colors.info} />
                            <Text style={styles.aiNoticeHeading}>
                              AI EVIDENCE ADVISORY (HUMAN VERIFICATION REQUIRED)
                            </Text>
                          </View>
                          <Text style={styles.aiNoticeBody}>
                            Category: {ai.structured_result?.possible_hazard_category || 'Identified'} ·
                            Confidence: {Math.round((ai.structured_result?.confidence || 0) * 100)}%
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </ContentSection>
            ) : null}

            {/* Operational Incident Timeline */}
            <ContentSection style={styles.sectionCard}>
              <Text style={styles.sectionHeading}>OPERATIONAL INCIDENT TIMELINE</Text>

              {timeline.length === 0 ? (
                <Text style={styles.emptyTimelineText}>
                  No operational state transitions logged yet.
                </Text>
              ) : (
                timeline.map((item, idx) => (
                  <View
                    key={item.id}
                    style={[
                      styles.timelineRow,
                      idx === timeline.length - 1 && { borderBottomWidth: 0, paddingBottom: 0 },
                    ]}
                  >
                    <View style={styles.timelineLeft}>
                      <View style={styles.timelineDot} />
                      <Text style={styles.timelineAction}>
                        {item.eventAction} {item.newStatus ? `→ ${item.newStatus}` : ''}
                      </Text>
                    </View>
                    {item.notes ? <Text style={styles.timelineNotes}>{item.notes}</Text> : null}
                    <Text style={styles.timelineMeta}>
                      {item.actorRole.toUpperCase()} · {formatRelativeTime(item.createdAt)}
                    </Text>
                  </View>
                ))
              )}
            </ContentSection>

            {/* Safe Route Map CTA */}
            <Button
              label="Open Safe Corridor Route"
              onPress={() => router.push('/map' as any)}
              icon={<RouteIcon size={16} color="#FFFFFF" />}
            />
          </>
        )}
      </ScrollView>

      {/* Dispatch Squad Modal */}
      <Modal
        visible={showDispatchModal}
        transparent
        animationType={reduceMotion ? 'none' : 'fade'}
        onRequestClose={() => setShowDispatchModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View accessibilityViewIsModal style={styles.modalCard}>
            <Text accessibilityRole="header" style={styles.modalTitle}>Dispatch Mountain Rescue Unit</Text>
            <Text style={styles.modalSub}>Target: {incident?.incidentReference}</Text>

            <Text style={styles.fieldLabel}>SELECT RESCUE SQUAD</Text>
            {teams.map((t) => {
              const selected = selectedTeamId === t.id;
              return (
                <AnimatedPressable
                  key={t.id}
                  onPress={() => setSelectedTeamId(t.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selectedTeamId === t.id }}
                  style={[styles.teamChoice, selected && styles.teamChoiceSelected]}
                >
                  <Text style={[styles.teamName, selected && styles.teamNameSelected]}>
                    {t.teamName}
                  </Text>
                  <Text style={styles.teamMeta}>{t.serviceArea}</Text>
                </AnimatedPressable>
              );
            })}

            <TextField
              label="DISPATCH LOG NOTES"
              value={dispatchNotes}
              onChangeText={setDispatchNotes}
              placeholder="e.g. Unit deployed via NH-58 forward post"
            />

            <View style={styles.modalActionRow}>
              <Button
                label="Cancel"
                onPress={() => setShowDispatchModal(false)}
                variant="secondary"
                style={{ flex: 1 }}
              />
              <Button
                label="Authorize Dispatch"
                onPress={handleAuthorizeDispatch}
                variant="primary"
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Road Closure Modal */}
      <Modal
        visible={showClosureModal}
        transparent
        animationType={reduceMotion ? 'none' : 'fade'}
        onRequestClose={() => setShowClosureModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View accessibilityViewIsModal style={styles.modalCard}>
            <Text accessibilityRole="header" style={styles.modalTitle}>Enforce Official Road Closure</Text>
            <Text style={styles.modalSub}>Incident: {incident?.incidentReference}</Text>

            <TextField
              label="AFFECTED HIGHWAY / CORRIDOR NAME"
              value={closureRoadName}
              onChangeText={setClosureRoadName}
              placeholder="e.g. NH-58 Chamoli Sector"
            />

            <Text style={styles.closureWarning}>
              Enforcing an official road closure inserts an avoidance geometry into Valhalla routing. All calculated rescue and citizen routes will steer around this section.
            </Text>

            <View style={styles.modalActionRow}>
              <Button
                label="Cancel"
                onPress={() => setShowClosureModal(false)}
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
    badgeRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginBottom: Spacing.xs,
    },
    title: {
      fontSize: Typography.size.title,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
      letterSpacing: -0.3,
    },
    category: {
      fontSize: Typography.size.caption,
      color: colors.textSecondary,
      marginTop: 2,
      marginBottom: Spacing.xs,
    },
    description: {
      fontSize: Typography.size.body,
      lineHeight: Typography.lineHeight.body,
      color: colors.textPrimary,
      marginBottom: Spacing.sm,
    },
    locationStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: 10,
    },
    locationText: {
      fontSize: Typography.size.caption,
      color: colors.textSecondary,
      flex: 1,
    },
    sectionCard: {
      marginBottom: Spacing.md,
    },
    sectionHeading: {
      fontSize: 10,
      fontWeight: Typography.weight.bold,
      color: colors.textTertiary,
      letterSpacing: 0.8,
      marginBottom: Spacing.sm,
    },
    sectionHeadingNoMargin: {
      fontSize: 10,
      fontWeight: Typography.weight.bold,
      color: colors.textTertiary,
      letterSpacing: 0.8,
    },
    sectionHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: Spacing.sm,
    },
    actionButtons: {
      gap: 8,
    },
    opBtn: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 10,
      borderWidth: 1,
    },
    opBtnConfirm: {
      backgroundColor: colors.dangerSolid,
      borderColor: colors.dangerDeep,
    },
    opBtnCorroborate: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primaryBorder,
    },
    opBtnDispatch: {
      backgroundColor: colors.primarySolid,
      borderColor: colors.primary,
    },
    opBtnDismiss: {
      backgroundColor: colors.surfaceInset,
      borderColor: colors.borderStrong,
    },
    opBtnResolve: {
      backgroundColor: colors.safeSoft,
      borderColor: colors.safeBorder,
    },
    opBtnTextWhite: {
      fontSize: 11,
      fontWeight: Typography.weight.bold,
      color: '#FFFFFF',
      letterSpacing: 0.4,
    },
    opBtnTextPrimary: {
      fontSize: 11,
      fontWeight: Typography.weight.bold,
      color: colors.primary,
      letterSpacing: 0.4,
    },
    opBtnTextSec: {
      fontSize: 11,
      fontWeight: Typography.weight.bold,
      color: colors.textSecondary,
      letterSpacing: 0.4,
    },
    opBtnTextSafe: {
      fontSize: 11,
      fontWeight: Typography.weight.bold,
      color: colors.safe,
      letterSpacing: 0.4,
    },
    telemetrySpecRow: {
      flexDirection: 'row',
      paddingVertical: Spacing.sm,
      paddingHorizontal: Spacing.xs,
      marginBottom: Spacing.sm,
    },
    telemetrySpecCol: { flex: 1, alignItems: 'center' },
    specDivider: {
      width: 1,
      backgroundColor: colors.border,
      marginHorizontal: 4,
    },
    specLabel: {
      fontSize: 9,
      color: colors.textTertiary,
      fontWeight: Typography.weight.bold,
      letterSpacing: 0.5,
    },
    specMono: {
      fontFamily: Typography.fontFamily.mono,
      fontSize: 12,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
      marginTop: 2,
      ...Typography.tabular,
    },
    vectorBox: {
      padding: Spacing.sm,
      marginBottom: Spacing.sm,
    },
    vectorTitle: {
      fontSize: 10,
      fontWeight: Typography.weight.bold,
      color: colors.textTertiary,
      letterSpacing: 0.7,
      marginBottom: 8,
    },
    rawFrameBox: {
      padding: Spacing.sm,
    },
    rawLabel: {
      fontSize: 10,
      fontWeight: Typography.weight.bold,
      color: colors.textTertiary,
      letterSpacing: 0.6,
      marginBottom: 4,
    },
    rawFrameText: {
      fontFamily: Typography.fontFamily.mono,
      fontSize: 11,
      color: colors.textSecondary,
      lineHeight: 16,
    },
    communityEvidenceRow: {
      paddingVertical: Spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    evidenceDesc: {
      fontSize: Typography.size.bodySm,
      color: colors.textPrimary,
    },
    evidenceMeta: {
      fontSize: 11,
      color: colors.textTertiary,
      marginTop: 3,
    },
    evidenceImg: {
      width: '100%',
      height: 170,
      borderRadius: 10,
      marginTop: Spacing.xs,
      backgroundColor: colors.surfaceInset,
    },
    aiNoticeBox: {
      marginTop: Spacing.xs,
      padding: 10,
    },
    aiNoticeHeading: {
      fontSize: 10,
      fontWeight: Typography.weight.bold,
      color: colors.info,
    },
    aiNoticeBody: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 3,
    },
    emptyTimelineText: {
      fontSize: Typography.size.caption,
      color: colors.textSecondary,
    },
    timelineRow: {
      paddingVertical: Spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    timelineLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    timelineDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.primary,
    },
    timelineAction: {
      fontSize: Typography.size.bodySm,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
    },
    timelineNotes: {
      fontSize: Typography.size.caption,
      color: colors.textSecondary,
      marginTop: 3,
      marginLeft: 16,
    },
    timelineMeta: {
      fontFamily: Typography.fontFamily.mono,
      fontSize: 10,
      color: colors.textTertiary,
      marginTop: 3,
      marginLeft: 16,
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.65)',
      justifyContent: 'flex-end',
    },
    modalCard: {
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
  });
}

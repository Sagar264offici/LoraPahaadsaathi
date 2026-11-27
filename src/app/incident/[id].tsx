import React, { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronLeft, Cpu, MapPin, Route as RouteIcon, ShieldCheck, Sparkles } from 'lucide-react-native';
import { Colors, IconSizes, Radii, Spacing, Typography } from '@/theme/tokens';
import { fetchIncidentDetail, IncidentTimelineEntry } from '@/features/incidents/incidentService';
import { getSignedEvidenceUrl } from '@/features/reporting/reportingService';
import { supabase } from '@/lib/supabase/client';
import { DispatchOrder, Incident, IncidentEvidence, SensorEvent } from '@/types/domain';
import { SurfaceCard } from '@/components/ui/SurfaceCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { categoryLabel, incidentStatusToTone, severityToTone } from '@/constants/hazards';
import { formatCoords } from '@/utils/formatting';

export default function IncidentDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [incident, setIncident] = useState<Incident | null>(null);
  const [evidence, setEvidence] = useState<IncidentEvidence[]>([]);
  const [timeline, setTimeline] = useState<IncidentTimelineEntry[]>([]);
  const [dispatches, setDispatches] = useState<DispatchOrder[]>([]);
  const [sensorEvent, setSensorEvent] = useState<SensorEvent | null>(null);
  const [linkedReports, setLinkedReports] = useState<any[]>([]);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const detail = await fetchIncidentDetail(id);
      setIncident(detail.incident);
      setEvidence(detail.evidence);
      setTimeline(detail.timeline);
      setDispatches(detail.dispatches);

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
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={12}>
          <ChevronLeft size={IconSizes.md} color={Colors.textPrimary} />
        </Pressable>
        <Text style={styles.headerTitle}>{incident?.incidentReference || 'Incident Detail'}</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={Colors.primary} />}
      >
        {!incident ? (
          <EmptyState
            icon={<ShieldCheck size={IconSizes.lg} color={Colors.textTertiary} />}
            title={loading ? 'Loading Incident...' : 'Incident Not Found'}
            description="Pull to refresh or verify network connectivity."
          />
        ) : (
          <>
            <SurfaceCard style={{ marginBottom: Spacing.md }}>
              <View style={styles.badgeRow}>
                <StatusBadge
                  label={incident.incidentSource.replace(/_/g, ' ')}
                  tone={incident.incidentSource === 'HARDWARE_SENSOR' ? 'primary' : 'warning'}
                />
                <StatusBadge label={incident.severity} tone={severityToTone(incident.severity)} />
                <StatusBadge
                  label={incident.status.replace(/_/g, ' ')}
                  tone={incidentStatusToTone(incident.status)}
                />
              </View>

              <Text style={styles.title}>{incident.title}</Text>
              <Text style={styles.category}>{categoryLabel(incident.hazardCategory)}</Text>
              <Text style={styles.description}>{incident.description}</Text>

              <View style={styles.metaRow}>
                <MapPin size={IconSizes.xs} color={Colors.textTertiary} />
                <Text style={styles.metaText}>
                  {incident.locationLabel || 'Registered Coordinates'} ({formatCoords(incident.latitude, incident.longitude)})
                </Text>
              </View>
            </SurfaceCard>

            {sensorEvent ? (
              <>
                <SectionHeader title="Hardware Sensor Telemetry Summary" />
                <SurfaceCard tone="primary" style={{ marginBottom: Spacing.md }}>
                  <View style={styles.sensorTop}>
                    <Cpu size={IconSizes.sm} color={Colors.primary} />
                    <Text style={styles.sensorUid}>{sensorEvent.eventUid}</Text>
                  </View>
                  <Text style={styles.sensorLine}>
                    Sensor: {sensorEvent.sensorType} · Event: {sensorEvent.eventType}
                  </Text>
                  <Text style={styles.sensorLine}>
                    Reading: {sensorEvent.readingValue ?? 'n/a'} {sensorEvent.readingUnit ?? ''} · Integrity: {sensorEvent.integrityStatus}
                  </Text>
                  <Text style={styles.sensorLine}>
                    Observed: {new Date(sensorEvent.observedAt).toLocaleString()}
                  </Text>
                  <Text style={styles.sensorLine}>
                    Gateway Received: {new Date(sensorEvent.receivedAt).toLocaleString()}
                  </Text>
                </SurfaceCard>
              </>
            ) : null}

            {/* Supporting Community Evidence (Original vs AI-Assisted) */}
            {linkedReports.length > 0 ? (
              <>
                <SectionHeader title="Corroborating Community Evidence" />
                {linkedReports.map((rep) => {
                  const ai = rep.ai_analyses?.[0];
                  return (
                    <SurfaceCard key={rep.id} style={{ marginBottom: Spacing.sm }}>
                      <StatusBadge label="ORIGINAL REPORT EVIDENCE" tone="info" style={{ marginBottom: 6 }} />
                      <Text style={styles.evidenceDesc}>{rep.original_description}</Text>
                      <Text style={styles.metaText}>
                        Submitted {new Date(rep.created_at).toLocaleString()} · Moderation: {rep.moderation_status}
                      </Text>
                      {signedUrls[rep.id] ? (
                        <Image
                          source={{ uri: signedUrls[rep.id] }}
                          style={styles.evidenceImg}
                          resizeMode="cover"
                        />
                      ) : null}
                      {ai ? (
                        <SurfaceCard tone="muted" padding="sm" style={{ marginTop: Spacing.xs }}>
                          <View style={styles.aiHeader}>
                            <Sparkles size={13} color={Colors.info} />
                            <Text style={styles.aiTitle}>
                              AI-ASSISTED OBSERVATION (NOT VERIFIED FACT · {ai.model})
                            </Text>
                          </View>
                          <Text style={styles.aiBody}>
                            Objects: {(ai.structured_result?.detected_objects || []).join(', ') || 'none'} ·{' '}
                            {ai.structured_result?.uncertainty_notes || ''}
                          </Text>
                        </SurfaceCard>
                      ) : null}
                    </SurfaceCard>
                  );
                })}
              </>
            ) : null}

            {/* Evidence Records */}
            {evidence.length > 0 ? (
              <>
                <SectionHeader title="Linked Evidence Records" />
                <SurfaceCard style={{ marginBottom: Spacing.md }}>
                  {evidence.map((ev) => (
                    <View key={ev.id} style={styles.timelineRow}>
                      <Text style={styles.timelineAction}>{ev.evidenceType}</Text>
                      <Text style={styles.timelineMeta}>
                        {ev.sourceType} · {new Date(ev.createdAt).toLocaleString()}
                      </Text>
                    </View>
                  ))}
                </SurfaceCard>
              </>
            ) : null}

            {/* Dispatch Orders */}
            {dispatches.length > 0 ? (
              <>
                <SectionHeader title="Rescue Dispatch Orders" />
                {dispatches.map((d) => (
                  <SurfaceCard key={d.id} tone="warning" style={{ marginBottom: Spacing.sm }}>
                    <StatusBadge
                      label={`${d.status}${d.isSimulated ? ' · SIMULATED' : ''}`}
                      tone="info"
                      style={{ marginBottom: 4 }}
                    />
                    <Text style={styles.evidenceDesc}>{d.dispatchNotes || 'Dispatch issued'}</Text>
                    <Text style={styles.metaText}>
                      Dispatched {new Date(d.dispatchedAt).toLocaleString()}
                    </Text>
                  </SurfaceCard>
                ))}
              </>
            ) : null}

            {/* Timeline */}
            <SectionHeader title="Response Timeline" />
            <SurfaceCard style={{ marginBottom: Spacing.md }}>
              {timeline.length === 0 ? (
                <Text style={styles.metaText}>No timeline transitions recorded yet.</Text>
              ) : (
                timeline.map((item) => (
                  <View key={item.id} style={styles.timelineRow}>
                    <Text style={styles.timelineAction}>
                      {item.eventAction} {item.newStatus ? `→ ${item.newStatus}` : ''}
                    </Text>
                    {item.notes ? <Text style={styles.timelineNotes}>{item.notes}</Text> : null}
                    <Text style={styles.timelineMeta}>
                      {item.actorRole.toUpperCase()} · {new Date(item.createdAt).toLocaleString()}
                    </Text>
                  </View>
                ))
              )}
            </SurfaceCard>

            <Button
              label="Open Safe Route Map"
              onPress={() => router.push('/map' as any)}
              icon={<RouteIcon size={IconSizes.sm} color={Colors.textInverse} />}
            />
          </>
        )}
      </ScrollView>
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
  scroll: { flex: 1 },
  content: { padding: Spacing.md, paddingBottom: Spacing.xl },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: Spacing.sm },
  title: { fontSize: Typography.size.title, fontWeight: Typography.weight.bold, color: Colors.textPrimary, marginBottom: 4 },
  category: { fontSize: Typography.size.caption, color: Colors.textSecondary, marginBottom: Spacing.sm },
  description: { fontSize: Typography.size.body, lineHeight: Typography.lineHeight.body, color: Colors.textPrimary, marginBottom: Spacing.sm },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { fontSize: Typography.size.caption, color: Colors.textSecondary, flex: 1 },
  sensorTop: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  sensorUid: { fontSize: Typography.size.bodySm, fontWeight: Typography.weight.bold, color: Colors.primary },
  sensorLine: { fontSize: Typography.size.caption, color: Colors.textPrimary, marginTop: 2 },
  evidenceDesc: { fontSize: Typography.size.bodySm, color: Colors.textPrimary, marginBottom: 4 },
  evidenceImg: { width: '100%', height: 180, borderRadius: Radii.sm, marginTop: Spacing.xs },
  aiHeader: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 2 },
  aiTitle: { fontSize: Typography.size.micro, fontWeight: Typography.weight.bold, color: Colors.info },
  aiBody: { fontSize: Typography.size.caption, color: Colors.textSecondary },
  timelineRow: { paddingVertical: Spacing.xs, borderBottomWidth: 1, borderBottomColor: Colors.border },
  timelineAction: { fontSize: Typography.size.bodySm, fontWeight: Typography.weight.semibold, color: Colors.textPrimary },
  timelineNotes: { fontSize: Typography.size.caption, color: Colors.textSecondary, marginTop: 2 },
  timelineMeta: { fontSize: Typography.size.micro, color: Colors.textTertiary, marginTop: 2 },
});

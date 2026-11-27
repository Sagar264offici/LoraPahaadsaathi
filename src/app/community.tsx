import React, { useCallback, useEffect, useState } from 'react';
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { AlertTriangle, Sparkles, Users } from 'lucide-react-native';
import { Colors, IconSizes, Radii, Spacing, Typography } from '@/theme/tokens';
import { COMMUNITY_HAZARD_CATEGORIES, categoryLabel } from '@/constants/hazards';
import {
  CommunityReportBundle,
  fetchCommunityReportBundles,
  getSignedEvidenceUrl,
} from '@/features/reporting/reportingService';
import { getQueuedReports, QueuedReportPayload } from '@/lib/storage/sqliteStore';
import { usePahaadSaathiSession } from '@/hooks/usePahaadSaathiData';
import { SurfaceCard } from '@/components/ui/SurfaceCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { BottomTabBar } from '@/components/navigation/BottomTabBar';
import { formatCoords, formatRelativeTime } from '@/utils/formatting';

export default function CommunityReportsScreen() {
  const router = useRouter();
  const { profile } = usePahaadSaathiSession();
  const [bundles, setBundles] = useState<CommunityReportBundle[]>([]);
  const [queued, setQueued] = useState<QueuedReportPayload[]>([]);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [selectedCat, setSelectedCat] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [q, list] = await Promise.all([
        getQueuedReports(),
        fetchCommunityReportBundles(false).catch(() => []),
      ]);
      setQueued(q);
      setBundles(list);

      const urlMap: Record<string, string> = {};
      for (const b of list) {
        if (b.media?.originalStoragePath && b.report.visibilityStatus === 'PUBLIC') {
          const signed = await getSignedEvidenceUrl(b.media.originalStoragePath);
          if (signed) urlMap[b.report.id] = signed;
        }
      }
      setSignedUrls(urlMap);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  const filtered = bundles.filter(
    (b) => selectedCat === 'ALL' || b.report.reportCategory === selectedCat
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Community Fallback Reports</Text>
          <Text style={styles.headerSub}>Supporting observations & gap coverage</Text>
        </View>
        <Button
          label="Report"
          onPress={() => router.push('/report' as any)}
          size="compact"
          icon={<AlertTriangle size={IconSizes.xs} color={Colors.textInverse} />}
        />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={Colors.primary} />}
      >
        {/* Local Offline Queue Items */}
        {queued.length > 0 ? (
          <SurfaceCard tone="warning" style={{ marginBottom: Spacing.md }}>
            <StatusBadge label={`${queued.length} QUEUED LOCALLY (UNSYNCED)`} tone="warning" />
            {queued.map((q) => (
              <Text key={q.clientIdempotencyKey} style={styles.queuedLine}>
                • {categoryLabel(q.reportCategory)}: {q.originalDescription}
              </Text>
            ))}
          </SurfaceCard>
        ) : null}

        {/* Category Filter */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll}>
          <Pressable
            onPress={() => setSelectedCat('ALL')}
            style={[styles.filterChip, selectedCat === 'ALL' && styles.filterChipActive]}
          >
            <Text style={[styles.filterText, selectedCat === 'ALL' && styles.filterTextActive]}>All</Text>
          </Pressable>
          {COMMUNITY_HAZARD_CATEGORIES.map((c) => {
            const active = selectedCat === c.id;
            return (
              <Pressable
                key={c.id}
                onPress={() => setSelectedCat(c.id)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>{c.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Users size={IconSizes.lg} color={Colors.textTertiary} />}
            title="No Community Reports"
            description="When travellers submit fallback hazard reports in uncovered segments, they appear here."
          />
        ) : (
          filtered.map(({ report, aiAnalysis }) => (
            <SurfaceCard key={report.id} style={{ marginBottom: Spacing.sm }}>
              <View style={styles.cardTop}>
                <StatusBadge
                  label={report.moderationStatus.replace(/_/g, ' ')}
                  tone={report.moderationStatus === 'APPROVED' ? 'safe' : 'warning'}
                />
                <Text style={styles.timeText}>{formatRelativeTime(report.createdAt)}</Text>
              </View>

              <Text style={styles.catLabel}>{categoryLabel(report.reportCategory)}</Text>
              <Text style={styles.descText}>{report.originalDescription}</Text>
              <Text style={styles.locText}>
                {report.locationLabel || formatCoords(report.latitude, report.longitude)}
              </Text>

              {signedUrls[report.id] ? (
                <Image
                  source={{ uri: signedUrls[report.id] }}
                  style={styles.photo}
                  resizeMode="cover"
                />
              ) : report.visibilityStatus === 'BLURRED_PREVIEW' ? (
                <SurfaceCard tone="muted" padding="sm" style={{ marginTop: Spacing.xs }}>
                  <Text style={styles.blurredNotice}>
                    Sensitive photograph hidden from public preview; original retained for authorized responders.
                  </Text>
                </SurfaceCard>
              ) : null}

              {aiAnalysis && aiAnalysis.analysisStatus === 'COMPLETED' ? (
                <SurfaceCard tone="muted" padding="sm" style={{ marginTop: Spacing.xs }}>
                  <View style={styles.aiHeader}>
                    <Sparkles size={13} color={Colors.info} />
                    <Text style={styles.aiTitle}>
                      AI-ASSISTED OBSERVATION (UNVERIFIED · {Math.round(aiAnalysis.confidence * 100)}%)
                    </Text>
                  </View>
                  <Text style={styles.aiDetail}>
                    Detected: {aiAnalysis.structuredResult.detected_objects.join(', ') || 'none'} ·{' '}
                    {aiAnalysis.structuredResult.uncertainty_notes}
                  </Text>
                </SurfaceCard>
              ) : null}

              {report.linkedIncidentId ? (
                <View style={{ marginTop: Spacing.xs }}>
                  <Button
                    label="View Linked Incident"
                    onPress={() => router.push(`/incident/${report.linkedIncidentId}` as any)}
                    variant="secondary"
                    size="compact"
                  />
                </View>
              ) : null}
            </SurfaceCard>
          ))
        )}
      </ScrollView>

      <BottomTabBar role={profile?.role} />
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
  headerTitle: { fontSize: Typography.size.subhead, fontWeight: Typography.weight.bold, color: Colors.textPrimary },
  headerSub: { fontSize: Typography.size.caption, color: Colors.textSecondary },
  scroll: { flex: 1 },
  content: { padding: Spacing.md, paddingBottom: Spacing.xl },
  queuedLine: { fontSize: Typography.size.caption, color: Colors.textPrimary, marginTop: 4 },
  filterScroll: { marginBottom: Spacing.sm },
  filterChip: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    marginRight: Spacing.xs,
  },
  filterChipActive: { backgroundColor: Colors.primarySoft, borderColor: Colors.primary },
  filterText: { fontSize: Typography.size.caption, color: Colors.textSecondary },
  filterTextActive: { color: Colors.primary, fontWeight: Typography.weight.bold },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  timeText: { fontSize: Typography.size.caption, color: Colors.textTertiary },
  catLabel: { fontSize: Typography.size.subhead, fontWeight: Typography.weight.bold, color: Colors.textPrimary },
  descText: { fontSize: Typography.size.bodySm, color: Colors.textPrimary, marginTop: 4 },
  locText: { fontSize: Typography.size.caption, color: Colors.textSecondary, marginTop: 4 },
  photo: { width: '100%', height: 180, borderRadius: Radii.sm, marginTop: Spacing.xs, backgroundColor: Colors.surfaceMuted },
  blurredNotice: { fontSize: Typography.size.caption, color: Colors.textSecondary },
  aiHeader: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 2 },
  aiTitle: { fontSize: Typography.size.micro, fontWeight: Typography.weight.bold, color: Colors.info },
  aiDetail: { fontSize: Typography.size.caption, color: Colors.textSecondary },
});

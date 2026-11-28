import { ScreenHeader } from '@/components/ui/ScreenHeader';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { MapPin, FileText, Users } from 'lucide-react-native';
import { IconSizes, Spacing, Typography } from '@/theme/tokens';
import { COMMUNITY_HAZARD_CATEGORIES, categoryLabel } from '@/constants/hazards';
import {
  CommunityReportBundle,
  fetchCommunityReportBundles,
  getSignedEvidenceUrl,
} from '@/features/reporting/reportingService';
import { getQueuedReports, QueuedReportPayload } from '@/lib/storage/sqliteStore';
import { usePahaadSaathiSession } from '@/hooks/usePahaadSaathiData';
import { ContentSection } from '@/components/ui/ContentSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { BottomTabBar } from '@/components/navigation/BottomTabBar';
import { ThemeColors, useTheme } from '@/theme/ThemeContext';
import { formatCoords, formatRelativeTime } from '@/utils/formatting';

export default function CommunityReportsScreen() {
  const router = useRouter();
  const { profile } = usePahaadSaathiSession();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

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
      <ScreenHeader
        title="Community reports"
        subtitle="Observations submitted by the public"
        actions={<Button label="Report a hazard" onPress={() => router.push('/report')} size="compact" />}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.primary} />
        }
      >
        {/* Local Offline Queue Items */}
        {queued.length > 0 ? (
          <ContentSection tone="warning" style={{ marginBottom: Spacing.md }}>
            <StatusBadge label={`${queued.length} QUEUED LOCALLY (UNSYNCED)`} tone="warning" />
            {queued.map((q) => (
              <Text key={q.clientIdempotencyKey} style={styles.queuedLine}>
                • {categoryLabel(q.reportCategory)}: {q.originalDescription}
              </Text>
            ))}
          </ContentSection>
        ) : null}

        {/* Category Filter */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterScroll}
          contentContainerStyle={{ paddingVertical: 2 }}
        >
          <AnimatedPressable
            onPress={() => setSelectedCat('ALL')}
            style={[styles.filterChip, selectedCat === 'ALL' && styles.filterChipActive]}
          >
            <Text style={[styles.filterText, selectedCat === 'ALL' && styles.filterTextActive]}>
              All
            </Text>
          </AnimatedPressable>
          {COMMUNITY_HAZARD_CATEGORIES.map((c) => {
            const active = selectedCat === c.id;
            return (
              <AnimatedPressable
                key={c.id}
                onPress={() => setSelectedCat(c.id)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {c.label}
                </Text>
              </AnimatedPressable>
            );
          })}
        </ScrollView>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Users size={IconSizes.lg} color={colors.textTertiary} />}
            title="No Community Reports"
            description="When travellers submit fallback hazard reports in uncovered segments, they appear here."
          />
        ) : (
          filtered.map(({ report, aiAnalysis }) => (
            <View
              key={report.id}
            >
              <ContentSection style={{ marginBottom: Spacing.sm }}>
                <View style={styles.cardTop}>
                  <StatusBadge
                    label={report.moderationStatus.replace(/_/g, ' ')}
                    tone={report.moderationStatus === 'APPROVED' ? 'safe' : 'warning'}
                  />
                  <Text style={styles.timeText}>{formatRelativeTime(report.createdAt)}</Text>
                </View>

                <Text style={styles.catLabel}>{categoryLabel(report.reportCategory)}</Text>
                <Text style={styles.descText}>{report.originalDescription}</Text>

                <View style={styles.locRow}>
                  <MapPin size={12} color={colors.textTertiary} />
                  <Text style={styles.locText} numberOfLines={1}>
                    {report.locationLabel || formatCoords(report.latitude, report.longitude)}
                  </Text>
                </View>

                {signedUrls[report.id] ? (
                  <Image
                    accessibilityLabel="Community hazard photograph"
                    source={{ uri: signedUrls[report.id] }}
                    style={styles.photo}
                    resizeMode="cover"
                  />
                ) : report.visibilityStatus === 'BLURRED_PREVIEW' ? (
                  <ContentSection tone="muted" padding="sm" style={{ marginTop: Spacing.xs }}>
                    <Text style={styles.blurredNotice}>
                      Sensitive photograph hidden from public preview; original retained for authorized responders.
                    </Text>
                  </ContentSection>
                ) : null}

                {aiAnalysis && aiAnalysis.analysisStatus === 'COMPLETED' ? (
                  <ContentSection tone="info" padding="sm" style={{ marginTop: Spacing.xs }}>
                    <View style={styles.aiHeader}>
                      <FileText size={13} color={colors.info} />
                      <Text style={styles.aiTitle}>
                        AI-ASSISTED OBSERVATION (UNVERIFIED ·{' '}
                        {Math.round(aiAnalysis.confidence * 100)}%)
                      </Text>
                    </View>
                    <Text style={styles.aiDetail}>
                      Detected: {aiAnalysis.structuredResult.detected_objects.join(', ') || 'none'} ·{' '}
                      {aiAnalysis.structuredResult.uncertainty_notes}
                    </Text>
                  </ContentSection>
                ) : null}

                {report.linkedIncidentId ? (
                  <View style={{ marginTop: Spacing.sm }}>
                    <Button
                      label="View Linked Incident"
                      onPress={() => router.push(`/incident/${report.linkedIncidentId}` as any)}
                      variant="secondary"
                      size="compact"
                    />
                  </View>
                ) : null}
              </ContentSection>
            </View>
          ))
        )}
      </ScrollView>

      <BottomTabBar role={profile?.role} />
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors, _isDark: boolean) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    scroll: { flex: 1 },
    content: { width: '100%', maxWidth: 1120, alignSelf: 'center', padding: Spacing.md, paddingBottom: Spacing.xl },
    queuedLine: {
      fontSize: Typography.size.caption,
      color: colors.textPrimary,
      marginTop: 6,
    },
    filterScroll: { marginBottom: Spacing.md },
    filterChip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 9999,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surface,
      marginRight: Spacing.xs,
    },
    filterChipActive: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primary,
    },
    filterText: {
      fontSize: Typography.size.caption,
      color: colors.textSecondary,
      fontWeight: Typography.weight.medium,
    },
    filterTextActive: {
      color: colors.primary,
      fontWeight: Typography.weight.bold,
    },
    cardTop: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 8,
    },
    timeText: {
      fontFamily: Typography.fontFamily.mono,
      fontSize: 11,
      color: colors.textTertiary,
    },
    catLabel: {
      fontSize: Typography.size.subhead,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
    },
    descText: {
      fontSize: Typography.size.bodySm,
      lineHeight: 20,
      color: colors.textPrimary,
      marginTop: 4,
    },
    locRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      marginTop: 8,
    },
    locText: {
      fontSize: Typography.size.caption,
      color: colors.textSecondary,
      flex: 1,
    },
    photo: {
      width: '100%',
      height: 190,
      borderRadius: 12,
      marginTop: Spacing.sm,
      backgroundColor: colors.surfaceInset,
    },
    blurredNotice: {
      fontSize: Typography.size.caption,
      color: colors.textSecondary,
    },
    aiHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      marginBottom: 3,
    },
    aiTitle: {
      fontSize: 10,
      fontWeight: Typography.weight.bold,
      color: colors.info,
      letterSpacing: 0.4,
    },
    aiDetail: {
      fontSize: Typography.size.caption,
      color: colors.textSecondary,
      lineHeight: 17,
    },
  });
}

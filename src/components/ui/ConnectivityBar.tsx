import React from 'react';
import { AppText as Text } from '@/components/ui/AppText';
import { StyleSheet, View } from 'react-native';
import { CloudOff, RefreshCw, Wifi } from 'lucide-react-native';
import { IconSizes, Radii, Spacing, Typography } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeContext';
import { LiveBeacon } from '@/components/ui/LiveBeacon';

interface ConnectivityBarProps {
  isOnline: boolean;
  lastSyncedAt: string | null;
  pendingOutboxCount: number;
  isStale?: boolean;
}

export function ConnectivityBar({
  isOnline,
  lastSyncedAt,
  pendingOutboxCount,
  isStale = false,
}: ConnectivityBarProps) {
  const { colors } = useTheme();

  const syncLabel = lastSyncedAt
    ? `Synced ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    : 'Awaiting sync';

  const toneStyle = !isOnline
    ? {
        bg: colors.dangerSoft,
        border: colors.dangerBorder,
        text: colors.danger,
        beacon: 'danger' as const,
      }
    : isStale
      ? {
          bg: colors.warningSoft,
          border: colors.warningBorder,
          text: colors.warning,
          beacon: 'warning' as const,
        }
      : {
          bg: colors.surfaceMuted,
          border: colors.border,
          text: colors.safe,
          beacon: 'safe' as const,
        };

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: toneStyle.bg,
          borderBottomColor: toneStyle.border,
        },
      ]}
      accessibilityLiveRegion="polite"
    >
      <View style={styles.left}>
        {isOnline ? (
          isStale ? (
            <Wifi size={IconSizes.xs} color={toneStyle.text} />
          ) : (
            <LiveBeacon tone="safe" size="sm" />
          )
        ) : (
          <CloudOff size={IconSizes.xs} color={toneStyle.text} />
        )}
        <Text style={[styles.statusText, { color: toneStyle.text }]} numberOfLines={1}>
          {!isOnline
            ? 'Offline · saved updates'
            : isStale
              ? 'Sensor updates delayed'
              : 'Live connection'}
        </Text>
      </View>

      <View style={styles.right}>
        {pendingOutboxCount > 0 ? (
          <View
            style={[
              styles.queuePill,
              {
                backgroundColor: colors.warningSoft,
                borderColor: colors.warningBorder,
              },
            ]}
          >
            <RefreshCw size={10} color={colors.warning} />
            <Text style={[styles.queueText, { color: colors.warning }]}>
              {pendingOutboxCount} queued
            </Text>
          </View>
        ) : null}
        <Text style={[styles.metaText, { color: colors.textTertiary }]}>{syncLabel}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderBottomWidth: 1,
    gap: Spacing.xs,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  statusText: {
    fontSize: 10,
    fontWeight: Typography.weight.bold,
    letterSpacing: 0.6,
  },
  queuePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radii.full,
    borderWidth: 1,
  },
  queueText: {
    fontSize: 10,
    fontWeight: Typography.weight.bold,
  },
  metaText: {
    fontFamily: Typography.fontFamily.mono,
    fontSize: 10,
  },
});

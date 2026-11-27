import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CloudOff, RefreshCw, Wifi } from 'lucide-react-native';
import { Colors, IconSizes, Radii, Spacing, Typography } from '@/theme/tokens';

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
  const syncLabel = lastSyncedAt
    ? `Synced ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    : 'Not yet synced';

  return (
    <View
      style={[
        styles.bar,
        !isOnline ? styles.barOffline : isStale ? styles.barStale : styles.barOnline,
      ]}
      accessibilityLiveRegion="polite"
    >
      <View style={styles.left}>
        {isOnline ? (
          <Wifi size={IconSizes.xs} color={isStale ? Colors.warning : Colors.safe} />
        ) : (
          <CloudOff size={IconSizes.xs} color={Colors.danger} />
        )}
        <Text
          style={[
            styles.statusText,
            { color: !isOnline ? Colors.danger : isStale ? Colors.warning : Colors.safe },
          ]}
        >
          {!isOnline
            ? 'OFFLINE MODE — LOCAL CACHE'
            : isStale
              ? 'TELEMETRY STALE — VERIFY CONNECTION'
              : 'CLOUD CONNECTED'}
        </Text>
      </View>

      <View style={styles.right}>
        {pendingOutboxCount > 0 ? (
          <View style={styles.queuePill}>
            <RefreshCw size={11} color={Colors.warning} />
            <Text style={styles.queueText}>{pendingOutboxCount} queued</Text>
          </View>
        ) : null}
        <Text style={styles.metaText}>{syncLabel}</Text>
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
    paddingVertical: Spacing.xs,
    borderBottomWidth: 1,
    gap: Spacing.xs,
  },
  barOnline: {
    backgroundColor: Colors.safeSoft,
    borderBottomColor: Colors.safeBorder,
  },
  barStale: {
    backgroundColor: Colors.warningSoft,
    borderBottomColor: Colors.warningBorder,
  },
  barOffline: {
    backgroundColor: Colors.dangerSoft,
    borderBottomColor: Colors.dangerBorder,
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
    fontSize: Typography.size.micro,
    fontWeight: Typography.weight.bold,
    letterSpacing: 0.4,
  },
  queuePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radii.xs,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.warningBorder,
  },
  queueText: {
    fontSize: Typography.size.micro,
    fontWeight: Typography.weight.semibold,
    color: Colors.warning,
  },
  metaText: {
    fontSize: Typography.size.micro,
    color: Colors.textSecondary,
  },
});

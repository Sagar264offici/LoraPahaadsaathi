import React from 'react';
import { AppText as Text } from '@/components/ui/AppText';
import { StyleSheet, View } from 'react-native';
import { ChevronRight, Cpu } from 'lucide-react-native';
import { Spacing, Typography } from '@/theme/tokens';
import { SensorEvent } from '@/types/domain';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { LiveBeacon } from '@/components/ui/LiveBeacon';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { useTheme } from '@/theme/ThemeContext';
import { formatRelativeTime } from '@/utils/formatting';

interface EventStreamRowProps {
  event: SensorEvent;
  nodeCode?: string;
  locationLabel?: string;
  verificationStatus?: string;
  onInspect?: () => void;
  onConfirm?: () => void;
  onDismiss?: () => void;
}

export function EventStreamRow({
  event,
  nodeCode = 'Unknown sensor',
  locationLabel = 'Location unavailable',
  verificationStatus = 'UNDER REVIEW',
  onInspect,
  onConfirm,
  onDismiss,
}: EventStreamRowProps) {
  const { colors } = useTheme();

  const eventType = event.eventType.toLowerCase();
  const isCombined = eventType.includes('combined') || (event.sw420Triggered && event.motionAnomaly);
  const isObservation = eventType.includes('observation') || eventType.includes('heartbeat');
  const eventTitle = isCombined
    ? 'Vibration and motion alert'
    : eventType.includes('burst')
      ? 'Vibration burst'
      : eventType.includes('vibration') || event.sw420Triggered
        ? 'Vibration alert'
        : /motion|rotation|jolt/.test(eventType) || event.motionAnomaly
          ? 'Motion alert'
          : isObservation ? 'Routine sensor observation' : event.eventType.replace(/_/g, ' ');

  return (
    <View
      style={[
        styles.row,
        {
          borderColor: isCombined ? colors.dangerBorder : colors.border,
        },
      ]}
    >
      {isCombined ? (
        <View style={[styles.severityBar, { backgroundColor: colors.danger }]} />
      ) : null}

      <View style={styles.content}>
        <View style={styles.topMeta}>
          <View style={styles.nodeGroup}>
            <View
              style={styles.nodeChip}
            >
              <Cpu size={12} color={colors.textSecondary} />
              <Text style={[styles.nodeIdMono, { color: colors.textPrimary }]}>{nodeCode}</Text>
            </View>
            {isCombined ? (
              <View
                style={styles.highPriorityPill}
              >
                <LiveBeacon tone="danger" size="sm" style={{ marginRight: 3 }} />
                <Text style={[styles.highPriorityText, { color: colors.danger }]}>
                  HIGH PRIORITY
                </Text>
              </View>
            ) : null}
          </View>
          <Text style={[styles.timeText, { color: colors.textTertiary }]}>
            {formatRelativeTime(event.receivedAt)}
          </Text>
        </View>

        <View style={styles.titleRow}>
          <View style={{ flex: 1, paddingRight: Spacing.xs }}>
            <Text style={[styles.eventTitle, { color: colors.textPrimary }]}>{eventTitle}</Text>
            <Text style={[styles.locationText, { color: colors.textSecondary }]} numberOfLines={1}>
              {locationLabel}
            </Text>
          </View>
          <StatusBadge
            label={verificationStatus}
            tone={
              verificationStatus === 'CONFIRMED'
                ? 'danger'
                : verificationStatus === 'DISMISSED'
                  ? 'unknown'
                  : isObservation
                    ? 'safe'
                    : 'warning'
            }
          />
        </View>

        {event.acceleration || event.gyroscope ? (
          <View
            style={styles.telemetryLine}
          >
            {event.acceleration ? (
              <Text style={[styles.telemetryText, { color: colors.textTertiary }]}>
                ACCEL{' '}
                <Text style={[styles.telemetryVal, { color: colors.textPrimary }]}>
                  X:{event.acceleration.x} Y:{event.acceleration.y} Z:{event.acceleration.z} mg
                </Text>
              </Text>
            ) : null}
            {event.gyroscope ? (
              <Text style={[styles.telemetryText, { color: colors.textTertiary }]}>
                GYRO{' '}
                <Text style={[styles.telemetryVal, { color: colors.textPrimary }]}>
                  X:{event.gyroscope.x} Y:{event.gyroscope.y} Z:{event.gyroscope.z} dps
                </Text>
              </Text>
            ) : null}
          </View>
        ) : null}

        <View style={styles.actionsLine}>
          {onConfirm && verificationStatus !== 'CONFIRMED' ? (
            <AnimatedPressable
              onPress={onConfirm}
              style={[
                styles.actionBtn,
                { backgroundColor: colors.dangerSolid, borderColor: colors.dangerDeep },
              ]}
              accessibilityRole="button"
            >
              <Text style={styles.confirmText}>CONFIRM</Text>
            </AnimatedPressable>
          ) : null}

          {onDismiss && verificationStatus !== 'DISMISSED' ? (
            <AnimatedPressable
              onPress={onDismiss}
              style={[
                styles.actionBtn,
                {
                  backgroundColor: colors.surfaceElevated,
                  borderColor: colors.borderStrong,
                },
              ]}
              accessibilityRole="button"
            >
              <Text style={[styles.dismissText, { color: colors.textSecondary }]}>DISMISS</Text>
            </AnimatedPressable>
          ) : null}

          {onInspect ? (
            <AnimatedPressable
              onPress={onInspect}
              style={[
                styles.actionBtn,
                styles.inspectBtn,
                {
                  backgroundColor: colors.primarySoft,
                  borderColor: colors.primaryBorder,
                },
              ]}
              accessibilityRole="button"
            >
              <Text style={[styles.inspectText, { color: colors.primary }]}>INSPECT</Text>
              <ChevronRight size={14} color={colors.primary} />
            </AnimatedPressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.xs,
    overflow: 'hidden',
  },
  severityBar: {
    width: 4,
  },
  content: {
    flex: 1,
    padding: Spacing.sm,
  },
  topMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
    gap: 8,
  },
  nodeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    flexWrap: 'wrap',
  },
  nodeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  nodeIdMono: {
    fontFamily: Typography.fontFamily.mono,
    fontSize: 11,
    fontWeight: Typography.weight.bold,
    letterSpacing: 0.4,
  },
  highPriorityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  highPriorityText: {
    fontSize: 10,
    fontWeight: Typography.weight.bold,
    letterSpacing: 0.5,
  },
  timeText: {
    fontFamily: Typography.fontFamily.mono,
    fontSize: 11,
    ...Typography.tabular,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 8,
    gap: 8,
  },
  eventTitle: {
    fontSize: Typography.size.body,
    fontWeight: Typography.weight.bold,
  },
  locationText: {
    fontSize: Typography.size.caption,
    marginTop: 2,
  },
  telemetryLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginBottom: Spacing.xs,
    paddingHorizontal: Spacing.xs,
    paddingVertical: 6,
  },
  telemetryText: {
    fontFamily: Typography.fontFamily.mono,
    fontSize: 11,
    fontWeight: Typography.weight.bold,
    letterSpacing: 0.4,
  },
  telemetryVal: {
    fontFamily: Typography.fontFamily.mono,
    fontWeight: Typography.weight.semibold,
  },
  actionsLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  actionBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: Typography.weight.bold,
    letterSpacing: 0.5,
  },
  dismissText: {
    fontSize: 11,
    fontWeight: Typography.weight.bold,
    letterSpacing: 0.5,
  },
  inspectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  inspectText: {
    fontSize: 11,
    fontWeight: Typography.weight.bold,
    letterSpacing: 0.5,
  },
});

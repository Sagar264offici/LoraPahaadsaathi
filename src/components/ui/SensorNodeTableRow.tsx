import React from 'react';
import { AppText as Text } from '@/components/ui/AppText';
import { StyleSheet, View } from 'react-native';
import { ChevronRight, Cpu, Radio, Zap } from 'lucide-react-native';
import { Spacing, Typography } from '@/theme/tokens';
import { SensorNode } from '@/types/domain';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { LiveBeacon } from '@/components/ui/LiveBeacon';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { useTheme } from '@/theme/ThemeContext';
import { nodeStatusToTone } from '@/constants/hazards';
import { formatRelativeTime } from '@/utils/formatting';

interface SensorNodeTableRowProps {
  node: SensorNode;
  onPress: () => void;
}

export function SensorNodeTableRow({ node, onPress }: SensorNodeTableRowProps) {
  const { colors } = useTheme();
  const isOnline = node.operationalStatus === 'ONLINE' || node.operationalStatus === 'ALERT';
  const isAlert = node.operationalStatus === 'ALERT';

  return (
    <AnimatedPressable
      onPress={onPress}
      style={[
        styles.row,
        {
          borderColor: isAlert ? colors.dangerBorder : colors.border,
        },
      ]}
      accessibilityRole="button"
      accessibilityLabel={`Inspect sensor node ${node.nodeCode}`}
    >
      <View style={styles.topRow}>
        <View style={styles.nodeIdentity}>
          <View
            style={styles.iconWrap}
          >
            <Cpu size={16} color={isAlert ? colors.danger : colors.textSecondary} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={[styles.nodeCodeMono, { color: colors.textPrimary }]}>
                {node.nodeCode}
              </Text>
              <LiveBeacon
                tone={isAlert ? 'danger' : isOnline ? 'safe' : 'warning'}
                size="sm"
              />
            </View>
            <Text
              style={[styles.locationText, { color: colors.textSecondary }]}
              numberOfLines={1}
            >
              {node.installationLocation}
            </Text>
          </View>
        </View>

        <StatusBadge
          label={node.operationalStatus}
          tone={nodeStatusToTone(node.operationalStatus)}
        />
      </View>

      <View
        style={styles.transducerStrip}
      >
        <View style={styles.transducerCell}>
          <View style={styles.cellLabelRow}>
            <Zap size={11} color={isOnline ? colors.safe : colors.textTertiary} />
            <Text style={[styles.sensorLabel, { color: colors.textTertiary }]}>SW-420</Text>
          </View>
          <Text style={[styles.sensorVal, { color: isOnline ? colors.safe : colors.textTertiary }]}>
            {isAlert ? 'TRIGGERED' : isOnline ? 'NOMINAL' : 'OFFLINE'}
          </Text>
        </View>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <View style={styles.transducerCell}>
          <View style={styles.cellLabelRow}>
            <Radio size={11} color={isOnline ? colors.primary : colors.textTertiary} />
            <Text style={[styles.sensorLabel, { color: colors.textTertiary }]}>MPU6050</Text>
          </View>
          <Text style={[styles.sensorVal, { color: isOnline ? colors.safe : colors.textTertiary }]}>
            {isOnline ? 'CALIBRATED' : 'STANDBY'}
          </Text>
        </View>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <View style={styles.transducerCell}>
          <Text style={[styles.sensorLabel, { color: colors.textTertiary }]}>LAST SEEN</Text>
          <Text style={[styles.lastSeenMono, { color: colors.textPrimary }]} numberOfLines={1}>
            {formatRelativeTime(node.lastSeenAt)}
          </Text>
        </View>

        <ChevronRight size={15} color={colors.textTertiary} />
      </View>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  row: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.xs,
    padding: Spacing.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.xs,
    gap: 8,
  },
  nodeIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  iconWrap: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nodeCodeMono: {
    fontFamily: Typography.fontFamily.mono,
    fontSize: Typography.size.bodySm,
    fontWeight: Typography.weight.bold,
    letterSpacing: 0.4,
  },
  locationText: {
    fontSize: Typography.size.caption,
    marginTop: 2,
  },
  transducerStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 8,
  },
  transducerCell: {
    flex: 1,
    gap: 2,
  },
  cellLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  divider: {
    width: 1,
    height: 22,
    marginHorizontal: 6,
  },
  sensorLabel: {
    fontSize: 9,
    fontWeight: Typography.weight.bold,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  sensorVal: {
    fontFamily: Typography.fontFamily.mono,
    fontSize: 11,
    fontWeight: Typography.weight.bold,
    letterSpacing: 0.3,
  },
  lastSeenMono: {
    fontFamily: Typography.fontFamily.mono,
    fontSize: 10,
    fontWeight: Typography.weight.semibold,
  },
});

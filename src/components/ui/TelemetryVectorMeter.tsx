import React, { useEffect } from 'react';
import { AppText as Text } from '@/components/ui/AppText';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { Spacing, Typography } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeContext';

interface TelemetryVectorMeterProps {
  axis: 'X' | 'Y' | 'Z';
  value: number;
  unit: 'mg' | 'dps';
  min?: number;
  max?: number;
  nominal?: number;
  threshold?: number;
}

export function TelemetryVectorMeter({
  axis,
  value,
  unit,
  min = -2000,
  max = 2000,
  nominal = 0,
  threshold = 300,
}: TelemetryVectorMeterProps) {
  const { colors } = useTheme();

  const deviation = Math.abs(value - nominal);
  const isAnomalous = deviation > threshold;

  const clampedVal = Math.max(min, Math.min(max, value));
  const percent = ((clampedVal - min) / (max - min)) * 100;

  const animatedWidth = useSharedValue(percent);

  useEffect(() => {
    animatedWidth.value = withSpring(percent, {
      damping: 18,
      stiffness: 180,
    });
  }, [percent, animatedWidth]);

  const barStyle = useAnimatedStyle(() => ({
    width: `${animatedWidth.value}%`,
  }));

  const valueColor = isAnomalous ? colors.danger : colors.textPrimary;
  const barFillColor = isAnomalous ? colors.danger : colors.primary;

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View
          style={[
            styles.axisBadge,
            {
              backgroundColor: colors.surfaceMuted,
              borderColor: isAnomalous ? colors.dangerBorder : colors.borderStrong,
            },
          ]}
        >
          <Text
            style={[
              styles.axisLabel,
              { color: isAnomalous ? colors.danger : colors.textPrimary },
            ]}
          >
            {axis}
          </Text>
        </View>
        <Text style={[styles.valueText, { color: valueColor }]} numberOfLines={1}>
          {value > 0 ? `+${value}` : `${value}`}
          <Text style={[styles.unitText, { color: colors.textTertiary }]}> {unit}</Text>
        </Text>
      </View>

      <View style={[styles.track, { backgroundColor: colors.border }]}>
        <View style={[styles.centerTick, { backgroundColor: colors.borderStrong }]} />
        <Animated.View
          style={[styles.fill, { backgroundColor: barFillColor }, barStyle]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: Spacing.xs,
    paddingVertical: Spacing.xxs,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
    gap: 4,
  },
  axisBadge: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  axisLabel: {
    fontSize: 11,
    fontWeight: Typography.weight.bold,
    fontFamily: Typography.fontFamily.mono,
  },
  valueText: {
    fontSize: Typography.size.caption,
    fontWeight: Typography.weight.bold,
    fontFamily: Typography.fontFamily.mono,
    ...Typography.tabular,
    flexShrink: 1,
  },
  unitText: {
    fontSize: 10,
    fontWeight: Typography.weight.regular,
  },
  track: {
    height: 7,
    borderRadius: 4,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
  },
  centerTick: {
    position: 'absolute',
    left: '50%',
    width: 1.5,
    height: '100%',
    zIndex: 2,
  },
  fill: {
    height: '100%',
    borderRadius: 4,
  },
});

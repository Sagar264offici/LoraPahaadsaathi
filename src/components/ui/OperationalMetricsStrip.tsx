import React from 'react';
import { AppText as Text } from '@/components/ui/AppText';
import { StyleSheet, View } from 'react-native';
import { Spacing, Typography } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeContext';

export interface MetricItem {
  label: string;
  value: string | number;
  subtext?: string;
  tone?: 'default' | 'safe' | 'warning' | 'danger';
}

export function OperationalMetricsStrip({ metrics }: { metrics: MetricItem[] }) {
  const { colors } = useTheme();

  return (
    <View style={styles.list}>
      {metrics.map(({ label, value, subtext, tone }) => (
        <View key={label} style={[styles.row, { borderBottomColor: colors.border }]}>
          <View style={styles.description}>
            <Text style={[styles.label, { color: colors.textPrimary }]}>{label}</Text>
            {subtext ? <Text style={{ color: colors.textSecondary }}>{subtext}</Text> : null}
          </View>
          <Text
            style={[
              styles.value,
              { color: !tone || tone === 'default' ? colors.textPrimary : colors[tone] },
            ]}
          >
            {value}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { marginHorizontal: Spacing.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  description: { flex: 1, gap: Spacing.xxs },
  label: { fontSize: Typography.size.body, fontWeight: Typography.weight.semibold },
  value: { fontSize: Typography.size.body, fontWeight: Typography.weight.bold, ...Typography.tabular },
});

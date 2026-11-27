import React from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { Radii, SemanticTone, Spacing, StatusTokens, Typography } from '@/theme/tokens';

interface StatusBadgeProps {
  label: string;
  tone?: SemanticTone;
  showDot?: boolean;
  style?: ViewStyle;
}

export function StatusBadge({
  label,
  tone = 'unknown',
  showDot = true,
  style,
}: StatusBadgeProps) {
  const palette = StatusTokens[tone];

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
        },
        style,
      ]}
    >
      {showDot ? <View style={[styles.dot, { backgroundColor: palette.dot }]} /> : null}
      <Text style={[styles.text, { color: palette.text }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.xs,
    paddingVertical: Spacing.xxs,
    borderRadius: Radii.xs,
    borderWidth: 1,
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: Radii.full,
  },
  text: {
    fontSize: Typography.size.micro,
    lineHeight: Typography.lineHeight.micro,
    fontWeight: Typography.weight.bold,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
});

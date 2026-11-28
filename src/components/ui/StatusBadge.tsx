import React from 'react';
import { AppText as Text } from '@/components/ui/AppText';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { SemanticTone, Typography } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeContext';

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
  const { colors } = useTheme();

  // 70/20/10 Color Rule:
  // 70% Neutral surface, 20% Structure/Text, 10% Accent Micro-Dot
  // Eliminates rainbow badge clutter across feeds and lists
  const palette = (() => {
    switch (tone) {
      case 'danger':
        return {
          text: colors.danger,
          dot: colors.danger,
        };
      case 'warning':
        return {
          text: colors.warning,
          dot: colors.warningBright,
        };
      case 'safe':
        return {
          text: colors.textPrimary,
          dot: colors.safe,
        };
      case 'primary':
        return {
          text: colors.textPrimary,
          dot: colors.primary,
        };
      case 'info':
        return {
          text: colors.textPrimary,
          dot: colors.info,
        };
      case 'unknown':
      default:
        return {
          text: colors.textSecondary,
          dot: colors.textTertiary,
        };
    }
  })();

  return (
    <View style={[styles.badge, style]}>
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
    paddingVertical: 3,
    gap: 5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  text: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: Typography.weight.bold,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
});

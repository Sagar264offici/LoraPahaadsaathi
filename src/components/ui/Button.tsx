import React from 'react';
import { AppText as Text } from '@/components/ui/AppText';
import {
  ActivityIndicator,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import { ControlHeights, Radii, Spacing, Typography } from '@/theme/tokens';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { useTheme } from '@/theme/ThemeContext';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: 'compact' | 'standard' | 'critical';
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  style?: ViewStyle;
  accessibilityLabel?: string;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'standard',
  disabled = false,
  loading = false,
  icon,
  style,
  accessibilityLabel,
}: ButtonProps) {
  const { colors } = useTheme();
  const height = ControlHeights[size];

  const getVariantStyle = (): ViewStyle => {
    switch (variant) {
      case 'primary':
        return {
          backgroundColor: colors.primarySolid,
          borderWidth: 1,
          borderColor: colors.primary,
        };
      case 'secondary':
        return {
          backgroundColor: colors.surfaceElevated,
          borderWidth: 1,
          borderColor: colors.borderStrong,
        };
      case 'danger':
        return {
          backgroundColor: colors.dangerSolid,
          borderWidth: 1,
          borderColor: colors.dangerDeep,
        };
      case 'ghost':
        return {
          backgroundColor: colors.surfaceMuted,
          borderWidth: 1,
          borderColor: colors.border,
        };
    }
  };

  const getTextColor = () => {
    switch (variant) {
      case 'primary':
      case 'danger':
        return '#FFFFFF';
      case 'secondary':
        return colors.textPrimary;
      case 'ghost':
        return colors.primary;
    }
  };

  return (
    <AnimatedPressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: disabled || loading }}
      style={[
        styles.base,
        { minHeight: height },
        getVariantStyle(),
        (disabled || loading) && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={getTextColor()} />
      ) : (
        <View style={styles.content}>
          {icon}
          <Text
            style={[
              styles.label,
              size === 'compact' && styles.labelCompact,
              { color: getTextColor() },
            ]}
          >
            {label}
          </Text>
        </View>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minWidth: ControlHeights.compact,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    flexShrink: 1,
  },
  label: {
    fontSize: Typography.size.body,
    fontWeight: Typography.weight.bold,
    letterSpacing: 0.2,
    flexShrink: 1,
    textAlign: 'center',
  },
  labelCompact: {
    fontSize: Typography.size.bodySm,
  },
  disabled: {
    opacity: 0.45,
  },
});

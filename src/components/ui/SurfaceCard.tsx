import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { Colors, Radii, Spacing } from '@/theme/tokens';

interface SurfaceCardProps {
  children: React.ReactNode;
  tone?: 'default' | 'muted' | 'danger' | 'warning' | 'primary';
  style?: ViewStyle;
  padding?: 'sm' | 'md' | 'lg';
}

export function SurfaceCard({
  children,
  tone = 'default',
  style,
  padding = 'md',
}: SurfaceCardProps) {
  return (
    <View
      style={[
        styles.card,
        padding === 'sm' && styles.padSm,
        padding === 'md' && styles.padMd,
        padding === 'lg' && styles.padLg,
        toneStyles[tone],
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  padSm: { padding: Spacing.sm },
  padMd: { padding: Spacing.md },
  padLg: { padding: Spacing.lg },
});

const toneStyles = StyleSheet.create({
  default: {
    backgroundColor: Colors.surface,
    borderColor: Colors.border,
  },
  muted: {
    backgroundColor: Colors.surfaceMuted,
    borderColor: Colors.border,
  },
  danger: {
    backgroundColor: Colors.dangerSoft,
    borderColor: Colors.dangerBorder,
  },
  warning: {
    backgroundColor: Colors.warningSoft,
    borderColor: Colors.warningBorder,
  },
  primary: {
    backgroundColor: Colors.primarySoft,
    borderColor: Colors.primaryBorder,
  },
});

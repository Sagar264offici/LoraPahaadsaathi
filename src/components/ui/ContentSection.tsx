import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { Spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeContext';

interface ContentSectionProps {
  children: React.ReactNode;
  tone?: 'default' | 'muted' | 'danger' | 'warning' | 'primary' | 'info';
  style?: ViewStyle;
  padding?: 'sm' | 'md' | 'lg';
}

export function ContentSection({
  children,
  tone = 'default',
  style,
  padding = 'md',
}: ContentSectionProps) {
  const { colors } = useTheme();
  const emphasis = tone !== 'default' && tone !== 'muted';

  return (
    <View
      style={[
        { paddingVertical: Spacing[padding], borderBottomColor: colors.divider },
        styles.section,
        emphasis && { borderLeftWidth: 2, borderLeftColor: colors[tone], paddingLeft: Spacing.sm },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { borderBottomWidth: StyleSheet.hairlineWidth },
});

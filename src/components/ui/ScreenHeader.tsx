import React from 'react';
import { AppText as Text } from '@/components/ui/AppText';
import { Image, StyleSheet, View } from 'react-native';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { ArrowLeft } from 'lucide-react-native';
import { ThemeToggle, useTheme } from '@/theme/ThemeContext';
import { Spacing, Typography } from '@/theme/tokens';

export function ScreenHeader({
  title,
  subtitle,
  onBack,
  actions,
  brand = false,
}: {
  title: string;
  brand?: boolean;
  subtitle?: string;
  onBack?: () => void;
  actions?: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.band, { backgroundColor: colors.masthead, borderBottomColor: colors.divider }]}>
      <View style={styles.inner}>
        <View style={styles.row}>
          {onBack ? (
            <AnimatedPressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={onBack}
              style={[styles.back, { backgroundColor: colors.primarySoft }]}
            >
              <ArrowLeft size={22} color={colors.primary} />
            </AnimatedPressable>
          ) : brand ? (
            <Image
              source={require('../../../assets/images/pahaadsaathi-logo.png')}
              style={styles.logo}
              resizeMode="contain"
              accessible={false}
            />
          ) : null}
          <View style={styles.titleBlock}>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }, brand && styles.brandTitle]}>{title}</Text>
            {subtitle ? <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text> : null}
          </View>
          <ThemeToggle />
        </View>
        {actions ? <View style={styles.actions}>{actions}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  band: { borderBottomWidth: StyleSheet.hairlineWidth },
  inner: {
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    gap: Spacing.xs,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  back: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
  },
  logo: { width: 48, height: 48 },
  titleBlock: { flex: 1 },
  title: { fontSize: 24, fontWeight: Typography.weight.bold },
  brandTitle: { fontSize: 21, letterSpacing: -0.5 },
  subtitle: { marginTop: 3, fontSize: 13, lineHeight: 18 },
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Spacing.xs },
});

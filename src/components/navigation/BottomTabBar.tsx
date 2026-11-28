import React from 'react';
import { AppText as Text } from '@/components/ui/AppText';
import { StyleSheet, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  Map as MapIcon,
  Radio,
  Shield,
  User,
  Users,
} from 'lucide-react-native';
import { IconSizes, Spacing, Typography } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeContext';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { UserRole } from '@/types/domain';

interface BottomTabBarProps {
  role?: UserRole;
}

const PRIVILEGED_ROLES: UserRole[] = ['responder', 'moderator', 'dispatcher', 'administrator'];

export function BottomTabBar({ role = 'citizen' }: BottomTabBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const hasOpsAccess = PRIVILEGED_ROLES.includes(role);

  const items = [
    { key: 'home', label: 'Status', route: '/', icon: Shield },
    { key: 'map', label: 'Map', route: '/map', icon: MapIcon },
    { key: 'report', label: 'Report', route: '/report', icon: AlertTriangle },
    { key: 'community', label: 'Reports', route: '/community', icon: Users },
    ...(hasOpsAccess ? [{ key: 'ops', label: 'Ops', route: '/ops', icon: Radio }] : []),
    { key: 'profile', label: 'Account', route: '/profile', icon: User },
  ];

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          paddingBottom: Math.max(insets.bottom, Spacing.xs),
        },
      ]}
    >
      <View style={styles.inner}>
        {items.map((item) => {
          const active =
            item.route === '/'
              ? pathname === '/' || pathname === '/index'
              : pathname.startsWith(item.route);
          const Icon = item.icon;
          return (
            <AnimatedPressable
              key={item.key}
              onPress={() => router.replace(item.route as any)}
              style={styles.tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={item.label}
            >
              <View style={[styles.iconWell, active && { backgroundColor: colors.primarySolid }]}>
                <Icon
                  size={IconSizes.md}
                  color={active ? colors.textInverse : colors.textSecondary}
                  strokeWidth={active ? 2.2 : 1.75}
                />
              </View>
              <Text
                style={[
                  styles.label,
                  { color: active ? colors.primary : colors.textSecondary },
                  active && styles.labelActive,
                ]}
                numberOfLines={1}
              >
                {item.label}
              </Text>
            </AnimatedPressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 5,
    paddingHorizontal: Spacing.xxs,
  },
  inner: { flexDirection: 'row', width: '100%', maxWidth: 840, alignSelf: 'center', gap: 3 },
  tab: {
    borderRadius: 12,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 56,
    gap: 2,
  },
  iconWell: { width: 42, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  label: {
    fontSize: 11,
    fontWeight: Typography.weight.medium,
  },
  labelActive: {
    fontWeight: Typography.weight.bold,
  },
});

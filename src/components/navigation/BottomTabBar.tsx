import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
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
import { Colors, IconSizes, Spacing, Typography } from '@/theme/tokens';
import { UserRole } from '@/types/domain';

interface BottomTabBarProps {
  role?: UserRole;
}

const PRIVILEGED_ROLES: UserRole[] = ['responder', 'moderator', 'dispatcher', 'administrator'];

export function BottomTabBar({ role = 'citizen' }: BottomTabBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const hasOpsAccess = PRIVILEGED_ROLES.includes(role);

  const items = [
    { key: 'home', label: 'Status', route: '/', icon: Shield },
    { key: 'map', label: 'Map', route: '/map', icon: MapIcon },
    { key: 'report', label: 'Report', route: '/report', icon: AlertTriangle },
    { key: 'community', label: 'Reports', route: '/community', icon: Users },
    ...(hasOpsAccess
      ? [{ key: 'ops', label: 'Ops HQ', route: '/ops', icon: Radio }]
      : []),
    { key: 'profile', label: 'Account', route: '/profile', icon: User },
  ];

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, Spacing.xs) }]}>
      {items.map((item) => {
        const active =
          item.route === '/'
            ? pathname === '/' || pathname === '/index'
            : pathname.startsWith(item.route);
        const Icon = item.icon;
        return (
          <Pressable
            key={item.key}
            onPress={() => router.replace(item.route as any)}
            style={styles.tab}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={item.label}
          >
            <Icon
              size={IconSizes.md}
              color={active ? Colors.primary : Colors.textTertiary}
              strokeWidth={active ? 2.2 : 1.75}
            />
            <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: Spacing.xs,
    paddingHorizontal: Spacing.xxs,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    gap: 2,
  },
  label: {
    fontSize: Typography.size.micro,
    fontWeight: Typography.weight.medium,
    color: Colors.textTertiary,
  },
  labelActive: {
    color: Colors.primary,
    fontWeight: Typography.weight.bold,
  },
});

import React from 'react';
import { View, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeContext';

export type BeaconTone = 'safe' | 'warning' | 'danger' | 'default' | 'info';
export type BeaconSize = 'sm' | 'md' | 'lg';

const sizes = { sm: 6, md: 8, lg: 11 };

export function LiveBeacon({
  tone = 'safe',
  size = 'md',
  style,
}: {
  tone?: BeaconTone;
  size?: BeaconSize;
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  const diameter = sizes[size];

  return (
    <View
      accessible={false}
      importantForAccessibility="no"
      style={[
        {
          width: diameter,
          height: diameter,
          borderRadius: diameter / 2,
          backgroundColor: colors[tone === 'default' ? 'unknown' : tone],
        },
        style,
      ]}
    />
  );
}

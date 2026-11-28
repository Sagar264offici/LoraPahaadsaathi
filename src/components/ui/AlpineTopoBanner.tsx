import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeContext';

interface AlpineTopoBannerProps {
  tone?: 'safe' | 'warning' | 'danger' | 'unknown' | 'primary';
}

/**
 * Pure vector Himalayan ridge + sensor radar arcs backdrop rendered inside hero status cards.
 * Uses semantic theme tokens so both dark and light surfaces feel atmospheric yet legible.
 */
export function AlpineTopoBanner({ tone = 'primary' }: AlpineTopoBannerProps) {
  const { colors, isDark } = useTheme();

  const accentColor =
    tone === 'danger'
      ? colors.danger
      : tone === 'warning'
      ? colors.warning
      : tone === 'unknown'
      ? colors.unknown
      : colors.primary;

  const ridgeOpacity = isDark ? 0.08 : 0.04;
  const lineOpacity = isDark ? 0.12 : 0.06;

  return (
    <View style={styles.container} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 400 160" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={`ridgeGrad-${tone}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={accentColor} stopOpacity={ridgeOpacity} />
            <Stop offset="100%" stopColor={accentColor} stopOpacity="0" />
          </LinearGradient>
        </Defs>

        {/* Distant Himalayan silhouette */}
        <Path
          d="M0 135 L55 98 L108 118 L175 68 L238 104 L292 52 L352 90 L400 72 L400 160 L0 160 Z"
          fill={`url(#ridgeGrad-${tone})`}
        />
        <Path
          d="M0 135 L55 98 L108 118 L175 68 L238 104 L292 52 L352 90 L400 72"
          fill="none"
          stroke={accentColor}
          strokeOpacity={lineOpacity}
          strokeWidth={1.25}
        />

        {/* Secondary closer contour */}
        <Path
          d="M0 150 L85 122 L150 138 L225 108 L310 130 L400 96"
          fill="none"
          stroke={accentColor}
          strokeOpacity={lineOpacity * 0.75}
          strokeWidth={1}
          strokeDasharray="4 4"
        />

        {/* Sensor beacon concentric radar rings anchored top-right */}
        <Circle
          cx="346"
          cy="34"
          r="24"
          fill="none"
          stroke={accentColor}
          strokeOpacity={lineOpacity * 0.85}
          strokeWidth={1}
        />
        <Circle
          cx="346"
          cy="34"
          r="48"
          fill="none"
          stroke={accentColor}
          strokeOpacity={lineOpacity * 0.55}
          strokeWidth={1}
        />
        <Circle
          cx="346"
          cy="34"
          r="76"
          fill="none"
          stroke={accentColor}
          strokeOpacity={lineOpacity * 0.3}
          strokeWidth={1}
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
});

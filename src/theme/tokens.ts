import { Platform } from 'react-native';

export const FontFamily = {
  display: Platform.select({ ios: 'System', default: 'sans-serif' }),
  body: Platform.select({ ios: 'System', default: 'sans-serif' }),
  medium: Platform.select({ ios: 'System', default: 'sans-serif-medium' }),
  mono: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
} as const;

export const Colors = {
  // Surfaces
  background: '#F6F5EF',       // Warm neutral off-white substrate
  surface: '#FFFFFF',          // Elevated crisp surface
  surfaceMuted: '#EDF0EA',     // Secondary inset surface
  surfaceTint: '#E6ECE6',      // Subtle selected/hover surface

  // Borders & Dividers
  border: '#DFE3DC',
  borderStrong: '#BFC7BE',

  // Typography
  textPrimary: '#1C241E',      // Deep basalt charcoal
  textSecondary: '#58625B',    // Muted slate
  textTertiary: '#747E77',     // Micro labels & units
  textInverse: '#FFFFFF',

  // Brand
  primary: '#B45309',
  primaryHover: '#92400E',
  primarySoft: '#FFFBEB',
  primaryBorder: '#EAC39C',

  // Semantic States
  safe: '#1F6B4E',
  safeSoft: '#E6F4EE',
  safeBorder: '#A7D7C2',

  warning: '#B45309',
  warningBright: '#D97706',
  warningSoft: '#FEF3C7',
  warningBorder: '#F3D08A',

  danger: '#B91C1C',
  dangerDeep: '#991B1B',
  dangerSoft: '#FEE2E2',
  dangerBorder: '#F5B5B5',

  info: '#1E5B88',
  infoSoft: '#E8F2FA',
  infoBorder: '#B4D3EA',

  unknown: '#525B56',
  unknownSoft: '#EAEDEA',
  unknownBorder: '#C7CEC9',
} as const;

export const Spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 40,
  xxxl: 48,
} as const;

export const Radii = {
  xs: 2,
  sm: 4,
  md: 6,
  lg: 12,
  full: 9999,
} as const;

export const Typography = {
  fontFamily: { sans: FontFamily.body, mono: FontFamily.mono },
  tabular: {
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
  size: {
    micro: 11,
    caption: 12,
    bodySm: 13,
    body: 15,
    subhead: 17,
    title: 20,
    heading: 24,
    displaySm: 28,
    display: 34,
  },
  lineHeight: {
    micro: 14,
    caption: 16,
    bodySm: 18,
    body: 22,
    subhead: 24,
    title: 26,
    heading: 30,
    displaySm: 34,
    display: 40,
  },
  weight: {
    regular: '400' as const,
    medium: '500' as const,
    semibold: '600' as const,
    bold: '700' as const,
  },
} as const;

export const IconSizes = {
  xs: 14,
  sm: 16,
  md: 20,
  lg: 24,
} as const;

export const ControlHeights = {
  compact: 44,
  standard: 48,
  critical: 56,
  touchMin: 48,
} as const;

export const Shadows = {
  none: {
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  subtle: {
    shadowColor: '#1C241E',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 2,
    elevation: 1,
  },
  overlay: {
    shadowColor: '#92400E',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
} as const;

export type SemanticTone = 'primary' | 'safe' | 'warning' | 'danger' | 'info' | 'unknown';

export const StatusTokens: Record<
  SemanticTone,
  { bg: string; border: string; text: string; dot: string }
> = {
  primary: {
    bg: Colors.primarySoft,
    border: Colors.primaryBorder,
    text: Colors.primary,
    dot: Colors.primary,
  },
  safe: {
    bg: Colors.safeSoft,
    border: Colors.safeBorder,
    text: Colors.safe,
    dot: Colors.safe,
  },
  warning: {
    bg: Colors.warningSoft,
    border: Colors.warningBorder,
    text: Colors.warning,
    dot: Colors.warningBright,
  },
  danger: {
    bg: Colors.dangerSoft,
    border: Colors.dangerBorder,
    text: Colors.danger,
    dot: Colors.danger,
  },
  info: {
    bg: Colors.infoSoft,
    border: Colors.infoBorder,
    text: Colors.info,
    dot: Colors.info,
  },
  unknown: {
    bg: Colors.unknownSoft,
    border: Colors.unknownBorder,
    text: Colors.unknown,
    dot: Colors.unknown,
  },
};

export const MapMarkerTokens = {
  sensorOnline: Colors.primary,
  sensorWarning: Colors.warningBright,
  sensorOffline: Colors.unknown,
  hardwareIncident: Colors.danger,
  communityReport: Colors.warning,
  officialClosure: Colors.dangerDeep,
  rescueTeam: Colors.info,
} as const;

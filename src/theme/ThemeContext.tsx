import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Moon, Sun } from 'lucide-react-native';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';

const THEME_STORAGE_KEY = '@pahaadsaathi/theme_mode';

export interface ThemeColors {
  isDark: boolean;
  masthead: string;
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  surfaceTint: string;
  surfaceInset: string;
  border: string;
  borderSubtle: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  textInverse: string;
  primary: string;
  primarySolid: string;
  primaryHover: string;
  primarySoft: string;
  primaryBorder: string;
  safe: string;
  safeSoft: string;
  safeBorder: string;
  warning: string;
  warningBright: string;
  warningSoft: string;
  warningBorder: string;
  danger: string;
  dangerSolid: string;
  dangerDeep: string;
  dangerSoft: string;
  dangerBorder: string;
  info: string;
  infoSoft: string;
  infoBorder: string;
  unknown: string;
  unknownSoft: string;
  unknownBorder: string;
  cardBg: string;
  cardBorder: string;
  divider: string;
  inputBg: string;
  shadowColor: string;
}

export const LightColors: ThemeColors = {
  isDark: false,
  masthead: '#F8FBFA',
  background: '#F5F9F8',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceMuted: '#EDF5F2',
  surfaceTint: '#DCE9E5',
  surfaceInset: '#E8F2EF',
  border: '#DCE9E5',
  borderSubtle: '#EDF5F2',
  borderStrong: '#BACFC9',
  textPrimary: '#142B2A',
  textSecondary: '#435C59',
  textTertiary: '#516C68',
  textInverse: '#FFFFFF',
  primary: '#176456',
  primarySolid: '#176456',
  primaryHover: '#124E43',
  primarySoft: '#E2F0EB',
  primaryBorder: '#B5D5CA',
  safe: '#047857',
  safeSoft: '#F0FDF4',
  safeBorder: '#BBF7D0',
  warning: '#B45309',
  warningBright: '#D97706',
  warningSoft: '#FFFBEB',
  warningBorder: '#FDE68A',
  danger: '#B4232C',
  dangerSolid: '#B4232C',
  dangerDeep: '#991B1B',
  dangerSoft: '#FEF2F2',
  dangerBorder: '#FECACA',
  info: '#206092',
  infoSoft: '#F0F9FF',
  infoBorder: '#BAE6FD',
  unknown: '#64748B',
  unknownSoft: '#F1F5F9',
  unknownBorder: '#CBD5E1',
  cardBg: '#FFFFFF',
  cardBorder: '#DCE9E5',
  divider: '#DCE9E5',
  inputBg: '#F5F9F8',
  shadowColor: '#0F172A',
};

export const DarkColors: ThemeColors = {
  isDark: true,
  masthead: '#0F1B1B',
  background: '#080C14',
  surface: '#0F1522',
  surfaceElevated: '#151E2E',
  surfaceMuted: '#0B101A',
  surfaceTint: '#172233',
  surfaceInset: '#090D15',
  border: '#1C2638',
  borderSubtle: '#131B28',
  borderStrong: '#2A384F',
  textPrimary: '#F8FAFC',
  textSecondary: '#B9C6D6',
  textTertiary: '#A0AFC2',
  textInverse: '#FFFFFF',
  primary: '#A6DEC9',
  primarySolid: '#236C59',
  primaryHover: '#1A5446',
  primarySoft: '#193830',
  primaryBorder: '#3A6558',
  safe: '#10B981',
  safeSoft: 'rgba(16, 185, 129, 0.12)',
  safeBorder: 'rgba(16, 185, 129, 0.28)',
  warning: '#F59E0B',
  warningBright: '#FBBF24',
  warningSoft: 'rgba(245, 158, 11, 0.12)',
  warningBorder: 'rgba(245, 158, 11, 0.28)',
  danger: '#FF9299',
  dangerSolid: '#B4232C',
  dangerDeep: '#B91C1C',
  dangerSoft: 'rgba(239, 68, 68, 0.14)',
  dangerBorder: 'rgba(239, 68, 68, 0.32)',
  info: '#38BDF8',
  infoSoft: 'rgba(56, 189, 248, 0.12)',
  infoBorder: 'rgba(56, 189, 248, 0.28)',
  unknown: '#94A3B8',
  unknownSoft: 'rgba(148, 163, 184, 0.10)',
  unknownBorder: 'rgba(148, 163, 184, 0.20)',
  cardBg: '#0F1522',
  cardBorder: '#1C2638',
  divider: '#1C2638',
  inputBg: '#090E16',
  shadowColor: '#000000',
};

export type ThemeMode = 'light' | 'dark';

interface ThemeContextType {
  mode: ThemeMode;
  isDark: boolean;
  colors: ThemeColors;
  toggleTheme: () => void;
  setMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextType>({
  mode: 'light',
  isDark: false,
  colors: LightColors,
  toggleTheme: () => {},
  setMode: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>('light');

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((saved) => {
        if (!mounted) return;
        if (saved === 'light' || saved === 'dark') {
          setModeState(saved);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    AsyncStorage.setItem(THEME_STORAGE_KEY, next).catch(() => {});
  }, []);

  const toggleTheme = useCallback(() => {
    setModeState((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      AsyncStorage.setItem(THEME_STORAGE_KEY, next).catch(() => {});
      return next;
    });
  }, []);

  const isDark = mode === 'dark';
  const colors = isDark ? DarkColors : LightColors;

  return (
    <ThemeContext.Provider value={{ mode, isDark, colors, toggleTheme, setMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function ThemeToggle({ style }: { style?: any }) {
  const { isDark, toggleTheme, colors } = useTheme();

  return (
    <AnimatedPressable
      onPress={toggleTheme}
      style={[
        styles.toggleBtn,
        {
          backgroundColor: colors.surfaceElevated,
          borderColor: colors.borderStrong,
        },
        style,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`Switch to ${isDark ? 'light' : 'dark'} mode`}
    >
      <View
        style={[
          styles.iconGlow,
          {
            backgroundColor: isDark ? 'rgba(251, 191, 36, 0.14)' : 'rgba(15, 23, 42, 0.06)',
          },
        ]}
      >
        {isDark ? (
          <Sun size={15} color="#FBBF24" strokeWidth={2.2} />
        ) : (
          <Moon size={15} color="#334155" strokeWidth={2.2} />
        )}
      </View>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  toggleBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconGlow: {
    width: 26,
    height: 26,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

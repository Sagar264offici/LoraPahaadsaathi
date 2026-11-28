import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { ThemeProvider, useTheme } from '@/theme/ThemeContext';

function RootNav() {
  const { colors, isDark } = useTheme();

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: 'none',
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="map" />
        <Stack.Screen name="report" />
        <Stack.Screen name="community" />
        <Stack.Screen name="profile" />
        <Stack.Screen name="emergency" />
        <Stack.Screen name="incident/[id]" />
        <Stack.Screen name="node/[id]" />
        <Stack.Screen name="ops/index" />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <ThemeProvider>
        <ErrorBoundary>
          <RootNav />
        </ErrorBoundary>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

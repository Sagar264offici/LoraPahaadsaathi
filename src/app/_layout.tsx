import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { UsbTelemetryProvider } from '@/components/UsbDemoTelemetry';
import { Colors } from '@/theme/tokens';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <UsbTelemetryProvider>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: Colors.background },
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
            <Stack.Screen name="ops/index" />
          </Stack>
        </UsbTelemetryProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}

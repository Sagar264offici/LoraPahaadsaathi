import React, { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { ChevronLeft, MapPin, PhoneCall, ShieldAlert } from 'lucide-react-native';
import { Colors, IconSizes, Radii, Spacing, Typography } from '@/theme/tokens';
import { SurfaceCard } from '@/components/ui/SurfaceCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Button } from '@/components/ui/Button';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { formatCoords } from '@/utils/formatting';

const EMERGENCY_CONTACTS = [
  {
    id: '112',
    name: 'National Emergency Response (112)',
    number: '112',
    scope: 'Police, Fire & Unified Rescue (24x7)',
  },
  {
    id: '108',
    name: 'Emergency Medical Ambulance (108)',
    number: '108',
    scope: 'Trauma & Medical Evacuation',
  },
  {
    id: 'sdrf',
    name: 'Uttarakhand SDRF Control Room',
    number: '+919411112973',
    scope: 'Mountain Landslide & High-Altitude Rescue',
  },
  {
    id: '1033',
    name: 'NHAI Highway Patrol (1033)',
    number: '1033',
    scope: 'National Highway Road Clearance',
  },
];

export default function EmergencyScreen() {
  const router = useRouter();
  const [coords, setCoords] = useState<{ lat: number; lon: number; alt: number | null } | null>(null);
  const [locError, setLocError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          setLocError('Location permission denied. Enable GPS to read exact coordinates.');
          return;
        }
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        setCoords({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          alt: pos.coords.altitude !== null ? Math.round(pos.coords.altitude) : null,
        });
      } catch {
        setLocError('Unable to acquire GPS fix.');
      }
    })();
  }, []);

  const dial = (num: string) => {
    Linking.openURL(`tel:${num}`).catch(() => {});
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={12}>
          <ChevronLeft size={IconSizes.md} color={Colors.textPrimary} />
        </Pressable>
        <Text style={styles.headerTitle}>Emergency Help</Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <SurfaceCard tone="danger" style={{ marginBottom: Spacing.md }}>
          <View style={styles.topTag}>
            <StatusBadge label="DIRECT CALL DISPATCH" tone="danger" />
            <ShieldAlert size={IconSizes.md} color={Colors.danger} />
          </View>
          <Text style={styles.noticeTitle}>Relay Your Exact Location</Text>
          <Text style={styles.noticeBody}>
            Automated SMS/call dispatch is not simulated as sent here. Tapping any authority below opens your phone dialer directly so you speak with a live emergency operator.
          </Text>

          <View style={styles.gpsBox}>
            <MapPin size={IconSizes.sm} color={Colors.textPrimary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.gpsLabel}>CURRENT GPS COORDINATES</Text>
              <Text style={styles.gpsValue}>
                {coords ? formatCoords(coords.lat, coords.lon) : locError || 'Acquiring GPS fix...'}
              </Text>
              {coords?.alt !== null && coords?.alt !== undefined ? (
                <Text style={styles.gpsAlt}>Altitude: {coords.alt} m ASL</Text>
              ) : null}
            </View>
          </View>
        </SurfaceCard>

        <SectionHeader title="Authorized Emergency Helplines" />

        {EMERGENCY_CONTACTS.map((c) => (
          <SurfaceCard key={c.id} style={styles.contactCard}>
            <View style={styles.contactRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.contactName}>{c.name}</Text>
                <Text style={styles.contactScope}>{c.scope}</Text>
                <Text style={styles.contactNum}>{c.number}</Text>
              </View>
              <Button
                label="Call"
                onPress={() => dial(c.number)}
                variant={c.id === '112' ? 'danger' : 'primary'}
                size="compact"
                icon={<PhoneCall size={IconSizes.xs} color={Colors.textInverse} />}
              />
            </View>
          </SurfaceCard>
        ))}

        <View style={{ marginTop: Spacing.sm }}>
          <Button
            label="Submit Geotagged Fallback Hazard Report"
            onPress={() => router.push('/report' as any)}
            variant="secondary"
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: Typography.size.subhead,
    fontWeight: Typography.weight.bold,
    color: Colors.textPrimary,
  },
  scroll: { flex: 1 },
  content: { padding: Spacing.md, paddingBottom: Spacing.xl },
  topTag: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
  noticeTitle: {
    fontSize: Typography.size.subhead,
    fontWeight: Typography.weight.bold,
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  noticeBody: {
    fontSize: Typography.size.bodySm,
    lineHeight: Typography.lineHeight.bodySm,
    color: Colors.textSecondary,
    marginBottom: Spacing.md,
  },
  gpsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: Radii.sm,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.dangerBorder,
  },
  gpsLabel: {
    fontSize: Typography.size.micro,
    fontWeight: Typography.weight.bold,
    color: Colors.textTertiary,
  },
  gpsValue: {
    fontSize: Typography.size.body,
    fontWeight: Typography.weight.bold,
    color: Colors.textPrimary,
  },
  gpsAlt: {
    fontSize: Typography.size.caption,
    color: Colors.textSecondary,
  },
  contactCard: {
    marginBottom: Spacing.sm,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  contactName: {
    fontSize: Typography.size.body,
    fontWeight: Typography.weight.semibold,
    color: Colors.textPrimary,
  },
  contactScope: {
    fontSize: Typography.size.caption,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  contactNum: {
    fontSize: Typography.size.bodySm,
    fontWeight: Typography.weight.bold,
    color: Colors.primary,
    marginTop: 4,
  },
});

import { ScreenHeader } from '@/components/ui/ScreenHeader';
import React, { useEffect, useMemo, useState } from 'react';
import { AppText as Text } from '@/components/ui/AppText';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { MapPin, PhoneCall, ShieldAlert } from 'lucide-react-native';
import { IconSizes, Spacing, Typography } from '@/theme/tokens';
import { ContentSection } from '@/components/ui/ContentSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Button } from '@/components/ui/Button';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { ThemeColors, useTheme } from '@/theme/ThemeContext';
import { formatCoords } from '@/utils/formatting';

const EMERGENCY_CONTACTS = [
  {
    id: '112',
    code: '112',
    name: 'National Emergency Response',
    number: '112',
    scope: 'Police, Fire & Unified Rescue (24x7)',
  },
  {
    id: '108',
    code: '108',
    name: 'Emergency Medical Ambulance',
    number: '108',
    scope: 'Trauma & Medical Evacuation',
  },
  {
    id: 'sdrf',
    code: 'SDRF',
    name: 'Uttarakhand SDRF Control Room',
    number: '+919411112973',
    scope: 'Mountain Landslide & High-Altitude Rescue',
  },
  {
    id: '1033',
    code: '1033',
    name: 'NHAI Highway Patrol',
    number: '1033',
    scope: 'National Highway Road Clearance',
  },
];

export default function EmergencyScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const [coords, setCoords] = useState<{ lat: number; lon: number; alt: number | null } | null>(
    null
  );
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
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScreenHeader
        title="Emergency help"
        onBack={() => router.back()}
      />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <Button
          label="Call 112"
          variant="danger"
          size="critical"
          onPress={() => dial('112')}
          icon={<PhoneCall size={20} color="#FFFFFF" />}
          style={{ marginBottom: Spacing.md, borderRadius: 28 }}
        />
        <View>
          <ContentSection tone="danger" style={styles.heroCard}>
            <View style={styles.topTag}>
              <StatusBadge label="DIRECT CALL DISPATCH" tone="danger" />
              <ShieldAlert size={IconSizes.md} color={colors.danger} />
            </View>
            <Text style={styles.noticeTitle}>Share your location</Text>
            <Text style={styles.noticeBody}>
              Tell the operator what happened and read out your coordinates when asked.
            </Text>

            <View style={styles.gpsBox}>
              <View style={styles.gpsIconWrap}>
                <MapPin size={IconSizes.sm} color={colors.danger} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.gpsLabel}>Current coordinates</Text>
                <Text style={styles.gpsValue}>
                  {coords ? formatCoords(coords.lat, coords.lon) : locError || 'Acquiring GPS fix...'}
                </Text>
                {coords?.alt !== null && coords?.alt !== undefined ? (
                  <Text style={styles.gpsAlt}>Elevation: {coords.alt} m ASL</Text>
                ) : null}
              </View>
            </View>
          </ContentSection>
        </View>

        <SectionHeader title="Emergency contacts" />

        {EMERGENCY_CONTACTS.map((c) => (
          <View key={c.id}>
            <ContentSection style={styles.contactCard}>
              <View style={styles.contactRow}>
                <View
                  style={[
                    styles.codeBadge,
                    c.id === '112'
                      ? { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder }
                      : { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder },
                  ]}
                >
                  <Text
                    style={[
                      styles.codeText,
                      { color: c.id === '112' ? colors.danger : colors.primary },
                    ]}
                  >
                    {c.code}
                  </Text>
                </View>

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
                  icon={<PhoneCall size={IconSizes.xs} color="#FFFFFF" />}
                />
              </View>
            </ContentSection>
          </View>
        ))}

        <View style={{ marginTop: Spacing.sm }}>
          <Button
            label="Report a hazard"
            onPress={() => router.push('/report' as any)}
            variant="secondary"
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors, _isDark: boolean) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    scroll: { flex: 1 },
    content: { width: '100%', maxWidth: 1120, alignSelf: 'center', padding: Spacing.md, paddingBottom: Spacing.xl },
    heroCard: {
      marginBottom: Spacing.md,
      overflow: 'hidden',
      position: 'relative',
    },
    topTag: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: Spacing.xs,
    },
    noticeTitle: {
      fontSize: Typography.size.title,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
      marginBottom: 4,
    },
    noticeBody: {
      fontSize: Typography.size.bodySm,
      lineHeight: Typography.lineHeight.bodySm,
      color: colors.textSecondary,
      marginBottom: Spacing.md,
    },
    gpsBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
      padding: Spacing.sm,
    },
    gpsIconWrap: {
      width: 36,
      height: 36,
      alignItems: 'center',
      justifyContent: 'center',
    },
    gpsLabel: {
      fontSize: 10,
      fontWeight: Typography.weight.bold,
      letterSpacing: 0.7,
      color: colors.textTertiary,
    },
    gpsValue: {
      fontFamily: Typography.fontFamily.mono,
      fontSize: Typography.size.body,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
      marginTop: 2,
    },
    gpsAlt: {
      fontFamily: Typography.fontFamily.mono,
      fontSize: Typography.size.caption,
      color: colors.textSecondary,
      marginTop: 2,
    },
    contactCard: {
      marginBottom: Spacing.xs,
    },
    contactRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
    },
    codeBadge: {
      width: 48,
      height: 48,
      alignItems: 'center',
      justifyContent: 'center',
    },
    codeText: {
      fontFamily: Typography.fontFamily.mono,
      fontSize: Typography.size.bodySm,
      fontWeight: Typography.weight.bold,
    },
    contactName: {
      fontSize: Typography.size.body,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
    },
    contactScope: {
      fontSize: Typography.size.caption,
      color: colors.textSecondary,
      marginTop: 2,
    },
    contactNum: {
      fontFamily: Typography.fontFamily.mono,
      fontSize: Typography.size.bodySm,
      fontWeight: Typography.weight.bold,
      color: colors.primary,
      marginTop: 4,
    },
  });
}

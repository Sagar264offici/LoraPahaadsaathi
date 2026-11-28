import { ScreenHeader } from '@/components/ui/ScreenHeader';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppText as Text } from '@/components/ui/AppText';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import {
  AlertTriangle,
  Bike,
  Car,
  ChevronRight,
  Cpu,
  Footprints,
  Navigation,
  Route as RouteIcon,
  ShieldAlert,
  Truck,
} from 'lucide-react-native';
import { IconSizes, MapMarkerTokens, Spacing, Typography } from '@/theme/tokens';
import { MountainMap } from '@/components/map/MountainMap';
import { useOperationalFeed, usePahaadSaathiSession } from '@/hooks/usePahaadSaathiData';
import { fetchCommunityReportBundles } from '@/features/reporting/reportingService';
import { calculateEmergencyRoute } from '@/lib/valhalla/routing';
import { CommunityReport, RouteCalculationResult, SensorNode, VehicleProfile } from '@/types/domain';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Button } from '@/components/ui/Button';
import { ContentSection } from '@/components/ui/ContentSection';
import { LiveBeacon } from '@/components/ui/LiveBeacon';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { ThemeColors, useTheme } from '@/theme/ThemeContext';
import { BottomTabBar } from '@/components/navigation/BottomTabBar';
import { formatDistance, formatDuration } from '@/utils/formatting';

const MOUNTAIN_CORRIDORS = [
  {
    id: 'rishikesh-devprayag',
    label: 'Rishikesh → Devprayag (NH-07)',
    origin: { lat: 30.1332, lon: 78.3248 },
    destination: { lat: 30.1459, lon: 78.5996 },
  },
  {
    id: 'pipalkoti-joshimath',
    label: 'Pipalkoti → Joshimath (via Helang)',
    origin: { lat: 30.4367, lon: 79.4294 },
    destination: { lat: 30.5564, lon: 79.5638 },
  },
  {
    id: 'rudraprayag-sonprayag',
    label: 'Rudraprayag → Sonprayag',
    origin: { lat: 30.2844, lon: 78.9811 },
    destination: { lat: 30.63, lon: 78.9983 },
  },
];

const VEHICLE_PROFILES: {
  id: VehicleProfile;
  label: string;
  icon: React.ComponentType<{ size?: number; color?: string }>;
}[] = [
  { id: 'auto', label: 'Car', icon: Car },
  { id: 'truck', label: 'Rescue Truck', icon: Truck },
  { id: 'motorcycle', label: 'Moto', icon: Bike },
  { id: 'pedestrian', label: 'On Foot', icon: Footprints },
];

const EMPTY_ROUTE: RouteCalculationResult['geometry'] = [];

export default function SafetyMapScreen() {
  const router = useRouter();
  const { profile } = usePahaadSaathiSession();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const { incidents, nodes, closures } = useOperationalFeed(profile?.id);
  const [reports, setReports] = useState<CommunityReport[]>([]);
  const [selectedCorridor, setSelectedCorridor] = useState(MOUNTAIN_CORRIDORS[1]);
  const [vehicleProfile, setVehicleProfile] = useState<VehicleProfile>('auto');
  const [useGpsOrigin, setUseGpsOrigin] = useState(false);
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [routeResult, setRouteResult] = useState<RouteCalculationResult | null>(null);
  const [routingBusy, setRoutingBusy] = useState(false);
  const [selectedNode, setSelectedNode] = useState<SensorNode | null>(null);
  const openIncident = useCallback((id: string) => router.push(`/incident/${id}` as any), [router]);

  useEffect(() => {
    fetchCommunityReportBundles(false)
      .then((bundles) => setReports(bundles.map((b) => b.report)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          const pos = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          setGpsCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        }
      } catch {
        // Optional GPS
      }
    })();
  }, []);

  const handleCalculateRoute = async () => {
    setRoutingBusy(true);
    try {
      const origin = useGpsOrigin && gpsCoords ? gpsCoords : selectedCorridor.origin;
      const res = await calculateEmergencyRoute({
        origin,
        destination: selectedCorridor.destination,
        vehicleProfile,
        confirmedClosures: closures,
      });
      setRouteResult(res);
    } finally {
      setRoutingBusy(false);
    }
  };

  const mapRegion = {
    latitude: selectedCorridor.origin.lat,
    longitude: selectedCorridor.origin.lon,
    latitudeDelta: 0.25,
    longitudeDelta: 0.25,
  };

  const confirmedClosures = closures.filter((c) => c.verificationStatus === 'CONFIRMED').length;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader
        title="Corridor map"
        subtitle="Road closures, sensors and detours"
        actions={<StatusBadge label={`${confirmedClosures} road closures`} tone={confirmedClosures > 0 ? 'danger' : 'unknown'} />}
      />

      {/* Map Canvas */}
      <View style={styles.mapContainer}>
        <MountainMap
          region={mapRegion}
          nodes={nodes}
          incidents={incidents}
          reports={reports}
          closures={closures}
          routeGeometry={routeResult?.geometry ?? EMPTY_ROUTE}
          onSelectIncident={openIncident}
          onSelectNode={setSelectedNode}
        />
      </View>

      {/* Semantic Legend Strip */}
      <View style={styles.legendStrip}>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: MapMarkerTokens.sensorOnline }]} />
          <Text style={styles.legendText}>Node</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: MapMarkerTokens.hardwareIncident }]} />
          <Text style={styles.legendText}>Sensor Alert</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: MapMarkerTokens.communityReport }]} />
          <Text style={styles.legendText}>Report</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: MapMarkerTokens.officialClosure }]} />
          <Text style={styles.legendText}>Closure</Text>
        </View>
      </View>

      {/* Routing & Selected Node Controls */}
      <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent}>
        {selectedNode ? (
          <AnimatedPressable
            onPress={() => router.push(`/node/${selectedNode.id}` as any)}
            style={styles.selectedNodeRow}
            accessibilityRole="button"
          >
            <View style={styles.nodeIconWrap}>
              <Cpu size={16} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                <Text style={styles.selectedNodeMono}>{selectedNode.nodeCode}</Text>
                <LiveBeacon
                  tone={selectedNode.operationalStatus === 'ONLINE' ? 'safe' : 'warning'}
                  size="sm"
                />
                <StatusBadge
                  label={selectedNode.operationalStatus}
                  tone={selectedNode.operationalStatus === 'ONLINE' ? 'safe' : 'warning'}
                />
              </View>
              <Text style={styles.selectedNodeSub} numberOfLines={1}>
                {selectedNode.installationLocation} · Tap for live IMU telemetry
              </Text>
            </View>
            <ChevronRight size={18} color={colors.primary} />
          </AnimatedPressable>
        ) : null}

        <ContentSection style={styles.controlCard}>
          <Text style={styles.label}>MOUNTAIN CORRIDOR</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
            {MOUNTAIN_CORRIDORS.map((c) => {
              const active = selectedCorridor.id === c.id;
              return (
                <AnimatedPressable
                  key={c.id}
                  onPress={() => setSelectedCorridor(c)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{c.label}</Text>
                </AnimatedPressable>
              );
            })}
          </ScrollView>

          <Text style={styles.label}>VALHALLA VEHICLE PROFILE</Text>
          <View style={styles.profileRow}>
            {VEHICLE_PROFILES.map((vp) => {
              const active = vehicleProfile === vp.id;
              const Icon = vp.icon;
              return (
                <AnimatedPressable
                  key={vp.id}
                  onPress={() => setVehicleProfile(vp.id)}
                  style={[styles.chip, styles.profileChip, active && styles.chipActive]}
                >
                  <Icon
                    size={13}
                    color={active ? colors.primary : colors.textSecondary}
                  />
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{vp.label}</Text>
                </AnimatedPressable>
              );
            })}
          </View>

          <AnimatedPressable
            onPress={() => setUseGpsOrigin((v) => !v)}
            style={[
              styles.gpsToggle,
              useGpsOrigin && gpsCoords && styles.gpsToggleActive,
            ]}
            disabled={!gpsCoords}
          >
            <Navigation
              size={IconSizes.xs}
              color={useGpsOrigin && gpsCoords ? colors.primary : colors.textTertiary}
            />
            <Text
              style={[
                styles.gpsToggleText,
                useGpsOrigin && gpsCoords && { color: colors.primary, fontWeight: '600' },
              ]}
            >
              {gpsCoords
                ? useGpsOrigin
                  ? 'Origin: My Live GPS Coordinates'
                  : 'Tap to use Live GPS as Route Origin'
                : 'GPS Unavailable (Using Corridor Start)'}
            </Text>
          </AnimatedPressable>

          <Button
            label="Calculate Safe Emergency Route"
            onPress={handleCalculateRoute}
            loading={routingBusy}
            icon={<RouteIcon size={IconSizes.sm} color="#FFFFFF" />}
          />
        </ContentSection>

        {routeResult ? (
          <ContentSection style={styles.routeResultCard}>
            <View style={styles.routeTop}>
              <StatusBadge
                label={routeResult.status.replace(/_/g, ' ')}
                tone={
                  routeResult.status === 'NO_SAFE_ROUTE' || routeResult.status === 'ERROR'
                    ? 'danger'
                    : routeResult.status === 'ALTERNATE_AVAILABLE'
                      ? 'warning'
                      : 'safe'
                }
              />
              <Text style={styles.routeTime}>
                {new Date(routeResult.calculatedAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </Text>
            </View>

            {routeResult.geometry.length > 0 ? (
              <Text style={styles.routeMetric}>
                {formatDistance(routeResult.distanceMeters)} · ETA{' '}
                {formatDuration(routeResult.durationSeconds)} ({routeResult.vehicleProfile})
              </Text>
            ) : (
              <View style={styles.noRouteRow}>
                <ShieldAlert size={IconSizes.sm} color={colors.danger} />
                <Text style={styles.noRouteText}>
                  No safe road route is available. Valhalla could not find a connected path avoiding confirmed closures.
                </Text>
              </View>
            )}

            {routeResult.avoidanceReason ? (
              <View style={styles.avoidRow}>
                <AlertTriangle size={IconSizes.xs} color={colors.warning} />
                <Text style={styles.avoidText}>{routeResult.avoidanceReason}</Text>
              </View>
            ) : null}
          </ContentSection>
        ) : null}
      </ScrollView>

      <BottomTabBar role={profile?.role} />
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors, isDark: boolean) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    mapContainer: {
      height: 250,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.surfaceInset,
    },
    legendStrip: {
      flexDirection: 'row',
      justifyContent: 'space-around',
      paddingVertical: 8,
      paddingHorizontal: Spacing.sm,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    dot: { width: 8, height: 8, borderRadius: 4 },
    legendText: {
      fontSize: 11,
      fontWeight: Typography.weight.medium,
      color: colors.textSecondary,
    },
    sheet: { flex: 1 },
    sheetContent: { width: '100%', maxWidth: 1120, alignSelf: 'center', padding: Spacing.md, paddingBottom: Spacing.xl },
    selectedNodeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: Spacing.sm,
      marginBottom: Spacing.sm,
    },
    nodeIconWrap: {
      width: 34,
      height: 34,
      alignItems: 'center',
      justifyContent: 'center',
    },
    selectedNodeMono: {
      fontFamily: Typography.fontFamily.mono,
      fontSize: Typography.size.bodySm,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
    },
    selectedNodeSub: {
      fontSize: Typography.size.caption,
      color: colors.textSecondary,
      marginTop: 2,
    },
    controlCard: {
      marginBottom: Spacing.sm,
    },
    label: {
      fontSize: 10,
      fontWeight: Typography.weight.bold,
      color: colors.textTertiary,
      letterSpacing: 0.7,
      marginBottom: 8,
    },
    chipRow: { marginBottom: Spacing.md },
    profileRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: Spacing.xs,
      marginBottom: Spacing.md,
    },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surfaceInset,
      marginRight: Spacing.xs,
    },
    profileChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginRight: 0,
    },
    chipActive: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primary,
    },
    chipText: {
      fontSize: Typography.size.caption,
      color: colors.textSecondary,
      fontWeight: Typography.weight.semibold,
    },
    chipTextActive: {
      color: colors.primary,
      fontWeight: Typography.weight.bold,
    },
    gpsToggle: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: 10,
      backgroundColor: colors.surfaceInset,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: Spacing.md,
    },
    gpsToggleActive: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primaryBorder,
    },
    gpsToggleText: {
      fontSize: Typography.size.caption,
      color: colors.textSecondary,
    },
    routeResultCard: {
      borderColor: colors.borderStrong,
    },
    routeTop: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 8,
    },
    routeTime: {
      fontFamily: Typography.fontFamily.mono,
      fontSize: 11,
      color: colors.textTertiary,
    },
    routeMetric: {
      fontSize: Typography.size.subhead,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
      fontFamily: Typography.fontFamily.mono,
    },
    noRouteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    noRouteText: {
      flex: 1,
      fontSize: Typography.size.bodySm,
      color: colors.danger,
      fontWeight: Typography.weight.medium,
      lineHeight: 19,
    },
    avoidRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      marginTop: 10,
      padding: 10,
    },
    avoidText: {
      flex: 1,
      fontSize: Typography.size.caption,
      color: isDark ? colors.textPrimary : colors.textSecondary,
      lineHeight: 17,
    },
  });
}

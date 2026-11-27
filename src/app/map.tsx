import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { AlertTriangle, Navigation, Route as RouteIcon, ShieldAlert } from 'lucide-react-native';
import { Colors, IconSizes, MapMarkerTokens, Radii, Spacing, Typography } from '@/theme/tokens';
import { MountainMap } from '@/components/map/MountainMap';
import { UsbDemoTelemetry } from '@/components/UsbDemoTelemetry';
import { useOperationalFeed, usePahaadSaathiSession } from '@/hooks/usePahaadSaathiData';
import { fetchCommunityReportBundles } from '@/features/reporting/reportingService';
import { calculateEmergencyRoute } from '@/lib/valhalla/routing';
import { CommunityReport, RouteCalculationResult, SensorNode, VehicleProfile } from '@/types/domain';
import { SurfaceCard } from '@/components/ui/SurfaceCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Button } from '@/components/ui/Button';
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
    destination: { lat: 30.6300, lon: 78.9983 },
  },
];

const VEHICLE_PROFILES: { id: VehicleProfile; label: string }[] = [
  { id: 'auto', label: 'Response Car' },
  { id: 'truck', label: 'Rescue Truck' },
  { id: 'motorcycle', label: 'Motorcycle' },
  { id: 'pedestrian', label: 'On Foot' },
];
const EMPTY_ROUTE: RouteCalculationResult['geometry'] = [];

export default function SafetyMapScreen() {
  const router = useRouter();
  const { profile } = usePahaadSaathiSession();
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
          const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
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

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Safety Map & Valhalla Routing</Text>
        <StatusBadge
          label={`${closures.filter((c) => c.verificationStatus === 'CONFIRMED').length} CLOSURES`}
          tone={closures.some((c) => c.verificationStatus === 'CONFIRMED') ? 'danger' : 'safe'}
        />
      </View>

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
          <Text style={styles.legendText}>Node Online</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: MapMarkerTokens.hardwareIncident }]} />
          <Text style={styles.legendText}>HW Incident</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: MapMarkerTokens.communityReport }]} />
          <Text style={styles.legendText}>Community</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: MapMarkerTokens.officialClosure }]} />
          <Text style={styles.legendText}>Confirmed Closure</Text>
        </View>
      </View>

      {/* Routing & Selected Node Controls */}
      <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent}>
        <UsbDemoTelemetry />
        {selectedNode ? (
          <SurfaceCard tone="muted" padding="sm" style={{ marginBottom: Spacing.sm }}>
            <Text style={styles.nodeInfoTitle}>
              {selectedNode.displayName} ({selectedNode.nodeCode})
            </Text>
            <Text style={styles.nodeInfoSub}>
              Status: {selectedNode.operationalStatus} · {selectedNode.installationLocation}
            </Text>
          </SurfaceCard>
        ) : null}

        <Text style={styles.label}>CORRIDOR</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
          {MOUNTAIN_CORRIDORS.map((c) => {
            const active = selectedCorridor.id === c.id;
            return (
              <Pressable
                key={c.id}
                onPress={() => setSelectedCorridor(c)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{c.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Text style={styles.label}>VALHALLA VEHICLE PROFILE</Text>
        <View style={styles.profileRow}>
          {VEHICLE_PROFILES.map((vp) => {
            const active = vehicleProfile === vp.id;
            return (
              <Pressable
                key={vp.id}
                onPress={() => setVehicleProfile(vp.id)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{vp.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.originRow}>
          <Pressable
            onPress={() => setUseGpsOrigin((v) => !v)}
            style={styles.gpsToggle}
            disabled={!gpsCoords}
          >
            <Navigation size={IconSizes.xs} color={useGpsOrigin ? Colors.primary : Colors.textTertiary} />
            <Text style={styles.gpsToggleText}>
              {gpsCoords
                ? useGpsOrigin
                  ? 'Origin: My Live GPS'
                  : 'Use Live GPS as Origin'
                : 'Live GPS Unavailable (Using Corridor Start)'}
            </Text>
          </Pressable>
        </View>

        <Button
          label="Calculate Safe Emergency Route"
          onPress={handleCalculateRoute}
          loading={routingBusy}
          icon={<RouteIcon size={IconSizes.sm} color={Colors.textInverse} />}
        />

        {routeResult ? (
          <SurfaceCard
            tone={
              routeResult.status === 'NO_SAFE_ROUTE' || routeResult.status === 'ERROR'
                ? 'danger'
                : routeResult.status === 'ALTERNATE_AVAILABLE'
                  ? 'warning'
                  : 'primary'
            }
            style={{ marginTop: Spacing.sm }}
          >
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
                {formatDistance(routeResult.distanceMeters)} · ETA {formatDuration(routeResult.durationSeconds)} ({routeResult.vehicleProfile})
              </Text>
            ) : (
              <View style={styles.noRouteRow}>
                <ShieldAlert size={IconSizes.sm} color={Colors.danger} />
                <Text style={styles.noRouteText}>
                  No safe road route is available. Valhalla could not find a connected path avoiding confirmed closures.
                </Text>
              </View>
            )}

            {routeResult.avoidanceReason ? (
              <View style={styles.avoidRow}>
                <AlertTriangle size={IconSizes.xs} color={Colors.warning} />
                <Text style={styles.avoidText}>{routeResult.avoidanceReason}</Text>
              </View>
            ) : null}
          </SurfaceCard>
        ) : null}
      </ScrollView>

      <BottomTabBar role={profile?.role} />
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
  headerTitle: {
    fontSize: Typography.size.subhead,
    fontWeight: Typography.weight.bold,
    color: Colors.textPrimary,
  },
  mapContainer: {
    height: 250,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  legendStrip: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 6,
    paddingHorizontal: Spacing.sm,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: Typography.size.micro, color: Colors.textSecondary },
  sheet: { flex: 1 },
  sheetContent: { padding: Spacing.md, paddingBottom: Spacing.xl },
  nodeInfoTitle: { fontSize: Typography.size.bodySm, fontWeight: Typography.weight.bold, color: Colors.textPrimary },
  nodeInfoSub: { fontSize: Typography.size.caption, color: Colors.textSecondary },
  label: {
    fontSize: Typography.size.micro,
    fontWeight: Typography.weight.bold,
    color: Colors.textSecondary,
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  chipRow: { marginBottom: Spacing.sm },
  profileRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs, marginBottom: Spacing.sm },
  chip: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    marginRight: Spacing.xs,
  },
  chipActive: {
    backgroundColor: Colors.primarySoft,
    borderColor: Colors.primary,
  },
  chipText: { fontSize: Typography.size.caption, color: Colors.textSecondary, fontWeight: Typography.weight.medium },
  chipTextActive: { color: Colors.primary, fontWeight: Typography.weight.bold },
  originRow: { marginBottom: Spacing.sm },
  gpsToggle: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  gpsToggleText: { fontSize: Typography.size.caption, color: Colors.textSecondary },
  routeTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  routeTime: { fontSize: Typography.size.micro, color: Colors.textTertiary },
  routeMetric: { fontSize: Typography.size.subhead, fontWeight: Typography.weight.bold, color: Colors.textPrimary },
  noRouteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  noRouteText: { flex: 1, fontSize: Typography.size.bodySm, color: Colors.danger, fontWeight: Typography.weight.medium },
  avoidRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 6 },
  avoidText: { flex: 1, fontSize: Typography.size.caption, color: Colors.textSecondary },
});

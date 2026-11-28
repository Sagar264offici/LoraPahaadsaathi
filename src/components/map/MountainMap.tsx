import React from 'react';
import { StyleSheet } from 'react-native';
import MapView, { Circle, Marker, Polyline, type Region } from 'react-native-maps';
import { MapMarkerTokens } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeContext';
import {
  CommunityReport,
  Incident,
  RoadClosure,
  SensorNode,
} from '@/types/domain';

export interface MountainMapProps {
  region: Region;
  nodes: SensorNode[];
  incidents: Incident[];
  reports: CommunityReport[];
  closures: RoadClosure[];
  routeGeometry: { lat: number; lon: number }[];
  onSelectIncident: (incidentId: string) => void;
  onSelectNode: (node: SensorNode) => void;
}

export function MountainMap({
  region,
  nodes,
  incidents,
  reports,
  closures,
  routeGeometry,
  onSelectIncident,
  onSelectNode,
}: MountainMapProps) {
  const { colors, isDark } = useTheme();
  return (
    <MapView
      style={styles.map}
      initialRegion={region}
      region={region}
      userInterfaceStyle={isDark ? 'dark' : 'light'}
      showsUserLocation
      showsCompass
    >
      {/* Sensor Nodes */}
      {nodes.map((node) => {
        const pinColor =
          node.operationalStatus === 'ONLINE'
            ? MapMarkerTokens.sensorOnline
            : node.operationalStatus === 'ALERT'
              ? MapMarkerTokens.hardwareIncident
              : node.operationalStatus === 'STALE'
                ? MapMarkerTokens.sensorWarning
                : MapMarkerTokens.sensorOffline;
        return (
          <Marker
            key={`node-${node.id}`}
            coordinate={{ latitude: node.latitude, longitude: node.longitude }}
            title={`Node ${node.nodeCode}: ${node.operationalStatus}`}
            description={node.installationLocation}
            pinColor={pinColor}
            onPress={() => onSelectNode(node)}
          />
        );
      })}

      {/* Hardware & Verified Incidents */}
      {incidents
        .filter((i) => i.status !== 'RESOLVED' && i.status !== 'FALSE_ALARM' && i.status !== 'CLOSED')
        .map((inc) => (
          <Marker
            key={`inc-${inc.id}`}
            coordinate={{ latitude: inc.latitude, longitude: inc.longitude }}
            title={`${inc.incidentSource === 'HARDWARE_SENSOR' ? '[HW]' : '[INC]'} ${inc.title}`}
            description={`${inc.severity} · ${inc.status}`}
            pinColor={
              inc.incidentSource === 'HARDWARE_SENSOR'
                ? MapMarkerTokens.hardwareIncident
                : MapMarkerTokens.communityReport
            }
            onPress={() => onSelectIncident(inc.id)}
          />
        ))}

      {/* Unlinked Community Fallback Reports */}
      {reports
        .filter((r) => !r.linkedIncidentId && r.visibilityStatus === 'PUBLIC')
        .map((rep) => (
          <Marker
            key={`rep-${rep.id}`}
            coordinate={{ latitude: rep.latitude, longitude: rep.longitude }}
            title={`Community: ${rep.reportCategory.replace(/_/g, ' ')}`}
            description={rep.originalDescription}
            pinColor={MapMarkerTokens.communityReport}
          />
        ))}

      {/* Official Confirmed Road Closures */}
      {closures
        .filter((c) => c.verificationStatus === 'CONFIRMED' && c.closureStatus !== 'REOPENED')
        .map((c) => {
          const coords = c.geometry.type === 'Point' ? (c.geometry.coordinates as number[]) : null;
          if (!coords || coords.length < 2) return null;
          const center = { latitude: coords[1], longitude: coords[0] };
          return (
            <React.Fragment key={`closure-${c.id}`}>
              <Circle
                center={center}
                radius={c.geometry.radiusMeters ?? 250}
                strokeColor={MapMarkerTokens.officialClosure}
                fillColor="rgba(153, 27, 27, 0.22)"
                strokeWidth={2}
              />
              <Marker
                coordinate={center}
                title={`CLOSED: ${c.roadName}`}
                description={`Confirmed ${c.confirmedAt ? new Date(c.confirmedAt).toLocaleString() : ''}`}
                pinColor={MapMarkerTokens.officialClosure}
              />
            </React.Fragment>
          );
        })}

      {/* Valhalla Route Geometry */}
      {routeGeometry.length > 1 ? (
        <Polyline
          coordinates={routeGeometry.map((pt) => ({ latitude: pt.lat, longitude: pt.lon }))}
          strokeColor={colors.primary}
          strokeWidth={4}
        />
      ) : null}
    </MapView>
  );
}

const styles = StyleSheet.create({
  map: {
    width: '100%',
    height: '100%',
  },
});

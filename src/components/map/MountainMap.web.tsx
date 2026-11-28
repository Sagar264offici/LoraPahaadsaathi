import { useEffect, useRef, useState } from 'react';
import type { LayerGroup, Map as LeafletMap } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapMarkerTokens } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeContext';
import type { MountainMapProps } from './MountainMap';

type MapScene = { api: typeof import('leaflet'); map: LeafletMap; overlays: LayerGroup };

function tooltip(text: string) {
  const element = document.createElement('span');
  element.textContent = text;
  return element;
}

function validCoordinates(latitude: number, longitude: number) {
  return Number.isFinite(latitude) && Number.isFinite(longitude);
}

export function MountainMap({ region, nodes, incidents, reports, closures, routeGeometry, onSelectIncident, onSelectNode }: MountainMapProps) {
  const { colors } = useTheme();
  const container = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<MapScene | null>(null);
  const [mapError, setMapError] = useState(false);
  const { latitude, longitude, latitudeDelta, longitudeDelta } = region;

  useEffect(() => {
    let map: LeafletMap | undefined;
    let observer: ResizeObserver | undefined;
    let disposed = false;

    void import('leaflet').then((api) => {
      if (disposed || !container.current) return;
      map = api.map(container.current, { scrollWheelZoom: false });
      api.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
      const overlays = api.layerGroup().addTo(map);
      observer = new ResizeObserver(() => map?.invalidateSize());
      observer.observe(container.current);
      setScene({ api, map, overlays });
    }).catch(() => {
      if (!disposed) setMapError(true);
    });

    return () => {
      disposed = true;
      observer?.disconnect();
      map?.remove();
    };
  }, []);

  useEffect(() => {
    if (!scene) return;
    const route = routeGeometry.filter(({ lat, lon }) => validCoordinates(lat, lon));
    if (route.length > 1) {
      scene.map.fitBounds(route.map(({ lat, lon }) => [lat, lon]), { padding: [24, 24], maxZoom: 16 });
      return;
    }
    scene.map.fitBounds([
      [latitude - latitudeDelta / 2, longitude - longitudeDelta / 2],
      [latitude + latitudeDelta / 2, longitude + longitudeDelta / 2],
    ]);
  }, [scene, latitude, longitude, latitudeDelta, longitudeDelta, routeGeometry]);

  useEffect(() => {
    if (!scene) return;
    const { api, overlays } = scene;
    overlays.clearLayers();

    const route = routeGeometry.filter(({ lat, lon }) => validCoordinates(lat, lon));
    if (route.length > 1) {
      api.polyline(route.map(({ lat, lon }) => [lat, lon]), { color: colors.primary, weight: 5 }).addTo(overlays);
    }

    const dot = (lat: number, lon: number, label: string, color: string) =>
      api.circleMarker([lat, lon], { radius: 7, color: '#fff', weight: 2, fillColor: color, fillOpacity: 1 })
        .bindTooltip(tooltip(label)).addTo(overlays);

    for (const node of nodes) {
      if (!validCoordinates(node.latitude, node.longitude)) continue;
      const colors = {
        ONLINE: MapMarkerTokens.sensorOnline,
        ALERT: MapMarkerTokens.hardwareIncident,
        STALE: MapMarkerTokens.sensorWarning,
        OFFLINE: MapMarkerTokens.sensorOffline,
        UNKNOWN: MapMarkerTokens.sensorOffline,
      };
      dot(node.latitude, node.longitude, `${node.nodeCode} · ${node.operationalStatus}`, colors[node.operationalStatus])
        .on('click', () => onSelectNode(node));
    }
    for (const incident of incidents) {
      if (['RESOLVED', 'FALSE_ALARM', 'CLOSED'].includes(incident.status) || !validCoordinates(incident.latitude, incident.longitude)) continue;
      const color = incident.incidentSource === 'HARDWARE_SENSOR' ? MapMarkerTokens.hardwareIncident : MapMarkerTokens.communityReport;
      dot(incident.latitude, incident.longitude, incident.title, color).on('click', () => onSelectIncident(incident.id));
    }
    for (const report of reports) {
      if (report.linkedIncidentId || report.visibilityStatus !== 'PUBLIC' || !validCoordinates(report.latitude, report.longitude)) continue;
      dot(report.latitude, report.longitude, report.reportCategory.replaceAll('_', ' '), MapMarkerTokens.communityReport);
    }
    for (const closure of closures) {
      if (closure.verificationStatus !== 'CONFIRMED' || closure.closureStatus === 'REOPENED' || closure.geometry.type !== 'Point') continue;
      const [lon, lat] = closure.geometry.coordinates as number[];
      if (!validCoordinates(lat, lon)) continue;
      api.circle([lat, lon], { radius: closure.geometry.radiusMeters ?? 250, color: MapMarkerTokens.officialClosure }).addTo(overlays);
      dot(lat, lon, `Closed · ${closure.roadName}`, MapMarkerTokens.officialClosure);
    }
  }, [scene, nodes, incidents, reports, closures, routeGeometry, onSelectIncident, onSelectNode, colors.primary]);

  return (
    <div
      ref={container}
      role="region"
      aria-label="Interactive mountain safety map"
      style={{ width: '100%', height: '100%', background: colors.surfaceMuted }}
    >
      {mapError ? <p>The map could not load. Route calculation is available below.</p> : null}
    </div>
  );
}

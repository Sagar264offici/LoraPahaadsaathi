import { useCallback, useEffect, useState } from 'react';
import { fetchCurrentUserProfile } from '@/features/auth/authService';
import { fetchHardwareOverview } from '@/features/hardware/hardwareService';
import { fetchIncidents, fetchRoadClosures } from '@/features/incidents/incidentService';
import { flushOfflineReportQueue } from '@/features/reporting/reportingService';
import {
  cacheHardwareSnapshot,
  cacheIncidents,
  cacheRoadClosures,
  getCachedHardwareSnapshot,
  getCachedIncidents,
  getCachedRoadClosures,
  getQueuedReports,
  isCacheStale,
} from '@/lib/storage/sqliteStore';
import { supabase } from '@/lib/supabase/client';
import { Gateway, Incident, RoadClosure, SensorEvent, SensorNode, UserProfile } from '@/types/domain';
import { useConnectivity } from './useConnectivity';

let nextOperationalChannel = 0;

export function usePahaadSaathiSession() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const reloadProfile = useCallback(async () => {
    try {
      const p = await fetchCurrentUserProfile();
      setProfile(p);
    } catch {
      setProfile(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => reloadProfile());
    const { data } = supabase.auth.onAuthStateChange(() => {
      void reloadProfile();
    });
    return () => data.subscription.unsubscribe();
  }, [reloadProfile]);

  return { profile, authLoading, reloadProfile };
}

export function useOperationalFeed(userId?: string) {
  const { isOnline } = useConnectivity();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [gateways, setGateways] = useState<Gateway[]>([]);
  const [nodes, setNodes] = useState<SensorNode[]>([]);
  const [recentEvents, setRecentEvents] = useState<SensorEvent[]>([]);
  const [closures, setClosures] = useState<RoadClosure[]>([]);
  const [pendingQueueCount, setPendingQueueCount] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const queued = await getQueuedReports();
      setPendingQueueCount(queued.length);

      if (isOnline) {
        if (userId && queued.length > 0) {
          await flushOfflineReportQueue(userId);
          const after = await getQueuedReports();
          setPendingQueueCount(after.length);
        }

        const [incList, hw, closureList] = await Promise.all([
          fetchIncidents(),
          fetchHardwareOverview(),
          fetchRoadClosures(),
        ]);

        setIncidents(incList);
        setGateways(hw.gateways);
        setNodes(hw.nodes);
        setRecentEvents(hw.recentEvents);
        setClosures(closureList);

        const nowIso = new Date().toISOString();
        setLastSyncedAt(nowIso);

        await Promise.all([
          cacheIncidents(incList),
          cacheHardwareSnapshot(hw.gateways, hw.nodes),
          cacheRoadClosures(closureList),
        ]);
      } else {
        const [incCache, hwCache, clCache] = await Promise.all([
          getCachedIncidents(),
          getCachedHardwareSnapshot(),
          getCachedRoadClosures(),
        ]);
        setIncidents(incCache.data.map((i) => ({ ...i, isStale: true })));
        setGateways(hwCache.gateways);
        setNodes(hwCache.nodes);
        setClosures(clCache.data);
        setLastSyncedAt(incCache.syncedAt ?? hwCache.syncedAt);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to refresh safety telemetry.');
      const [incCache, hwCache, clCache] = await Promise.all([
        getCachedIncidents(),
        getCachedHardwareSnapshot(),
        getCachedRoadClosures(),
      ]);
      setIncidents(incCache.data.map((i) => ({ ...i, isStale: true })));
      setGateways(hwCache.gateways);
      setNodes(hwCache.nodes);
      setClosures(clCache.data);
      setLastSyncedAt(incCache.syncedAt ?? hwCache.syncedAt);
    } finally {
      setLoading(false);
    }
  }, [isOnline, userId]);

  useEffect(() => {
    void Promise.resolve().then(() => refresh());
  }, [refresh]);

  useEffect(() => {
    if (!isOnline) return;
    // Mounted screens can overlap, and removing a channel is asynchronous.
    const channel = supabase
      .channel(`pahaadsaathi-operational-${++nextOperationalChannel}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'incidents' }, () => refresh())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sensor_nodes' }, () => refresh())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gateways' }, () => refresh())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'road_closures' }, () => refresh())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sensor_events' }, () => refresh())
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [isOnline, refresh]);

  const isStale = !isOnline || isCacheStale(lastSyncedAt);

  return {
    incidents,
    gateways,
    nodes,
    recentEvents,
    closures,
    pendingQueueCount,
    lastSyncedAt,
    isOnline,
    isStale,
    loading,
    error,
    refresh,
  };
}

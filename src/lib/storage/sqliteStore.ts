import * as SQLite from 'expo-sqlite';
import {
  CommunityReport,
  Gateway,
  Incident,
  RoadClosure,
  SensorNode,
} from '@/types/domain';

export interface QueuedReportPayload {
  clientIdempotencyKey: string;
  reportCategory: CommunityReport['reportCategory'];
  originalDescription: string;
  latitude: number;
  longitude: number;
  locationLabel: string | null;
  roadCondition: string | null;
  occurredAt: string;
  localPhotoUri: string | null;
  localPhotoMime: string | null;
  localPhotoSize: number;
  contentHash: string | null;
  retryCount: number;
  nextRetryAt: string | null;
  lastError: string | null;
  createdAt: string;
}

const DB_NAME = 'pahaadsaathi_offline.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS cache_blobs (
          cache_key TEXT PRIMARY KEY,
          payload_json TEXT NOT NULL,
          synced_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS queued_reports (
          client_idempotency_key TEXT PRIMARY KEY,
          payload_json TEXT NOT NULL,
          retry_count INTEGER NOT NULL DEFAULT 0,
          next_retry_at TEXT,
          last_error TEXT,
          created_at TEXT NOT NULL
        );
      `);
      return db;
    })();
  }
  return dbPromise;
}

export async function saveCacheSlice<T>(key: string, data: T, syncedAt = new Date().toISOString()): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO cache_blobs (cache_key, payload_json, synced_at)
     VALUES (?, ?, ?)
     ON CONFLICT(cache_key) DO UPDATE SET
       payload_json = excluded.payload_json,
       synced_at = excluded.synced_at`,
    key,
    JSON.stringify(data),
    syncedAt
  );
}

export async function loadCacheSlice<T>(key: string): Promise<{ data: T | null; syncedAt: string | null }> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ payload_json: string; synced_at: string }>(
    'SELECT payload_json, synced_at FROM cache_blobs WHERE cache_key = ?',
    key
  );
  if (!row) return { data: null, syncedAt: null };
  try {
    return { data: JSON.parse(row.payload_json) as T, syncedAt: row.synced_at };
  } catch {
    return { data: null, syncedAt: null };
  }
}

export async function cacheIncidents(incidents: Incident[]): Promise<void> {
  await saveCacheSlice('incidents', incidents);
}

export async function getCachedIncidents(): Promise<{ data: Incident[]; syncedAt: string | null }> {
  const res = await loadCacheSlice<Incident[]>('incidents');
  return { data: res.data ?? [], syncedAt: res.syncedAt };
}

export async function cacheHardwareSnapshot(gateways: Gateway[], nodes: SensorNode[]): Promise<void> {
  await saveCacheSlice('hardware', { gateways, nodes });
}

export async function getCachedHardwareSnapshot(): Promise<{
  gateways: Gateway[];
  nodes: SensorNode[];
  syncedAt: string | null;
}> {
  const res = await loadCacheSlice<{ gateways: Gateway[]; nodes: SensorNode[] }>('hardware');
  return {
    gateways: res.data?.gateways ?? [],
    nodes: res.data?.nodes ?? [],
    syncedAt: res.syncedAt,
  };
}

export async function cacheRoadClosures(closures: RoadClosure[]): Promise<void> {
  await saveCacheSlice('road_closures', closures);
}

export async function getCachedRoadClosures(): Promise<{ data: RoadClosure[]; syncedAt: string | null }> {
  const res = await loadCacheSlice<RoadClosure[]>('road_closures');
  return { data: res.data ?? [], syncedAt: res.syncedAt };
}

export async function enqueueOfflineReport(item: QueuedReportPayload): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO queued_reports (
      client_idempotency_key, payload_json, retry_count, next_retry_at, last_error, created_at
    ) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(client_idempotency_key) DO NOTHING`,
    item.clientIdempotencyKey,
    JSON.stringify(item),
    item.retryCount,
    item.nextRetryAt,
    item.lastError,
    item.createdAt
  );
}

export async function getQueuedReports(): Promise<QueuedReportPayload[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    payload_json: string;
    retry_count: number;
    next_retry_at: string | null;
    last_error: string | null;
  }>('SELECT payload_json, retry_count, next_retry_at, last_error FROM queued_reports ORDER BY created_at ASC');

  return rows.map((r) => {
    const parsed = JSON.parse(r.payload_json) as QueuedReportPayload;
    return {
      ...parsed,
      retryCount: r.retry_count,
      nextRetryAt: r.next_retry_at,
      lastError: r.last_error,
    };
  });
}

export async function removeQueuedReport(clientIdempotencyKey: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM queued_reports WHERE client_idempotency_key = ?', clientIdempotencyKey);
}

export async function markQueuedReportFailed(
  clientIdempotencyKey: string,
  errorMessage: string,
  currentRetryCount: number
): Promise<void> {
  const db = await getDb();
  const nextCount = currentRetryCount + 1;
  const backoffSec = Math.min(300, 5 * 2 ** Math.min(nextCount, 6));
  const nextRetry = new Date(Date.now() + backoffSec * 1000).toISOString();
  await db.runAsync(
    `UPDATE queued_reports
     SET retry_count = ?, next_retry_at = ?, last_error = ?
     WHERE client_idempotency_key = ?`,
    nextCount,
    nextRetry,
    errorMessage.slice(0, 240),
    clientIdempotencyKey
  );
}

export function isCacheStale(syncedAt: string | null, maxAgeMs = 5 * 60 * 1000, nowMs = Date.now()): boolean {
  if (!syncedAt) return true;
  const t = Date.parse(syncedAt);
  if (Number.isNaN(t)) return true;
  return nowMs - t > maxAgeMs;
}

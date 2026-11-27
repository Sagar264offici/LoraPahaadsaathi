import * as Crypto from 'expo-crypto';
import {
  enqueueOfflineReport,
  getQueuedReports,
  markQueuedReportFailed,
  QueuedReportPayload,
  removeQueuedReport,
} from '@/lib/storage/sqliteStore';
import { supabase } from '@/lib/supabase/client';
import {
  AiAnalysis,
  CommunityReport,
  HazardCategory,
  ModerationStatus,
  ReportMedia,
  VisibilityStatus,
} from '@/types/domain';

export interface CommunityReportBundle {
  report: CommunityReport;
  media: ReportMedia | null;
  aiAnalysis: AiAnalysis | null;
}

export function mapCommunityReportRow(row: Record<string, any>): CommunityReport {
  return {
    id: String(row.id),
    reporterId: String(row.reporter_id),
    reportCategory: row.report_category as HazardCategory,
    originalDescription: String(row.original_description),
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    locationLabel: row.location_label ?? null,
    roadCondition: row.road_condition ?? null,
    occurredAt: String(row.occurred_at),
    createdAt: String(row.created_at),
    moderationStatus: row.moderation_status as ModerationStatus,
    visibilityStatus: row.visibility_status as VisibilityStatus,
    linkedIncidentId: row.linked_incident_id ?? null,
    duplicateOf: row.duplicate_of ?? null,
    updatedAt: String(row.updated_at),
  };
}

export async function fetchCommunityReportBundles(includeQuarantined = false): Promise<CommunityReportBundle[]> {
  let query = supabase
    .from('community_reports')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(60);

  if (!includeQuarantined) {
    query = query.in('visibility_status', ['PUBLIC', 'BLURRED_PREVIEW']);
  }

  const { data: reports, error } = await query;
  if (error) throw error;

  const ids = (reports || []).map((r: any) => r.id);
  if (ids.length === 0) return [];

  const [mediaRes, aiRes] = await Promise.all([
    supabase.from('report_media').select('*').in('report_id', ids),
    supabase.from('ai_analyses').select('*').in('report_id', ids).order('created_at', { ascending: false }),
  ]);

  const mediaByReport = new Map<string, ReportMedia>();
  for (const m of mediaRes.data || []) {
    if (!mediaByReport.has(m.report_id)) {
      mediaByReport.set(m.report_id, {
        id: m.id,
        reportId: m.report_id,
        originalStoragePath: m.original_storage_path,
        previewStoragePath: m.preview_storage_path ?? null,
        fileType: m.file_type,
        fileSize: Number(m.file_size),
        contentHash: m.content_hash,
        uploadedAt: m.uploaded_at,
      });
    }
  }

  const aiByReport = new Map<string, AiAnalysis>();
  for (const a of aiRes.data || []) {
    if (!aiByReport.has(a.report_id)) {
      aiByReport.set(a.report_id, {
        id: a.id,
        reportId: a.report_id,
        provider: a.provider,
        model: a.model,
        structuredResult: a.structured_result,
        confidence: Number(a.confidence),
        analysisStatus: a.analysis_status,
        reviewedBy: a.reviewed_by ?? null,
        createdAt: a.created_at,
      });
    }
  }

  return (reports || []).map((r: any) => ({
    report: mapCommunityReportRow(r),
    media: mediaByReport.get(r.id) ?? null,
    aiAnalysis: aiByReport.get(r.id) ?? null,
  }));
}

export async function getSignedEvidenceUrl(storagePath: string): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from('report-originals')
    .createSignedUrl(storagePath, 300);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export async function computeFileSha256(uri: string): Promise<string> {
  const res = await fetch(uri);
  const buffer = await res.arrayBuffer();
  const digest = await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function uploadReportOnline(
  userId: string,
  payload: QueuedReportPayload
): Promise<CommunityReport> {
  // Idempotent insert check
  const { data: existing } = await supabase
    .from('community_reports')
    .select('*')
    .eq('client_idempotency_key', payload.clientIdempotencyKey)
    .maybeSingle();

  let reportRow = existing;
  if (!reportRow) {
    const { data, error } = await supabase
      .from('community_reports')
      .insert({
        reporter_id: userId,
        report_category: payload.reportCategory,
        original_description: payload.originalDescription,
        latitude: payload.latitude,
        longitude: payload.longitude,
        location_label: payload.locationLabel,
        road_condition: payload.roadCondition,
        occurred_at: payload.occurredAt,
        client_idempotency_key: payload.clientIdempotencyKey,
      })
      .select()
      .single();
    if (error) throw error;
    reportRow = data;
  }

  if (payload.localPhotoUri) {
    const ext = (payload.localPhotoMime || 'image/jpeg').includes('png') ? 'png' : 'jpg';
    const objectPath = `${userId}/${reportRow.id}.${ext}`;

    const fileRes = await fetch(payload.localPhotoUri);
    const arrayBuffer = await fileRes.arrayBuffer();

    const { error: upErr } = await supabase.storage
      .from('report-originals')
      .upload(objectPath, arrayBuffer, {
        contentType: payload.localPhotoMime || 'image/jpeg',
        upsert: true,
      });
    if (upErr) throw upErr;

    const hash = payload.contentHash || (await computeFileSha256(payload.localPhotoUri));
    await supabase.from('report_media').insert({
      report_id: reportRow.id,
      original_storage_path: objectPath,
      file_type: payload.localPhotoMime || 'image/jpeg',
      file_size: payload.localPhotoSize || arrayBuffer.byteLength,
      content_hash: hash,
    });

    // Trigger NVIDIA VLM backend analysis asynchronously (non-blocking if rate-limited)
    await supabase.functions.invoke('analyze-report-image', {
      body: { report_id: reportRow.id },
    }).catch(() => {});
  }

  return mapCommunityReportRow(reportRow);
}

export async function submitCommunityReport(params: {
  userId: string;
  isOnline: boolean;
  reportCategory: HazardCategory;
  originalDescription: string;
  latitude: number;
  longitude: number;
  locationLabel: string | null;
  roadCondition: string | null;
  localPhotoUri: string | null;
  localPhotoMime: string | null;
  localPhotoSize: number;
}): Promise<{ mode: 'SYNCED' | 'QUEUED_LOCAL'; report?: CommunityReport }> {
  const idempotencyKey = `cr_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  let contentHash: string | null = null;
  if (params.localPhotoUri) {
    try {
      contentHash = await computeFileSha256(params.localPhotoUri);
    } catch {
      contentHash = null;
    }
  }

  const queuedItem: QueuedReportPayload = {
    clientIdempotencyKey: idempotencyKey,
    reportCategory: params.reportCategory,
    originalDescription: params.originalDescription.trim(),
    latitude: params.latitude,
    longitude: params.longitude,
    locationLabel: params.locationLabel,
    roadCondition: params.roadCondition,
    occurredAt: new Date().toISOString(),
    localPhotoUri: params.localPhotoUri,
    localPhotoMime: params.localPhotoMime,
    localPhotoSize: params.localPhotoSize,
    contentHash,
    retryCount: 0,
    nextRetryAt: null,
    lastError: null,
    createdAt: new Date().toISOString(),
  };

  if (!params.isOnline) {
    await enqueueOfflineReport(queuedItem);
    return { mode: 'QUEUED_LOCAL' };
  }

  try {
    const report = await uploadReportOnline(params.userId, queuedItem);
    return { mode: 'SYNCED', report };
  } catch (err) {
    queuedItem.lastError = err instanceof Error ? err.message : 'Upload deferred';
    await enqueueOfflineReport(queuedItem);
    return { mode: 'QUEUED_LOCAL' };
  }
}

export async function flushOfflineReportQueue(userId: string): Promise<number> {
  const items = await getQueuedReports();
  const nowMs = Date.now();
  let synced = 0;

  for (const item of items) {
    if (item.nextRetryAt && Date.parse(item.nextRetryAt) > nowMs) {
      continue;
    }
    try {
      await uploadReportOnline(userId, item);
      await removeQueuedReport(item.clientIdempotencyKey);
      synced += 1;
    } catch (err) {
      await markQueuedReportFailed(
        item.clientIdempotencyKey,
        err instanceof Error ? err.message : 'Sync failed',
        item.retryCount
      );
    }
  }

  return synced;
}

export async function moderateReportAction(params: {
  reportId: string;
  moderatorId: string;
  previousStatus: ModerationStatus;
  action: 'APPROVE' | 'QUARANTINE' | 'REJECT' | 'RESTORE' | 'BLUR_PREVIEW';
  reason: string;
}): Promise<void> {
  let nextMod: ModerationStatus = params.previousStatus;
  let nextVis: VisibilityStatus = 'PUBLIC';

  if (params.action === 'APPROVE' || params.action === 'RESTORE') {
    nextMod = params.action === 'RESTORE' ? 'RESTORED' : 'APPROVED';
    nextVis = 'PUBLIC';
  } else if (params.action === 'BLUR_PREVIEW') {
    nextMod = 'APPROVED';
    nextVis = 'BLURRED_PREVIEW';
  } else if (params.action === 'QUARANTINE') {
    nextMod = 'QUARANTINED';
    nextVis = 'QUARANTINED_PRIVATE';
  } else if (params.action === 'REJECT') {
    nextMod = 'REJECTED';
    nextVis = 'HIDDEN';
  }

  const { error: upErr } = await supabase
    .from('community_reports')
    .update({ moderation_status: nextMod, visibility_status: nextVis })
    .eq('id', params.reportId);
  if (upErr) throw upErr;

  const { error: logErr } = await supabase.from('moderation_actions').insert({
    report_id: params.reportId,
    moderator_id: params.moderatorId,
    action: params.action,
    reason: params.reason.trim() || null,
    previous_status: params.previousStatus,
    new_status: nextMod,
  });
  if (logErr) throw logErr;
}

export async function linkReportToIncident(params: {
  reportId: string;
  incidentId: string;
  moderatorId: string;
  summary: string;
}): Promise<void> {
  const { error: upErr } = await supabase
    .from('community_reports')
    .update({ linked_incident_id: params.incidentId, moderation_status: 'APPROVED' })
    .eq('id', params.reportId);
  if (upErr) throw upErr;

  await supabase.from('incident_evidence').upsert(
    {
      incident_id: params.incidentId,
      source_type: 'COMMUNITY_REPORT',
      source_id: params.reportId,
      evidence_type: 'CORROBORATING_COMMUNITY_REPORT',
      summary: params.summary,
    },
    { onConflict: 'incident_id,source_type,source_id' }
  );

  await supabase.from('moderation_actions').insert({
    report_id: params.reportId,
    moderator_id: params.moderatorId,
    action: 'LINK_INCIDENT',
    reason: `Corroborated to incident ${params.incidentId}`,
    previous_status: 'PENDING_REVIEW',
    new_status: 'APPROVED',
  });
}

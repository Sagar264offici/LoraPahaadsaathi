/**
 * NVIDIA NIM Vision-Language Model structured parsing & moderation rules.
 * Strictly validates JSON output and preserves all original evidence.
 */

export interface ValidatedAiResult {
  detected_objects: string[];
  possible_hazard_category: string;
  visible_road_damage: boolean;
  visible_debris: boolean;
  visible_water: boolean;
  possible_blockage: boolean;
  image_quality: 'clear' | 'moderate' | 'poor' | 'unusable';
  duplicate_suspected: boolean;
  spam_or_irrelevant_suspected: boolean;
  confidence: number;
  uncertainty_notes: string;
  suggested_review_priority: 'low' | 'medium' | 'high' | 'urgent';
}

const VALID_QUALITIES = new Set(['clear', 'moderate', 'poor', 'unusable']);
const VALID_PRIORITIES = new Set(['low', 'medium', 'high', 'urgent']);

export function extractJsonFromModelText(rawContent: string): unknown {
  const trimmed = rawContent.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('Model response did not contain a JSON object');
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
}

export function validateAiVisionJson(raw: unknown): ValidatedAiResult {
  if (!raw || typeof raw !== 'object') {
    throw new Error('AI output is not an object');
  }
  const obj = raw as Record<string, unknown>;

  if (!Array.isArray(obj.detected_objects)) {
    throw new Error('detected_objects must be an array');
  }
  const detectedObjects = obj.detected_objects
    .filter((x): x is string => typeof x === 'string')
    .slice(0, 20);

  const possibleCategory =
    typeof obj.possible_hazard_category === 'string' && obj.possible_hazard_category.trim()
      ? obj.possible_hazard_category.trim()
      : 'uncertain';

  const requiredBooleans = [
    'visible_road_damage',
    'visible_debris',
    'visible_water',
    'possible_blockage',
    'duplicate_suspected',
  ] as const;

  for (const key of requiredBooleans) {
    if (typeof obj[key] !== 'boolean') {
      throw new Error(`Field ${key} must be a boolean`);
    }
  }

  const quality = typeof obj.image_quality === 'string' ? obj.image_quality.toLowerCase() : '';
  if (!VALID_QUALITIES.has(quality)) {
    throw new Error(`Invalid image_quality: ${String(obj.image_quality)}`);
  }

  const priority =
    typeof obj.suggested_review_priority === 'string'
      ? obj.suggested_review_priority.toLowerCase()
      : '';
  if (!VALID_PRIORITIES.has(priority)) {
    throw new Error(`Invalid suggested_review_priority: ${String(obj.suggested_review_priority)}`);
  }

  if (typeof obj.confidence !== 'number' || !Number.isFinite(obj.confidence) || obj.confidence < 0 || obj.confidence > 1) {
    throw new Error('confidence must be a number between 0 and 1');
  }

  const uncertaintyNotes =
    typeof obj.uncertainty_notes === 'string'
      ? obj.uncertainty_notes.trim()
      : 'AI-assisted observation only; verify against ground conditions.';

  return {
    detected_objects: detectedObjects,
    possible_hazard_category: possibleCategory,
    visible_road_damage: obj.visible_road_damage as boolean,
    visible_debris: obj.visible_debris as boolean,
    visible_water: obj.visible_water as boolean,
    possible_blockage: obj.possible_blockage as boolean,
    image_quality: quality as ValidatedAiResult['image_quality'],
    duplicate_suspected: obj.duplicate_suspected as boolean,
    spam_or_irrelevant_suspected: Boolean(obj.spam_or_irrelevant_suspected),
    confidence: Number(obj.confidence.toFixed(3)),
    uncertainty_notes: uncertaintyNotes,
    suggested_review_priority: priority as ValidatedAiResult['suggested_review_priority'],
  };
}

export type ModerationAutoDecision = {
  autoQuarantine: boolean;
  moderationStatus: 'PENDING_REVIEW' | 'QUARANTINED';
  visibilityStatus: 'PUBLIC' | 'QUARANTINED_PRIVATE';
  reason: string | null;
};

/**
 * Automated moderation policy:
 * - Quarantine ONLY on high-confidence (>= 0.90) clear spam/irrelevant/duplicate content
 *   when no road damage, debris, water, or blockage is visible.
 * - NEVER auto-hide a possible genuine emergency due to AI uncertainty.
 */
export function evaluateAutoModeration(
  result: ValidatedAiResult,
  hasDuplicateContentHash: boolean
): ModerationAutoDecision {
  if (hasDuplicateContentHash) {
    return {
      autoQuarantine: true,
      moderationStatus: 'QUARANTINED',
      visibilityStatus: 'QUARANTINED_PRIVATE',
      reason: 'Exact media SHA-256 duplicate of a previously submitted report (preserved for audit).',
    };
  }

  const anyHazardCue =
    result.visible_road_damage ||
    result.visible_debris ||
    result.visible_water ||
    result.possible_blockage;

  if (
    !anyHazardCue &&
    result.spam_or_irrelevant_suspected &&
    result.confidence >= 0.9 &&
    result.image_quality !== 'poor' &&
    result.image_quality !== 'unusable'
  ) {
    return {
      autoQuarantine: true,
      moderationStatus: 'QUARANTINED',
      visibilityStatus: 'QUARANTINED_PRIVATE',
      reason: `High-confidence (${Math.round(result.confidence * 100)}%) AI spam/irrelevant classification; original evidence retained in private storage.`,
    };
  }

  return {
    autoQuarantine: false,
    moderationStatus: 'PENDING_REVIEW',
    visibilityStatus: 'PUBLIC',
    reason: null,
  };
}

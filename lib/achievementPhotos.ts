import type { Achievement } from './types';

export const MAX_ACHIEVEMENT_PHOTOS = 5;

/**
 * Collects achievement photos from `photoUrls`, legacy `photoUrl`, and `imageBase64`,
 * trimming whitespace, preserving order, deduplicating, and capping at `MAX_ACHIEVEMENT_PHOTOS`.
 */
export function getAchievementPhotos(
  a: Pick<Achievement, 'photoUrls' | 'photoUrl' | 'imageBase64'> | null | undefined
): string[] {
  if (!a) return [];

  const candidates: Array<string | null | undefined> = [];
  if (Array.isArray(a.photoUrls)) {
    candidates.push(...a.photoUrls);
  }
  candidates.push(a.photoUrl, a.imageBase64);

  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of candidates) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
    if (result.length >= MAX_ACHIEVEMENT_PHOTOS) {
      break;
    }
  }

  return result;
}

/**
 * Returns true when another photo can still be added under the 5-photo limit.
 */
export function canAddMorePhotos(current: string[]): boolean {
  return current.length < MAX_ACHIEVEMENT_PHOTOS;
}

/**
 * Computes aspect-ratio-preserving dimensions capped at `maxEdge` without upscaling.
 * Always returns positive rounded integers and handles non-positive inputs safely.
 */
export function computeScaledDimensions(
  width: number,
  height: number,
  maxEdge = 1280
): { width: number; height: number } {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { width: 1, height: 1 };
  }

  const safeMaxEdge =
    Number.isFinite(maxEdge) && maxEdge > 0 ? Math.max(1, Math.round(maxEdge)) : 1280;
  const longest = Math.max(width, height);

  if (longest <= safeMaxEdge) {
    return {
      width: Math.max(1, Math.round(width)),
      height: Math.max(1, Math.round(height)),
    };
  }

  const scale = safeMaxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Builds a Supabase storage object path with a single `${userId}/` folder prefix
 * to match existing bucket RLS policies.
 */
export function buildAchievementPhotoPath(
  userId: string,
  achievementId: string,
  index: number,
  ts: number
): string {
  const safeUserId = userId.trim().replace(/^\/+|\/+$/g, '');
  const safeAchievementId = achievementId.trim().replace(/^\/+|\/+$/g, '').replace(/\//g, '-');
  return `${safeUserId}/${safeAchievementId}-${ts}-${index}.jpg`;
}

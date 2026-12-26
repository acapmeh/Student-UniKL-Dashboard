export const INACTIVITY_LIMIT_DAYS = 180;
export const WARN_30D_AT_DAYS = 150;
export const WARN_7D_AT_DAYS = 173;
export const ACTIVITY_TOUCH_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const ACTIVITY_TOUCH_STORAGE_KEY_PREFIX = 'unikl_last_activity_touch_';

export const INACTIVITY_POLICY_TITLE = '6-Month (180-Day) Inactive Account Policy';
export const INACTIVITY_POLICY_SUMMARY =
  'Inactive accounts with no sign-in or dashboard activity for 180 days (6 months) are permanently deleted, with email warnings sent at 30 days and 7 days before removal.';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type RetentionStage =
  | 'active'
  | 'warn_30d'
  | 'warn_7d'
  | 'delete'
  | 'admin_exempt';

export interface RetentionEvaluationInput {
  lastActiveAt?: string | null;
  isAdmin?: boolean | null;
  warn30dSentAt?: string | null;
  warn7dSentAt?: string | null;
  nowMs?: number;
}

export interface RetentionEvaluation {
  stage: RetentionStage;
  inactiveDays: number;
  daysRemaining: number;
}

/**
 * Returns the per-user localStorage key used to throttle `touch_student_activity()` RPC calls.
 */
export function getActivityTouchStorageKey(userId: string): string {
  const safeUserId = typeof userId === 'string' ? userId.trim() : '';
  return `${ACTIVITY_TOUCH_STORAGE_KEY_PREFIX}${safeUserId}`;
}

/**
 * Returns true if the student's activity heartbeat should be sent (missing/invalid timestamp or >= 24h elapsed).
 */
export function shouldTouchActivity(
  lastTouchRaw: string | number | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!Number.isFinite(nowMs)) return false;

  let lastTouchMs = NaN;
  if (typeof lastTouchRaw === 'number') {
    lastTouchMs = lastTouchRaw;
  } else if (typeof lastTouchRaw === 'string') {
    const trimmed = lastTouchRaw.trim();
    if (trimmed !== '') {
      lastTouchMs = Number(trimmed);
    }
  }

  if (!Number.isFinite(lastTouchMs) || lastTouchMs <= 0) {
    return true;
  }

  return nowMs - lastTouchMs >= ACTIVITY_TOUCH_INTERVAL_MS;
}

/**
 * Computes whole inactive days elapsed since `lastActiveAt` (clamped at >= 0; invalid/future returns 0).
 */
export function computeInactiveDays(
  lastActiveAt?: string | null,
  nowMs: number = Date.now()
): number {
  if (!lastActiveAt || typeof lastActiveAt !== 'string') return 0;
  if (!Number.isFinite(nowMs)) return 0;

  const activeMs = Date.parse(lastActiveAt);
  if (!Number.isFinite(activeMs)) return 0;

  const elapsedMs = nowMs - activeMs;
  if (elapsedMs <= 0) return 0;

  return Math.floor(elapsedMs / MS_PER_DAY);
}

/**
 * Evaluates a student profile's retention stage with strict admin exemption and fail-safe handling.
 */
export function evaluateAccountRetention(
  input: RetentionEvaluationInput
): RetentionEvaluation {
  const nowMs =
    typeof input.nowMs === 'number' && Number.isFinite(input.nowMs)
      ? input.nowMs
      : Date.now();
  const inactiveDays = computeInactiveDays(input.lastActiveAt, nowMs);

  // Strict admin exemption first — admin accounts are never warned or deleted.
  if (input.isAdmin === true) {
    return {
      stage: 'admin_exempt',
      inactiveDays,
      daysRemaining: INACTIVITY_LIMIT_DAYS,
    };
  }

  // Fail-safe: never warn or delete when `lastActiveAt` is missing or unparseable.
  if (
    !input.lastActiveAt ||
    typeof input.lastActiveAt !== 'string' ||
    !Number.isFinite(Date.parse(input.lastActiveAt))
  ) {
    return {
      stage: 'active',
      inactiveDays: 0,
      daysRemaining: INACTIVITY_LIMIT_DAYS,
    };
  }

  if (inactiveDays >= INACTIVITY_LIMIT_DAYS) {
    return {
      stage: 'delete',
      inactiveDays,
      daysRemaining: 0,
    };
  }

  const hasWarn7d =
    typeof input.warn7dSentAt === 'string' && input.warn7dSentAt.trim().length > 0;
  if (inactiveDays >= WARN_7D_AT_DAYS && !hasWarn7d) {
    return {
      stage: 'warn_7d',
      inactiveDays,
      daysRemaining: Math.max(1, INACTIVITY_LIMIT_DAYS - inactiveDays),
    };
  }

  const hasWarn30d =
    typeof input.warn30dSentAt === 'string' && input.warn30dSentAt.trim().length > 0;
  if (inactiveDays >= WARN_30D_AT_DAYS && inactiveDays < WARN_7D_AT_DAYS && !hasWarn30d) {
    return {
      stage: 'warn_30d',
      inactiveDays,
      daysRemaining: Math.max(1, INACTIVITY_LIMIT_DAYS - inactiveDays),
    };
  }

  return {
    stage: 'active',
    inactiveDays,
    daysRemaining: Math.max(0, INACTIVITY_LIMIT_DAYS - inactiveDays),
  };
}

import type { AdminFeedbackItem } from './types';

export const MIN_ADMIN_PASSCODE_LENGTH = 6;

export type FeedbackFilter =
  | 'all'
  | 'unreviewed'
  | 'reviewed'
  | 'Suggestion'
  | 'Compliment';

export function validateAdminPasscodePair(
  passcode: string,
  confirmPasscode: string
): string | null {
  const clean = (passcode || '').trim();
  if (clean.length < MIN_ADMIN_PASSCODE_LENGTH) {
    return `Admin password must be at least ${MIN_ADMIN_PASSCODE_LENGTH} characters.`;
  }
  if (passcode !== confirmPasscode) {
    return 'Admin passwords do not match.';
  }
  return null;
}

export function filterFeedbackItems(
  items: AdminFeedbackItem[],
  filter: FeedbackFilter
): AdminFeedbackItem[] {
  if (filter === 'all') return items;
  if (filter === 'unreviewed') return items.filter((i) => !i.reviewed);
  if (filter === 'reviewed') return items.filter((i) => i.reviewed);
  return items.filter((i) => i.category === filter);
}

export function computeFeedbackStats(items: AdminFeedbackItem[]): {
  total: number;
  unreviewed: number;
  avgRating: number;
} {
  const total = items.length;
  if (total === 0) {
    return { total: 0, unreviewed: 0, avgRating: 0 };
  }
  const unreviewed = items.filter((i) => !i.reviewed).length;
  const sum = items.reduce((acc, i) => acc + (Number.isFinite(i.rating) ? i.rating : 0), 0);
  return {
    total,
    unreviewed,
    avgRating: Math.round((sum / total) * 10) / 10,
  };
}

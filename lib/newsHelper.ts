import type { CalendarEvent, NewsCategory, UniKLNewsItem } from './types';

export const NEWS_CATEGORIES: readonly NewsCategory[] = [
  'Upcoming Programme',
  'Campus Update',
  'Leadership & Admin',
  'Academic Notice',
  'General',
];

export const MAX_NEWS_PHOTOS = 5;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isNotExpired(item: UniKLNewsItem, todayIso: string): boolean {
  if (!item.expiresAt || !ISO_DATE_RE.test(item.expiresAt)) return true;
  return item.expiresAt >= todayIso;
}

/**
 * Sorts news items with pinned items first, then newest `publishedAt` descending.
 */
export function sortNewsItems(items: UniKLNewsItem[]): UniKLNewsItem[] {
  return [...items].sort((a, b) => {
    if (Boolean(a.isPinned) !== Boolean(b.isPinned)) {
      return a.isPinned ? -1 : 1;
    }
    const aMs = Date.parse(a.publishedAt || '') || 0;
    const bMs = Date.parse(b.publishedAt || '') || 0;
    if (aMs !== bMs) return bMs - aMs;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Returns published, non-expired news items flagged to display in the welcome popup.
 */
export function getActivePopupNews(
  items: UniKLNewsItem[],
  todayIso: string = getLocalTodayIso()
): UniKLNewsItem[] {
  return sortNewsItems(
    items.filter(
      (item) => item.isPublished && item.showInPopup && isNotExpired(item, todayIso)
    )
  );
}

/**
 * Computes a deterministic signature for a batch of news items so popup dismissal
 * resets automatically when new news is added or an existing popup item is updated.
 */
export function computeNewsBatchSignature(items: UniKLNewsItem[]): string {
  if (!items.length) return '';
  return [...items]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((item) => `${item.id}:${item.updatedAt || item.publishedAt || ''}`)
    .join('|');
}

export function hasUnseenPopupNews(
  items: UniKLNewsItem[],
  seenSignature?: string | null,
  todayIso: string = getLocalTodayIso()
): boolean {
  const active = getActivePopupNews(items, todayIso);
  if (active.length === 0) return false;
  const currentSig = computeNewsBatchSignature(active);
  return currentSig !== (seenSignature || '');
}

export function countUnreadNews(
  items: UniKLNewsItem[],
  readIds: string[],
  todayIso: string = getLocalTodayIso()
): number {
  const readSet = new Set(readIds);
  return items.filter(
    (item) => item.isPublished && isNotExpired(item, todayIso) && !readSet.has(item.id)
  ).length;
}

/**
 * Allows only safe `http://` and `https://` URLs, rejecting `javascript:`, `data:`, etc.
 */
export function sanitizeNewsActionUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function validateNewsDraft(draft: Partial<UniKLNewsItem>): string[] {
  const errors: string[] = [];

  if (!draft.title?.trim()) {
    errors.push('Title is required.');
  }
  if (!draft.summary?.trim()) {
    errors.push('Summary is required.');
  }
  if (!draft.content?.trim()) {
    errors.push('Content is required.');
  }
  if (!draft.category || !NEWS_CATEGORIES.includes(draft.category)) {
    errors.push('Select a valid news category.');
  }
  if (Array.isArray(draft.imageUrls) && draft.imageUrls.length > MAX_NEWS_PHOTOS) {
    errors.push(`Maximum ${MAX_NEWS_PHOTOS} photos allowed.`);
  }
  if (
    draft.eventDate !== undefined &&
    draft.eventDate !== '' &&
    !ISO_DATE_RE.test(draft.eventDate)
  ) {
    errors.push('Event date must be in YYYY-MM-DD format.');
  }
  if (
    draft.expiresAt !== undefined &&
    draft.expiresAt !== '' &&
    !ISO_DATE_RE.test(draft.expiresAt)
  ) {
    errors.push('Expiry date must be in YYYY-MM-DD format.');
  }
  if (draft.actionUrl !== undefined && draft.actionUrl.trim() !== '') {
    if (!sanitizeNewsActionUrl(draft.actionUrl)) {
      errors.push('Action link must start with https:// or http://.');
    }
  }

  return errors;
}

export function buildNewsImagePath(
  newsId: string,
  index: number,
  ts: number = Date.now()
): string {
  const safeNewsId = newsId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'news';
  return `news/${safeNewsId}/${ts}-${index}.jpg`;
}

export function buildNewsProgrammeCalendarEvent(
  news: UniKLNewsItem,
  nowIso: string = new Date().toISOString()
): CalendarEvent | null {
  if (!news.eventDate || !ISO_DATE_RE.test(news.eventDate)) {
    return null;
  }

  const safeUrl = sanitizeNewsActionUrl(news.actionUrl);
  const notes = [
    news.category,
    news.summary?.trim(),
    safeUrl ? `Link: ${safeUrl}` : '',
  ]
    .filter(Boolean)
    .join(' • ');

  return {
    id: `news-evt-${news.id}`,
    title: `[UniKL] ${news.title}`,
    type: news.category === 'Academic Notice' ? 'Event' : 'Programme',
    date: news.eventDate,
    allDay: true,
    notes,
    updatedAt: nowIso,
  };
}

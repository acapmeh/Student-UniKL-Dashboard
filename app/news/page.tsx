'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  CalendarDays,
  CalendarPlus,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  GraduationCap,
  ImageIcon,
  Maximize2,
  Megaphone,
  Newspaper,
  Pin,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '@/components/Auth/AuthProvider';
import { loadGlobalUniKLNews, syncRecordUpsert } from '@/lib/cloudSync';
import {
  buildNewsProgrammeCalendarEvent,
  countUnreadNews,
  NEWS_CATEGORIES,
  sanitizeNewsActionUrl,
  sortNewsItems,
} from '@/lib/newsHelper';
import { DEFAULT_CALENDAR_EVENTS, storage, STORAGE_KEYS } from '@/lib/storage';
import type { CalendarEvent, NewsCategory, UniKLNewsItem } from '@/lib/types';

type CategoryFilter = 'All' | NewsCategory;

const FILTER_TABS: readonly CategoryFilter[] = ['All', ...NEWS_CATEGORIES];

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getCategoryMeta(category: NewsCategory): {
  badge: string;
  gradient: string;
  icon: React.ReactNode;
} {
  switch (category) {
    case 'Upcoming Programme':
      return {
        badge: 'bg-amber-500/15 text-amber-500 border-amber-500/35',
        gradient: 'from-amber-500/25 via-orange-500/10 to-card',
        icon: <CalendarDays size={30} className="text-amber-400" />,
      };
    case 'Leadership & Admin':
      return {
        badge: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/35',
        gradient: 'from-indigo-500/25 via-blue-500/10 to-card',
        icon: <Sparkles size={30} className="text-indigo-400" />,
      };
    case 'Academic Notice':
      return {
        badge: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/35',
        gradient: 'from-emerald-500/25 via-teal-500/10 to-card',
        icon: <GraduationCap size={30} className="text-emerald-400" />,
      };
    case 'Campus Update':
      return {
        badge: 'bg-sky-500/15 text-sky-400 border-sky-500/35',
        gradient: 'from-sky-500/25 via-cyan-500/10 to-card',
        icon: <Megaphone size={30} className="text-sky-400" />,
      };
    default:
      return {
        badge: 'bg-accent/15 text-accent border-accent/35',
        gradient: 'from-accent/20 via-card-hover to-card',
        icon: <Newspaper size={30} className="text-accent" />,
      };
  }
}

function formatDate(isoOrDate?: string): string {
  if (!isoOrDate) return '';
  const value = isoOrDate.length === 10 ? `${isoOrDate}T00:00:00` : isoOrDate;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return isoOrDate;
  return parsed.toLocaleDateString('en-MY', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function isExpired(item: UniKLNewsItem, todayIso: string): boolean {
  if (!item.expiresAt || !/^\d{4}-\d{2}-\d{2}$/.test(item.expiresAt)) return false;
  return item.expiresAt < todayIso;
}

function NewsReaderModal({
  story,
  onClose,
  userId,
}: {
  story: UniKLNewsItem;
  onClose: () => void;
  userId?: string;
}) {
  const [mounted, setMounted] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [failedPhotos, setFailedPhotos] = useState<Record<number, boolean>>({});
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [calendarAdded, setCalendarAdded] = useState(false);
  const [calendarBusy, setCalendarBusy] = useState(false);
  const [calendarNotice, setCalendarNotice] = useState<string | null>(null);
  const touchStartX = useRef<number | null>(null);

  const photos = (story.imageUrls || []).slice(0, 5);
  const safePhotoIndex = Math.min(photoIndex, Math.max(0, photos.length - 1));
  const meta = getCategoryMeta(story.category);
  const safeUrl = sanitizeNewsActionUrl(story.actionUrl);

  useEffect(() => {
    setMounted(true);
    setPhotoIndex(0);
    setFailedPhotos({});
    setLightboxOpen(false);
    setCalendarNotice(null);

    const expectedEventId = `news-evt-${story.id}`;
    const existing = storage.get<CalendarEvent[]>(
      STORAGE_KEYS.CALENDAR_EVENTS,
      DEFAULT_CALENDAR_EVENTS
    );
    setCalendarAdded(existing.some((ev) => ev.id === expectedEventId));
  }, [story.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxOpen) {
          setLightboxOpen(false);
        } else {
          onClose();
        }
      }
      if (e.key === 'ArrowLeft' && photos.length > 1) {
        setPhotoIndex((p) => (p - 1 + photos.length) % photos.length);
      }
      if (e.key === 'ArrowRight' && photos.length > 1) {
        setPhotoIndex((p) => (p + 1) % photos.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen, onClose, photos.length]);

  const handleAddToCalendar = async () => {
    const event = buildNewsProgrammeCalendarEvent(story);
    if (!event) return;
    setCalendarBusy(true);
    setCalendarNotice(null);
    try {
      const existing = storage.get<CalendarEvent[]>(
        STORAGE_KEYS.CALENDAR_EVENTS,
        DEFAULT_CALENDAR_EVENTS
      );
      const next = [event, ...existing.filter((ev) => ev.id !== event.id)];
      storage.set(STORAGE_KEYS.CALENDAR_EVENTS, next);
      await syncRecordUpsert('calendar_events', event, userId);
      setCalendarAdded(true);
      setCalendarNotice(`Added to Calendar for ${formatDate(event.date)}.`);
    } catch {
      setCalendarNotice('Saved locally. Will sync to cloud when back online.');
      setCalendarAdded(true);
    } finally {
      setCalendarBusy(false);
    }
  };

  if (!mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4 bg-black/70 backdrop-blur-sm animate-[fadeIn_0.2s_ease-out]"
      role="dialog"
      aria-modal="true"
      aria-label={story.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:w-[calc(100%-1rem)] sm:max-w-2xl max-h-[92dvh] rounded-t-3xl sm:rounded-3xl bg-card border border-border shadow-2xl flex flex-col overflow-hidden">
        {/* Pinned Header */}
        <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-border bg-card shrink-0">
          <div className="flex flex-wrap items-center gap-2 min-w-0 pt-1">
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${meta.badge}`}
            >
              {story.category}
            </span>
            {story.isPinned && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-500/15 text-sky-400 border border-sky-500/35">
                <Pin size={11} />
                Pinned
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close article reader"
            className="min-h-[44px] min-w-[44px] -my-1 -mr-1 rounded-xl flex items-center justify-center text-muted hover:text-fg hover:bg-card-hover transition-colors cursor-pointer shrink-0"
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain">
          {/* Multi-photo Swipeable Gallery */}
          {photos.length > 0 ? (
            <div className="bg-bg border-b border-border">
              <div
                className="relative w-full min-h-[220px] bg-black/25 dark:bg-black/45 flex items-center justify-center overflow-hidden"
                onTouchStart={(e) => {
                  touchStartX.current = e.touches[0]?.clientX ?? null;
                }}
                onTouchEnd={(e) => {
                  const startX = touchStartX.current;
                  touchStartX.current = null;
                  if (startX === null || photos.length <= 1) return;
                  const diff = (e.changedTouches[0]?.clientX ?? startX) - startX;
                  if (diff > 45) {
                    setPhotoIndex((p) => (p - 1 + photos.length) % photos.length);
                  } else if (diff < -45) {
                    setPhotoIndex((p) => (p + 1) % photos.length);
                  }
                }}
              >
                {failedPhotos[safePhotoIndex] ? (
                  <div
                    className={`w-full py-12 bg-gradient-to-br ${meta.gradient} flex flex-col items-center justify-center gap-2 p-6`}
                  >
                    <ImageIcon size={32} className="text-muted" />
                    <span className="text-xs font-semibold text-muted">
                      Photo unavailable
                    </span>
                  </div>
                ) : (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photos[safePhotoIndex]}
                      alt={`${story.title} — photo ${safePhotoIndex + 1}`}
                      onClick={() => setLightboxOpen(true)}
                      onError={() =>
                        setFailedPhotos((prev) => ({ ...prev, [safePhotoIndex]: true }))
                      }
                      className="w-full max-h-[62dvh] object-contain mx-auto cursor-zoom-in"
                    />
                    <button
                      type="button"
                      onClick={() => setLightboxOpen(true)}
                      aria-label="View full photo"
                      className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/65 hover:bg-black/80 text-white text-[11px] font-bold backdrop-blur-xs transition-colors cursor-pointer"
                    >
                      <Maximize2 size={12} />
                      <span>Full View</span>
                    </button>
                  </>
                )}

                {photos.length > 1 && (
                  <>
                    <div className="pointer-events-none absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/65 text-white text-[11px] font-bold backdrop-blur-xs tabular-nums">
                      {safePhotoIndex + 1} / {photos.length}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setPhotoIndex((p) => (p - 1 + photos.length) % photos.length)
                      }
                      aria-label="Previous photo"
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur-xs cursor-pointer"
                    >
                      <ChevronLeft size={20} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhotoIndex((p) => (p + 1) % photos.length)}
                      aria-label="Next photo"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur-xs cursor-pointer"
                    >
                      <ChevronRight size={20} />
                    </button>
                    <div className="absolute bottom-3 inset-x-0 flex items-center justify-center gap-1.5">
                      {photos.map((_, idx) => (
                        <button
                          key={idx}
                          type="button"
                          aria-label={`View photo ${idx + 1}`}
                          onClick={() => setPhotoIndex(idx)}
                          className={`h-2 rounded-full transition-all cursor-pointer ${
                            idx === safePhotoIndex ? 'w-6 bg-white' : 'w-2 bg-white/55'
                          }`}
                        />
                      ))}
                    </div>
                  </>
                )}
              </div>

              {photos.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto px-4 sm:px-6 py-2.5">
                  {photos.map((url, idx) => (
                    <button
                      key={`${url}-${idx}`}
                      type="button"
                      onClick={() => setPhotoIndex(idx)}
                      aria-label={`Select thumbnail ${idx + 1}`}
                      className={`shrink-0 w-16 h-11 rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                        idx === safePhotoIndex
                          ? 'border-accent opacity-100'
                          : 'border-transparent opacity-60 hover:opacity-90'
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div
              className={`w-full py-8 px-6 bg-gradient-to-br ${meta.gradient} border-b border-border flex items-center justify-center gap-3`}
            >
              <div className="w-12 h-12 rounded-2xl bg-card/85 border border-border flex items-center justify-center">
                {meta.icon}
              </div>
              <span className="text-xs font-bold uppercase tracking-wider text-muted">
                {story.category}
              </span>
            </div>
          )}

          {/* Story Text */}
          <div className="p-4 sm:p-6 space-y-4">
            <div className="space-y-2">
              <h2 className="text-xl sm:text-2xl font-black text-fg leading-snug break-words">
                {story.title}
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted font-medium">
                <span>Published {formatDate(story.publishedAt)}</span>
                {story.eventDate && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-500 font-bold">
                    <CalendarDays size={12} />
                    Event: {formatDate(story.eventDate)}
                  </span>
                )}
              </div>
            </div>

            <p className="text-sm sm:text-[15px] font-semibold text-fg/90 leading-relaxed bg-bg/70 border border-border rounded-2xl p-3.5 sm:p-4 break-words">
              {story.summary}
            </p>

            <div className="text-sm sm:text-[15px] text-fg/90 leading-relaxed whitespace-pre-line break-words">
              {story.content}
            </div>

            {calendarNotice && (
              <div
                role="status"
                className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-500 text-xs font-semibold flex items-center gap-2"
              >
                <Check size={14} className="shrink-0" />
                <span>{calendarNotice}</span>
              </div>
            )}
          </div>
        </div>

        {/* Pinned Safe-Area Footer */}
        <div className="px-4 sm:px-6 pt-3 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] border-t border-border bg-card shrink-0 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {story.eventDate && (
              <button
                type="button"
                onClick={() => void handleAddToCalendar()}
                disabled={calendarBusy}
                className={`min-h-[44px] inline-flex items-center gap-2 px-4 rounded-xl text-xs sm:text-sm font-bold border transition-colors cursor-pointer disabled:opacity-60 ${
                  calendarAdded
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-500 hover:bg-emerald-500/20'
                    : 'bg-accent/15 border-accent/40 text-accent hover:bg-accent/25'
                }`}
              >
                {calendarAdded ? <Check size={16} /> : <CalendarPlus size={16} />}
                <span>{calendarAdded ? 'In Calendar' : 'Add Programme to Calendar'}</span>
              </button>
            )}

            {safeUrl && (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] inline-flex items-center gap-2 px-4 rounded-xl bg-accent text-accent-fg text-xs sm:text-sm font-black hover:opacity-90 transition-opacity"
              >
                <span>{story.actionLabel?.trim() || 'Open Link'}</span>
                <ExternalLink size={15} />
              </a>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl bg-bg hover:bg-card-hover border border-border text-xs sm:text-sm font-bold text-fg transition-colors cursor-pointer ml-auto"
          >
            Close
          </button>
        </div>
      </div>

      {lightboxOpen && photos[safePhotoIndex] && !failedPhotos[safePhotoIndex] && (
        <div
          className="fixed inset-0 z-[80] bg-black/92 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Full-screen photo viewer"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxOpen(false);
          }}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close full-screen photo"
            className="absolute top-3 right-3 sm:top-5 sm:right-5 min-h-[44px] min-w-[44px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X size={22} />
          </button>

          {photos.length > 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setPhotoIndex((p) => (p - 1 + photos.length) % photos.length)
                }
                aria-label="Previous photo"
                className="absolute left-2 sm:left-5 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft size={22} />
              </button>
              <button
                type="button"
                onClick={() => setPhotoIndex((p) => (p + 1) % photos.length)}
                aria-label="Next photo"
                className="absolute right-2 sm:right-5 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronRight size={22} />
              </button>
            </>
          )}

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photos[safePhotoIndex]}
            alt={`${story.title} — full photo ${safePhotoIndex + 1}`}
            className="max-w-full max-h-[90dvh] object-contain rounded-xl shadow-2xl"
          />
        </div>
      )}
    </div>,
    document.body
  );
}

function UniKLNewsPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, profile } = useAuth();

  const [news, setNews] = useState<UniKLNewsItem[]>([]);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeStory, setActiveStory] = useState<UniKLNewsItem | null>(null);
  const [failedCovers, setFailedCovers] = useState<Record<string, boolean>>({});

  const todayIso = useMemo(() => getLocalTodayIso(), []);
  const requestedId = searchParams.get('id');

  const markRead = useCallback((id: string) => {
    setReadIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      storage.set(STORAGE_KEYS.NEWS_READ_IDS, next);
      return next;
    });
  }, []);

  const loadNews = useCallback(async () => {
    setLoading(true);
    try {
      const data = await loadGlobalUniKLNews(false);
      setNews(sortNewsItems(data.filter((item) => item.isPublished)));
      setReadIds(storage.get<string[]>(STORAGE_KEYS.NEWS_READ_IDS, []));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNews();
  }, [loadNews]);

  useEffect(() => {
    const syncReadIds = () => {
      setReadIds(storage.get<string[]>(STORAGE_KEYS.NEWS_READ_IDS, []));
    };
    window.addEventListener('dashboard_storage_update', syncReadIds);
    return () => window.removeEventListener('dashboard_storage_update', syncReadIds);
  }, []);

  // Auto-open story when navigated via `/news/?id=<newsId>`
  useEffect(() => {
    if (!requestedId || loading || news.length === 0) return;
    const match = news.find((item) => item.id === requestedId);
    if (match) {
      setActiveStory(match);
      markRead(match.id);
    }
  }, [requestedId, loading, news, markRead]);

  const unreadCount = useMemo(
    () => countUnreadNews(news, readIds, todayIso),
    [news, readIds, todayIso]
  );

  const visibleNews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return news.filter((item) => {
      if (isExpired(item, todayIso)) return false;
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.content.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [news, categoryFilter, searchQuery, todayIso]);

  const handleOpenStory = (item: UniKLNewsItem) => {
    setActiveStory(item);
    markRead(item.id);
  };

  const handleCloseStory = () => {
    setActiveStory(null);
    if (requestedId) {
      router.replace('/news/', { scroll: false });
    }
  };

  const handleMarkAllRead = () => {
    const allIds = Array.from(new Set([...readIds, ...news.map((n) => n.id)]));
    setReadIds(allIds);
    storage.set(STORAGE_KEYS.NEWS_READ_IDS, allIds);
  };

  const readSet = useMemo(() => new Set(readIds), [readIds]);

  return (
    <div className="space-y-5 sm:space-y-6 pb-8">
      {/* Header Banner */}
      <section className="p-4 sm:p-6 lg:p-7 rounded-3xl bg-card border border-border shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-accent/15 border border-accent/35 text-accent flex items-center justify-center shrink-0">
              <Newspaper size={24} />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-fg tracking-tight">
                  UniKL News & Announcements
                </h1>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border whitespace-nowrap ${
                    unreadCount > 0
                      ? 'bg-accent/15 border-accent/40 text-accent'
                      : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-500'
                  }`}
                >
                  {unreadCount > 0 ? `${unreadCount} Unread` : 'All Caught Up'}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-muted">
                Campus updates, upcoming programmes, leadership messages & academic notices.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-bg hover:bg-card-hover border border-border text-xs font-bold text-fg transition-colors cursor-pointer"
              >
                <CheckCheck size={15} className="text-accent" />
                <span>Mark All Read</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void loadNews()}
              disabled={loading}
              aria-label="Refresh UniKL news"
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-bg hover:bg-card-hover border border-border text-xs font-bold text-fg transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin text-accent' : 'text-muted'} />
              <span>Refresh</span>
            </button>

            {profile.isAdmin && (
              <Link
                href="/settings/?adminTab=news#admin-console"
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-accent text-accent-fg text-xs font-black hover:opacity-90 transition-opacity"
              >
                <Settings size={15} />
                <span>Manage News</span>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Filters & Search */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-sm">
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search announcements or programmes..."
              aria-label="Search news"
              className="w-full min-h-[44px] pl-10 pr-9 rounded-2xl bg-card border border-border focus:border-accent text-sm text-fg outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-muted hover:text-fg cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <p className="text-xs font-semibold text-muted tabular-nums">
            Showing {visibleNews.length} {visibleNews.length === 1 ? 'post' : 'posts'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_TABS.map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`min-h-[38px] px-3.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-accent text-accent-fg border-accent'
                    : 'bg-card border-border text-muted hover:text-fg hover:bg-card-hover'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </section>

      {/* News Card Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="rounded-3xl bg-card border border-border overflow-hidden animate-pulse"
            >
              <div className="aspect-[16/10] bg-bg" />
              <div className="p-4 sm:p-5 space-y-3">
                <div className="h-4 w-24 rounded-full bg-bg" />
                <div className="h-5 w-3/4 rounded-lg bg-bg" />
                <div className="h-4 w-full rounded-lg bg-bg" />
                <div className="h-4 w-2/3 rounded-lg bg-bg" />
              </div>
            </div>
          ))}
        </div>
      ) : visibleNews.length === 0 ? (
        <div className="p-8 sm:p-12 rounded-3xl bg-card border border-dashed border-border text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-bg border border-border flex items-center justify-center text-muted">
            <Newspaper size={22} />
          </div>
          <h2 className="text-base font-black text-fg">No announcements found</h2>
          <p className="text-xs sm:text-sm text-muted max-w-md mx-auto">
            {searchQuery || categoryFilter !== 'All'
              ? 'Try clearing your search or selecting a different category.'
              : 'New UniKL campus updates and programmes will appear here as soon as they are published.'}
          </p>
          {(searchQuery || categoryFilter !== 'All') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setCategoryFilter('All');
              }}
              className="min-h-[44px] inline-flex items-center px-4 rounded-xl bg-accent/15 border border-accent/40 text-accent text-xs font-bold hover:bg-accent/25 cursor-pointer"
            >
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
          {visibleNews.map((item) => {
            const meta = getCategoryMeta(item.category);
            const cover = item.imageUrls?.[0];
            const showCover = Boolean(cover) && !failedCovers[item.id];
            const unread = !readSet.has(item.id);
            const photoCount = item.imageUrls?.length || 0;

            return (
              <article
                key={item.id}
                className={`group rounded-3xl bg-card border overflow-hidden shadow-card flex flex-col transition-all hover:border-accent/45 ${
                  unread ? 'border-accent/35' : 'border-border'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleOpenStory(item)}
                  className="relative h-64 sm:h-60 w-full bg-black/20 dark:bg-black/40 flex items-center justify-center overflow-hidden text-left cursor-pointer focus:outline-none"
                  aria-label={`Open ${item.title}`}
                >
                  {showCover ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={cover}
                      alt={item.title}
                      onError={() =>
                        setFailedCovers((prev) => ({ ...prev, [item.id]: true }))
                      }
                      className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  ) : (
                    <div
                      className={`w-full h-full bg-gradient-to-br ${meta.gradient} flex flex-col items-center justify-center gap-2 p-4`}
                    >
                      <div className="w-12 h-12 rounded-2xl bg-card/85 border border-border flex items-center justify-center">
                        {meta.icon}
                      </div>
                    </div>
                  )}

                  <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
                    {item.isPinned && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-black/65 text-white backdrop-blur-xs border border-white/15">
                        <Pin size={10} className="text-amber-400" />
                        Pinned
                      </span>
                    )}
                    {unread && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-accent text-accent-fg shadow-xs">
                        <span className="w-1.5 h-1.5 rounded-full bg-accent-fg" />
                        New
                      </span>
                    )}
                  </div>

                  {photoCount > 0 && (
                    <div className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-black/65 text-white backdrop-blur-xs">
                      <ImageIcon size={11} />
                      <span>{photoCount}</span>
                    </div>
                  )}
                </button>

                <div className="p-4 sm:p-5 flex-1 flex flex-col gap-3 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${meta.badge}`}
                    >
                      {item.category}
                    </span>
                    <span className="text-[11px] font-medium text-muted">
                      {formatDate(item.publishedAt)}
                    </span>
                  </div>

                  {item.eventDate && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-bg border border-border text-[11px] font-bold text-fg w-fit">
                      <CalendarDays size={12} className="text-accent shrink-0" />
                      <span>Event: {formatDate(item.eventDate)}</span>
                    </div>
                  )}

                  <h2 className="text-base sm:text-lg font-black text-fg leading-snug line-clamp-2 break-words">
                    {item.title}
                  </h2>

                  <p className="text-xs sm:text-sm text-muted leading-relaxed line-clamp-3 break-words">
                    {item.summary}
                  </p>

                  <div className="mt-auto pt-2 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenStory(item)}
                      className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-bg hover:bg-accent hover:text-accent-fg border border-border hover:border-accent text-xs sm:text-sm font-bold text-fg transition-colors cursor-pointer"
                    >
                      <span>Read More</span>
                      <ArrowRight size={15} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {activeStory && (
        <NewsReaderModal
          story={activeStory}
          onClose={handleCloseStory}
          userId={user?.id}
        />
      )}
    </div>
  );
}

export default function UniKLNewsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 rounded-3xl bg-card border border-border text-sm text-muted">
          Loading UniKL News...
        </div>
      }
    >
      <UniKLNewsPageContent />
    </Suspense>
  );
}

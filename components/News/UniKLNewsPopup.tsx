'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  ImageIcon,
  Megaphone,
  Newspaper,
  Pin,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '@/components/Auth/AuthProvider';
import { loadGlobalUniKLNews } from '@/lib/cloudSync';
import {
  computeNewsBatchSignature,
  getActivePopupNews,
  hasUnseenPopupNews,
} from '@/lib/newsHelper';
import { storage, STORAGE_KEYS } from '@/lib/storage';
import {
  APP_GUIDE_VERSION,
  shouldAutoShowOnboarding,
  shouldAutoShowWhatsNew,
} from '@/lib/onboardingHelper';
import type { NewsCategory, UniKLNewsItem } from '@/lib/types';

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getCategoryStyle(category: NewsCategory): {
  badge: string;
  gradient: string;
  icon: React.ReactNode;
} {
  switch (category) {
    case 'Upcoming Programme':
      return {
        badge: 'bg-amber-500/15 text-amber-500 border-amber-500/35',
        gradient: 'from-amber-500/30 via-orange-500/15 to-card',
        icon: <CalendarDays size={36} className="text-amber-400" />,
      };
    case 'Leadership & Admin':
      return {
        badge: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/35',
        gradient: 'from-indigo-500/30 via-blue-500/15 to-card',
        icon: <Sparkles size={36} className="text-indigo-400" />,
      };
    case 'Academic Notice':
      return {
        badge: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/35',
        gradient: 'from-emerald-500/30 via-teal-500/15 to-card',
        icon: <GraduationCap size={36} className="text-emerald-400" />,
      };
    case 'Campus Update':
      return {
        badge: 'bg-sky-500/15 text-sky-400 border-sky-500/35',
        gradient: 'from-sky-500/30 via-cyan-500/15 to-card',
        icon: <Megaphone size={36} className="text-sky-400" />,
      };
    default:
      return {
        badge: 'bg-accent/15 text-accent border-accent/35',
        gradient: 'from-accent/25 via-card-hover to-card',
        icon: <Newspaper size={36} className="text-accent" />,
      };
  }
}

function formatShortDate(isoDate?: string): string {
  if (!isoDate) return '';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-MY', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function isOnboardingDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  const raw = window.localStorage.getItem(STORAGE_KEYS.ONBOARDING_DISMISSED);
  if (!raw) return false;
  if (raw === 'true' || raw === '1') return true;
  try {
    return Boolean(JSON.parse(raw));
  } catch {
    return false;
  }
}

export function UniKLNewsPopup() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, profile, isPasswordRecovery, needsMfaVerification } = useAuth();

  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [slides, setSlides] = useState<UniKLNewsItem[]>([]);
  const [batchSig, setBatchSig] = useState('');
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [tourClosedTick, setTourClosedTick] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const checkedRef = useRef(false);

  useEffect(() => {
    setMounted(true);
    const handleTourClosed = () => setTourClosedTick((t) => t + 1);
    window.addEventListener('unikl_onboarding_tour_closed', handleTourClosed);
    return () => window.removeEventListener('unikl_onboarding_tour_closed', handleTourClosed);
  }, []);

  useEffect(() => {
    if (!mounted || !user || isPasswordRecovery || needsMfaVerification) return;
    if (pathname?.startsWith('/news')) return;
    if (checkedRef.current) return;

    const localDismissed = isOnboardingDismissed();
    const seenGuideVersion = storage.get<number>(STORAGE_KEYS.APP_GUIDE_SEEN_VERSION, 0);
    const onboardingActive =
      shouldAutoShowOnboarding(profile, localDismissed) ||
      shouldAutoShowWhatsNew(profile, seenGuideVersion, APP_GUIDE_VERSION);
    if (onboardingActive) return;

    let cancelled = false;
    checkedRef.current = true;

    (async () => {
      const items = await loadGlobalUniKLNews();
      if (cancelled) return;

      const todayIso = getLocalTodayIso();
      const activePopup = getActivePopupNews(items, todayIso);
      if (activePopup.length === 0) return;

      const seenSig = storage.get<string>(STORAGE_KEYS.NEWS_POPUP_SEEN_SIG, '');
      if (!hasUnseenPopupNews(activePopup, seenSig, todayIso)) return;

      setSlides(activePopup);
      setBatchSig(computeNewsBatchSignature(activePopup));
      setIndex(0);
      setOpen(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [
    mounted,
    user,
    profile,
    isPasswordRecovery,
    needsMfaVerification,
    pathname,
    tourClosedTick,
  ]);

  const markBatchSeen = useCallback(() => {
    if (batchSig) {
      storage.set(STORAGE_KEYS.NEWS_POPUP_SEEN_SIG, batchSig);
    }
  }, [batchSig]);

  const handleDismiss = useCallback(() => {
    markBatchSeen();
    setOpen(false);
  }, [markBatchSeen]);

  const handleReadStory = useCallback(
    (slide: UniKLNewsItem) => {
      markBatchSeen();
      const existingRead = storage.get<string[]>(STORAGE_KEYS.NEWS_READ_IDS, []);
      if (!existingRead.includes(slide.id)) {
        storage.set(STORAGE_KEYS.NEWS_READ_IDS, [...existingRead, slide.id]);
      } else {
        window.dispatchEvent(new Event('dashboard_storage_update'));
      }
      setOpen(false);
      router.push(`/news/?id=${encodeURIComponent(slide.id)}`);
    },
    [markBatchSeen, router]
  );

  const goPrev = useCallback(() => {
    setIndex((prev) => (slides.length <= 1 ? 0 : (prev - 1 + slides.length) % slides.length));
  }, [slides.length]);

  const goNext = useCallback(() => {
    setIndex((prev) => (slides.length <= 1 ? 0 : (prev + 1) % slides.length));
  }, [slides.length]);

  // Gentle 6s auto-advance while open and not hovered/touched
  useEffect(() => {
    if (!open || paused || slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % slides.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [open, paused, slides.length]);

  // Escape & arrow key navigation
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleDismiss();
      if (e.key === 'ArrowLeft') goPrev();
      if (e.key === 'ArrowRight') goNext();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleDismiss, goPrev, goNext]);

  // Close cleanly if user navigates to /news
  useEffect(() => {
    if (open && pathname?.startsWith('/news')) {
      handleDismiss();
    }
  }, [open, pathname, handleDismiss]);

  if (!mounted || !open || slides.length === 0) {
    return null;
  }

  const safeIndex = Math.min(index, slides.length - 1);
  const current = slides[safeIndex];
  const style = getCategoryStyle(current.category);
  const coverUrl = current.imageUrls?.[0];
  const showCover = Boolean(coverUrl) && !failedImages[current.id];

  const handleTouchStart = (e: React.TouchEvent) => {
    setPaused(true);
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const startX = touchStartX.current;
    touchStartX.current = null;
    if (startX !== null && slides.length > 1) {
      const endX = e.changedTouches[0]?.clientX ?? startX;
      const diff = endX - startX;
      if (diff > 45) goPrev();
      else if (diff < -45) goNext();
    }
    window.setTimeout(() => setPaused(false), 1200);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-sm animate-[fadeIn_0.2s_ease-out]"
      role="dialog"
      aria-modal="true"
      aria-label="UniKL News Announcement"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleDismiss();
      }}
    >
      <div
        className="w-[calc(100%-0.5rem)] max-w-lg max-h-[90dvh] rounded-3xl bg-card border border-border shadow-2xl flex flex-col overflow-hidden"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-border bg-card shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-accent/15 border border-accent/35 text-accent flex items-center justify-center shrink-0">
              <Megaphone size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-black text-fg truncate">
                UniKL Highlights
              </p>
              <p className="text-[11px] text-muted font-semibold tabular-nums">
                {slides.length > 1 ? `Slide ${safeIndex + 1} / ${slides.length}` : 'Latest Update'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss UniKL news popup"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-muted hover:text-fg hover:bg-card-hover transition-colors cursor-pointer shrink-0"
          >
            <X size={20} />
          </button>
        </div>

        {/* Swipeable Carousel Content */}
        <div
          className="flex-1 overflow-y-auto overscroll-contain"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          {/* Media Stage */}
          <div className="relative w-full min-h-[220px] max-h-[55dvh] bg-black/25 dark:bg-black/45 overflow-hidden flex items-center justify-center">
            <button
              type="button"
              onClick={() => handleReadStory(current)}
              className="w-full h-full flex items-center justify-center text-left cursor-pointer focus:outline-none"
              aria-label={`Read full story: ${current.title}`}
            >
              {showCover ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={coverUrl}
                  alt={current.title}
                  onError={() =>
                    setFailedImages((prev) => ({ ...prev, [current.id]: true }))
                  }
                  className="w-full max-h-[55dvh] object-contain mx-auto"
                />
              ) : (
                <div
                  className={`w-full min-h-[220px] bg-gradient-to-br ${style.gradient} flex flex-col items-center justify-center gap-2 p-6 text-center`}
                >
                  <div className="w-16 h-16 rounded-2xl bg-card/80 border border-border flex items-center justify-center shadow-sm">
                    {style.icon}
                  </div>
                  <span className="text-xs font-bold text-muted uppercase tracking-wider">
                    {current.category}
                  </span>
                </div>
              )}
              {!showCover && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/55 to-transparent" />
              )}
            </button>

            {/* Counter & photo badge */}
            <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
              {current.isPinned && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-black/65 text-white backdrop-blur-xs border border-white/15">
                  <Pin size={11} className="text-amber-400" />
                  Pinned
                </span>
              )}
            </div>

            {current.imageUrls?.length > 1 && (
              <div className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-black/65 text-white backdrop-blur-xs">
                <ImageIcon size={12} />
                <span>{current.imageUrls.length} photos</span>
              </div>
            )}

            {/* Left / Right Arrows */}
            {slides.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goPrev();
                  }}
                  aria-label="Previous announcement"
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur-xs transition-colors cursor-pointer"
                >
                  <ChevronLeft size={20} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goNext();
                  }}
                  aria-label="Next announcement"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur-xs transition-colors cursor-pointer"
                >
                  <ChevronRight size={20} />
                </button>
              </>
            )}
          </div>

          {/* Copy Area */}
          <button
            type="button"
            onClick={() => handleReadStory(current)}
            className="w-full text-left p-4 sm:p-5 space-y-2.5 hover:bg-card-hover/50 transition-colors cursor-pointer"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${style.badge}`}
              >
                {current.category}
              </span>
              {current.eventDate && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-bg border border-border text-muted">
                  <CalendarDays size={11} className="text-accent" />
                  {formatShortDate(current.eventDate)}
                </span>
              )}
            </div>

            <h2 className="text-lg sm:text-xl font-black text-fg leading-snug break-words">
              {current.title}
            </h2>

            <p className="text-sm text-muted leading-relaxed line-clamp-4 break-words">
              {current.summary}
            </p>
          </button>
        </div>

        {/* Pinned Footer */}
        <div className="px-4 sm:px-5 pt-3 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] border-t border-border bg-card shrink-0 space-y-3">
          {slides.length > 1 && (
            <div className="flex items-center justify-center gap-1.5" role="tablist" aria-label="Announcement slides">
              {slides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={idx === safeIndex}
                  aria-label={`Show slide ${idx + 1}: ${s.title}`}
                  onClick={() => setIndex(idx)}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    idx === safeIndex
                      ? 'w-6 bg-accent'
                      : 'w-2 bg-border hover:bg-muted'
                  }`}
                />
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleDismiss}
              className="min-h-[44px] px-4 rounded-xl bg-bg hover:bg-card-hover border border-border text-xs sm:text-sm font-bold text-muted hover:text-fg transition-colors cursor-pointer"
            >
              Dismiss
            </button>

            <button
              type="button"
              onClick={() => handleReadStory(current)}
              className="min-h-[44px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 rounded-xl bg-accent text-accent-fg text-xs sm:text-sm font-black hover:opacity-90 transition-opacity cursor-pointer"
            >
              <span>Read Full Story</span>
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  CalendarClock,
  CalendarCheck2,
  Timer,
  QrCode,
  Award,
  CheckSquare,
  GraduationCap,
  SlidersHorizontal,
  LayoutGrid,
  MessageSquareHeart,
  Newspaper,
  Wallet,
  X,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  Compass,
  MousePointerClick,
} from 'lucide-react';
import { useAuth } from '@/components/Auth/AuthProvider';
import { storage, STORAGE_KEYS } from '@/lib/storage';
import {
  APP_GUIDE_VERSION,
  computeSpotlightLayout,
  getOnboardingStepsForViewport,
  getWhatsNewStepsForViewport,
  OnboardingStep,
  RectBox,
  shouldAutoShowOnboarding,
  shouldAutoShowWhatsNew,
  SpotlightPlacement,
} from '@/lib/onboardingHelper';

const STEP_ICONS: Record<string, React.ReactNode> = {
  'sidebar-dashboard': <Sparkles size={18} />,
  'sidebar-timetable': <CalendarClock size={18} />,
  'sidebar-attendance': <QrCode size={18} />,
  'sidebar-tasks': <CheckSquare size={18} />,
  'sidebar-calendar': <CalendarCheck2 size={18} />,
  'sidebar-news': <Newspaper size={18} />,
  'sidebar-finance': <Wallet size={18} />,
  'sidebar-results': <GraduationCap size={18} />,
  'sidebar-achievements': <Award size={18} />,
  'sidebar-pomodoro': <Timer size={18} />,
  'sidebar-settings': <SlidersHorizontal size={18} />,
  'sidebar-feedback': <MessageSquareHeart size={18} />,
  'mobile-home': <Sparkles size={18} />,
  'mobile-timetable': <CalendarClock size={18} />,
  'mobile-scan': <QrCode size={18} />,
  'mobile-tasks': <CheckSquare size={18} />,
  'mobile-more': <LayoutGrid size={18} />,
  'drawer-calendar': <CalendarCheck2 size={18} />,
  'drawer-news': <Newspaper size={18} />,
  'drawer-finance': <Wallet size={18} />,
  'drawer-results': <GraduationCap size={18} />,
  'drawer-achievements': <Award size={18} />,
  'drawer-pomodoro': <Timer size={18} />,
  'drawer-settings': <SlidersHorizontal size={18} />,
  'drawer-feedback': <MessageSquareHeart size={18} />,
  'ai-study-helper': <Sparkles size={18} />,
};

const ACCENT_BADGE: Record<OnboardingStep['accent'], string> = {
  amber: 'bg-amber-500/15 text-amber-500 border-amber-500/35',
  sky: 'bg-sky-500/15 text-sky-400 border-sky-500/35',
  emerald: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35',
  rose: 'bg-rose-500/15 text-rose-400 border-rose-500/35',
  indigo: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/35',
  violet: 'bg-violet-500/15 text-violet-400 border-violet-500/35',
};

function renderPointerBadgeIcon(placement: SpotlightPlacement) {
  if (placement === 'right') return <ArrowLeft size={13} className="text-accent animate-pulse" />;
  if (placement === 'left') return <ArrowRight size={13} className="text-accent animate-pulse" />;
  if (placement === 'top') return <ArrowDown size={13} className="text-accent animate-pulse" />;
  return <ArrowUp size={13} className="text-accent animate-pulse" />;
}

export function WelcomeTourModal() {
  const { user, profile, isPasswordRecovery, needsMfaVerification, completeOnboarding } =
    useAuth();
  const [open, setOpen] = useState(false);
  const [tourMode, setTourMode] = useState<'full' | 'whats-new'>('full');
  const [whatsNewSeenVersion, setWhatsNewSeenVersion] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [isMobile, setIsMobile] = useState(false);
  const [targetRect, setTargetRect] = useState<RectBox | null>(null);
  const [viewport, setViewport] = useState({ width: 1280, height: 800 });
  const [cardSize, setCardSize] = useState({ width: 336, height: 245 });
  const cardRef = useRef<HTMLDivElement | null>(null);

  const steps =
    tourMode === 'whats-new'
      ? getWhatsNewStepsForViewport(isMobile, whatsNewSeenVersion)
      : getOnboardingStepsForViewport(isMobile);
  const safeIndex = Math.min(stepIndex, Math.max(0, steps.length - 1));
  const currentStep = steps[safeIndex] || steps[0];

  const syncViewportMode = useCallback(() => {
    if (typeof window === 'undefined') return false;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const mobile = width < 1024;
    setViewport({ width, height });
    setIsMobile(mobile);
    return mobile;
  }, []);

  // Auto-open full tour for newly registered accounts, OR one-time What's New spotlight for existing students
  useEffect(() => {
    if (!user || isPasswordRecovery || needsMfaVerification || open) return;
    const localDismissed = storage.get<boolean>(STORAGE_KEYS.ONBOARDING_DISMISSED, false);
    if (shouldAutoShowOnboarding(profile, localDismissed)) {
      syncViewportMode();
      setTourMode('full');
      setStepIndex(0);
      setOpen(true);
      return;
    }

    const seenVersion = storage.get<number>(STORAGE_KEYS.APP_GUIDE_SEEN_VERSION, 0);
    if (shouldAutoShowWhatsNew(profile, seenVersion, APP_GUIDE_VERSION)) {
      const mobile = syncViewportMode();
      const pending = getWhatsNewStepsForViewport(mobile, seenVersion);
      if (pending.length > 0) {
        setWhatsNewSeenVersion(seenVersion);
        setTourMode('whats-new');
        setStepIndex(0);
        setOpen(true);
      }
    }
  }, [user, profile, isPasswordRecovery, needsMfaVerification, open, syncViewportMode]);

  // Manual replay listener ("App Guide" in sidebar or Settings) always launches full tour
  useEffect(() => {
    const handleOpenReplay = () => {
      syncViewportMode();
      setTourMode('full');
      setStepIndex(0);
      setOpen(true);
    };
    window.addEventListener('unikl_open_onboarding_tour', handleOpenReplay);
    return () => window.removeEventListener('unikl_open_onboarding_tour', handleOpenReplay);
  }, [syncViewportMode]);

  const finishTour = useCallback(() => {
    setOpen(false);
    setTargetRect(null);
    storage.set(STORAGE_KEYS.APP_GUIDE_SEEN_VERSION, APP_GUIDE_VERSION);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('unikl_close_mobile_drawer'));
      window.dispatchEvent(new Event('unikl_onboarding_tour_closed'));
    }
    if (tourMode === 'full') {
      void completeOnboarding();
    }
  }, [completeOnboarding, tourMode]);

  // Coordinate mobile drawer + measure live target DOMRect
  const measureCurrentTarget = useCallback(() => {
    if (typeof document === 'undefined' || !currentStep) return;
    const el = document.querySelector(currentStep.targetSelector) as HTMLElement | null;
    if (!el) {
      setTargetRect(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      setTargetRect(null);
      return;
    }
    setTargetRect({
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
    });
  }, [currentStep]);

  useEffect(() => {
    if (!open || !currentStep) return;

    syncViewportMode();

    if (isMobile) {
      window.dispatchEvent(
        new Event(
          currentStep.requiresMobileDrawer
            ? 'unikl_open_mobile_drawer'
            : 'unikl_close_mobile_drawer'
        )
      );
    }

    const scrollAndMeasure = () => {
      const el = document.querySelector(currentStep.targetSelector) as HTMLElement | null;
      if (el) {
        el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
      measureCurrentTarget();
    };

    const immediateTimer = window.setTimeout(scrollAndMeasure, 40);
    // Allow CSS drawer transition (~300ms) on mobile to settle before final measurement
    const settledTimer = window.setTimeout(scrollAndMeasure, isMobile ? 340 : 120);

    const handleReposition = () => {
      syncViewportMode();
      measureCurrentTarget();
    };

    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      window.clearTimeout(immediateTimer);
      window.clearTimeout(settledTimer);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, currentStep, isMobile, syncViewportMode, measureCurrentTarget]);

  // Measure actual card height/width whenever step content changes
  useEffect(() => {
    if (!open || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setCardSize({
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      });
    }
  }, [open, safeIndex, isMobile]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        finishTour();
      } else if (e.key === 'ArrowRight') {
        setStepIndex((prev) => Math.min(prev + 1, steps.length - 1));
      } else if (e.key === 'ArrowLeft') {
        setStepIndex((prev) => Math.max(prev - 1, 0));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, finishTour, steps.length]);

  if (!open || !user || isPasswordRecovery || needsMfaVerification || !currentStep) {
    return null;
  }

  const isFirst = safeIndex === 0;
  const isLast = safeIndex === steps.length - 1;

  const layout = targetRect
    ? computeSpotlightLayout(
        targetRect,
        viewport,
        cardSize,
        currentStep.preferredPlacement
      )
    : null;

  // Arrow triangle styling positioned right on the card edge facing the highlighted button
  const getArrowStyle = (): { className: string; style: React.CSSProperties } | null => {
    if (!layout) return null;
    if (layout.placement === 'right') {
      return {
        className: ' -left-2 border-l border-b',
        style: { top: `${layout.arrowOffset - 7}px` },
      };
    }
    if (layout.placement === 'left') {
      return {
        className: ' -right-2 border-r border-t',
        style: { top: `${layout.arrowOffset - 7}px` },
      };
    }
    if (layout.placement === 'top') {
      return {
        className: ' -bottom-2 border-r border-b',
        style: { left: `${layout.arrowOffset - 7}px` },
      };
    }
    return {
      className: ' -top-2 border-l border-t',
      style: { left: `${layout.arrowOffset - 7}px` },
    };
  };

  const arrowSpec = getArrowStyle();

  return (
    <div
      className="fixed inset-0 z-[70] pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-tour-title"
    >
      {/* Full-screen dark spotlight overlay with transparent rounded cutout around live button */}
      <svg
        className="fixed inset-0 w-full h-full pointer-events-auto"
        aria-hidden="true"
      >
        <defs>
          <mask id="unikl-spotlight-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {layout && (
              <rect
                x={layout.highlightRect.left}
                y={layout.highlightRect.top}
                width={layout.highlightRect.width}
                height={layout.highlightRect.height}
                rx={16}
                ry={16}
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(2, 6, 23, 0.78)"
          mask="url(#unikl-spotlight-mask)"
        />
      </svg>

      {/* Pulsing UniKL Gold Focus Frame around the actual highlighted UI button */}
      {layout && (
        <div
          aria-hidden="true"
          className="fixed pointer-events-none rounded-2xl border-2 border-[#F0A71B] shadow-[0_0_0_4px_rgba(240,167,27,0.24),0_0_28px_rgba(240,167,27,0.5)] transition-all duration-300 ease-out"
          style={{
            top: `${layout.highlightRect.top}px`,
            left: `${layout.highlightRect.left}px`,
            width: `${layout.highlightRect.width}px`,
            height: `${layout.highlightRect.height}px`,
          }}
        />
      )}

      {/* Floating Directional Coachmark Card */}
      <div
        ref={cardRef}
        className={`fixed z-[71] w-[calc(100vw-24px)] max-w-[336px] rounded-2xl bg-card border border-accent/55 shadow-2xl transition-all duration-300 ease-out ${
          !layout ? 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2' : ''
        }`}
        style={
          layout
            ? {
                top: `${layout.top}px`,
                left: `${layout.left}px`,
              }
            : undefined
        }
      >
        {/* Crisp directional pointer triangle aimed directly at the highlighted button */}
        {arrowSpec && (
          <span
            aria-hidden="true"
            className={`absolute w-3.5 h-3.5 rotate-45 bg-card border-accent/55 ${arrowSpec.className}`}
            style={arrowSpec.style}
          />
        )}

        <div className="p-4 space-y-3 relative z-10">
          {/* Header Row */}
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${ACCENT_BADGE[currentStep.accent]}`}
              >
                {STEP_ICONS[currentStep.id] || <Compass size={18} />}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-accent">
                  <span>{currentStep.badge}</span>
                  {tourMode === 'whats-new' && (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-500">
                      What&apos;s New
                    </span>
                  )}
                </div>
                <h2
                  id="onboarding-tour-title"
                  className="text-sm sm:text-base font-black text-fg leading-tight mt-0.5"
                >
                  {currentStep.title}
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={finishTour}
              aria-label="Close app guide"
              className="p-1.5 rounded-lg bg-bg border border-border text-muted hover:text-fg transition-colors shrink-0 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>

          {/* Highlighted Button Pill with Directional Arrow Cue */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-accent/15 border border-accent/35 text-[11px] font-extrabold text-accent">
              {layout ? renderPointerBadgeIcon(layout.placement) : <MousePointerClick size={13} />}
              <span>Button: {currentStep.buttonLabel}</span>
            </div>
            {currentStep.isNew && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-black uppercase tracking-wider text-emerald-500">
                New
              </span>
            )}
          </div>

          {/* Function Description */}
          <p className="text-xs text-fg/90 leading-relaxed">{currentStep.description}</p>

          {/* Compact Actionable Highlights */}
          <ul className="space-y-1.5 rounded-xl bg-bg/85 border border-border p-2.5">
            {currentStep.highlights.map((item) => (
              <li key={item} className="flex items-start gap-2 text-[11px] text-fg/90 leading-snug">
                <CheckCircle2 size={13} className="text-accent shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          {/* Footer Controls */}
          <div className="pt-1 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={finishTour}
              className="text-xs font-bold text-muted hover:text-fg transition-colors cursor-pointer"
            >
              Skip
            </button>

            <div className="flex items-center gap-1.5">
              {!isFirst && (
                <button
                  type="button"
                  onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-bg border border-border hover:border-accent/45 text-xs font-bold text-fg transition-colors cursor-pointer"
                >
                  <ArrowLeft size={13} />
                  <span>Back</span>
                </button>
              )}

              {isLast ? (
                <button
                  type="button"
                  onClick={finishTour}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-accent text-accent-fg text-xs font-black hover:opacity-90 shadow-glow transition-opacity cursor-pointer"
                >
                  <span>Got It!</span>
                  <CheckCircle2 size={13} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setStepIndex((i) => Math.min(steps.length - 1, i + 1))
                  }
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-accent text-accent-fg text-xs font-black hover:opacity-90 shadow-glow transition-opacity cursor-pointer"
                >
                  <span>Next</span>
                  <ArrowRight size={13} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

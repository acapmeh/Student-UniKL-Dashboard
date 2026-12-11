'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Sparkles,
  CalendarClock,
  CalendarCheck2,
  Timer,
  QrCode,
  Award,
  X,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
} from 'lucide-react';
import { useAuth } from '@/components/Auth/AuthProvider';
import { storage, STORAGE_KEYS } from '@/lib/storage';
import {
  ONBOARDING_TOUR_STEPS,
  OnboardingStep,
  shouldAutoShowOnboarding,
} from '@/lib/onboardingHelper';

const STEP_ICONS: Record<string, React.ReactNode> = {
  'dashboard-overview': <Sparkles size={22} />,
  'timetable-classes': <CalendarClock size={22} />,
  'calendar-sync': <CalendarCheck2 size={22} />,
  'pomodoro-timer': <Timer size={22} />,
  'qr-attendance': <QrCode size={22} />,
  'results-achievements': <Award size={22} />,
};

const ACCENT_BADGE: Record<OnboardingStep['accent'], string> = {
  amber: 'bg-amber-500/15 text-amber-500 border-amber-500/30',
  sky: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
  emerald: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  rose: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  indigo: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
  violet: 'bg-violet-500/15 text-violet-400 border-violet-500/30',
};

export function WelcomeTourModal() {
  const { user, profile, isPasswordRecovery, needsMfaVerification, completeOnboarding } =
    useAuth();
  const [open, setOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);

  // Auto-open once for newly registered users who haven't completed onboarding yet
  useEffect(() => {
    if (!user || isPasswordRecovery || needsMfaVerification) return;
    const localDismissed = storage.get<boolean>(STORAGE_KEYS.ONBOARDING_DISMISSED, false);
    if (shouldAutoShowOnboarding(profile, localDismissed)) {
      setStepIndex(0);
      setOpen(true);
    }
  }, [user, profile, isPasswordRecovery, needsMfaVerification]);

  // Allow manual replay anytime via custom browser event
  useEffect(() => {
    const handleOpenReplay = () => {
      setStepIndex(0);
      setOpen(true);
    };
    window.addEventListener('unikl_open_onboarding_tour', handleOpenReplay);
    return () => window.removeEventListener('unikl_open_onboarding_tour', handleOpenReplay);
  }, []);

  const finishTour = useCallback(() => {
    setOpen(false);
    void completeOnboarding();
  }, [completeOnboarding]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        finishTour();
      } else if (e.key === 'ArrowRight') {
        setStepIndex((prev) => Math.min(prev + 1, ONBOARDING_TOUR_STEPS.length - 1));
      } else if (e.key === 'ArrowLeft') {
        setStepIndex((prev) => Math.max(prev - 1, 0));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, finishTour]);

  if (!open || !user || isPasswordRecovery || needsMfaVerification) {
    return null;
  }

  const currentStep = ONBOARDING_TOUR_STEPS[stepIndex] || ONBOARDING_TOUR_STEPS[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === ONBOARDING_TOUR_STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-[65] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-tour-title"
    >
      <div className="w-full max-w-lg max-h-[88dvh] flex flex-col rounded-3xl bg-card border border-border shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-border flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${ACCENT_BADGE[currentStep.accent]}`}
            >
              {STEP_ICONS[currentStep.id] || <Compass size={22} />}
            </div>
            <div className="min-w-0">
              <span className="inline-block text-[11px] font-extrabold uppercase tracking-wider text-accent">
                {currentStep.badge}
              </span>
              <h2
                id="onboarding-tour-title"
                className="text-lg sm:text-xl font-black text-fg leading-tight mt-0.5"
              >
                {currentStep.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={finishTour}
            aria-label="Close app guide"
            className="p-2 rounded-xl bg-bg border border-border text-muted hover:text-fg transition-colors shrink-0 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
          <p className="text-sm text-fg/90 leading-relaxed">{currentStep.description}</p>

          <div className="rounded-2xl bg-bg border border-border p-4 space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
              What you can do here
            </p>
            <ul className="space-y-2">
              {currentStep.highlights.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-xs sm:text-sm text-fg leading-snug">
                  <CheckCircle2 size={16} className="text-accent shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Step Dots */}
          <div className="flex items-center justify-center gap-2 pt-1">
            {ONBOARDING_TOUR_STEPS.map((step, idx) => (
              <button
                key={step.id}
                type="button"
                onClick={() => setStepIndex(idx)}
                aria-label={`Go to ${step.title}`}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === stepIndex
                    ? 'w-7 bg-accent'
                    : idx < stepIndex
                    ? 'w-2.5 bg-accent/45'
                    : 'w-2.5 bg-border hover:bg-muted'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Footer Controls */}
        <div className="px-5 sm:px-6 py-4 border-t border-border bg-bg/60 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={finishTour}
            className="text-xs font-bold text-muted hover:text-fg transition-colors cursor-pointer"
          >
            Skip Tour
          </button>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-card border border-border hover:border-accent/40 text-xs font-bold text-fg transition-colors cursor-pointer"
              >
                <ArrowLeft size={14} />
                <span>Back</span>
              </button>
            )}

            {isLast ? (
              <button
                type="button"
                onClick={finishTour}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl bg-accent text-accent-fg text-xs font-black hover:opacity-90 shadow-glow transition-opacity cursor-pointer"
              >
                <span>Get Started!</span>
                <CheckCircle2 size={15} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setStepIndex((i) => Math.min(ONBOARDING_TOUR_STEPS.length - 1, i + 1))
                }
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl bg-accent text-accent-fg text-xs font-black hover:opacity-90 shadow-glow transition-opacity cursor-pointer"
              >
                <span>Next</span>
                <ArrowRight size={14} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

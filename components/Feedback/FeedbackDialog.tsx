'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Check,
  Heart,
  Lightbulb,
  Loader2,
  MessageSquareHeart,
  Send,
  Star,
  X,
} from 'lucide-react';
import { useAuth } from '@/components/Auth/AuthProvider';
import {
  FEEDBACK_MESSAGE_MAX,
  FeedbackValidationErrors,
  validateFeedback,
} from '@/lib/feedbackHelper';
import { submitFeedback } from '@/lib/feedbackService';
import { DEFAULT_PROFILE, storage, STORAGE_KEYS } from '@/lib/storage';
import type { FeedbackCategory, Profile } from '@/lib/types';

interface FeedbackDialogProps {
  open: boolean;
  onClose: () => void;
}

const RATING_OPTIONS = [
  { value: 1, label: 'Needs work' },
  { value: 2, label: 'Could be better' },
  { value: 3, label: 'Good' },
  { value: 4, label: 'Great' },
  { value: 5, label: 'Love it' },
] as const;

const CATEGORIES: { value: FeedbackCategory; label: string; icon: typeof Lightbulb }[] = [
  { value: 'Suggestion', label: 'Suggestion', icon: Lightbulb },
  { value: 'Compliment', label: 'Compliment', icon: Heart },
];

export function FeedbackDialog({ open, onClose }: FeedbackDialogProps) {
  const { user } = useAuth();
  const prefersReducedMotion = useReducedMotion();

  const [rating, setRating] = useState<number>(0);
  const [hoveredRating, setHoveredRating] = useState<number>(0);
  const [category, setCategory] = useState<FeedbackCategory>('Suggestion');
  const [message, setMessage] = useState<string>('');
  const [errors, setErrors] = useState<FeedbackValidationErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitted, setSubmitted] = useState<boolean>(false);

  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (open) {
      setRating(0);
      setHoveredRating(0);
      setCategory('Suggestion');
      setMessage('');
      setErrors({});
      setSubmitError(null);
      setIsSubmitting(false);
      setSubmitted(false);
    } else if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, isSubmitting, onClose]);

  const activeRating = hoveredRating || rating;
  const activeRatingLabel =
    RATING_OPTIONS.find((item) => item.value === activeRating)?.label ?? 'Tap a star to rate';

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmitting || submitted) return;

    setSubmitError(null);
    const page = typeof window !== 'undefined' ? window.location.pathname : '/';
    const input = {
      rating,
      category,
      message,
      page,
    };

    const validation = validateFeedback(input);
    if (!validation.ok) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    const profile = storage.get<Profile>(STORAGE_KEYS.PROFILE, DEFAULT_PROFILE);
    const result = await submitFeedback(
      input,
      { name: profile.name, studentId: profile.studentId },
      user?.id ?? null
    );

    setIsSubmitting(false);

    if (!result.ok) {
      setSubmitError(result.error);
      return;
    }

    setSubmitted(true);
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      onClose();
    }, 1800);
  };

  const backdropTransition = prefersReducedMotion
    ? { duration: 0.01 }
    : { duration: 0.2, ease: 'easeOut' as const };

  const dialogTransition = prefersReducedMotion
    ? { duration: 0.01 }
    : { type: 'spring' as const, stiffness: 380, damping: 28, mass: 0.9 };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="feedback-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={backdropTransition}
          onClick={() => {
            if (!isSubmitting) onClose();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
        >
          <motion.div
            key="feedback-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="feedback-dialog-title"
            aria-describedby="feedback-dialog-subtitle"
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.92, y: 16 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.94, y: 12 }
            }
            transition={dialogTransition}
            onClick={(event) => event.stopPropagation()}
            className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-card border border-border shadow-card"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4 border-b border-border bg-bg/40">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-accent/15 border border-accent/30 text-accent flex items-center justify-center shrink-0">
                  <MessageSquareHeart size={20} />
                </div>
                <div className="min-w-0">
                  <h2
                    id="feedback-dialog-title"
                    className="text-base font-extrabold text-fg tracking-tight leading-snug"
                  >
                    Share Feedback
                  </h2>
                  <p
                    id="feedback-dialog-subtitle"
                    className="text-xs text-muted font-medium truncate"
                  >
                    Help shape UniKL Hub for students
                  </p>
                </div>
              </div>

              <button
                ref={closeButtonRef}
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                aria-label="Close feedback dialog"
                className="p-2 rounded-xl text-muted hover:text-fg hover:bg-card-hover border border-transparent hover:border-border transition-colors shrink-0 cursor-pointer disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </div>

            {submitted ? (
              <motion.div
                key="feedback-success"
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
                animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                transition={dialogTransition}
                className="px-6 py-10 flex flex-col items-center text-center gap-3"
              >
                <motion.div
                  initial={prefersReducedMotion ? { scale: 1 } : { scale: 0.5, rotate: -12 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0.01 }
                      : { type: 'spring', stiffness: 420, damping: 20 }
                  }
                  className="w-14 h-14 rounded-2xl bg-accent text-accent-fg flex items-center justify-center shadow-glow"
                >
                  <Check size={28} strokeWidth={3} />
                </motion.div>
                <p className="text-base font-extrabold text-fg">
                  Thanks for helping improve UniKL Hub!
                </p>
                <p className="text-xs text-muted font-medium">
                  Your note has been saved for the team.
                </p>
              </motion.div>
            ) : (
              <form onSubmit={handleSubmit} className="p-5 space-y-5" noValidate>
                {/* Rating Selector */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-muted">
                      Your Experience
                    </span>
                    <span className="text-xs font-semibold text-accent">
                      {activeRatingLabel}
                    </span>
                  </div>

                  <div
                    role="group"
                    aria-label="Rating from 1 to 5 stars"
                    className="grid grid-cols-5 gap-2"
                    onMouseLeave={() => setHoveredRating(0)}
                  >
                    {RATING_OPTIONS.map((item) => {
                      const isFilled = item.value <= activeRating;
                      const isSelected = item.value === rating;

                      return (
                        <motion.button
                          key={item.value}
                          type="button"
                          aria-label={`Rate ${item.value} out of 5: ${item.label}`}
                          aria-pressed={isSelected}
                          onMouseEnter={() => setHoveredRating(item.value)}
                          onClick={() => {
                            setRating(item.value);
                            if (errors.rating) {
                              setErrors((prev) => ({ ...prev, rating: undefined }));
                            }
                          }}
                          whileHover={prefersReducedMotion ? undefined : { y: -2, scale: 1.04 }}
                          whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
                          transition={
                            prefersReducedMotion
                              ? { duration: 0.01 }
                              : { type: 'spring', stiffness: 500, damping: 26 }
                          }
                          className={`h-12 min-w-0 rounded-2xl border flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                            isFilled
                              ? 'bg-accent/15 border-accent text-accent shadow-xs'
                              : 'bg-bg border-border text-muted hover:text-fg hover:border-accent/40'
                          }`}
                        >
                          <Star
                            size={18}
                            className={isFilled ? 'fill-current' : ''}
                          />
                          <span className="text-[10px] font-bold leading-none">
                            {item.value}
                          </span>
                        </motion.button>
                      );
                    })}
                  </div>

                  {errors.rating && (
                    <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                      {errors.rating}
                    </p>
                  )}
                </div>

                {/* Category Segmented Toggle */}
                <div className="space-y-2">
                  <span className="block text-xs font-bold uppercase tracking-wider text-muted">
                    Category
                  </span>
                  <div
                    role="radiogroup"
                    aria-label="Feedback category"
                    className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-bg border border-border"
                  >
                    {CATEGORIES.map((item) => {
                      const Icon = item.icon;
                      const isActive = category === item.value;

                      return (
                        <motion.button
                          key={item.value}
                          type="button"
                          role="radio"
                          aria-checked={isActive}
                          onClick={() => {
                            setCategory(item.value);
                            if (errors.category) {
                              setErrors((prev) => ({ ...prev, category: undefined }));
                            }
                          }}
                          whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                          transition={
                            prefersReducedMotion
                              ? { duration: 0.01 }
                              : { type: 'spring', stiffness: 450, damping: 30 }
                          }
                          className={`min-w-0 py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-accent text-accent-fg shadow-xs'
                              : 'text-muted hover:text-fg hover:bg-card-hover'
                          }`}
                        >
                          <Icon size={14} />
                          <span className="truncate">{item.label}</span>
                        </motion.button>
                      );
                    })}
                  </div>

                  {errors.category && (
                    <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                      {errors.category}
                    </p>
                  )}
                </div>

                {/* Message Input */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="feedback-message-input"
                      className="text-xs font-bold uppercase tracking-wider text-muted"
                    >
                      Your Message
                    </label>
                    <span
                      className={`text-[11px] font-bold tabular-nums ${
                        message.trim().length > FEEDBACK_MESSAGE_MAX
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-muted'
                      }`}
                    >
                      {message.length}/{FEEDBACK_MESSAGE_MAX}
                    </span>
                  </div>

                  <textarea
                    id="feedback-message-input"
                    rows={4}
                    value={message}
                    onChange={(event) => {
                      const nextValue = event.target.value;
                      setMessage(nextValue);
                      if (errors.message) {
                        setErrors((prev) => ({ ...prev, message: undefined }));
                      }
                    }}
                    placeholder={
                      category === 'Suggestion'
                        ? 'What feature, fix, or improvement would help you most?'
                        : 'What part of UniKL Hub do you enjoy using?'
                    }
                    className="w-full min-w-0 rounded-2xl bg-bg border border-border px-3.5 py-3 text-sm text-fg placeholder:text-muted/70 focus:outline-none focus:border-accent transition-colors resize-none"
                  />

                  {errors.message && (
                    <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                      {errors.message}
                    </p>
                  )}
                </div>

                {submitError && (
                  <div
                    role="alert"
                    className="rounded-2xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400"
                  >
                    {submitError}
                  </div>
                )}

                {!user && (
                  <p className="text-xs text-muted font-medium">
                    Sign in required before submitting feedback.
                  </p>
                )}

                {/* Submit Button */}
                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={isSubmitting}
                    className="px-4 py-2.5 rounded-2xl border border-border bg-bg hover:bg-card-hover text-xs font-bold text-muted hover:text-fg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>

                  <motion.button
                    type="submit"
                    disabled={isSubmitting}
                    whileHover={prefersReducedMotion ? undefined : { scale: 1.02 }}
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0.01 }
                        : { type: 'spring', stiffness: 450, damping: 28 }
                    }
                    className="px-5 py-2.5 rounded-2xl bg-accent text-accent-fg text-xs font-extrabold flex items-center justify-center gap-2 shadow-xs hover:brightness-105 transition-all cursor-pointer disabled:opacity-60"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 size={15} className="animate-spin" />
                        Sending...
                      </>
                    ) : (
                      <>
                        <Send size={14} />
                        Send Feedback
                      </>
                    )}
                  </motion.button>
                </div>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

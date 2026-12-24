'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  CALENDAR_TYPE_COLORS,
  expandEventDateRange,
  validateCalendarEvent,
} from '@/lib/calendarHelper';
import type { CalendarEvent, CalendarEventType } from '@/lib/types';

const EVENT_TYPES: CalendarEventType[] = [
  'Event',
  'Programme',
  'Test',
  'Assignment',
  'Other',
];

interface AddEventModalProps {
  open: boolean;
  initialDate: string;
  editingEvent: CalendarEvent | null;
  onClose: () => void;
  onSave: (event: CalendarEvent, isEdit: boolean) => void;
}

export function AddEventModal({
  open,
  initialDate,
  editingEvent,
  onClose,
  onSave,
}: AddEventModalProps) {
  const prefersReducedMotion = useReducedMotion();

  const [title, setTitle] = useState('');
  const [type, setType] = useState<CalendarEventType>('Event');
  const [date, setDate] = useState(initialDate);
  const [endDate, setEndDate] = useState(initialDate);
  const [allDay, setAllDay] = useState(true);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setErrors([]);
    if (editingEvent) {
      setTitle(editingEvent.title);
      setType(editingEvent.type);
      setDate(editingEvent.date);
      setEndDate(editingEvent.endDate || editingEvent.date);
      setAllDay(editingEvent.allDay);
      setStartTime(editingEvent.startTime || '09:00');
      setEndTime(editingEvent.endTime || '10:00');
      setLocation(editingEvent.location || '');
      setNotes(editingEvent.notes || '');
    } else {
      setTitle('');
      setType('Event');
      setDate(initialDate);
      setEndDate(initialDate);
      setAllDay(true);
      setStartTime('09:00');
      setEndTime('10:00');
      setLocation('');
      setNotes('');
    }
  }, [open, editingEvent, initialDate]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedEndDate = endDate && endDate > date ? endDate : undefined;
    const draft: Partial<CalendarEvent> = {
      title: title.trim(),
      type,
      date,
      endDate: endDate || undefined,
      allDay,
      startTime: allDay ? undefined : startTime,
      endTime: allDay ? undefined : endTime,
      location: location.trim() || undefined,
      notes: notes.trim() || undefined,
    };

    const validationErrors = validateCalendarEvent(draft);
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }

    const nowIso = new Date().toISOString();
    const saved: CalendarEvent = {
      id: editingEvent ? editingEvent.id : `cal-${Date.now()}`,
      title: draft.title!,
      type,
      date,
      endDate: normalizedEndDate,
      allDay,
      startTime: allDay ? undefined : startTime,
      endTime: allDay ? undefined : endTime,
      location: draft.location,
      notes: draft.notes,
      updatedAt: nowIso,
    };

    onSave(saved, Boolean(editingEvent));
  };

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
          className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="calendar-modal-title"
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: 'spring', stiffness: 360, damping: 28 }
            }
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md max-h-[92dvh] sm:max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-card border border-b-0 sm:border-b border-border shadow-2xl overflow-hidden"
          >
            {/* Mobile drag handle */}
            <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0">
              <div className="w-10 h-1 rounded-full bg-border" />
            </div>

            {/* Pinned Header */}
            <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-3.5 sm:py-4 border-b border-border bg-bg/40">
              <h2 id="calendar-modal-title" className="text-lg font-black text-fg">
                {editingEvent ? 'Edit Event' : 'Add Calendar Event'}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close event dialog"
                className="p-2 rounded-xl text-muted hover:text-fg hover:bg-card-hover transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4">
              {errors.length > 0 && (
                <div
                  role="alert"
                  className="rounded-2xl bg-rose-500/10 border border-rose-500/35 p-3 text-xs font-semibold text-rose-500 space-y-1"
                >
                  {errors.map((err) => (
                    <p key={err}>{err}</p>
                  ))}
                </div>
              )}

              {/* Title */}
              <div className="space-y-1.5">
                <label
                  htmlFor="cal-event-title"
                  className="block text-xs font-bold text-fg"
                >
                  Title
                </label>
                <input
                  id="cal-event-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. FYP Proposal Defence"
                  className="w-full rounded-2xl bg-bg border border-border px-3.5 py-2.5 text-sm text-fg placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/60"
                  required
                />
              </div>

              {/* Type Pills */}
              <div className="space-y-1.5">
                <span className="block text-xs font-bold text-fg">Category</span>
                <div className="flex flex-wrap gap-1.5">
                  {EVENT_TYPES.map((t) => {
                    const active = type === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setType(t)}
                        aria-pressed={active}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-accent text-accent-fg border-accent'
                            : 'bg-bg text-fg border-border hover:bg-card-hover'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{
                            backgroundColor: active
                              ? 'currentColor'
                              : CALENDAR_TYPE_COLORS[t],
                          }}
                        />
                        {t}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Date start & Date end + All-day toggle */}
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="cal-event-date"
                      className="block text-xs font-bold text-fg"
                    >
                      Date start
                    </label>
                    <input
                      id="cal-event-date"
                      type="date"
                      value={date}
                      onChange={(e) => {
                        const nextStart = e.target.value;
                        setDate(nextStart);
                        if (!endDate || endDate === date || endDate < nextStart) {
                          setEndDate(nextStart);
                        }
                      }}
                      className="w-full rounded-2xl bg-bg border border-border px-3.5 py-2.5 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent/60"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="cal-event-end-date"
                        className="block text-xs font-bold text-fg"
                      >
                        Date end
                      </label>
                      {endDate > date && (() => {
                        const spanDays = expandEventDateRange(date, endDate).length;
                        return spanDays > 1 ? (
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-accent/15 border border-accent/35 text-accent leading-none whitespace-nowrap">
                            {spanDays}-day event
                          </span>
                        ) : null;
                      })()}
                    </div>
                    <input
                      id="cal-event-end-date"
                      type="date"
                      min={date}
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full rounded-2xl bg-bg border border-border px-3.5 py-2.5 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent/60"
                      required
                    />
                  </div>
                </div>

                <label className="flex items-center justify-between gap-2 rounded-2xl bg-bg border border-border px-3.5 py-2.5 cursor-pointer">
                  <span className="text-xs font-bold text-fg">All-day event</span>
                  <input
                    type="checkbox"
                    checked={allDay}
                    onChange={(e) => setAllDay(e.target.checked)}
                    className="accent-[var(--color-accent)] w-4 h-4 rounded"
                  />
                </label>
              </div>

              {/* Start & End Times */}
              {!allDay && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="cal-event-start"
                      className="block text-xs font-bold text-fg"
                    >
                      Start Time
                    </label>
                    <input
                      id="cal-event-start"
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full rounded-2xl bg-bg border border-border px-3.5 py-2.5 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent/60"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="cal-event-end"
                      className="block text-xs font-bold text-fg"
                    >
                      End Time
                    </label>
                    <input
                      id="cal-event-end"
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full rounded-2xl bg-bg border border-border px-3.5 py-2.5 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent/60"
                      required
                    />
                  </div>
                </div>
              )}

              {/* Location */}
              <div className="space-y-1.5">
                <label
                  htmlFor="cal-event-location"
                  className="block text-xs font-bold text-fg"
                >
                  Location <span className="text-muted font-medium">(optional)</span>
                </label>
                <input
                  id="cal-event-location"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Dewan Gemilang / MS Teams"
                  className="w-full rounded-2xl bg-bg border border-border px-3.5 py-2.5 text-sm text-fg placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/60"
                />
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <label
                  htmlFor="cal-event-notes"
                  className="block text-xs font-bold text-fg"
                >
                  Notes <span className="text-muted font-medium">(optional)</span>
                </label>
                <textarea
                  id="cal-event-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Reminder notes, dress code, or links..."
                  className="w-full rounded-2xl bg-bg border border-border px-3.5 py-2.5 text-sm text-fg placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/60 resize-none"
                />
              </div>

              </div>

              {/* Pinned Actions Footer */}
              <div className="shrink-0 px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] sm:pb-4 border-t border-border bg-card flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-4 py-2 rounded-2xl bg-bg hover:bg-card-hover border border-border text-xs sm:text-sm font-bold text-fg transition-colors whitespace-nowrap cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-2xl bg-accent hover:opacity-90 text-accent-fg text-xs sm:text-sm font-black shadow-sm transition-opacity whitespace-nowrap cursor-pointer"
                >
                  {editingEvent ? 'Save Changes' : 'Add Event'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

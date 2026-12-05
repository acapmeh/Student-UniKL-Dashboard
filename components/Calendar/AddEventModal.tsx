'use client';

import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CALENDAR_TYPE_COLORS, validateCalendarEvent } from '@/lib/calendarHelper';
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
  const [allDay, setAllDay] = useState(true);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setErrors([]);
    if (editingEvent) {
      setTitle(editingEvent.title);
      setType(editingEvent.type);
      setDate(editingEvent.date);
      setAllDay(editingEvent.allDay);
      setStartTime(editingEvent.startTime || '09:00');
      setEndTime(editingEvent.endTime || '10:00');
      setLocation(editingEvent.location || '');
      setNotes(editingEvent.notes || '');
    } else {
      setTitle('');
      setType('Event');
      setDate(initialDate);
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
    const draft: Partial<CalendarEvent> = {
      title: title.trim(),
      type,
      date,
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
      allDay,
      startTime: allDay ? undefined : startTime,
      endTime: allDay ? undefined : endTime,
      location: draft.location,
      notes: draft.notes,
      updatedAt: nowIso,
    };

    onSave(saved, Boolean(editingEvent));
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="calendar-modal-title"
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: 'spring', stiffness: 360, damping: 28 }
            }
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-card border border-border p-5 sm:p-6 shadow-2xl space-y-4"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-border">
              <h2 id="calendar-modal-title" className="text-lg font-black text-fg">
                {editingEvent ? 'Edit Event' : 'Add Calendar Event'}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close event dialog"
                className="p-1.5 rounded-xl text-muted hover:text-fg hover:bg-card-hover transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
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

              {/* Date + All-day toggle */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div className="space-y-1.5">
                  <label
                    htmlFor="cal-event-date"
                    className="block text-xs font-bold text-fg"
                  >
                    Date
                  </label>
                  <input
                    id="cal-event-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full rounded-2xl bg-bg border border-border px-3.5 py-2.5 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent/60"
                    required
                  />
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

              {/* Actions */}
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-2xl bg-bg hover:bg-card-hover border border-border text-xs sm:text-sm font-bold text-fg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-2xl bg-accent hover:opacity-90 text-accent-fg text-xs sm:text-sm font-black shadow-sm transition-opacity cursor-pointer"
                >
                  {editingEvent ? 'Save Changes' : 'Add Event'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

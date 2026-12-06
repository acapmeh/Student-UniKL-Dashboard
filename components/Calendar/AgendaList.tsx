'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { CalendarPlus, Download, Edit2, ExternalLink, Lock, Plus, Trash2 } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { AgendaItem } from '@/lib/calendarHelper';
import type { IcsCalendarItem } from '@/lib/icsHelper';
import type { CalendarEvent } from '@/lib/types';
import { downloadSingleItemIcs, getGoogleCalendarItemUrl } from './calendarExportClient';

interface AgendaListProps {
  selectedDate: string;
  isToday: boolean;
  items: AgendaItem[];
  onAddEvent: () => void;
  onEditEvent: (event: CalendarEvent) => void;
  onDeleteEvent: (event: CalendarEvent) => void;
}

function formatReadableDate(dateStr: string): string {
  const parts = dateStr.split('-').map((n) => parseInt(n, 10));
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const local = new Date(parts[0], parts[1] - 1, parts[2]);
  return local.toLocaleDateString('en-MY', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getSourceBadgeLabel(item: AgendaItem): string {
  if (item.source === 'task') return 'Task';
  if (item.source === 'exam') return 'Exam';
  return item.event?.type || 'Event';
}

function toIcsCalendarItem(item: AgendaItem): IcsCalendarItem | null {
  if (item.source === 'event' && item.event) {
    return { kind: 'event', event: item.event };
  }
  if (item.source === 'task' && item.task) {
    return { kind: 'task', task: item.task };
  }
  if (item.source === 'exam' && item.exam) {
    return { kind: 'exam', exam: item.exam };
  }
  return null;
}

export function AgendaList({
  selectedDate,
  isToday,
  items,
  onAddEvent,
  onEditEvent,
  onDeleteEvent,
}: AgendaListProps) {
  const prefersReducedMotion = useReducedMotion();
  const [expandedSyncId, setExpandedSyncId] = useState<string | null>(null);

  return (
    <section className="rounded-3xl bg-card border border-border p-4 sm:p-6 shadow-card min-w-0 flex flex-col">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 pb-4 border-b border-border">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base sm:text-lg font-black text-fg break-words">
              {formatReadableDate(selectedDate)}
            </h2>
            {isToday && (
              <span className="px-2 py-0.5 rounded-full bg-accent/15 border border-accent/35 text-accent text-[11px] font-black">
                Today
              </span>
            )}
          </div>
          <p className="text-xs text-muted mt-0.5">
            {items.length === 0
              ? 'Nothing scheduled for this day'
              : `${items.length} scheduled item${items.length === 1 ? '' : 's'}`}
          </p>
        </div>

        <button
          type="button"
          onClick={onAddEvent}
          aria-label="Add calendar event"
          className="w-10 h-10 sm:w-auto sm:px-3.5 sm:py-2 rounded-2xl bg-accent hover:opacity-90 text-accent-fg font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-sm transition-opacity cursor-pointer shrink-0"
        >
          <Plus size={18} />
          <span className="hidden sm:inline">Add Event</span>
        </button>
      </div>

      {/* Agenda Items */}
      <div className="pt-4 space-y-3">
        {items.length === 0 ? (
          <div className="rounded-2xl bg-bg border border-dashed border-border p-6 sm:p-8 text-center space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-accent/15 text-accent flex items-center justify-center mx-auto">
              <CalendarPlus size={20} />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-fg">Clear schedule</p>
              <p className="text-xs text-muted">
                No personal events, pending tasks, or exams on this date.
              </p>
            </div>
            <button
              type="button"
              onClick={onAddEvent}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-card hover:bg-card-hover border border-border text-xs font-bold text-fg transition-colors cursor-pointer"
            >
              <Plus size={14} />
              Add event for this day
            </button>
          </div>
        ) : (
          <AnimatePresence mode="popLayout" initial={false}>
            {items.map((item, idx) => (
              <motion.article
                key={item.id}
                layout={!prefersReducedMotion}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                transition={{
                  duration: prefersReducedMotion ? 0 : 0.18,
                  delay: prefersReducedMotion ? 0 : Math.min(idx * 0.04, 0.2),
                }}
                className="rounded-2xl bg-bg border border-border p-3.5 sm:p-4 flex items-stretch gap-3 min-w-0 hover:border-accent/35 transition-colors"
              >
                {/* Colored Left Vertical Bar */}
                <span
                  aria-hidden="true"
                  className="w-1.5 rounded-full shrink-0 self-stretch"
                  style={{ backgroundColor: item.color }}
                />

                {/* Content */}
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border border-border bg-card text-fg"
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full mr-1.5 shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      {getSourceBadgeLabel(item)}
                    </span>

                    {item.readOnly && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-card border border-border text-muted">
                        <Lock size={10} />
                        Read-only
                      </span>
                    )}
                  </div>

                  <h3 className="text-sm sm:text-base font-bold text-fg leading-snug break-words">
                    {item.title}
                  </h3>

                  <p className="text-xs text-muted leading-snug break-words">
                    {item.subtitle}
                  </p>

                  {item.event?.notes && (
                    <p className="text-xs text-muted/90 pt-1 leading-relaxed break-words">
                      {item.event.notes}
                    </p>
                  )}

                  {item.readOnly && item.href && (
                    <div className="pt-1">
                      <Link
                        href={item.href}
                        className="inline-flex items-center gap-1 text-xs font-bold text-accent hover:underline"
                      >
                        {item.source === 'task' ? 'Open Tasks' : 'Open Dashboard'}
                        <ExternalLink size={12} />
                      </Link>
                    </div>
                  )}

                  {expandedSyncId === item.id && (() => {
                    const icsItem = toIcsCalendarItem(item);
                    if (!icsItem) return null;
                    return (
                      <div className="pt-2 flex flex-wrap items-center gap-2">
                        <a
                          href={getGoogleCalendarItemUrl(icsItem)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-accent text-accent-fg text-[11px] font-extrabold hover:opacity-95 transition-opacity"
                        >
                          <ExternalLink size={12} />
                          <span>Google Calendar</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => downloadSingleItemIcs(icsItem)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-card hover:bg-card-hover border border-border text-fg text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          <Download size={12} className="text-accent" />
                          <span>Apple / .ics</span>
                        </button>
                      </div>
                    );
                  })()}
                </div>

                {/* Quick-add & Own Event Actions */}
                <div className="flex items-start gap-1 shrink-0">
                  {toIcsCalendarItem(item) && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSyncId((prev) => (prev === item.id ? null : item.id))
                      }
                      aria-expanded={expandedSyncId === item.id}
                      aria-label={`Add ${item.title} to phone calendar`}
                      title="Add to Phone Calendar"
                      className={`p-2 rounded-xl transition-colors cursor-pointer ${
                        expandedSyncId === item.id
                          ? 'bg-accent/15 text-accent'
                          : 'text-muted hover:text-accent hover:bg-card-hover'
                      }`}
                    >
                      <CalendarPlus size={15} />
                    </button>
                  )}

                  {!item.readOnly && item.event && (
                    <>
                      <button
                        type="button"
                        onClick={() => onEditEvent(item.event!)}
                        aria-label={`Edit ${item.title}`}
                        className="p-2 rounded-xl text-muted hover:text-fg hover:bg-card-hover transition-colors cursor-pointer"
                      >
                        <Edit2 size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEvent(item.event!)}
                        aria-label={`Delete ${item.title}`}
                        className="p-2 rounded-xl text-muted hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      >
                        <Trash2 size={15} />
                      </button>
                    </>
                  )}
                </div>
              </motion.article>
            ))}
          </AnimatePresence>
        )}
      </div>
    </section>
  );
}

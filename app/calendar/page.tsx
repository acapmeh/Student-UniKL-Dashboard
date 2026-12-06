'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarRange, CheckCircle2, Download, ExternalLink, Smartphone, X } from 'lucide-react';
import {
  CALENDAR_TYPE_COLORS,
  formatLocalDateISO,
  getAgendaForDate,
  getMarkedDates,
} from '@/lib/calendarHelper';
import {
  DEFAULT_CALENDAR_EVENTS,
  DEFAULT_EXAMS,
  DEFAULT_TASKS,
  storage,
  STORAGE_KEYS,
} from '@/lib/storage';
import type { CalendarEvent, ExamPaper, TaskItem } from '@/lib/types';
import {
  loadAndMergeCalendarEvents,
  syncRecordDelete,
  syncRecordUpsert,
} from '@/lib/cloudSync';
import { useAuth } from '@/components/Auth/AuthProvider';
import { CalendarGrid } from '@/components/Calendar/CalendarGrid';
import { AgendaList } from '@/components/Calendar/AgendaList';
import { AddEventModal } from '@/components/Calendar/AddEventModal';
import { PhoneCalendarSyncModal } from '@/components/Calendar/PhoneCalendarSyncModal';
import {
  downloadSingleItemIcs,
  getGoogleCalendarItemUrl,
} from '@/components/Calendar/calendarExportClient';

const LEGEND_ITEMS = [
  { label: 'Event', color: CALENDAR_TYPE_COLORS.Event },
  { label: 'Programme', color: CALENDAR_TYPE_COLORS.Programme },
  { label: 'Test', color: CALENDAR_TYPE_COLORS.Test },
  { label: 'Assignment', color: CALENDAR_TYPE_COLORS.Assignment },
  { label: 'Other', color: CALENDAR_TYPE_COLORS.Other },
  { label: 'Task', color: CALENDAR_TYPE_COLORS.Task },
  { label: 'Exam', color: CALENDAR_TYPE_COLORS.Exam },
] as const;

export default function CalendarPage() {
  const { user } = useAuth();
  const [today] = useState(() => new Date());
  const todayStr = formatLocalDateISO(today);

  const [viewYear, setViewYear] = useState(() => today.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => today.getMonth());
  const [direction, setDirection] = useState(1);
  const [selectedDate, setSelectedDate] = useState(todayStr);

  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [exams, setExams] = useState<ExamPaper[]>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [lastSavedEvent, setLastSavedEvent] = useState<CalendarEvent | null>(null);

  const loadLocalData = useCallback(() => {
    setEvents(
      storage.get<CalendarEvent[]>(
        STORAGE_KEYS.CALENDAR_EVENTS,
        DEFAULT_CALENDAR_EVENTS
      )
    );
    setTasks(storage.get<TaskItem[]>(STORAGE_KEYS.TASKS, DEFAULT_TASKS));
    setExams(storage.get<ExamPaper[]>(STORAGE_KEYS.EXAMS, DEFAULT_EXAMS));
  }, []);

  useEffect(() => {
    loadLocalData();
    void loadAndMergeCalendarEvents(user?.id).then((merged) => {
      setEvents(merged);
    });

    const handleStorage = () => loadLocalData();
    window.addEventListener('dashboard_storage_update', handleStorage);
    return () =>
      window.removeEventListener('dashboard_storage_update', handleStorage);
  }, [loadLocalData, user?.id]);

  const markedDates = useMemo(
    () => getMarkedDates(events, tasks, exams),
    [events, tasks, exams]
  );

  const dateDotColors = useMemo(() => {
    const map = new Map<string, string>();
    for (const exam of exams) {
      if (exam.examDate && !map.has(exam.examDate)) {
        map.set(exam.examDate, CALENDAR_TYPE_COLORS.Exam);
      }
    }
    for (const ev of events) {
      if (ev.date && !map.has(ev.date)) {
        map.set(
          ev.date,
          CALENDAR_TYPE_COLORS[ev.type] || CALENDAR_TYPE_COLORS.Other
        );
      }
    }
    for (const task of tasks) {
      if (task.status !== 'Submitted' && task.dueDate && !map.has(task.dueDate)) {
        map.set(task.dueDate, CALENDAR_TYPE_COLORS.Task);
      }
    }
    return map;
  }, [events, tasks, exams]);

  const agendaItems = useMemo(
    () => getAgendaForDate(selectedDate, events, tasks, exams),
    [selectedDate, events, tasks, exams]
  );

  const handlePrevMonth = () => {
    setDirection(-1);
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    setDirection(1);
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    const targetYear = today.getFullYear();
    const targetMonth = today.getMonth();
    const cmp = targetYear * 12 + targetMonth - (viewYear * 12 + viewMonth);
    setDirection(cmp >= 0 ? 1 : -1);
    setViewYear(targetYear);
    setViewMonth(targetMonth);
    setSelectedDate(todayStr);
  };

  const handleSelectDate = (dateStr: string) => {
    setSelectedDate(dateStr);
    const parts = dateStr.split('-').map((n) => parseInt(n, 10));
    if (parts.length === 3 && !parts.some(Number.isNaN)) {
      const targetYear = parts[0];
      const targetMonth = parts[1] - 1;
      if (targetYear !== viewYear || targetMonth !== viewMonth) {
        const cmp = targetYear * 12 + targetMonth - (viewYear * 12 + viewMonth);
        setDirection(cmp >= 0 ? 1 : -1);
        setViewYear(targetYear);
        setViewMonth(targetMonth);
      }
    }
  };

  const handleOpenAdd = () => {
    setEditingEvent(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (event: CalendarEvent) => {
    setEditingEvent(event);
    setModalOpen(true);
  };

  const handleSaveEvent = (saved: CalendarEvent, isEdit: boolean) => {
    const next = isEdit
      ? events.map((ev) => (ev.id === saved.id ? saved : ev))
      : [saved, ...events];

    setEvents(next);
    storage.set(STORAGE_KEYS.CALENDAR_EVENTS, next);
    void syncRecordUpsert('calendar_events', saved, user?.id);

    handleSelectDate(saved.date);
    setModalOpen(false);
    setEditingEvent(null);
    setLastSavedEvent(saved);
  };

  const handleDeleteEvent = (event: CalendarEvent) => {
    if (!confirm(`Delete "${event.title}" from your calendar?`)) return;
    const next = events.filter((ev) => ev.id !== event.id);
    setEvents(next);
    storage.set(STORAGE_KEYS.CALENDAR_EVENTS, next);
    void syncRecordDelete('calendar_events', event.id, user?.id);
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-12 min-w-0">
      {/* Page Header */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-accent/20 text-accent flex items-center justify-center shrink-0">
            <CalendarRange size={22} />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-black text-fg tracking-tight">
              Calendar
            </h1>
            <p className="text-xs sm:text-sm text-muted">
              Campus events, pending task deadlines, and exam dates in one agenda
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setSyncModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-card hover:bg-card-hover border border-border hover:border-accent/40 text-xs sm:text-sm font-bold text-fg shadow-xs transition-colors cursor-pointer shrink-0"
        >
          <Smartphone size={16} className="text-accent" />
          <span>Sync Phone Calendar</span>
        </button>
      </header>

      {/* Instant Phone Quick-Add Toast after Save */}
      {lastSavedEvent && (
        <div
          role="status"
          className="rounded-2xl bg-card border border-accent/35 p-3.5 sm:px-4 flex flex-wrap items-center justify-between gap-3 shadow-xs"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 size={18} className="text-emerald-500 shrink-0" />
            <p className="text-xs sm:text-sm font-semibold text-fg min-w-0 break-words">
              Saved <strong className="font-black">{lastSavedEvent.title}</strong>
              {user ? ' & synced to your calendar feed.' : '.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={getGoogleCalendarItemUrl({ kind: 'event', event: lastSavedEvent })}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent text-accent-fg text-xs font-extrabold hover:opacity-95 transition-opacity"
            >
              <ExternalLink size={12} />
              <span>Add to Google Now</span>
            </a>
            <button
              type="button"
              onClick={() => downloadSingleItemIcs({ kind: 'event', event: lastSavedEvent })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-bg hover:bg-card-hover border border-border text-fg text-xs font-bold transition-colors cursor-pointer"
            >
              <Download size={12} className="text-accent" />
              <span>Apple / .ics</span>
            </button>
            <button
              type="button"
              onClick={() => setLastSavedEvent(null)}
              aria-label="Dismiss saved confirmation"
              className="p-1 rounded-lg text-muted hover:text-fg hover:bg-card-hover transition-colors cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-4 min-w-0">
          <CalendarGrid
            year={viewYear}
            monthIndex={viewMonth}
            today={today}
            selectedDate={selectedDate}
            markedDates={markedDates}
            dateDotColors={dateDotColors}
            direction={direction}
            onPrevMonth={handlePrevMonth}
            onNextMonth={handleNextMonth}
            onJumpToday={handleJumpToday}
            onSelectDate={handleSelectDate}
          />

          {/* Compact Color Legend */}
          <div className="rounded-2xl bg-card border border-border px-4 py-3 flex flex-wrap items-center gap-x-3.5 gap-y-2 text-[11px] font-semibold text-muted">
            {LEGEND_ITEMS.map((item) => (
              <span key={item.label} className="inline-flex items-center gap-1.5">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span>{item.label}</span>
              </span>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 min-w-0">
          <AgendaList
            selectedDate={selectedDate}
            isToday={selectedDate === todayStr}
            items={agendaItems}
            onAddEvent={handleOpenAdd}
            onEditEvent={handleOpenEdit}
            onDeleteEvent={handleDeleteEvent}
          />
        </div>
      </div>

      <AddEventModal
        open={modalOpen}
        initialDate={selectedDate}
        editingEvent={editingEvent}
        onClose={() => {
          setModalOpen(false);
          setEditingEvent(null);
        }}
        onSave={handleSaveEvent}
      />

      <PhoneCalendarSyncModal
        open={syncModalOpen}
        onClose={() => setSyncModalOpen(false)}
        isAuthenticated={Boolean(user)}
        events={events}
        tasks={tasks}
        exams={exams}
      />
    </div>
  );
}

'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  CalendarRange,
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  Flag,
  GraduationCap,
  Smartphone,
  X,
} from 'lucide-react';
import {
  AcademicCalendarPhase,
  AcademicSessionId,
  buildSessionMilestoneEvents,
  formatAcademicDateRange,
  getAcademicPhaseDatesInMonth,
  getAcademicPhasesForDate,
  getAllAcademicPhases,
  groupAcademicPhasesToSessions,
  mergeMilestoneEventsIdempotently,
} from '@/lib/academicCalendar';
import {
  CALENDAR_TYPE_COLORS,
  formatLocalDateISO,
  getAgendaForDate,
  getMarkedDates,
} from '@/lib/calendarHelper';
import {
  MALAYSIA_HOLIDAY_COLOR,
  MalaysiaHoliday,
  MalaysiaHolidayRegion,
  buildHolidayCalendarEvent,
  getHolidayScopeLabel,
  getMalaysiaHolidayDatesInMonth,
  getMalaysiaHolidaysForDate,
  normalizeHolidayRegion,
} from '@/lib/malaysiaHolidays';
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
  loadGlobalAcademicCalendarPhases,
  syncRecordDelete,
  syncRecordUpsert,
} from '@/lib/cloudSync';
import { useAuth } from '@/components/Auth/AuthProvider';
import { CalendarGrid } from '@/components/Calendar/CalendarGrid';
import { AgendaList } from '@/components/Calendar/AgendaList';
import { AddEventModal } from '@/components/Calendar/AddEventModal';
import { PhoneCalendarSyncModal } from '@/components/Calendar/PhoneCalendarSyncModal';
import { AcademicCalendarPanel } from '@/components/Calendar/AcademicCalendarPanel';
import { MalaysiaHolidaysPanel } from '@/components/Calendar/MalaysiaHolidaysPanel';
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
  { label: 'Public Holiday', color: MALAYSIA_HOLIDAY_COLOR },
] as const;

const ACADEMIC_OVERLAY_STORAGE_KEY = 'unikl_show_academic_calendar_2027';

export default function CalendarPage() {
  const { user } = useAuth();
  const [today] = useState(() => new Date());
  const todayStr = formatLocalDateISO(today);

  const [viewYear, setViewYear] = useState(() => today.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => today.getMonth());
  const [direction, setDirection] = useState(1);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [showAcademicOverlay, setShowAcademicOverlay] = useState(true);
  const [showMyHolidays, setShowMyHolidays] = useState(true);
  const [holidayRegion, setHolidayRegion] = useState<MalaysiaHolidayRegion>('kuala-lumpur');

  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [exams, setExams] = useState<ExamPaper[]>([]);
  const [academicPhases, setAcademicPhases] = useState<AcademicCalendarPhase[]>(() =>
    getAllAcademicPhases()
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [lastSavedEvent, setLastSavedEvent] = useState<CalendarEvent | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(ACADEMIC_OVERLAY_STORAGE_KEY);
      if (saved === 'false') setShowAcademicOverlay(false);
    } catch {
      // Ignore storage failures
    }
    setShowMyHolidays(storage.get<boolean>(STORAGE_KEYS.SHOW_MY_HOLIDAYS, true) !== false);
    setHolidayRegion(
      normalizeHolidayRegion(storage.get<string>(STORAGE_KEYS.HOLIDAY_REGION, 'kuala-lumpur'))
    );
  }, []);

  const toggleMyHolidays = () => {
    setShowMyHolidays((prev) => {
      const next = !prev;
      storage.set(STORAGE_KEYS.SHOW_MY_HOLIDAYS, next);
      return next;
    });
  };

  const handleChangeHolidayRegion = (region: MalaysiaHolidayRegion) => {
    setHolidayRegion(region);
    storage.set(STORAGE_KEYS.HOLIDAY_REGION, region);
  };

  const toggleAcademicOverlay = () => {
    setShowAcademicOverlay((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(ACADEMIC_OVERLAY_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage failures
      }
      return next;
    });
  };

  const loadLocalData = useCallback(() => {
    setEvents(
      storage.get<CalendarEvent[]>(
        STORAGE_KEYS.CALENDAR_EVENTS,
        DEFAULT_CALENDAR_EVENTS
      )
    );
    setTasks(storage.get<TaskItem[]>(STORAGE_KEYS.TASKS, DEFAULT_TASKS));
    setExams(storage.get<ExamPaper[]>(STORAGE_KEYS.EXAMS, DEFAULT_EXAMS));
    const cachedAcademic = storage.get<AcademicCalendarPhase[]>(
      STORAGE_KEYS.ACADEMIC_CALENDAR,
      []
    );
    if (cachedAcademic.length > 0) {
      setAcademicPhases(cachedAcademic);
    }
  }, []);

  useEffect(() => {
    loadLocalData();
    void loadAndMergeCalendarEvents(user?.id).then((merged) => {
      setEvents(merged);
    });
    void loadGlobalAcademicCalendarPhases().then((phases) => {
      setAcademicPhases(phases);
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

  const academicSessions = useMemo(
    () => groupAcademicPhasesToSessions(academicPhases),
    [academicPhases]
  );

  const academicPhaseDates = useMemo(
    () =>
      showAcademicOverlay
        ? getAcademicPhaseDatesInMonth(viewYear, viewMonth, academicPhases)
        : undefined,
    [showAcademicOverlay, viewYear, viewMonth, academicPhases]
  );

  const selectedAcademicPhases = useMemo(
    () => (showAcademicOverlay ? getAcademicPhasesForDate(selectedDate, academicPhases) : []),
    [showAcademicOverlay, selectedDate, academicPhases]
  );

  const holidayDates = useMemo(
    () =>
      showMyHolidays
        ? getMalaysiaHolidayDatesInMonth(viewYear, viewMonth, holidayRegion)
        : undefined,
    [showMyHolidays, viewYear, viewMonth, holidayRegion]
  );

  const selectedHolidays = useMemo(
    () => (showMyHolidays ? getMalaysiaHolidaysForDate(selectedDate, holidayRegion) : []),
    [showMyHolidays, selectedDate, holidayRegion]
  );

  const addedHolidayIds = useMemo(
    () => new Set(events.filter((e) => e.id.startsWith('my-hol-')).map((e) => e.id)),
    [events]
  );

  const handleAddHolidayToCalendar = (holiday: MalaysiaHoliday) => {
    const newEvent = buildHolidayCalendarEvent(holiday, new Date().toISOString());
    const exists = events.some((e) => e.id === newEvent.id);
    if (exists) return;
    const next = [newEvent, ...events];
    setEvents(next);
    storage.set(STORAGE_KEYS.CALENDAR_EVENTS, next);
    void syncRecordUpsert('calendar_events', newEvent, user?.id);
    setImportNotice(
      `Added "${holiday.name}" to your calendar${user ? ' & phone sync feed' : ''}.`
    );
    setTimeout(() => setImportNotice(null), 3500);
  };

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

  const handleImportSessionMilestones = (sessionId: AcademicSessionId) => {
    const incoming = buildSessionMilestoneEvents(
      sessionId,
      new Date().toISOString(),
      academicSessions
    );
    const { merged, addedCount, updatedCount } = mergeMilestoneEventsIdempotently(
      events,
      incoming
    );
    setEvents(merged);
    storage.set(STORAGE_KEYS.CALENDAR_EVENTS, merged);
    for (const ev of incoming) {
      void syncRecordUpsert('calendar_events', ev, user?.id);
    }
    if (incoming.length > 0) {
      handleSelectDate(incoming[0].date);
    }
    setImportNotice(
      addedCount > 0
        ? `Added ${addedCount} official milestone${addedCount === 1 ? '' : 's'} to your calendar${user ? ' & phone sync feed' : ''}.`
        : `Updated ${updatedCount} existing milestones (no duplicates created).`
    );
    setTimeout(() => setImportNotice(null), 4000);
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

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleMyHolidays}
            aria-pressed={showMyHolidays}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl border text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
              showMyHolidays
                ? 'bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-400'
                : 'bg-card border-border text-muted hover:text-fg'
            }`}
          >
            <Flag size={16} />
            <span>MY Holidays</span>
          </button>

          <button
            type="button"
            onClick={toggleAcademicOverlay}
            aria-pressed={showAcademicOverlay}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl border text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
              showAcademicOverlay
                ? 'bg-accent/15 border-accent/45 text-accent'
                : 'bg-card border-border text-muted hover:text-fg'
            }`}
          >
            <GraduationCap size={16} />
            <span>Academic 2027/28</span>
          </button>

          <button
            type="button"
            onClick={() => setSyncModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-card hover:bg-card-hover border border-border hover:border-accent/40 text-xs sm:text-sm font-bold text-fg shadow-xs transition-colors cursor-pointer shrink-0"
          >
            <Smartphone size={16} className="text-accent" />
            <span>Sync Phone Calendar</span>
          </button>
        </div>
      </header>

      {importNotice && (
        <div
          role="status"
          className="rounded-2xl bg-emerald-500/15 border border-emerald-500/35 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm font-semibold text-emerald-600 dark:text-emerald-300"
        >
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 size={16} className="shrink-0" />
            <span>{importNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setImportNotice(null)}
            aria-label="Dismiss milestone import notice"
            className="p-1 rounded-lg hover:bg-emerald-500/15 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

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
            academicPhaseDates={academicPhaseDates}
            holidayDates={holidayDates}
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

        <div className="lg:col-span-7 min-w-0 space-y-3">
          {selectedHolidays.length > 0 && (
            <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                <Flag size={12} />
                <span>Malaysian Public Holiday</span>
              </p>
              <div className="space-y-2">
                {selectedHolidays.map((holiday) => {
                  const isAdded = addedHolidayIds.has(`my-hol-${holiday.id}`);
                  return (
                    <div
                      key={holiday.id}
                      className="flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-black text-fg break-words">
                          {holiday.name}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                          <span>{holiday.bmName}</span>
                          <span>•</span>
                          <span>{getHolidayScopeLabel(holiday)}</span>
                          {holiday.isReplacement && (
                            <span className="px-1.5 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                              Replacement
                            </span>
                          )}
                          {holiday.isTentative && (
                            <span className="px-1.5 py-0.5 rounded-md bg-card border border-border text-muted text-[10px] font-semibold">
                              Subject to change
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleAddHolidayToCalendar(holiday)}
                        disabled={isAdded}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors shrink-0 whitespace-nowrap ${
                          isAdded
                            ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-600 dark:text-emerald-300 cursor-default'
                            : 'bg-card border-rose-500/35 text-fg hover:border-rose-500/60 cursor-pointer'
                        }`}
                      >
                        {isAdded ? <Check size={13} /> : <CalendarPlus size={13} />}
                        <span>{isAdded ? 'Added' : 'Add to My Calendar'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {selectedAcademicPhases.length > 0 && (
            <div className="rounded-2xl bg-card border border-border px-4 py-3 space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                UniKL Academic Calendar 2027/2028
              </p>
              <div className="flex flex-wrap gap-2">
                {selectedAcademicPhases.map((phase) => (
                  <span
                    key={phase.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border border-border bg-bg text-fg"
                  >
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: phase.color }}
                    />
                    <span>
                      {phase.sessionShortLabel}: {phase.activity}
                    </span>
                    <span className="text-[11px] font-medium text-muted hidden sm:inline">
                      ({formatAcademicDateRange(phase.startDate, phase.endDate)})
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}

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

      <AcademicCalendarPanel
        sessions={academicSessions}
        existingEvents={events}
        onJumpToDate={handleSelectDate}
        onImportSessionMilestones={handleImportSessionMilestones}
      />

      <MalaysiaHolidaysPanel
        region={holidayRegion}
        todayStr={todayStr}
        addedHolidayIds={addedHolidayIds}
        onChangeRegion={handleChangeHolidayRegion}
        onJumpToDate={handleSelectDate}
        onAddHolidayToCalendar={handleAddHolidayToCalendar}
      />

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

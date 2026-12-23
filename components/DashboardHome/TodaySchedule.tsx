'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Clock, MapPin, User, ChevronRight, PlusCircle, CheckCircle2, Globe, Video, ExternalLink, Flag } from 'lucide-react';
import { DEFAULT_TIMETABLE, storage, STORAGE_KEYS } from '@/lib/storage';
import { AcademicCalendarPhase, getAllAcademicPhases, getCurrentStudyWeekInfo, StudyWeekInfo } from '@/lib/academicCalendar';
import { loadGlobalAcademicCalendarPhases } from '@/lib/cloudSync';
import { formatLocalDateISO } from '@/lib/calendarHelper';
import {
  MalaysiaHolidayRegion,
  getHolidayScopeLabel,
  getMalaysiaHolidaysForDate,
  normalizeHolidayRegion,
} from '@/lib/malaysiaHolidays';
import { ClassEntry } from '@/lib/types';
import { formatTimeRange12h, getClassTimingStatus } from '@/lib/timeUtils';
import { getWeekdayDateInfo } from '@/lib/dashboardHelper';
import { MS_TEAMS_APP_URL } from '@/lib/teamsLauncher';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function getStudyWeekBadgeStyles(kind: StudyWeekInfo['kind']): { pill: string; dot: string } {
  switch (kind) {
    case 'revision':
      return {
        pill: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30',
        dot: 'bg-violet-500',
      };
    case 'exam':
      return {
        pill: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
        dot: 'bg-rose-500',
      };
    case 'mid-break':
      return {
        pill: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35',
        dot: 'bg-amber-500',
      };
    case 'sem-break':
      return {
        pill: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30',
        dot: 'bg-teal-500',
      };
    case 'orientation':
      return {
        pill: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
        dot: 'bg-emerald-500',
      };
    case 'registration':
      return {
        pill: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30',
        dot: 'bg-cyan-500',
      };
    case 'lectures':
    default:
      return {
        pill: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30',
        dot: 'bg-blue-500',
      };
  }
}

export function TodaySchedule() {
  const [classes, setClasses] = useState<ClassEntry[]>(DEFAULT_TIMETABLE);
  const [academicPhases, setAcademicPhases] = useState<AcademicCalendarPhase[]>(() =>
    getAllAcademicPhases()
  );
  const [selectedDay, setSelectedDay] = useState<number>(0);
  const [isRealToday, setIsRealToday] = useState(true);
  const [now, setNow] = useState<Date | null>(null);
  const [holidayRegion, setHolidayRegion] = useState<MalaysiaHolidayRegion>('kuala-lumpur');
  const [showMyHolidays, setShowMyHolidays] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const readCachedPhases = () => {
      const cached = storage.get<AcademicCalendarPhase[]>(
        STORAGE_KEYS.ACADEMIC_CALENDAR,
        getAllAcademicPhases()
      );
      return cached.length > 0 ? cached : getAllAcademicPhases();
    };

    const readHolidayPrefs = () => {
      setShowMyHolidays(storage.get<boolean>(STORAGE_KEYS.SHOW_MY_HOLIDAYS, true) !== false);
      setHolidayRegion(
        normalizeHolidayRegion(storage.get<string>(STORAGE_KEYS.HOLIDAY_REGION, 'kuala-lumpur'))
      );
    };

    const data = storage.get<ClassEntry[]>(STORAGE_KEYS.TIMETABLE, DEFAULT_TIMETABLE);
    setClasses(data);
    setAcademicPhases(readCachedPhases());
    readHolidayPrefs();

    loadGlobalAcademicCalendarPhases()
      .then((livePhases) => {
        if (!cancelled && livePhases.length > 0) {
          setAcademicPhases(livePhases);
        }
      })
      .catch(() => {
        // Keep cached/default academic calendar phases on offline fallback
      });

    const syncClock = () => {
      const current = new Date();
      setNow(current);
      return current;
    };

    const current = syncClock();
    const jsDay = current.getDay();
    const calculatedDayIndex = jsDay === 0 ? 6 : jsDay - 1;
    if (calculatedDayIndex > 4) {
      setSelectedDay(0);
      setIsRealToday(false);
    } else {
      setSelectedDay(calculatedDayIndex);
      setIsRealToday(true);
    }

    const intervalId = window.setInterval(syncClock, 1000);
    const handleUpdate = () => {
      setClasses(storage.get<ClassEntry[]>(STORAGE_KEYS.TIMETABLE, DEFAULT_TIMETABLE));
      setAcademicPhases(readCachedPhases());
      readHolidayPrefs();
    };
    window.addEventListener('dashboard_storage_update', handleUpdate);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener('dashboard_storage_update', handleUpdate);
    };
  }, []);

  const dayClasses = classes
    .filter((c) => c.day === selectedDay)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const realTodayIndex = now ? (now.getDay() === 0 ? 6 : now.getDay() - 1) : -1;
  const showTodayHeading = isRealToday && (now === null || selectedDay === realTodayIndex);
  const selectedDateInfo = getWeekdayDateInfo(selectedDay, now);
  const studyWeek = now ? getCurrentStudyWeekInfo(now, academicPhases) : null;
  const studyWeekStyle = studyWeek ? getStudyWeekBadgeStyles(studyWeek.kind) : null;

  const getWeekdayIso = (weekdayIdx: number): string | null => {
    if (!now) return null;
    const jsDay = now.getDay();
    const mondayOffset = jsDay === 0 ? -6 : 1 - jsDay;
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + mondayOffset + weekdayIdx);
    return formatLocalDateISO(d);
  };

  const selectedDateIso = getWeekdayIso(selectedDay);
  const selectedDayHolidays =
    showMyHolidays && selectedDateIso
      ? getMalaysiaHolidaysForDate(selectedDateIso, holidayRegion)
      : [];

  return (
    <div className="rounded-3xl bg-card border border-border p-4 sm:p-6 lg:p-7 shadow-card min-w-0">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 pb-5 border-b border-border min-w-0">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-accent animate-pulse shadow-glow shrink-0" />
            <h2 className="text-lg sm:text-xl font-bold text-fg leading-tight break-words">
              {showTodayHeading ? "Today's Schedule" : `${DAYS[selectedDay]}'s Schedule`}
            </h2>
            {studyWeek && studyWeekStyle && (
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-extrabold px-2.5 py-1 rounded-full border shrink-0 whitespace-nowrap ${studyWeekStyle.pill}`}
                title={`${studyWeek.activity} • ${studyWeek.sessionTitle}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${studyWeekStyle.dot}`} />
                <span>{studyWeek.badgeLabel}</span>
                {studyWeek.sessionShortLabel && (
                  <span className="font-semibold opacity-80">• {studyWeek.sessionShortLabel}</span>
                )}
              </span>
            )}
            <span className="text-[11px] sm:text-xs px-2.5 py-1 rounded-full bg-bg border border-border text-muted font-bold shrink-0 whitespace-nowrap">
              {dayClasses.length} {dayClasses.length === 1 ? 'Slot' : 'Slots'}
            </span>
            {selectedDateInfo.shortDate && (
              <span className="text-xs font-semibold text-muted shrink-0 whitespace-nowrap">
                {selectedDateInfo.shortDate}
              </span>
            )}
          </div>
        </div>

        {/* Day switch pills with calendar dates & today dot */}
        <div className="grid grid-cols-5 lg:flex lg:items-center gap-1 sm:gap-1.5 bg-bg p-1 sm:p-1.5 rounded-2xl border border-border w-full lg:w-auto min-w-0 shrink-0">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((dayName, idx) => {
            const count = classes.filter((c) => c.day === idx).length;
            const isSelected = selectedDay === idx;
            const dateInfo = getWeekdayDateInfo(idx, now);
            const weekdayIso = getWeekdayIso(idx);
            const isHoliday =
              showMyHolidays &&
              weekdayIso !== null &&
              getMalaysiaHolidaysForDate(weekdayIso, holidayRegion).length > 0;
            return (
              <button
                key={dayName}
                onClick={() => setSelectedDay(idx)}
                className={`relative min-w-0 px-1 sm:px-2.5 lg:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-all whitespace-nowrap flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 ${
                  isSelected
                    ? 'bg-accent text-accent-fg shadow-glow font-extrabold'
                    : 'text-muted hover:text-fg hover:bg-card-hover'
                }`}
              >
                <span className="flex items-center gap-1 min-w-0">
                  <span>{dayName}</span>
                  {dateInfo.dayNumber !== null && (
                    <span className={isSelected ? 'opacity-90' : 'text-fg/80'}>
                      {dateInfo.dayNumber}
                    </span>
                  )}
                </span>
                {count > 0 && (
                  <span
                    className={`text-[10px] w-4 h-4 rounded-full flex items-center justify-center font-bold shrink-0 ${
                      isSelected ? 'bg-black/25 text-accent-fg' : 'bg-card text-muted'
                    }`}
                  >
                    {count}
                  </span>
                )}
                {!isSelected && isHoliday && (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-rose-500 absolute top-1 right-1"
                    title="Public Holiday"
                  />
                )}
                {dateInfo.isToday && !isSelected && !isHoliday && (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-accent absolute top-1 right-1"
                    title="Today"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {selectedDayHolidays.length > 0 && (
        <div className="mt-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <Flag size={14} className="text-rose-500 shrink-0" />
            <span className="text-xs font-black text-rose-600 dark:text-rose-400">
              Public Holiday:
            </span>
            <span className="text-xs sm:text-sm font-bold text-fg break-words">
              {selectedDayHolidays.map((h) => h.name).join(' / ')}
            </span>
            <span className="text-[11px] text-muted hidden sm:inline">
              ({selectedDayHolidays.map((h) => h.bmName).join(' / ')})
            </span>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-card border border-rose-500/30 text-rose-600 dark:text-rose-400 shrink-0 whitespace-nowrap">
            {getHolidayScopeLabel(selectedDayHolidays[0])}
          </span>
        </div>
      )}

      {/* Class List */}
      <div className="mt-6 space-y-3.5">
        {dayClasses.length === 0 ? (
          <div className="py-14 px-4 text-center rounded-2xl bg-bg/50 border border-dashed border-border">
            <div className="w-12 h-12 rounded-full bg-card border border-border flex items-center justify-center mx-auto text-accent mb-3">
              <CheckCircle2 size={26} />
            </div>
            <h3 className="font-bold text-fg text-base">No classes scheduled for {DAYS[selectedDay]}</h3>
            <p className="font-serif-title italic text-sm text-muted max-w-sm mx-auto mt-1">
              &ldquo;A midweek reset for a brighter finish.&rdquo;
            </p>
            <Link
              href="/timetable"
              className="inline-flex items-center gap-1.5 mt-5 px-4 py-2 rounded-xl text-xs font-bold bg-accent text-accent-fg hover:opacity-90 shadow-glow transition-all"
            >
              <PlusCircle size={15} /> Add to Schedule
            </Link>
          </div>
        ) : (
          dayClasses.map((item) => {
            const timing = getClassTimingStatus(item, now);
            const barColor = item.color || 'var(--color-accent)';

            return (
              <div
                key={item.id}
                className={`group relative flex flex-col md:flex-row md:items-center justify-between p-4 sm:p-5 rounded-2xl transition-all duration-200 gap-3.5 min-w-0 ${
                  timing.isLive
                    ? 'bg-bg border-2 border-accent/70 shadow-glow'
                    : timing.isStartingSoon
                    ? 'bg-bg/90 border border-amber-400/50 hover:border-amber-400/80'
                    : 'bg-bg/80 hover:bg-bg border border-border hover:border-accent/40'
                }`}
              >
                {/* Left Accent Bar (Blinks in subject color while class is live) */}
                <div
                  className={`absolute left-0 top-3.5 bottom-3.5 rounded-r-full transition-all ${
                    timing.isLive ? 'w-2 animate-live-blink' : 'w-1.5'
                  }`}
                  style={{
                    backgroundColor: barColor,
                    boxShadow: timing.isLive ? `0 0 14px 2px ${barColor}` : undefined,
                  }}
                />

                <div className="pl-3.5 flex-1 min-w-0 flex flex-col md:flex-row md:items-center gap-3 md:gap-4 lg:gap-5">
                  {/* Time Column + Pre-Class / Live Status Pill */}
                  <div className="md:w-40 lg:w-44 shrink-0 flex flex-wrap md:flex-col items-start gap-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-fg bg-card px-2.5 sm:px-3 py-1.5 rounded-xl border border-border tabular-nums whitespace-nowrap">
                      <Clock size={14} className="text-accent shrink-0" />
                      <span>
                        {formatTimeRange12h(item.startTime, item.endTime)}
                      </span>
                    </div>

                    {timing.isStartingSoon && (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold font-mono tabular-nums px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/35 whitespace-nowrap">
                        Starts in {timing.countdownLabel}
                      </span>
                    )}

                    {timing.isLive && (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40 whitespace-nowrap">
                        <span className="relative flex h-2 w-2 shrink-0">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 dark:bg-emerald-400 opacity-75" />
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600 dark:bg-emerald-400" />
                        </span>
                        <span>LIVE • {timing.remainingLabel}</span>
                      </span>
                    )}
                  </div>

                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    {item.code && (
                      <span className="font-mono font-black text-xs sm:text-sm px-2 py-0.5 rounded-md bg-card text-accent border border-accent/25 shrink-0">
                        {item.code}
                      </span>
                    )}
                    <h3 className="font-extrabold text-fg text-sm sm:text-base group-hover:text-accent transition-colors leading-snug break-words min-w-0">
                      {item.subject}
                    </h3>
                    {item.classType && (
                      <span className="text-[11px] sm:text-xs px-2 py-0.5 rounded-md bg-bg text-muted font-bold shrink-0">
                        {item.classType}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-2 text-xs sm:text-sm text-muted font-medium min-w-0">
                    <span className="flex items-start gap-1.5 min-w-0">
                      {item.isOnline ? (
                        <>
                          <Globe size={14} className="text-sky-500 dark:text-sky-400 shrink-0 mt-0.5" />
                          <span className="text-sky-700 dark:text-sky-300 font-bold break-words min-w-0">{item.room}</span>
                        </>
                      ) : (
                        <>
                          <MapPin size={14} className="text-accent shrink-0 mt-0.5" />
                          <span className="break-words min-w-0">Venue: {item.room}</span>
                        </>
                      )}
                    </span>

                    {item.lecturer && (
                      <span className="flex items-start gap-1.5 min-w-0">
                        <User size={14} className="shrink-0 mt-0.5" />
                        <span className="break-words min-w-0">Lecturer: <strong>{item.lecturer}</strong></span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center md:flex-col md:items-end justify-between md:justify-center gap-2 shrink-0 pl-3.5 md:pl-0">
                <span
                  className={`text-xs px-3 py-1 rounded-xl font-bold border whitespace-nowrap ${
                    item.isOnline
                      ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30'
                      : 'bg-card text-fg border-border'
                  }`}
                >
                  {item.isOnline ? 'Online' : 'F2F'}
                </span>

                {item.isOnline && (
                  <a
                    href={MS_TEAMS_APP_URL}
                    title="Launch Microsoft Teams App"
                    className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 transition-colors whitespace-nowrap"
                  >
                    <Video size={13} className="shrink-0" />
                    <span>Join Teams</span>
                    <ExternalLink size={11} className="shrink-0" />
                  </a>
                )}
              </div>
            </div>
            );
          })
        )}
      </div>

      {/* Footer Link */}
      <div className="mt-6 pt-5 border-t border-border flex items-center justify-between">
        <span className="text-xs sm:text-sm text-muted">Weekly full schedule format</span>
        <Link
          href="/timetable"
          className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-accent hover:underline"
        >
          Open Weekly Timetable <ChevronRight size={16} />
        </Link>
      </div>
    </div>
  );
}

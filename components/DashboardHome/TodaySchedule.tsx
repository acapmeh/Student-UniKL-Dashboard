'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Clock, MapPin, User, ChevronRight, PlusCircle, CheckCircle2, Globe, Video, ExternalLink } from 'lucide-react';
import { DEFAULT_TIMETABLE, storage, STORAGE_KEYS } from '@/lib/storage';
import { ClassEntry } from '@/lib/types';
import { formatTimeRange12h, getClassTimingStatus } from '@/lib/timeUtils';
import { getWeekdayDateInfo } from '@/lib/dashboardHelper';
import { MS_TEAMS_APP_URL } from '@/lib/teamsLauncher';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function TodaySchedule() {
  const [classes, setClasses] = useState<ClassEntry[]>(DEFAULT_TIMETABLE);
  const [selectedDay, setSelectedDay] = useState<number>(0);
  const [isRealToday, setIsRealToday] = useState(true);
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const data = storage.get<ClassEntry[]>(STORAGE_KEYS.TIMETABLE, DEFAULT_TIMETABLE);
    setClasses(data);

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
    };
    window.addEventListener('dashboard_storage_update', handleUpdate);
    return () => {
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

  return (
    <div className="rounded-3xl bg-card border border-border p-5 sm:p-7 shadow-card">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="w-3 h-3 rounded-full bg-accent animate-pulse shadow-glow" />
            <h2 className="text-xl font-bold text-fg">
              {showTodayHeading ? "Today's Schedule" : `${DAYS[selectedDay]}'s Schedule`}
            </h2>
            <span className="text-xs px-2.5 py-1 rounded-full bg-bg border border-border text-muted font-bold">
              {dayClasses.length} {dayClasses.length === 1 ? 'Slot' : 'Slots'}
            </span>
            {selectedDateInfo.shortDate && (
              <span className="text-xs font-semibold text-muted">
                {selectedDateInfo.shortDate}
              </span>
            )}
          </div>
        </div>

        {/* Day switch pills with calendar dates & today dot */}
        <div className="grid grid-cols-5 sm:flex sm:items-center gap-1 sm:gap-1.5 bg-bg p-1 sm:p-1.5 rounded-2xl border border-border w-full sm:w-auto">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((dayName, idx) => {
            const count = classes.filter((c) => c.day === idx).length;
            const isSelected = selectedDay === idx;
            const dateInfo = getWeekdayDateInfo(idx, now);
            return (
              <button
                key={dayName}
                onClick={() => setSelectedDay(idx)}
                className={`relative px-1.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 ${
                  isSelected
                    ? 'bg-accent text-accent-fg shadow-glow font-extrabold'
                    : 'text-muted hover:text-fg hover:bg-card-hover'
                }`}
              >
                <span className="flex items-center gap-1">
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
                {dateInfo.isToday && !isSelected && (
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
                className={`group relative flex flex-col sm:flex-row sm:items-center justify-between p-4 sm:p-5 rounded-2xl transition-all duration-200 gap-4 ${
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

                <div className="pl-3.5 flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5">
                  {/* Fixed-width Time Column + Pre-Class / Live Status Pill */}
                  <div className="sm:w-44 shrink-0 flex flex-wrap sm:flex-col items-start gap-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-fg bg-card px-3 py-1.5 rounded-xl border border-border tabular-nums">
                      <Clock size={14} className="text-accent shrink-0" />
                      <span>
                        {formatTimeRange12h(item.startTime, item.endTime)}
                      </span>
                    </div>

                    {timing.isStartingSoon && (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold font-mono tabular-nums px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/35">
                        Starts in {timing.countdownLabel}
                      </span>
                    )}

                    {timing.isLive && (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40">
                        <span className="relative flex h-2 w-2 shrink-0">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 dark:bg-emerald-400 opacity-75" />
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600 dark:bg-emerald-400" />
                        </span>
                        <span>LIVE • {timing.remainingLabel}</span>
                      </span>
                    )}
                  </div>

                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {item.code && (
                      <span className="font-mono font-black text-xs sm:text-sm px-2 py-0.5 rounded-md bg-card text-accent border border-accent/25 shrink-0">
                        {item.code}
                      </span>
                    )}
                    <h3 className="font-extrabold text-fg text-sm sm:text-base group-hover:text-accent transition-colors leading-snug break-words">
                      {item.subject}
                    </h3>
                    {item.classType && (
                      <span className="text-[11px] sm:text-xs px-2 py-0.5 rounded-md bg-bg text-muted font-bold shrink-0">
                        {item.classType}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-2 text-xs sm:text-sm text-muted font-medium">
                    <span className="flex items-center gap-1.5">
                      {item.isOnline ? (
                        <>
                          <Globe size={14} className="text-sky-500 dark:text-sky-400 shrink-0" />
                          <span className="text-sky-700 dark:text-sky-300 font-bold">{item.room}</span>
                        </>
                      ) : (
                        <>
                          <MapPin size={14} className="text-accent shrink-0" />
                          <span>Venue: {item.room}</span>
                        </>
                      )}
                    </span>

                    {item.lecturer && (
                      <span className="flex items-center gap-1.5">
                        <User size={14} className="shrink-0" />
                        <span>Lecturer: <strong>{item.lecturer}</strong></span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center sm:flex-col sm:items-end justify-between sm:justify-center gap-2 shrink-0 pl-3.5 sm:pl-0">
                <span
                  className={`text-xs px-3 py-1 rounded-xl font-bold border ${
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
                    className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 transition-colors"
                  >
                    <Video size={13} />
                    <span>Join Teams</span>
                    <ExternalLink size={11} />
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

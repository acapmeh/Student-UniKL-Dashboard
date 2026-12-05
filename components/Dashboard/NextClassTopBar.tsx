'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { BellRing, CalendarDays, ExternalLink, Timer, Video } from 'lucide-react';
import { getNextOrLiveClass } from '@/lib/dashboardHelper';
import { DEFAULT_PROFILE, DEFAULT_TIMETABLE, STORAGE_KEYS, storage } from '@/lib/storage';
import { ClassEntry, Profile } from '@/lib/types';
import { usePomodoro } from '@/components/Pomodoro/PomodoroProvider';
import { formatMMSS } from '@/lib/pomodoroHelper';

interface NextClassTopBarProps {
  variant?: 'desktop' | 'mobile';
  fallbackLabel?: string;
}

export function NextClassTopBar({
  variant = 'desktop',
  fallbackLabel,
}: NextClassTopBarProps) {
  const [classes, setClasses] = useState<ClassEntry[]>(DEFAULT_TIMETABLE);
  const [semester, setSemester] = useState<string>(
    fallbackLabel || DEFAULT_PROFILE.currentSemester
  );
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const loadData = () => {
      setClasses(storage.get<ClassEntry[]>(STORAGE_KEYS.TIMETABLE, DEFAULT_TIMETABLE));
      const profile = storage.get<Profile>(STORAGE_KEYS.PROFILE, DEFAULT_PROFILE);
      setSemester(fallbackLabel || profile.currentSemester || DEFAULT_PROFILE.currentSemester);
    };

    loadData();
    setNow(new Date());

    const intervalId = window.setInterval(() => {
      setNow(new Date());
    }, 1000);

    window.addEventListener('dashboard_storage_update', loadData);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('dashboard_storage_update', loadData);
    };
  }, [fallbackLabel]);

  const nextClass = getNextOrLiveClass(classes, now);
  const { phase, status, remainingMs, stopAlarm } = usePomodoro();
  const isPomodoroRinging = status === 'ringing';
  const isPomodoroActive = status === 'running' || status === 'paused' || isPomodoroRinging;
  const pomodoroLabel = `${phase === 'study' ? 'Study' : 'Break'} ${formatMMSS(remainingMs)}`;

  const renderPomodoroPill = (compact: boolean) => {
    if (!isPomodoroActive) return null;
    if (isPomodoroRinging) {
      return (
        <button
          type="button"
          onClick={stopAlarm}
          className={`inline-flex items-center gap-1.5 rounded-full font-extrabold border bg-rose-600 text-white border-rose-500 hover:bg-rose-500 animate-pulse transition-colors cursor-pointer min-w-0 ${
            compact
              ? 'px-2.5 py-1 text-[11px] max-w-[165px] sm:max-w-none'
              : 'px-3 py-1.5 text-xs shrink-0'
          }`}
          title="Stop Pomodoro Alarm"
          aria-label="Stop Pomodoro Alarm"
        >
          <BellRing size={compact ? 12 : 13} className="shrink-0" />
          <span className="truncate">Stop Alarm</span>
        </button>
      );
    }
    const isRunning = status === 'running';
    return (
      <Link
        href="/pomodoro"
        className={`inline-flex items-center gap-1.5 rounded-full font-bold border transition-colors tabular-nums min-w-0 ${
          compact
            ? 'px-2.5 py-1 text-[11px] max-w-[165px] sm:max-w-none'
            : 'px-3 py-1.5 text-xs shrink-0'
        } ${
          isRunning
            ? 'bg-accent/15 text-accent border-accent/35 hover:bg-accent/25'
            : 'bg-card text-muted border-border hover:border-accent/40 hover:text-fg'
        }`}
        title={`Pomodoro (${status}) — Open Pomodoro Time`}
        aria-label={`Pomodoro timer: ${pomodoroLabel}${status === 'paused' ? ', paused' : ''}`}
      >
        <Timer
          size={compact ? 12 : 13}
          className={`shrink-0 ${isRunning ? 'text-accent animate-pulse' : 'text-muted'}`}
        />
        <span className="truncate">{pomodoroLabel}</span>
        {status === 'paused' && (
          <span
            className={`rounded-full bg-bg border border-border font-bold text-muted shrink-0 ${
              compact ? 'px-1.5 py-0 text-[9px]' : 'px-1.5 py-0.5 text-[10px]'
            }`}
          >
            Paused
          </span>
        )}
      </Link>
    );
  };

  if (variant === 'mobile') {
    const mobileClassContent = !nextClass ? (
      <span className="text-xs text-accent font-bold max-w-[120px] sm:max-w-none truncate">
        {semester}
      </span>
    ) : (
      <div className="flex items-center gap-1.5 min-w-0">
        <Link
          href="/timetable"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors min-w-0 max-w-[180px] ${
            nextClass.state === 'live'
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
              : 'bg-accent/15 text-accent border-accent/25'
          }`}
          title={`${nextClass.label} • ${nextClass.entry.code} ${nextClass.entry.subject}`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              nextClass.state === 'live' ? 'bg-emerald-500 animate-pulse' : 'bg-accent'
            }`}
          />
          <span className="truncate">
            {nextClass.label} • {nextClass.entry.code}
          </span>
        </Link>

        {nextClass.entry.isOnline && (
          <a
            href="https://teams.microsoft.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 text-[11px] font-bold shrink-0"
            title="Join Microsoft Teams"
          >
            <Video size={11} />
            <span>Teams</span>
          </a>
        )}
      </div>
    );

    if (isPomodoroActive) {
      return (
        <div className="flex items-center gap-1.5 min-w-0">
          {renderPomodoroPill(true)}
          <div className="hidden sm:flex items-center gap-1.5 min-w-0">
            {mobileClassContent}
          </div>
        </div>
      );
    }

    return mobileClassContent;
  }

  const todayLabel = now
    ? now.toLocaleDateString('en-MY', {
        weekday: 'long',
        day: 'numeric',
        month: 'short',
      })
    : 'Academic Schedule';

  const isWeekend = now ? now.getDay() === 0 || now.getDay() === 6 : false;

  return (
    <div className="hidden lg:flex items-center justify-between gap-4 px-8 py-3 border-b border-border bg-bg/90 backdrop-blur-md sticky top-0 z-30">
      <div className="max-w-7xl w-full mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 text-xs text-muted min-w-0">
          <CalendarDays size={14} className="text-accent shrink-0" />
          <span className="font-semibold text-fg">{todayLabel}</span>
          <span className="text-border">•</span>
          <span className="font-bold text-accent truncate">{semester}</span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {renderPomodoroPill(false)}
          {nextClass ? (
            <>
              <Link
                href="/timetable"
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                  nextClass.state === 'live'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20'
                    : 'bg-card text-fg border-border hover:border-accent/50'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    nextClass.state === 'live'
                      ? 'bg-emerald-500 animate-pulse'
                      : 'bg-accent'
                  }`}
                />
                <span>{nextClass.label}</span>
                <span className="text-muted">•</span>
                <span className="font-extrabold">{nextClass.entry.code}</span>
                <span className="text-muted truncate max-w-[180px]">
                  {nextClass.entry.isOnline ? 'Online' : nextClass.entry.room}
                </span>
              </Link>

              {nextClass.entry.isOnline && (
                <a
                  href="https://teams.microsoft.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 text-xs font-bold transition-colors"
                >
                  <Video size={13} />
                  <span>Join Teams</span>
                  <ExternalLink size={11} />
                </a>
              )}
            </>
          ) : (
            <Link
              href="/timetable"
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold bg-card text-muted border border-border hover:border-accent/40 hover:text-fg transition-colors"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-muted" />
              <span>
                {isWeekend
                  ? 'Weekend • View Weekly Timetable'
                  : 'All classes done for today'}
              </span>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

'use client';

import React from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  BookOpen,
  Coffee,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { KnobSlider } from '@/components/Pomodoro/KnobSlider';
import { usePomodoro } from '@/components/Pomodoro/PomodoroProvider';
import { usePwa } from '@/components/PWA/PwaProvider';
import { formatMMSS, POMODORO_LIMITS } from '@/lib/pomodoroHelper';

export default function PomodoroPage() {
  const { pushStatus } = usePwa();
  const {
    phase,
    status,
    remainingMs,
    studyMinutes,
    breakMinutes,
    completedToday,
    isTestingAlarm,
    notificationPermission,
    enableNotifications,
    setStudyMinutes,
    setBreakMinutes,
    start,
    pause,
    resume,
    reset,
    skip,
    stopAlarm,
    stopAlarmAndStartNext,
    toggleTestAlarm,
  } = usePomodoro();

  const totalPhaseMs =
    (phase === 'study' ? studyMinutes : breakMinutes) * 60 * 1000;
  const progress =
    totalPhaseMs > 0
      ? Math.max(0, Math.min(1, remainingMs / totalPhaseMs))
      : 0;

  const ringRadius = 104;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const strokeDashoffset = ringCircumference * (1 - progress);

  const isEditingLocked = status !== 'idle';
  const isStudy = phase === 'study';
  const isRinging = status === 'ringing';

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fadeIn min-w-0">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-black text-fg tracking-tight">
              Pomodoro Time
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                isStudy
                  ? 'bg-accent/15 text-accent border-accent/35'
                  : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
              }`}
            >
              {isStudy ? <BookOpen size={13} /> : <Coffee size={13} />}
              <span>{isStudy ? 'Study Session' : 'Break Time'}</span>
            </span>
          </div>
          <p className="text-sm text-muted mt-1">
            Stay locked in with custom study and break intervals that keep running across pages.
          </p>
        </div>

        {/* Daily Stats Pill + Alarm Sound Preview */}
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          {notificationPermission === 'default' && (
            <button
              type="button"
              onClick={() => {
                void enableNotifications();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl border border-accent/40 bg-accent/15 text-accent text-xs font-bold hover:bg-accent/20 transition-colors cursor-pointer"
            >
              <Bell size={14} />
              <span>Enable Shade Notifications</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleTestAlarm}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl border text-xs font-bold transition-colors cursor-pointer ${
              isTestingAlarm
                ? 'bg-rose-600 text-white border-rose-500 animate-pulse'
                : 'bg-card border-border text-fg hover:bg-card-hover'
            }`}
          >
            {isTestingAlarm ? <VolumeX size={14} /> : <Volume2 size={14} className="text-accent" />}
            <span>{isTestingAlarm ? 'Stop Preview' : 'Test Alarm'}</span>
          </button>

          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-card border border-border text-xs font-bold text-fg shadow-sm">
            <Sparkles size={14} className="text-accent shrink-0" />
            <span>Sessions completed today: {completedToday}</span>
          </div>
        </div>
      </div>

      {/* Main Countdown Card */}
      <section className="bg-card border border-border rounded-3xl p-5 sm:p-8 flex flex-col items-center justify-center gap-6 shadow-sm">
        {/* Progress Ring & Countdown */}
        <div className="relative w-56 h-56 sm:w-64 sm:h-64 flex items-center justify-center">
          <svg
            viewBox="0 0 240 240"
            className="w-full h-full -rotate-90"
            aria-hidden="true"
          >
            <circle
              cx="120"
              cy="120"
              r={ringRadius}
              fill="none"
              strokeWidth="10"
              className="stroke-border"
              opacity="0.55"
            />
            <circle
              cx="120"
              cy="120"
              r={ringRadius}
              fill="none"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={strokeDashoffset}
              className={`${
                isRinging
                  ? 'stroke-rose-500 animate-pulse'
                  : isStudy
                    ? 'stroke-accent'
                    : 'stroke-emerald-500'
              } transition-[stroke-dashoffset] duration-300 ease-linear`}
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-widest ${
                isRinging ? 'text-rose-500 animate-pulse' : 'text-muted'
              }`}
            >
              {isRinging ? (
                <BellRing size={13} className="text-rose-500" />
              ) : (
                <Timer size={12} className="text-accent" />
              )}
              {isRinging
                ? 'Alarm Ringing!'
                : status === 'running'
                  ? 'In Progress'
                  : status === 'paused'
                    ? 'Paused'
                    : 'Ready'}
            </span>
            <span
              className="mt-1.5 text-4xl sm:text-5xl font-black tabular-nums tracking-tight text-fg"
              aria-live="off"
            >
              {formatMMSS(remainingMs)}
            </span>
            <span className="mt-1.5 text-xs font-semibold text-muted">
              {isRinging
                ? isStudy
                  ? 'Study complete! Ready for break?'
                  : 'Break finished! Ready to study?'
                : isStudy
                  ? `${studyMinutes} min focus`
                  : `${breakMinutes} min break`}
            </span>
          </div>
        </div>

        {/* Transport Controls */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 w-full">
          {isRinging && (
            <>
              <button
                type="button"
                onClick={stopAlarm}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-sm shadow-lg transition-colors cursor-pointer"
              >
                <BellRing size={16} />
                <span>Stop Alarm</span>
              </button>

              <button
                type="button"
                onClick={stopAlarmAndStartNext}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-accent text-accent-fg font-extrabold text-sm shadow-glow hover:opacity-95 transition-opacity cursor-pointer"
              >
                <Play size={16} fill="currentColor" />
                <span>{isStudy ? 'Stop & Start Break' : 'Stop & Start Study'}</span>
              </button>
            </>
          )}

          {status === 'idle' && (
            <button
              type="button"
              onClick={start}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-accent text-accent-fg font-extrabold text-sm shadow-glow hover:opacity-95 transition-opacity cursor-pointer"
            >
              <Play size={16} fill="currentColor" />
              <span>{isStudy ? 'Start Study' : 'Start Break'}</span>
            </button>
          )}

          {status === 'running' && (
            <button
              type="button"
              onClick={pause}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-accent text-accent-fg font-extrabold text-sm shadow-glow hover:opacity-95 transition-opacity cursor-pointer"
            >
              <Pause size={16} fill="currentColor" />
              <span>Pause</span>
            </button>
          )}

          {status === 'paused' && (
            <button
              type="button"
              onClick={resume}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-accent text-accent-fg font-extrabold text-sm shadow-glow hover:opacity-95 transition-opacity cursor-pointer"
            >
              <Play size={16} fill="currentColor" />
              <span>Resume</span>
            </button>
          )}

          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-bg border border-border text-fg hover:bg-card-hover font-bold text-sm transition-colors cursor-pointer"
          >
            <RotateCcw size={15} />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={skip}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-bg border border-border text-fg hover:bg-card-hover font-bold text-sm transition-colors cursor-pointer"
          >
            <SkipForward size={15} />
            <span>{isStudy ? 'Switch to Break' : 'Switch to Study'}</span>
          </button>
        </div>

        {/* Phone Shade Notification Status */}
        {notificationPermission === 'granted' && status === 'running' && (
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 text-center">
            <Bell size={13} className="shrink-0" />
            <span>
              Active in phone notification bar
              {pushStatus === 'ready'
                ? ' · Lock-screen push ready'
                : pushStatus === 'needs-login'
                  ? ' · Sign in to alert when app is closed'
                  : ''}
            </span>
          </p>
        )}
        {notificationPermission === 'granted' &&
          status !== 'running' &&
          pushStatus === 'ready' && (
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted text-center">
              <Bell size={13} className="text-accent shrink-0" />
              <span>Background push synced — you&apos;ll get an alert even if the app closes</span>
            </p>
          )}
        {notificationPermission === 'denied' && (
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 text-center">
            <BellOff size={13} className="shrink-0" />
            <span>
              Phone notifications are blocked — allow notifications for this site in your browser settings to show the timer bar.
            </span>
          </p>
        )}
      </section>

      {/* Rotary Knob Sliders */}
      <section className="bg-card border border-border rounded-3xl p-5 sm:p-7 space-y-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
          <div>
            <h2 className="text-base font-extrabold text-fg">
              Interval Dials
            </h2>
            <p className="text-xs text-muted">
              Drag the rotary dials or use arrow keys to tune your session lengths.
            </p>
          </div>
          {isEditingLocked && (
            <span className="text-xs font-semibold text-accent">
              Reset timer to adjust dials
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 place-items-center pt-1">
          <KnobSlider
            label="Study"
            min={POMODORO_LIMITS.study.min}
            max={POMODORO_LIMITS.study.max}
            value={studyMinutes}
            disabled={isEditingLocked}
            onChange={setStudyMinutes}
          />
          <KnobSlider
            label="Break"
            min={POMODORO_LIMITS.break.min}
            max={POMODORO_LIMITS.break.max}
            value={breakMinutes}
            disabled={isEditingLocked}
            onChange={setBreakMinutes}
          />
        </div>
      </section>
    </div>
  );
}

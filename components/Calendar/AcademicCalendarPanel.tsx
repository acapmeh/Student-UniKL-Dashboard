'use client';

import React, { useState } from 'react';
import {
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronUp,
  GraduationCap,
} from 'lucide-react';
import {
  AcademicCalendarSession,
  AcademicSessionId,
  UNIKL_ACADEMIC_CALENDAR_2027_2028,
  formatAcademicDateRange,
} from '@/lib/academicCalendar';
import type { CalendarEvent } from '@/lib/types';

interface AcademicCalendarPanelProps {
  sessions?: AcademicCalendarSession[];
  existingEvents: CalendarEvent[];
  onJumpToDate: (dateStr: string) => void;
  onImportSessionMilestones: (sessionId: AcademicSessionId) => void;
}

export function AcademicCalendarPanel({
  sessions = UNIKL_ACADEMIC_CALENDAR_2027_2028,
  existingEvents,
  onJumpToDate,
  onImportSessionMilestones,
}: AcademicCalendarPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const [activeSessionId, setActiveSessionId] = useState<AcademicSessionId>(
    sessions[0]?.id || '2026-2027-2'
  );
  const [justImportedId, setJustImportedId] = useState<AcademicSessionId | null>(null);

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) ??
    sessions[0] ??
    UNIKL_ACADEMIC_CALENDAR_2027_2028[0];

  const existingIds = new Set(existingEvents.map((e) => e.id));
  const syncedCount = activeSession.phases.filter((p) =>
    existingIds.has(`acad-${p.id}`)
  ).length;
  const allSynced = syncedCount === activeSession.phases.length;

  const handleImport = () => {
    onImportSessionMilestones(activeSession.id);
    setJustImportedId(activeSession.id);
    setTimeout(() => {
      setJustImportedId((curr) => (curr === activeSession.id ? null : curr));
    }, 2500);
  };

  return (
    <section className="rounded-3xl bg-card border border-border shadow-card overflow-hidden min-w-0">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-card-hover/60 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-2xl bg-accent/15 text-accent flex items-center justify-center shrink-0">
            <GraduationCap size={18} />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-black text-fg truncate">
              UniKL Academic Calendar 2027/2028
            </h2>
            <p className="text-xs text-muted truncate">
              Shared across all UniKL Hub accounts & Phone Calendar (.ics) • Tap any row to jump
            </p>
          </div>
        </div>

        <span className="p-1.5 rounded-xl bg-bg border border-border text-muted shrink-0">
          {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </span>
      </button>

      {expanded && (
        <div className="px-4 sm:px-5 pb-5 pt-1 border-t border-border space-y-4">
          {/* Session Tabs + 1-Click Milestone Import */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3">
            <div className="flex flex-wrap items-center gap-1.5 bg-bg p-1 rounded-2xl border border-border w-fit">
              {sessions.map((session) => {
                const isActive = session.id === activeSession.id;
                return (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => setActiveSessionId(session.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-accent text-accent-fg shadow-xs'
                        : 'text-muted hover:text-fg'
                    }`}
                  >
                    {session.shortLabel}
                    {session.isShortSem ? ' (Short)' : ''}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleImport}
              className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-2xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                justImportedId === activeSession.id || allSynced
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-600 dark:text-emerald-300'
                  : 'bg-accent/15 border-accent/40 text-accent hover:bg-accent/25'
              }`}
            >
              {justImportedId === activeSession.id || allSynced ? (
                <>
                  <Check size={14} />
                  <span>
                    {justImportedId === activeSession.id
                      ? `Added ${activeSession.shortLabel} Milestones!`
                      : `${activeSession.shortLabel} Milestones Synced (${syncedCount}/${activeSession.phases.length})`}
                  </span>
                </>
              ) : (
                <>
                  <CalendarPlus size={14} />
                  <span>Add {activeSession.shortLabel} Milestones to My Calendar</span>
                </>
              )}
            </button>
          </div>

          <p className="text-[11px] font-semibold text-muted">
            Session {activeSession.title} ({activeSession.code})
          </p>

          {/* Phase Rows */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {activeSession.phases.map((phase) => (
              <button
                key={phase.id}
                type="button"
                onClick={() => onJumpToDate(phase.startDate)}
                className="p-3 rounded-2xl bg-bg hover:bg-card-hover border border-border hover:border-accent/40 transition-colors flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    aria-hidden="true"
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: phase.color }}
                  />
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-fg truncate">
                      {phase.activity}
                    </p>
                    <p className="text-[11px] text-muted tabular-nums truncate">
                      {formatAcademicDateRange(phase.startDate, phase.endDate)}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-card border border-border text-muted whitespace-nowrap shrink-0">
                  {phase.durationLabel}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

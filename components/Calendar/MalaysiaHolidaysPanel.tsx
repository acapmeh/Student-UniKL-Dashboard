'use client';

import React, { useMemo, useState } from 'react';
import {
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Flag,
} from 'lucide-react';
import {
  MALAYSIA_HOLIDAY_REGIONS,
  MalaysiaHoliday,
  MalaysiaHolidayRegion,
  formatHolidayShortDate,
  getHolidayScopeLabel,
  getMalaysiaHolidaysForRegion,
  getUpcomingMalaysiaHolidays,
} from '@/lib/malaysiaHolidays';

type HolidayTab = 'upcoming' | 2026 | 2027 | 2028;

const YEAR_TABS: ReadonlyArray<{ id: HolidayTab; label: string }> = [
  { id: 'upcoming', label: 'Upcoming' },
  { id: 2026, label: '2026' },
  { id: 2027, label: '2027' },
  { id: 2028, label: '2028' },
];

interface MalaysiaHolidaysPanelProps {
  region: MalaysiaHolidayRegion;
  todayStr: string;
  addedHolidayIds: Set<string>;
  onChangeRegion: (region: MalaysiaHolidayRegion) => void;
  onJumpToDate: (dateStr: string) => void;
  onAddHolidayToCalendar: (holiday: MalaysiaHoliday) => void;
}

export function MalaysiaHolidaysPanel({
  region,
  todayStr,
  addedHolidayIds,
  onChangeRegion,
  onJumpToDate,
  onAddHolidayToCalendar,
}: MalaysiaHolidaysPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<HolidayTab>('upcoming');

  const regionLabel =
    MALAYSIA_HOLIDAY_REGIONS.find((r) => r.id === region)?.label || 'Kuala Lumpur';

  const nextHoliday = useMemo(
    () => getUpcomingMalaysiaHolidays(todayStr, region, 1)[0] ?? null,
    [todayStr, region]
  );

  const displayedHolidays = useMemo(() => {
    if (activeTab === 'upcoming') {
      return getUpcomingMalaysiaHolidays(todayStr, region, 12);
    }
    return getMalaysiaHolidaysForRegion(region, activeTab);
  }, [activeTab, todayStr, region]);

  return (
    <section className="rounded-3xl bg-card border border-border shadow-card overflow-hidden min-w-0">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="w-full px-5 py-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 text-left hover:bg-card-hover/60 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-2xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
            <Flag size={18} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-black text-fg">
                Malaysian Public Holidays (2026–2028)
              </h2>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 whitespace-nowrap">
                {regionLabel}
              </span>
            </div>
            <p className="text-xs text-muted truncate">
              {nextHoliday
                ? `Next: ${nextHoliday.name} • ${formatHolidayShortDate(nextHoliday.date)}`
                : 'National, Kuala Lumpur & Selangor schedules • Tap any row to jump'}
            </p>
          </div>
        </div>

        <span className="p-1.5 rounded-xl bg-bg border border-border text-muted shrink-0 ml-auto sm:ml-0">
          {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </span>
      </button>

      {expanded && (
        <div className="px-4 sm:px-5 pb-5 pt-3 border-t border-border space-y-4">
          {/* Controls Row: Region Switcher + Year Tabs */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted mr-1">
                Region:
              </span>
              {MALAYSIA_HOLIDAY_REGIONS.map((opt) => {
                const isActive = opt.id === region;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeRegion(opt.id)}
                    aria-pressed={isActive}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-300'
                        : 'bg-bg border-border text-muted hover:text-fg'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1 bg-bg p-1 rounded-2xl border border-border w-fit">
              {YEAR_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={String(tab.id)}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-accent text-accent-fg shadow-xs'
                        : 'text-muted hover:text-fg'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-[11px] text-muted leading-relaxed">
            2026 &amp; 2027 dates follow official BKPP JPM schedules (`kabinet.gov.my`) with replacement holidays cross-checked. 2028 and Islamic lunar dates are estimates subject to official announcement.
          </p>

          {/* Holiday Rows */}
          {displayedHolidays.length === 0 ? (
            <p className="text-xs text-muted py-4 text-center">
              No holidays found for this filter.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {displayedHolidays.map((holiday) => {
                const isAdded = addedHolidayIds.has(`my-hol-${holiday.id}`);
                const isPast = holiday.date < todayStr;
                return (
                  <div
                    key={holiday.id}
                    className={`p-3 rounded-2xl bg-bg hover:bg-card-hover border border-border hover:border-rose-500/35 transition-colors flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 ${
                      isPast ? 'opacity-70' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onJumpToDate(holiday.date)}
                      className="flex items-start gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span
                        aria-hidden="true"
                        className="mt-1.5 w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0"
                      />
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs sm:text-sm font-bold text-fg leading-snug break-words">
                          {holiday.name}
                        </p>
                        <p className="text-[11px] text-muted break-words">
                          {formatHolidayShortDate(holiday.date)} • {holiday.bmName}
                        </p>
                        <div className="flex flex-wrap items-center gap-1 pt-0.5">
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-card border border-border text-muted">
                            {getHolidayScopeLabel(holiday)}
                          </span>
                          {holiday.isReplacement && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300">
                              Replacement
                            </span>
                          )}
                          {holiday.isTentative && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-card border border-border text-muted">
                              Subject to change
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onAddHolidayToCalendar(holiday)}
                      disabled={isAdded}
                      title={
                        isAdded
                          ? 'Already added to your personal Calendar & .ics feed'
                          : 'Add this holiday to your personal Calendar & .ics feed'
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-colors shrink-0 whitespace-nowrap ${
                        isAdded
                          ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-600 dark:text-emerald-300 cursor-default'
                          : 'bg-card border-border text-fg hover:border-accent/45 hover:text-accent cursor-pointer'
                      }`}
                    >
                      {isAdded ? <Check size={12} /> : <CalendarPlus size={12} />}
                      <span>{isAdded ? 'Added' : '+ Cal'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

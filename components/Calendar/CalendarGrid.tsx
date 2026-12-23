'use client';

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { buildMonthGrid } from '@/lib/calendarHelper';
import type { AcademicCalendarPhase } from '@/lib/academicCalendar';
import type { MalaysiaHoliday } from '@/lib/malaysiaHolidays';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

interface CalendarGridProps {
  year: number;
  monthIndex: number;
  today: Date;
  selectedDate: string;
  markedDates: Set<string>;
  dateDotColors?: Map<string, string>;
  academicPhaseDates?: Map<string, AcademicCalendarPhase>;
  holidayDates?: Map<string, MalaysiaHoliday[]>;
  direction: number;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onJumpToday: () => void;
  onSelectDate: (date: string) => void;
}

export function CalendarGrid({
  year,
  monthIndex,
  today,
  selectedDate,
  markedDates,
  dateDotColors,
  academicPhaseDates,
  holidayDates,
  direction,
  onPrevMonth,
  onNextMonth,
  onJumpToday,
  onSelectDate,
}: CalendarGridProps) {
  const prefersReducedMotion = useReducedMotion();
  const cells = buildMonthGrid(year, monthIndex, today);
  const monthKey = `${year}-${monthIndex}`;
  const monthLabel = `${MONTH_NAMES[monthIndex] ?? ''} ${year}`;

  return (
    <section className="rounded-3xl bg-card border border-border p-4 sm:p-6 shadow-card min-w-0">
      {/* Month Header */}
      <div className="flex items-center justify-between gap-2 pb-4 border-b border-border">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-black text-fg truncate">
            {monthLabel}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onJumpToday}
            className="px-2.5 py-1.5 rounded-xl bg-bg hover:bg-card-hover border border-border text-xs font-bold text-fg transition-colors cursor-pointer"
          >
            Today
          </button>
          <button
            type="button"
            onClick={onPrevMonth}
            aria-label="Previous month"
            className="p-2 rounded-xl bg-bg hover:bg-card-hover border border-border text-fg transition-colors cursor-pointer"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            onClick={onNextMonth}
            aria-label="Next month"
            className="p-2 rounded-xl bg-bg hover:bg-card-hover border border-border text-fg transition-colors cursor-pointer"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* Weekday Labels */}
      <div className="grid grid-cols-7 gap-1 pt-4 pb-2 text-center">
        {WEEKDAYS.map((day) => (
          <div
            key={day}
            className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-muted py-1"
          >
            {day}
          </div>
        ))}
      </div>

      {/* 42-Day Month Grid */}
      <div className="overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={monthKey}
            initial={
              prefersReducedMotion
                ? false
                : { opacity: 0, x: direction >= 0 ? 18 : -18 }
            }
            animate={{ opacity: 1, x: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 0, x: direction >= 0 ? -18 : 18 }
            }
            transition={{ duration: prefersReducedMotion ? 0 : 0.18, ease: 'easeOut' }}
            className="grid grid-cols-7 gap-1 sm:gap-1.5"
          >
            {cells.map((cell) => {
              const isSelected = cell.date === selectedDate;
              const isMarked = markedDates.has(cell.date);
              const dotColor = dateDotColors?.get(cell.date);
              const academicPhase = cell.inMonth ? academicPhaseDates?.get(cell.date) : undefined;
              const holidays = cell.inMonth ? holidayDates?.get(cell.date) : undefined;
              const hasHoliday = Boolean(holidays && holidays.length > 0);
              const holidayNames = hasHoliday
                ? holidays!.map((h) => h.name).join(' / ')
                : '';

              const labelParts = [cell.date];
              if (holidayNames) labelParts.push(`Public Holiday: ${holidayNames}`);
              if (academicPhase) labelParts.push(academicPhase.activity);

              return (
                <button
                  key={cell.date}
                  type="button"
                  onClick={() => onSelectDate(cell.date)}
                  aria-label={labelParts.join(' — ')}
                  aria-pressed={isSelected}
                  title={
                    [
                      holidayNames ? `Public Holiday: ${holidayNames}` : '',
                      academicPhase
                        ? `${academicPhase.sessionShortLabel}: ${academicPhase.activity}`
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' • ') || undefined
                  }
                  className={`relative h-10 sm:h-11 rounded-2xl flex flex-col items-center justify-center text-xs sm:text-sm transition-colors cursor-pointer select-none overflow-hidden ${
                    isSelected
                      ? 'bg-accent text-accent-fg font-black shadow-sm'
                      : cell.isToday
                      ? 'bg-accent/10 text-accent font-black ring-2 ring-accent/70'
                      : hasHoliday
                      ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 font-extrabold hover:bg-rose-500/20'
                      : cell.inMonth
                      ? 'text-fg font-semibold hover:bg-card-hover'
                      : 'text-muted/45 font-medium hover:bg-card-hover/60'
                  }`}
                >
                  {hasHoliday && !isSelected && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-rose-500"
                    />
                  )}
                  <span className="leading-none tabular-nums">{cell.day}</span>
                  {isMarked && (
                    <span
                      aria-hidden="true"
                      className={`mt-1 w-1.5 h-1.5 rounded-full ${
                        isSelected ? 'bg-accent-fg' : dotColor ? '' : 'bg-accent'
                      }`}
                      style={
                        !isSelected && dotColor
                          ? { backgroundColor: dotColor }
                          : undefined
                      }
                    />
                  )}
                  {academicPhase && !isSelected && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-1.5 right-1.5 h-[3px] rounded-full opacity-80"
                      style={{ backgroundColor: academicPhase.color }}
                    />
                  )}
                </button>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}

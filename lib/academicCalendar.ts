import type { CalendarEvent } from './types';

export type AcademicSessionId = '2026-2027-2' | '2026-2027-3' | '2027-2028-1';

export type AcademicPhaseKind =
  | 'registration'
  | 'orientation'
  | 'lectures'
  | 'mid-break'
  | 'revision'
  | 'exam'
  | 'sem-break';

export interface AcademicCalendarPhase {
  id: string;
  sessionId: AcademicSessionId;
  sessionLabel: string;
  sessionShortLabel: string;
  activity: string;
  kind: AcademicPhaseKind;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  durationLabel: string;
  color: string;
}

export interface AcademicCalendarSession {
  id: AcademicSessionId;
  title: string;
  code: string;
  shortLabel: string;
  isShortSem?: boolean;
  phases: AcademicCalendarPhase[];
}

export const ACADEMIC_PHASE_COLORS: Record<AcademicPhaseKind, string> = {
  registration: '#06B6D4',
  orientation: '#10B981',
  lectures: '#3B82F6',
  'mid-break': '#F59E0B',
  revision: '#8B5CF6',
  exam: '#EF4444',
  'sem-break': '#14B8A6',
};

const PHASE_PRIORITY: Record<AcademicPhaseKind, number> = {
  exam: 7,
  revision: 6,
  'mid-break': 5,
  'sem-break': 4,
  orientation: 3,
  registration: 2,
  lectures: 1,
};

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

function makePhase(
  sessionId: AcademicSessionId,
  sessionLabel: string,
  sessionShortLabel: string,
  slug: string,
  activity: string,
  kind: AcademicPhaseKind,
  startDate: string,
  endDate: string,
  durationLabel: string
): AcademicCalendarPhase {
  return {
    id: `${sessionId}-${slug}`,
    sessionId,
    sessionLabel,
    sessionShortLabel,
    activity,
    kind,
    startDate,
    endDate,
    durationLabel,
    color: ACADEMIC_PHASE_COLORS[kind],
  };
}

export const UNIKL_ACADEMIC_CALENDAR_2027_2028: AcademicCalendarSession[] = [
  {
    id: '2026-2027-2',
    title: 'MARCH 2027',
    code: '2026/2027-2',
    shortLabel: 'Mar 2027',
    phases: [
      makePhase('2026-2027-2', 'MARCH 2027', 'Mar 2027', 'registration', 'New Intake Registration', 'registration', '2027-02-27', '2027-02-27', '1 day'),
      makePhase('2026-2027-2', 'MARCH 2027', 'Mar 2027', 'orientation', 'Welcoming Orientation Week', 'orientation', '2027-02-28', '2027-03-02', '3 days'),
      makePhase('2026-2027-2', 'MARCH 2027', 'Mar 2027', 'lectures-1', 'Lectures (Part 1)', 'lectures', '2027-03-03', '2027-04-16', '7 weeks'),
      makePhase('2026-2027-2', 'MARCH 2027', 'Mar 2027', 'mid-break', 'Mid-Semester Break', 'mid-break', '2027-04-19', '2027-04-25', '1 week'),
      makePhase('2026-2027-2', 'MARCH 2027', 'Mar 2027', 'lectures-2', 'Lectures (Part 2)', 'lectures', '2027-04-26', '2027-06-15', '7 weeks'),
      makePhase('2026-2027-2', 'MARCH 2027', 'Mar 2027', 'revision', 'Revision Week', 'revision', '2027-06-16', '2027-06-20', '5 days'),
      makePhase('2026-2027-2', 'MARCH 2027', 'Mar 2027', 'exam', 'Final Examination', 'exam', '2027-06-21', '2027-07-04', '2 weeks'),
      makePhase('2026-2027-2', 'MARCH 2027', 'Mar 2027', 'sem-break', 'Semester Break', 'sem-break', '2027-07-05', '2027-07-20', '2 weeks'),
    ],
  },
  {
    id: '2026-2027-3',
    title: 'JULY 2027',
    code: '2026/2027-3 (short sem.)',
    shortLabel: 'Jul 2027',
    isShortSem: true,
    phases: [
      makePhase('2026-2027-3', 'JULY 2027', 'Jul 2027', 'registration', 'New Intake Registration', 'registration', '2027-07-17', '2027-07-17', '1 day'),
      makePhase('2026-2027-3', 'JULY 2027', 'Jul 2027', 'orientation', 'Welcoming Orientation Week', 'orientation', '2027-07-18', '2027-07-20', '3 days'),
      makePhase('2026-2027-3', 'JULY 2027', 'Jul 2027', 'lectures', 'Lectures (Short Sem.)', 'lectures', '2027-07-21', '2027-09-07', '7 weeks'),
      makePhase('2026-2027-3', 'JULY 2027', 'Jul 2027', 'revision', 'Revision Week', 'revision', '2027-09-08', '2027-09-12', '5 days'),
      makePhase('2026-2027-3', 'JULY 2027', 'Jul 2027', 'exam', 'Final Examination', 'exam', '2027-09-13', '2027-09-19', '1 week'),
      makePhase('2026-2027-3', 'JULY 2027', 'Jul 2027', 'sem-break', 'Semester Break', 'sem-break', '2027-09-20', '2027-10-03', '2 weeks'),
    ],
  },
  {
    id: '2027-2028-1',
    title: 'OCTOBER 2027',
    code: '2027/2028-1',
    shortLabel: 'Oct 2027',
    phases: [
      makePhase('2027-2028-1', 'OCTOBER 2027', 'Oct 2027', 'registration', 'New Intake Registration', 'registration', '2027-09-25', '2027-09-25', '1 day'),
      makePhase('2027-2028-1', 'OCTOBER 2027', 'Oct 2027', 'orientation', 'Welcoming Orientation Week', 'orientation', '2027-09-26', '2027-09-28', '3 days'),
      makePhase('2027-2028-1', 'OCTOBER 2027', 'Oct 2027', 'lectures-1', 'Lectures (Part 1)', 'lectures', '2027-10-04', '2027-11-19', '7 weeks'),
      makePhase('2027-2028-1', 'OCTOBER 2027', 'Oct 2027', 'mid-break', 'Mid-Semester Break', 'mid-break', '2027-11-22', '2027-11-28', '1 week'),
      makePhase('2027-2028-1', 'OCTOBER 2027', 'Oct 2027', 'lectures-2', 'Lectures (Part 2)', 'lectures', '2027-11-29', '2028-01-14', '7 weeks'),
      makePhase('2027-2028-1', 'OCTOBER 2027', 'Oct 2027', 'revision', 'Revision Week', 'revision', '2028-01-17', '2028-01-21', '5 days'),
      makePhase('2027-2028-1', 'OCTOBER 2027', 'Oct 2027', 'exam', 'Final Examination', 'exam', '2028-01-22', '2028-02-06', '2 weeks'),
      makePhase('2027-2028-1', 'OCTOBER 2027', 'Oct 2027', 'sem-break', 'Semester Break', 'sem-break', '2028-02-07', '2028-03-07', '4 weeks'),
    ],
  },
];

export function getAllAcademicPhases(): AcademicCalendarPhase[] {
  return UNIKL_ACADEMIC_CALENDAR_2027_2028.flatMap((session) => session.phases);
}

export function getAcademicPhasesForDate(date: string): AcademicCalendarPhase[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
  return getAllAcademicPhases().filter(
    (phase) => date >= phase.startDate && date <= phase.endDate
  );
}

export function getAcademicPhaseDatesInMonth(
  year: number,
  monthIndex: number
): Map<string, AcademicCalendarPhase> {
  const result = new Map<string, AcademicCalendarPhase>();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const phases = getAllAcademicPhases();

  for (let day = 1; day <= daysInMonth; day += 1) {
    const iso = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    let winner: AcademicCalendarPhase | null = null;

    for (const phase of phases) {
      if (iso < phase.startDate || iso > phase.endDate) continue;
      if (!winner || PHASE_PRIORITY[phase.kind] > PHASE_PRIORITY[winner.kind]) {
        winner = phase;
      }
    }

    if (winner) {
      result.set(iso, winner);
    }
  }

  return result;
}

function parseIsoParts(dateStr: string): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  return {
    y: parseInt(match[1], 10),
    m: parseInt(match[2], 10),
    d: parseInt(match[3], 10),
  };
}

export function formatAcademicDateRange(startDate: string, endDate: string): string {
  const s = parseIsoParts(startDate);
  const e = parseIsoParts(endDate);
  if (!s || !e) return `${startDate} – ${endDate}`;

  const sMonth = MONTH_SHORT[s.m - 1] ?? '';
  const eMonth = MONTH_SHORT[e.m - 1] ?? '';

  if (startDate === endDate) {
    return `${s.d} ${sMonth} ${s.y}`;
  }
  if (s.y === e.y && s.m === e.m) {
    return `${s.d} – ${e.d} ${sMonth} ${s.y}`;
  }
  if (s.y === e.y) {
    return `${s.d} ${sMonth} – ${e.d} ${eMonth} ${s.y}`;
  }
  return `${s.d} ${sMonth} ${s.y} – ${e.d} ${eMonth} ${e.y}`;
}

export function buildSessionMilestoneEvents(
  sessionId: AcademicSessionId,
  nowIso: string = new Date().toISOString()
): CalendarEvent[] {
  const session = UNIKL_ACADEMIC_CALENDAR_2027_2028.find((s) => s.id === sessionId);
  if (!session) return [];

  return session.phases.map((phase) => ({
    id: `acad-${phase.id}`,
    title: `[UniKL ${session.shortLabel}] ${phase.activity}`,
    type:
      phase.kind === 'exam' || phase.kind === 'revision'
        ? 'Test'
        : phase.kind === 'orientation' || phase.kind === 'registration'
          ? 'Programme'
          : 'Event',
    date: phase.startDate,
    allDay: true,
    notes: `Academic Calendar ${session.code} • ${formatAcademicDateRange(phase.startDate, phase.endDate)} (${phase.durationLabel})`,
    updatedAt: nowIso,
  }));
}

export function mergeMilestoneEventsIdempotently(
  existing: CalendarEvent[],
  incoming: CalendarEvent[]
): { merged: CalendarEvent[]; addedCount: number; updatedCount: number } {
  const incomingById = new Map<string, CalendarEvent>();
  for (const ev of incoming) {
    incomingById.set(ev.id, ev);
  }

  let updatedCount = 0;
  const seen = new Set<string>();
  const merged: CalendarEvent[] = existing.map((ev) => {
    const replacement = incomingById.get(ev.id);
    if (!replacement) return ev;
    seen.add(ev.id);
    updatedCount += 1;
    return replacement;
  });

  let addedCount = 0;
  for (const ev of incoming) {
    if (seen.has(ev.id)) continue;
    merged.push(ev);
    addedCount += 1;
  }

  return { merged, addedCount, updatedCount };
}

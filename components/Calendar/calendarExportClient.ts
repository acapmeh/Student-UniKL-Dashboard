'use client';

import {
  buildGoogleCalendarUrl,
  buildIcsFeed,
  buildSingleItemIcs,
  IcsCalendarItem,
} from '@/lib/icsHelper';
import type { CalendarEvent, ExamPaper, TaskItem } from '@/lib/types';

export function downloadIcsContent(icsContent: string, filename: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename.endsWith('.ics') ? filename : `${filename}.ics`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function slugifyFilename(value: string): string {
  const cleaned = (value || 'unikl-event')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'unikl-event';
}

export function downloadSingleItemIcs(item: IcsCalendarItem): void {
  const ics = buildSingleItemIcs(item);
  const rawTitle =
    item.kind === 'event'
      ? item.event.title
      : item.kind === 'task'
        ? `${item.task.courseCode}-${item.task.title}`
        : `${item.exam.courseCode}-${item.exam.courseName}`;
  downloadIcsContent(ics, `${slugifyFilename(rawTitle)}.ics`);
}

export function downloadFullScheduleIcs(input: {
  events: CalendarEvent[];
  tasks: TaskItem[];
  exams: ExamPaper[];
}): void {
  const ics = buildIcsFeed({
    events: input.events,
    tasks: input.tasks,
    exams: input.exams,
    calendarName: 'UniKL Hub',
  });
  downloadIcsContent(ics, 'unikl-hub-schedule.ics');
}

export function getGoogleCalendarItemUrl(item: IcsCalendarItem): string {
  return buildGoogleCalendarUrl(item);
}

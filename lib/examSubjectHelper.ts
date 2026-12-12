import type { ClassEntry, ExamPaper } from './types';
import { normalizeCourseCode } from './attendanceHelper.js';

export interface TimetableSubjectOption {
  key: string;
  code: string;
  name: string;
  isScheduled: boolean;
  label: string;
}

/**
 * Builds deduplicated, alphabetically sorted exam paper subject options from the user's Timetable.
 */
export function buildTimetableExamOptions(
  classes: ClassEntry[],
  existingExams: ExamPaper[] = []
): TimetableSubjectOption[] {
  const scheduledKeys = new Set(
    (existingExams || [])
      .map((exam) => normalizeCourseCode(exam.courseCode))
      .filter(Boolean)
  );

  const byKey = new Map<string, { key: string; code: string; name: string }>();

  for (const cls of classes || []) {
    const key = normalizeCourseCode(cls.code);
    if (!key) continue;

    const cleanCode = cls.code.trim();
    const cleanName = (cls.subject || '').trim() || cleanCode;
    const existing = byKey.get(key);

    if (!existing) {
      byKey.set(key, { key, code: cleanCode, name: cleanName });
    } else if (existing.name === existing.code && cleanName !== cleanCode) {
      byKey.set(key, { key, code: existing.code, name: cleanName });
    }
  }

  return Array.from(byKey.values())
    .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true, sensitivity: 'base' }))
    .map((item) => {
      const isScheduled = scheduledKeys.has(item.key);
      return {
        key: item.key,
        code: item.code,
        name: item.name,
        isScheduled,
        label: `${item.code} — ${item.name}${isScheduled ? ' (Scheduled)' : ''}`,
      };
    });
}

/**
 * Resolves a selected Timetable subject option by normalized course key.
 */
export function findTimetableExamOption(
  options: TimetableSubjectOption[],
  key: string
): TimetableSubjectOption | null {
  const normalized = normalizeCourseCode(key);
  if (!normalized) return null;
  return options.find((opt) => opt.key === normalized) ?? null;
}

import type { Semester } from './types';
import { mergeLwwCollections } from './offlineSync.js';

const DEFAULT_SAMPLE_SEMESTER_IDS = new Set(['sem-1', 'sem-2', 'sem-3']);

function parseSemesterSortKey(sem: Semester): { group: number; major: number; minor: number } {
  const id = (sem.id || '').trim().toLowerCase();
  const name = (sem.name || '').trim();

  // Pattern: sp-sem-y1-s2 or "Year 1 • Sem 2"
  const spIdMatch = /^sp-sem-y(\d+)-s(\d+)$/.exec(id);
  if (spIdMatch) {
    return {
      group: 1,
      major: parseInt(spIdMatch[1], 10),
      minor: parseInt(spIdMatch[2], 10),
    };
  }

  const yearSemMatch = /year\s*(\d+).*?sem(?:ester)?\s*(\d+)/i.exec(name);
  if (yearSemMatch) {
    return {
      group: 1,
      major: parseInt(yearSemMatch[1], 10),
      minor: parseInt(yearSemMatch[2], 10),
    };
  }

  const semMatch = /sem(?:ester)?\s*(\d+)/i.exec(name);
  if (semMatch) {
    return {
      group: 2,
      major: 0,
      minor: parseInt(semMatch[1], 10),
    };
  }

  return { group: 3, major: 0, minor: 0 };
}

/**
 * Sorts semesters chronologically (e.g. Year 1 Sem 1 -> Year 1 Sem 2 -> Year 1 Sem 3)
 * so "Latest Semester Results" is identical across phone, tablet, and laptop.
 */
export function sortSemestersChronologically(semesters: Semester[]): Semester[] {
  return [...semesters].sort((a, b) => {
    const ka = parseSemesterSortKey(a);
    const kb = parseSemesterSortKey(b);
    if (ka.group !== kb.group) return ka.group - kb.group;
    if (ka.major !== kb.major) return ka.major - kb.major;
    if (ka.minor !== kb.minor) return ka.minor - kb.minor;
    return (a.name || '').localeCompare(b.name || '');
  });
}

/**
 * Reconciles local cached semesters with Supabase remote semesters without letting
 * unedited DEFAULT_RESULTS sample rows (sem-1, sem-2, sem-3) pollute real cloud results.
 */
export function reconcileSemestersWithCloud(
  local: Semester[],
  remote: Semester[],
  sets: {
    pendingUpsertIds: Set<string>;
    pendingDeleteTimestamps?: Map<string, string>;
    hasPendingReplaceAll?: boolean;
  }
): Semester[] {
  if (!remote || remote.length === 0) {
    return sortSemestersChronologically(local);
  }

  const hasPending =
    sets.pendingUpsertIds.size > 0 ||
    (sets.pendingDeleteTimestamps?.size ?? 0) > 0 ||
    Boolean(sets.hasPendingReplaceAll);
  const remoteHasStudyPlan = remote.some((s) => s.id.startsWith('sp-sem-'));

  const cleanedLocal = local.filter((item) => {
    if (sets.pendingUpsertIds.has(item.id)) return true;

    // Strip unedited seeded sample semesters whenever cloud already has real semesters
    const isUneditedSample =
      DEFAULT_SAMPLE_SEMESTER_IDS.has(item.id) && !item.updatedAt;
    if (isUneditedSample) return false;

    // If another device replaced semesters via Study Plan sync and this device has no pending
    // local edits, do not resurrect stale non-study-plan rows deleted by that replace_all.
    if (!hasPending && remoteHasStudyPlan && !item.id.startsWith('sp-sem-')) {
      return false;
    }

    return true;
  });

  const merged = mergeLwwCollections(cleanedLocal, remote, sets);
  return sortSemestersChronologically(merged);
}

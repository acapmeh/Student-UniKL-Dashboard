import { mergeLwwCollections } from './offlineSync.js';

export const DEFAULT_SAMPLE_IDS = {
  classes: new Set(['class-1', 'class-2', 'class-3', 'class-4', 'class-5', 'class-6']),
  tasks: new Set(['task-1', 'task-2', 'task-3', 'task-4']),
  exams: new Set(['exam-1', 'exam-2', 'exam-3']),
  achievements: new Set(['ach-1', 'ach-2', 'ach-3']),
};

export interface CollectionPendingSets {
  pendingUpsertIds: Set<string>;
  pendingDeleteTimestamps: Map<string, string>;
  hasPendingReplaceAll: boolean;
}

/**
 * Strips unedited seeded sample records (no `updatedAt` and no pending local upsert)
 * so migrating to a fresh origin never leaks or uploads sample rows over real cloud data.
 */
export function filterOutUneditedSamples<T extends { id: string; updatedAt?: string }>(
  items: T[],
  defaultSampleIds: Set<string>,
  pendingUpsertIds: Set<string> = new Set()
): T[] {
  return (items || []).filter((item) => {
    if (pendingUpsertIds.has(item.id)) return true;
    const isUneditedSample = defaultSampleIds.has(item.id) && !item.updatedAt;
    return !isUneditedSample;
  });
}

/**
 * Reconciles localStorage items with Supabase cloud records while keeping unedited
 * sample defaults from polluting real student accounts on a newly opened browser origin.
 */
export function reconcileCollectionWithCloud<T extends { id: string; updatedAt?: string }>(
  local: T[],
  remote: T[],
  sets: CollectionPendingSets,
  defaultSampleIds: Set<string>
): T[] {
  if (!remote || remote.length === 0) {
    return local;
  }

  const cleanedLocal = filterOutUneditedSamples(
    local,
    defaultSampleIds,
    sets.pendingUpsertIds
  );

  return mergeLwwCollections(cleanedLocal, remote, sets);
}

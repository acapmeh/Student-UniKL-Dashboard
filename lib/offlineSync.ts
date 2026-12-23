export type SyncEntityType =
  | 'classes'
  | 'semesters'
  | 'tasks'
  | 'achievements'
  | 'exams'
  | 'calendar_events'
  | 'attendance_records'
  | 'finance_items'
  | 'profile'
  | 'study_plan';

export type SyncActionType = 'upsert' | 'delete' | 'replace_all';

export interface SyncOperation {
  opId: string;
  entity: SyncEntityType;
  recordId: string;
  action: SyncActionType;
  payload?: unknown;
  updatedAt: string;
}

export interface TimestampedRecord {
  id: string;
  updatedAt?: string;
}

export interface MergeLwwOptions {
  pendingUpsertIds?: Set<string>;
  pendingDeleteTimestamps?: Map<string, string>;
}

export interface FlushResult {
  syncedCount: number;
  remaining: SyncOperation[];
}

/**
 * Parses an ISO timestamp string into epoch milliseconds, returning 0 for missing/invalid inputs.
 */
export function parseTimestampMs(iso?: string | null): number {
  if (!iso || typeof iso !== 'string') return 0;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

/**
 * Appends a pending sync operation while coalescing multiple edits to the same
 * `(entity, recordId)` so only the most recent update is queued.
 */
export function enqueueSyncOperation(
  queue: SyncOperation[],
  op: SyncOperation
): SyncOperation[] {
  const existingIdx = queue.findIndex(
    (item) => item.entity === op.entity && item.recordId === op.recordId
  );

  if (existingIdx === -1) {
    return [...queue, op];
  }

  const existing = queue[existingIdx];
  const winner =
    parseTimestampMs(op.updatedAt) >= parseTimestampMs(existing.updatedAt)
      ? op
      : existing;

  return queue.map((item, idx) => (idx === existingIdx ? winner : item));
}

/**
 * Resolves a single record conflict deterministically using Last-Write-Wins (`updatedAt`).
 */
export function resolveLwwRecord<T extends TimestampedRecord>(
  local: T | undefined,
  remote: T | undefined
): T | undefined {
  if (!local) return remote;
  if (!remote) return local;
  return parseTimestampMs(local.updatedAt) >= parseTimestampMs(remote.updatedAt)
    ? local
    : remote;
}

/**
 * Merges local and remote collections by `id` using Last-Write-Wins timestamps,
 * preserving offline-created items and honoring offline deletes when newer than remote edits.
 */
export function mergeLwwCollections<T extends TimestampedRecord>(
  localItems: T[],
  remoteItems: T[],
  options: MergeLwwOptions = {}
): T[] {
  const pendingUpsertIds = options.pendingUpsertIds ?? new Set<string>();
  const pendingDeleteTimestamps =
    options.pendingDeleteTimestamps ?? new Map<string, string>();

  const localMap = new Map<string, T>();
  for (const item of localItems) {
    localMap.set(item.id, item);
  }

  const remoteMap = new Map<string, T>();
  for (const item of remoteItems) {
    remoteMap.set(item.id, item);
  }

  const orderedIds: string[] = [];
  const seen = new Set<string>();
  for (const item of localItems) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      orderedIds.push(item.id);
    }
  }
  for (const item of remoteItems) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      orderedIds.push(item.id);
    }
  }

  const merged: T[] = [];
  for (const id of orderedIds) {
    const local = localMap.get(id);
    const remote = remoteMap.get(id);
    const deleteTs = pendingDeleteTimestamps.get(id);

    if (deleteTs !== undefined) {
      const remoteMs = parseTimestampMs(remote?.updatedAt);
      const deleteMs = parseTimestampMs(deleteTs);
      if (!remote || deleteMs >= remoteMs) {
        continue;
      }
      merged.push(remote);
      continue;
    }

    if (local && remote) {
      const winner = resolveLwwRecord(local, remote);
      if (winner) merged.push(winner);
      continue;
    }

    if (remote) {
      merged.push(remote);
      continue;
    }

    if (local && (pendingUpsertIds.has(id) || remoteItems.length === 0)) {
      merged.push(local);
    }
  }

  return merged;
}

/**
 * Extracts pending upsert IDs and delete timestamps for a given entity from a sync queue.
 */
export function extractPendingSyncSets(
  queue: SyncOperation[],
  entity: SyncEntityType
): {
  pendingUpsertIds: Set<string>;
  pendingDeleteTimestamps: Map<string, string>;
  hasPendingReplaceAll: boolean;
} {
  const pendingUpsertIds = new Set<string>();
  const pendingDeleteTimestamps = new Map<string, string>();
  let hasPendingReplaceAll = false;

  for (const op of queue) {
    if (op.entity !== entity) continue;
    if (op.action === 'replace_all') {
      hasPendingReplaceAll = true;
    } else if (op.action === 'upsert') {
      pendingUpsertIds.add(op.recordId);
    } else if (op.action === 'delete') {
      pendingDeleteTimestamps.set(op.recordId, op.updatedAt);
    }
  }

  return { pendingUpsertIds, pendingDeleteTimestamps, hasPendingReplaceAll };
}

/**
 * Flushes queued sync operations in order when online, retaining any failed operation
 * and subsequent items for automatic retry on the next online pass.
 */
export async function flushSyncQueue(
  queue: SyncOperation[],
  executor: (op: SyncOperation) => Promise<void>,
  isOnline: boolean
): Promise<FlushResult> {
  if (!isOnline || queue.length === 0) {
    return { syncedCount: 0, remaining: [...queue] };
  }

  let syncedCount = 0;
  for (let i = 0; i < queue.length; i++) {
    try {
      await executor(queue[i]);
      syncedCount++;
    } catch {
      return {
        syncedCount,
        remaining: queue.slice(i),
      };
    }
  }

  return { syncedCount, remaining: [] };
}

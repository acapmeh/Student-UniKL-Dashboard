import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enqueueSyncOperation,
  resolveLwwRecord,
  mergeLwwCollections,
  flushSyncQueue,
} from '../.tmp-test/lib/offlineSync.js';

test('enqueueSyncOperation coalesces repeated offline edits to the same entity and recordId keeping the newest update', () => {
  let queue = [];
  queue = enqueueSyncOperation(queue, {
    opId: 'op-1',
    entity: 'classes',
    recordId: 'class-1',
    action: 'upsert',
    payload: { id: 'class-1', room: 'Room A' },
    updatedAt: '2026-12-04T10:00:00.000Z',
  });
  queue = enqueueSyncOperation(queue, {
    opId: 'op-2',
    entity: 'classes',
    recordId: 'class-1',
    action: 'upsert',
    payload: { id: 'class-1', room: 'Room B' },
    updatedAt: '2026-12-04T10:05:00.000Z',
  });
  queue = enqueueSyncOperation(queue, {
    opId: 'op-3',
    entity: 'semesters',
    recordId: 'sem-1',
    action: 'upsert',
    payload: { id: 'sem-1', name: 'Semester 1' },
    updatedAt: '2026-12-04T10:06:00.000Z',
  });

  assert.equal(queue.length, 2);
  assert.equal(queue[0].payload.room, 'Room B');
  assert.equal(queue[0].updatedAt, '2026-12-04T10:05:00.000Z');
  assert.equal(queue[1].entity, 'semesters');
});

test('resolveLwwRecord deterministically picks whichever record has the most recent updatedAt timestamp', () => {
  const olderRemote = {
    id: 'sem-1',
    name: 'Semester 1 (Old)',
    updatedAt: '2026-12-04T09:00:00.000Z',
  };
  const newerLocal = {
    id: 'sem-1',
    name: 'Semester 1 (Edited Offline)',
    updatedAt: '2026-12-04T09:30:00.000Z',
  };
  assert.deepEqual(resolveLwwRecord(newerLocal, olderRemote), newerLocal);

  const newerRemote = {
    id: 'sem-1',
    name: 'Semester 1 (Edited Elsewhere)',
    updatedAt: '2026-12-04T10:00:00.000Z',
  };
  assert.deepEqual(resolveLwwRecord(newerLocal, newerRemote), newerRemote);
});

test('mergeLwwCollections resolves item conflicts, preserves offline creations, and honors newer offline deletes', () => {
  const local = [
    { id: 'c1', room: 'Local Newer', updatedAt: '2026-12-04T12:00:00.000Z' },
    { id: 'c2', room: 'Local Older', updatedAt: '2026-12-04T08:00:00.000Z' },
    { id: 'c-new', room: 'Created Offline', updatedAt: '2026-12-04T12:10:00.000Z' },
  ];
  const remote = [
    { id: 'c1', room: 'Remote Older', updatedAt: '2026-12-04T10:00:00.000Z' },
    { id: 'c2', room: 'Remote Newer', updatedAt: '2026-12-04T11:00:00.000Z' },
    { id: 'c-del', room: 'Deleted Offline', updatedAt: '2026-12-04T09:00:00.000Z' },
  ];

  const merged = mergeLwwCollections(local, remote, {
    pendingUpsertIds: new Set(['c1', 'c-new']),
    pendingDeleteTimestamps: new Map([['c-del', '2026-12-04T12:15:00.000Z']]),
  });

  const byId = Object.fromEntries(merged.map((item) => [item.id, item]));
  assert.equal(byId.c1.room, 'Local Newer');
  assert.equal(byId.c2.room, 'Remote Newer');
  assert.equal(byId['c-new'].room, 'Created Offline');
  assert.equal(byId['c-del'], undefined);
});

test('flushSyncQueue skips when offline and flushes pending edits when online while retaining failed ops', async () => {
  const ops = [
    {
      opId: 'op-1',
      entity: 'classes',
      recordId: 'c1',
      action: 'upsert',
      payload: { id: 'c1' },
      updatedAt: '2026-12-04T10:00:00.000Z',
    },
    {
      opId: 'op-2',
      entity: 'tasks',
      recordId: 't1',
      action: 'upsert',
      payload: { id: 't1' },
      updatedAt: '2026-12-04T10:01:00.000Z',
    },
  ];

  // Offline: nothing executes
  let calls = 0;
  const offlineRes = await flushSyncQueue(
    ops,
    async () => {
      calls++;
    },
    false
  );
  assert.equal(calls, 0);
  assert.equal(offlineRes.syncedCount, 0);
  assert.equal(offlineRes.remaining.length, 2);

  // Online with second op failing: first succeeds and is removed, second remains queued
  const executed = [];
  const partialRes = await flushSyncQueue(
    ops,
    async (op) => {
      executed.push(op.opId);
      if (op.opId === 'op-2') {
        throw new Error('Network interrupted');
      }
    },
    true
  );
  assert.deepEqual(executed, ['op-1', 'op-2']);
  assert.equal(partialRes.syncedCount, 1);
  assert.equal(partialRes.remaining.length, 1);
  assert.equal(partialRes.remaining[0].opId, 'op-2');

  // Retry remaining online: drains queue completely
  const finalRes = await flushSyncQueue(partialRes.remaining, async () => {}, true);
  assert.equal(finalRes.syncedCount, 1);
  assert.equal(finalRes.remaining.length, 0);
});

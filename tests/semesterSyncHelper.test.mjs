import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sortSemestersChronologically,
  reconcileSemestersWithCloud,
} from '../.tmp-test/lib/semesterSyncHelper.js';

const emptySets = {
  pendingUpsertIds: new Set(),
  pendingDeleteTimestamps: new Map(),
  hasPendingReplaceAll: false,
};

test('sortSemestersChronologically orders Study Plan semesters deterministically regardless of DB scan order', () => {
  const unordered = [
    { id: 'sp-sem-y1-s2', name: 'Year 1 • Sem 2', subjects: [] },
    { id: 'sp-sem-y1-s3', name: 'Year 1 • Sem 3', subjects: [] },
    { id: 'sp-sem-y1-s1', name: 'Year 1 • Sem 1', subjects: [] },
  ];

  const sorted = sortSemestersChronologically(unordered);
  assert.deepEqual(
    sorted.map((s) => s.id),
    ['sp-sem-y1-s1', 'sp-sem-y1-s2', 'sp-sem-y1-s3']
  );
});

test('reconcileSemestersWithCloud strips unedited DEFAULT_RESULTS sample semesters when cloud has real data', () => {
  const freshPhoneLocal = [
    { id: 'sem-1', name: 'Semester 1 (Sept 2023)', subjects: [] },
    { id: 'sem-2', name: 'Semester 2 (Feb 2024)', subjects: [] },
    { id: 'sem-3', name: 'Semester 3 (Sept 2024)', subjects: [] },
  ];
  const remote = [
    { id: 'sp-sem-y1-s2', name: 'Year 1 • Sem 2', subjects: [], updatedAt: '2026-12-07T10:59:32.212Z' },
    { id: 'sp-sem-y1-s1', name: 'Year 1 • Sem 1', subjects: [], updatedAt: '2026-12-05T13:54:27.082Z' },
  ];

  const reconciled = reconcileSemestersWithCloud(freshPhoneLocal, remote, emptySets);
  assert.deepEqual(
    reconciled.map((s) => s.id),
    ['sp-sem-y1-s1', 'sp-sem-y1-s2']
  );
});

test('reconcileSemestersWithCloud preserves locally edited semesters that have pending sync operations', () => {
  const localWithPending = [
    { id: 'sem-1', name: 'Semester 1 (Sept 2023)', subjects: [], updatedAt: '2026-12-12T10:00:00.000Z' },
    { id: 'sem-custom-1', name: 'Custom Sem', subjects: [], updatedAt: '2026-12-12T10:05:00.000Z' },
  ];
  const remote = [
    { id: 'sp-sem-y1-s1', name: 'Year 1 • Sem 1', subjects: [], updatedAt: '2026-12-05T13:54:27.082Z' },
  ];

  const reconciled = reconcileSemestersWithCloud(localWithPending, remote, {
    pendingUpsertIds: new Set(['sem-custom-1']),
    pendingDeleteTimestamps: new Map(),
    hasPendingReplaceAll: false,
  });
  assert.ok(reconciled.some((s) => s.id === 'sem-custom-1'));
  assert.ok(reconciled.some((s) => s.id === 'sp-sem-y1-s1'));
});

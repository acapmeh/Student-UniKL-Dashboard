import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SAMPLE_IDS,
  filterOutUneditedSamples,
  reconcileCollectionWithCloud,
} from '../.tmp-test/lib/cloudReconcileHelper.js';

const emptySets = {
  pendingUpsertIds: new Set(),
  pendingDeleteTimestamps: new Map(),
  hasPendingReplaceAll: false,
};

test('DEFAULT_SAMPLE_IDS covers seeded classes, tasks, exams, and achievements', () => {
  assert.ok(DEFAULT_SAMPLE_IDS.classes.has('class-1'));
  assert.ok(DEFAULT_SAMPLE_IDS.tasks.has('task-1'));
  assert.ok(DEFAULT_SAMPLE_IDS.exams.has('exam-1'));
  assert.ok(DEFAULT_SAMPLE_IDS.achievements.has('ach-1'));
});

test('reconcileCollectionWithCloud strips unedited default samples on fresh Vercel origin when cloud data exists', () => {
  const freshLocalClasses = [
    { id: 'class-1', code: 'CSD 201', subject: 'Sample', day: 0, startTime: '08:00', endTime: '10:00', room: '1.1', lecturer: 'X', color: '#fff' },
    { id: 'class-2', code: 'CSD 202', subject: 'Sample 2', day: 1, startTime: '08:00', endTime: '10:00', room: '1.2', lecturer: 'Y', color: '#fff' },
  ];
  const remoteClasses = [
    { id: 'sp-class-1', code: 'IKB 10304', subject: 'IT Security', day: 0, startTime: '09:00', endTime: '11:00', room: '3.12', lecturer: 'Madam Delina', color: '#93c5fd', updatedAt: '2026-12-10T01:00:00.000Z' },
  ];

  const merged = reconcileCollectionWithCloud(
    freshLocalClasses,
    remoteClasses,
    emptySets,
    DEFAULT_SAMPLE_IDS.classes
  );

  assert.equal(merged.length, 1);
  assert.equal(merged[0].id, 'sp-class-1');
});

test('filterOutUneditedSamples stops unedited sample tasks/exams from uploading into an empty user cloud table', () => {
  const localMixedTasks = [
    { id: 'task-1', title: 'Sample Task 1', courseCode: 'CSD 201', type: 'Lab Report', dueDate: '2026-12-15', status: 'Pending' },
    { id: 'task-179700', title: 'Real Offline Task', courseCode: 'IKB 10304', type: 'Quiz', dueDate: '2026-12-16', status: 'Pending', updatedAt: '2026-12-13T08:00:00.000Z' },
  ];

  const filtered = filterOutUneditedSamples(
    localMixedTasks,
    DEFAULT_SAMPLE_IDS.tasks,
    new Set()
  );

  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'task-179700');
});

test('reconcileCollectionWithCloud preserves edited sample records that have updatedAt or pending upserts', () => {
  const editedSample = [
    { id: 'exam-1', courseCode: 'CSD 201', courseName: 'Edited Exam', examDate: '2026-12-20', startTime: '09:00', endTime: '12:00', venue: 'Hall 1', updatedAt: '2026-12-13T09:00:00.000Z' },
  ];
  const remoteExams = [
    { id: 'exam-9', courseCode: 'IKB 10304', courseName: 'IT Security', examDate: '2026-12-22', startTime: '09:00', endTime: '12:00', venue: 'Hall 2', updatedAt: '2026-12-10T09:00:00.000Z' },
  ];

  const merged = reconcileCollectionWithCloud(
    editedSample,
    remoteExams,
    { ...emptySets, pendingUpsertIds: new Set(['exam-1']) },
    DEFAULT_SAMPLE_IDS.exams
  );

  assert.equal(merged.length, 2);
  assert.ok(merged.some((e) => e.id === 'exam-1'));
  assert.ok(merged.some((e) => e.id === 'exam-9'));
});

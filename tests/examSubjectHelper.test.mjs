import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTimetableExamOptions,
  findTimetableExamOption,
} from '../.tmp-test/lib/examSubjectHelper.js';

const sampleClasses = [
  {
    id: 'c1',
    code: 'IKB 10304',
    subject: 'IT Security',
    lecturer: 'Madam Delina',
    room: '3.12',
    day: 0,
    startTime: '09:00',
    endTime: '11:00',
    color: '#93c5fd',
  },
  {
    id: 'c2',
    code: 'ikb10304',
    subject: 'IT Security (Tutorial)',
    lecturer: 'Madam Delina',
    room: '3.14',
    day: 2,
    startTime: '14:00',
    endTime: '15:00',
    color: '#93c5fd',
  },
  {
    id: 'c3',
    code: 'EHB 20403',
    subject: 'Financial Market & Institutions',
    lecturer: 'Dr. Ali',
    room: '2.08',
    day: 1,
    startTime: '10:00',
    endTime: '12:00',
    color: '#86efac',
  },
  {
    id: 'c4',
    code: '   ',
    subject: 'Blank code entry',
    lecturer: '',
    room: '',
    day: 3,
    startTime: '08:00',
    endTime: '09:00',
    color: '#fca5a5',
  },
];

const existingExams = [
  {
    id: 'ex-1',
    courseCode: 'IKB10304',
    courseName: 'IT Security',
    examDate: '2026-12-20',
    startTime: '09:00',
    endTime: '12:00',
    venue: 'Exam Hall 1',
  },
];

test('buildTimetableExamOptions deduplicates repeated timetable classes, sorts alphabetically, and tags scheduled papers', () => {
  const options = buildTimetableExamOptions(sampleClasses, existingExams);

  assert.equal(options.length, 2);
  assert.deepEqual(options[0], {
    key: 'EHB20403',
    code: 'EHB 20403',
    name: 'Financial Market & Institutions',
    isScheduled: false,
    label: 'EHB 20403 — Financial Market & Institutions',
  });
  assert.deepEqual(options[1], {
    key: 'IKB10304',
    code: 'IKB 10304',
    name: 'IT Security',
    isScheduled: true,
    label: 'IKB 10304 — IT Security (Scheduled)',
  });
});

test('buildTimetableExamOptions returns empty list when timetable has no classes', () => {
  assert.deepEqual(buildTimetableExamOptions([], existingExams), []);
});

test('findTimetableExamOption resolves options by normalized key safely', () => {
  const options = buildTimetableExamOptions(sampleClasses, existingExams);
  assert.equal(findTimetableExamOption(options, 'ikb 10304')?.name, 'IT Security');
  assert.equal(findTimetableExamOption(options, 'UNKNOWN'), null);
  assert.equal(findTimetableExamOption(options, ''), null);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getNextOrLiveClass,
  sortAndGroupTasks,
  getWeekdayDateInfo,
} from '../.tmp-test/lib/dashboardHelper.js';

const CLASSES = [
  {
    id: 'c1',
    code: 'IEB20603',
    subject: 'Database Management Systems',
    lecturer: 'Madam Jawahir',
    room: 'Online MS Teams',
    isOnline: true,
    day: 4, // Friday
    startTime: '09:30',
    endTime: '11:00',
    color: '#93c5fd',
  },
  {
    id: 'c2',
    code: 'WKD10201',
    subject: 'Korean Language 2',
    lecturer: 'Sir Fazrul',
    room: 'CCM-4-13',
    isOnline: false,
    day: 4, // Friday
    startTime: '15:00',
    endTime: '17:00',
    color: '#3b82f6',
  },
];

test('getNextOrLiveClass returns live class during session, next upcoming class before session, and null after last class', () => {
  // Friday 2026-12-04 08:45 -> upcoming IEB20603 in 45m
  const morning = new Date(2026, 11, 4, 8, 45, 0);
  const res1 = getNextOrLiveClass(CLASSES, morning);
  assert.equal(res1?.state, 'upcoming');
  assert.equal(res1?.entry.id, 'c1');
  assert.match(res1?.label || '', /45m/);

  // Friday 2026-12-04 10:00 -> LIVE IEB20603 (1h left)
  const during = new Date(2026, 11, 4, 10, 0, 0);
  const res2 = getNextOrLiveClass(CLASSES, during);
  assert.equal(res2?.state, 'live');
  assert.equal(res2?.entry.id, 'c1');
  assert.match(res2?.label || '', /LIVE/);

  // Friday 2026-12-04 12:00 -> upcoming WKD10201 at 3:00 PM
  const noon = new Date(2026, 11, 4, 12, 0, 0);
  const res3 = getNextOrLiveClass(CLASSES, noon);
  assert.equal(res3?.state, 'upcoming');
  assert.equal(res3?.entry.id, 'c2');
  assert.match(res3?.label || '', /3:00 PM/);

  // Friday 2026-12-04 18:00 -> no more classes
  assert.equal(getNextOrLiveClass(CLASSES, new Date(2026, 11, 4, 18, 0, 0)), null);
  // Weekend -> null
  assert.equal(getNextOrLiveClass(CLASSES, new Date(2026, 11, 5, 10, 0, 0)), null);
  // SSR null clock -> null
  assert.equal(getNextOrLiveClass(CLASSES, null), null);
});

test('sortAndGroupTasks sorts pending tasks by nearest due date and groups into dueThisWeek, upcoming, and submitted', () => {
  const now = new Date(2026, 11, 4, 12, 0, 0); // 2026-12-04
  const tasks = [
    {
      id: 't-11d',
      title: 'Infographic Business Statistic',
      courseCode: 'CSD 201',
      type: 'Assignment',
      dueDate: '2026-12-15',
      weightage: 20,
      status: 'Pending',
    },
    {
      id: 't-6d',
      title: 'Database Assignment',
      courseCode: 'IEB20603',
      type: 'Assignment',
      dueDate: '2026-12-10',
      weightage: 15,
      status: 'Pending',
    },
    {
      id: 't-2d',
      title: 'Quiz 3',
      courseCode: 'WKD10201',
      type: 'Quiz',
      dueDate: '2026-12-06',
      weightage: 5,
      status: 'Pending',
    },
    {
      id: 't-done',
      title: 'Lab 1',
      courseCode: 'CSD 201',
      type: 'Lab Report',
      dueDate: '2026-12-02',
      weightage: 10,
      status: 'Submitted',
    },
  ];

  const byDue = sortAndGroupTasks(tasks, now, 'dueDate');
  assert.deepEqual(
    byDue.dueThisWeek.map((t) => t.id),
    ['t-2d', 't-6d']
  );
  assert.deepEqual(
    byDue.upcoming.map((t) => t.id),
    ['t-11d']
  );
  assert.deepEqual(
    byDue.submitted.map((t) => t.id),
    ['t-done']
  );

  const byWeight = sortAndGroupTasks(tasks, now, 'weightage');
  assert.deepEqual(
    byWeight.dueThisWeek.map((t) => t.id),
    ['t-6d', 't-2d']
  );
});

test('getWeekdayDateInfo computes Mon-Fri calendar dates for the current week and marks real today', () => {
  // Friday Dec 4, 2026
  const fri = new Date(2026, 11, 4, 15, 0, 0);
  const monInfo = getWeekdayDateInfo(0, fri);
  const friInfo = getWeekdayDateInfo(4, fri);

  assert.equal(monInfo.dayNumber, 30); // Nov 30, 2026
  assert.equal(monInfo.isToday, false);
  assert.equal(friInfo.dayNumber, 4); // Dec 4, 2026
  assert.equal(friInfo.isToday, true);
  assert.equal(friInfo.shortDate, '4 Dec');
});

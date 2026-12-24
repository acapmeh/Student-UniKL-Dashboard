import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CALENDAR_TYPE_COLORS,
  buildMonthGrid,
  expandEventDateRange,
  getAgendaForDate,
  getMarkedDates,
  getMultiDaySpanInfo,
  formatEventTimeLabel,
  validateCalendarEvent,
} from '../.tmp-test/lib/calendarHelper.js';

test('CALENDAR_TYPE_COLORS defines expected hex colors for event types, Task, and Exam', () => {
  assert.equal(CALENDAR_TYPE_COLORS.Event, '#3B82F6');
  assert.equal(CALENDAR_TYPE_COLORS.Programme, '#10B981');
  assert.equal(CALENDAR_TYPE_COLORS.Test, '#F43F5E');
  assert.equal(CALENDAR_TYPE_COLORS.Assignment, '#F59E0B');
  assert.equal(CALENDAR_TYPE_COLORS.Other, '#8B5CF6');
  assert.equal(CALENDAR_TYPE_COLORS.Task, '#F97316');
  assert.equal(CALENDAR_TYPE_COLORS.Exam, '#EF4444');
});

test('buildMonthGrid builds a 42-cell Sunday-first grid with accurate inMonth and isToday flags', () => {
  // December 2026: Dec 1 is a Tuesday (day 2), so Nov 29 (Sun) and Nov 30 (Mon) lead the grid
  const today = new Date(2026, 11, 5, 10, 30, 0); // 2026-12-05
  const grid = buildMonthGrid(2026, 11, today);

  assert.equal(grid.length, 42);
  assert.deepEqual(grid[0], {
    date: '2026-11-29',
    day: 29,
    inMonth: false,
    isToday: false,
  });
  assert.deepEqual(grid[2], {
    date: '2026-12-01',
    day: 1,
    inMonth: true,
    isToday: false,
  });

  const dec5 = grid.find((c) => c.date === '2026-12-05');
  assert.ok(dec5);
  assert.equal(dec5.day, 5);
  assert.equal(dec5.inMonth, true);
  assert.equal(dec5.isToday, true);

  const dec31 = grid.find((c) => c.date === '2026-12-31');
  assert.ok(dec31);
  assert.equal(dec31.inMonth, true);

  assert.equal(grid[41].date, '2027-01-09');
  assert.equal(grid[41].inMonth, false);
});

test('getAgendaForDate merges events, pending tasks, and exams, excludes Submitted tasks, and sorts all-day first then ascending time', () => {
  const events = [
    {
      id: 'ev-timed-late',
      title: 'Club Meeting',
      type: 'Programme',
      date: '2026-12-15',
      allDay: false,
      startTime: '14:00',
      endTime: '15:30',
      location: 'Student Lounge',
    },
    {
      id: 'ev-allday',
      title: 'UniKL Open Day',
      type: 'Event',
      date: '2026-12-15',
      allDay: true,
    },
    {
      id: 'ev-other-day',
      title: 'Different Day',
      type: 'Other',
      date: '2026-12-16',
      allDay: true,
    },
  ];

  const tasks = [
    {
      id: 't-pending',
      title: 'Lab 4 Submission',
      courseCode: 'CSD 201',
      type: 'Lab Report',
      dueDate: '2026-12-15',
      dueTime: '23:59',
      status: 'Pending',
    },
    {
      id: 't-submitted',
      title: 'Completed Quiz',
      courseCode: 'INE 301',
      type: 'Quiz',
      dueDate: '2026-12-15',
      dueTime: '12:00',
      status: 'Submitted',
    },
  ];

  const exams = [
    {
      id: 'ex-1',
      courseCode: 'CSD 201',
      courseName: 'Data Structures & Algorithms',
      examDate: '2026-12-15',
      startTime: '09:00',
      endTime: '12:00',
      venue: 'Exam Hall 2',
      seatNumber: 'C-12',
    },
  ];

  const agenda = getAgendaForDate('2026-12-15', events, tasks, exams);
  assert.equal(agenda.length, 4);

  // Order: All-day event -> 09:00 exam -> 14:00 event -> 23:59 pending task
  assert.equal(agenda[0].source, 'event');
  assert.equal(agenda[0].title, 'UniKL Open Day');
  assert.equal(agenda[0].readOnly, false);
  assert.equal(agenda[0].href, undefined);
  assert.equal(agenda[0].color, CALENDAR_TYPE_COLORS.Event);
  assert.equal(agenda[0].event?.id, 'ev-allday');

  assert.equal(agenda[1].source, 'exam');
  assert.equal(agenda[1].readOnly, true);
  assert.equal(agenda[1].href, '/');
  assert.equal(agenda[1].color, CALENDAR_TYPE_COLORS.Exam);

  assert.equal(agenda[2].source, 'event');
  assert.equal(agenda[2].title, 'Club Meeting');
  assert.equal(agenda[2].color, CALENDAR_TYPE_COLORS.Programme);
  assert.match(agenda[2].subtitle, /Student Lounge/);

  assert.equal(agenda[3].source, 'task');
  assert.equal(agenda[3].title, 'CSD 201 · Lab 4 Submission');
  assert.equal(agenda[3].readOnly, true);
  assert.equal(agenda[3].href, '/tasks');
  assert.equal(agenda[3].color, CALENDAR_TYPE_COLORS.Task);

  // Submitted task excluded
  assert.equal(agenda.some((item) => item.title.includes('Completed Quiz')), false);
});

test('getMarkedDates collects dates from events, pending tasks, and exams while excluding Submitted tasks', () => {
  const marked = getMarkedDates(
    [{ id: 'e1', title: 'Talk', type: 'Event', date: '2026-12-05', allDay: true }],
    [
      {
        id: 't1',
        title: 'Pending Task',
        courseCode: 'CSD 201',
        type: 'Assignment',
        dueDate: '2026-12-08',
        status: 'Pending',
      },
      {
        id: 't2',
        title: 'Done Task',
        courseCode: 'CSD 201',
        type: 'Quiz',
        dueDate: '2026-12-09',
        status: 'Submitted',
      },
    ],
    [
      {
        id: 'ex1',
        courseCode: 'BUS 201',
        courseName: 'Technopreneurship',
        examDate: '2026-12-21',
        startTime: '14:30',
        endTime: '17:30',
        venue: 'Hall 1',
      },
    ]
  );

  assert.equal(marked.has('2026-12-05'), true);
  assert.equal(marked.has('2026-12-08'), true);
  assert.equal(marked.has('2026-12-09'), false);
  assert.equal(marked.has('2026-12-21'), true);
  assert.equal(marked.size, 3);
});

test('formatEventTimeLabel formats all-day and timed ranges cleanly', () => {
  assert.equal(formatEventTimeLabel({ allDay: true }), 'All day');
  assert.equal(
    formatEventTimeLabel({ allDay: false, startTime: '09:30', endTime: '11:00' }),
    '9:30 AM – 11:00 AM'
  );
  assert.equal(
    formatEventTimeLabel({ allDay: false, startTime: '14:15' }),
    '2:15 PM'
  );
});

test('validateCalendarEvent validates title, date, and timed event start/end ordering', () => {
  assert.deepEqual(
    validateCalendarEvent({
      title: 'Hackathon Briefing',
      date: '2026-12-10',
      allDay: true,
    }),
    []
  );

  assert.deepEqual(
    validateCalendarEvent({
      title: 'Midterm Test',
      date: '2026-12-10',
      allDay: false,
      startTime: '10:00',
      endTime: '12:00',
    }),
    []
  );

  const missingTitleDate = validateCalendarEvent({ title: '   ', date: '10-12-2026', allDay: true });
  assert.equal(missingTitleDate.length, 2);

  const missingTimes = validateCalendarEvent({ title: 'Lab', date: '2026-12-10', allDay: false });
  assert.equal(missingTimes.length, 2);

  const invalidOrder = validateCalendarEvent({
    title: 'Lab',
    date: '2026-12-10',
    allDay: false,
    startTime: '14:00',
    endTime: '13:00',
  });
  assert.equal(invalidOrder.length, 1);

  const equalTimes = validateCalendarEvent({
    title: 'Lab',
    date: '2026-12-10',
    allDay: false,
    startTime: '14:00',
    endTime: '14:00',
  });
  assert.equal(equalTimes.length, 1);

  const invalidEndDate = validateCalendarEvent({
    title: 'Camp',
    date: '2026-12-24',
    endDate: '2026-12-22',
    allDay: true,
  });
  assert.equal(invalidEndDate.length, 1);
  assert.match(invalidEndDate[0], /Date end must be on or after Date start/);

  assert.deepEqual(
    validateCalendarEvent({
      title: 'Camp',
      date: '2026-12-24',
      endDate: '2026-12-24',
      allDay: true,
    }),
    []
  );
  assert.deepEqual(
    validateCalendarEvent({
      title: 'Camp',
      date: '2026-12-24',
      endDate: '2026-12-26',
      allDay: true,
    }),
    []
  );
});

test('multi-day events expand across dates, mark every day on grid, and show Day X of Y in agenda', () => {
  assert.deepEqual(expandEventDateRange('2026-12-24'), ['2026-12-24']);
  assert.deepEqual(expandEventDateRange('2026-12-24', '2026-12-22'), ['2026-12-24']);
  assert.deepEqual(expandEventDateRange('2026-12-24', '2026-12-26'), [
    '2026-12-24',
    '2026-12-25',
    '2026-12-26',
  ]);
  assert.equal(expandEventDateRange('2026-12-28', '2027-01-03').length, 7);

  const campEvent = {
    id: 'ev-camp',
    title: 'Leadership Camp',
    type: 'Programme',
    date: '2026-12-24',
    endDate: '2026-12-26',
    allDay: true,
    location: 'Hulu Langat',
  };

  const marked = getMarkedDates([campEvent], [], []);
  assert.ok(marked.has('2026-12-24'));
  assert.ok(marked.has('2026-12-25'));
  assert.ok(marked.has('2026-12-26'));
  assert.equal(marked.has('2026-12-27'), false);

  assert.deepEqual(getMultiDaySpanInfo('2026-12-25', campEvent), {
    dayNumber: 2,
    totalDays: 3,
  });
  assert.equal(getMultiDaySpanInfo('2026-12-27', campEvent), null);

  const day1 = getAgendaForDate('2026-12-24', [campEvent], [], []);
  const day2 = getAgendaForDate('2026-12-25', [campEvent], [], []);
  const day3 = getAgendaForDate('2026-12-26', [campEvent], [], []);
  const day4 = getAgendaForDate('2026-12-27', [campEvent], [], []);

  assert.equal(day1.length, 1);
  assert.match(day1[0].subtitle, /Day 1 of 3/);
  assert.equal(day2.length, 1);
  assert.match(day2[0].subtitle, /Day 2 of 3/);
  assert.equal(day3.length, 1);
  assert.match(day3[0].subtitle, /Day 3 of 3/);
  assert.equal(day4.length, 0);
});

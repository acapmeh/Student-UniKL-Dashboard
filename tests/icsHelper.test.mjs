import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeIcsText,
  foldIcsLine,
  buildVEventFromCalendarEvent,
  buildVEventFromTask,
  buildVEventFromExam,
  buildIcsFeed,
  buildSingleItemIcs,
  buildGoogleCalendarUrl,
  buildCalendarSubscriptionUrls,
} from '../.tmp-test/lib/icsHelper.js';

const NOW_ISO = '2026-12-06T07:00:00.000Z';

test('escapeIcsText escapes backslash, semicolon, comma, and newlines per RFC 5545', () => {
  assert.equal(
    escapeIcsText('Lab; Room, 4\\B\nBring laptop'),
    'Lab\\; Room\\, 4\\\\B\\nBring laptop'
  );
  assert.equal(escapeIcsText('Line1\r\nLine2'), 'Line1\\nLine2');
});

test('foldIcsLine folds lines exceeding 75 octets using CRLF + single space', () => {
  const longLine = 'DESCRIPTION:' + 'a'.repeat(150);
  const folded = foldIcsLine(longLine);
  const segments = folded.split('\r\n');
  assert.ok(segments.length >= 3);
  assert.ok(Buffer.byteLength(segments[0], 'utf8') <= 75);
  assert.ok(segments[1].startsWith(' '));
  assert.ok(Buffer.byteLength(segments[1], 'utf8') <= 75);
  assert.equal(folded.replace(/\r\n /g, ''), longLine);
});

test('buildVEventFromCalendarEvent converts MYT timed event to UTC with 1d and 1h VALARMs', () => {
  const event = {
    id: 'ev-101',
    title: 'FYP Proposal Defence; Group A',
    type: 'Programme',
    date: '2026-12-15',
    allDay: false,
    startTime: '14:00',
    endTime: '15:30',
    location: 'Dewan Gemilang, Level 2',
    notes: 'Bring slides\nand rubric',
    updatedAt: '2026-12-06T06:30:00.000Z',
  };

  const lines = buildVEventFromCalendarEvent(event, NOW_ISO);
  const block = lines.join('\r\n');

  assert.ok(lines.includes('BEGIN:VEVENT'));
  assert.ok(lines.includes('END:VEVENT'));
  assert.ok(lines.includes('UID:unikl-event-ev-101@student-unikl-dashboard.netlify.app'));
  assert.ok(lines.includes('DTSTART:20261215T060000Z'));
  assert.ok(lines.includes('DTEND:20261215T073000Z'));
  assert.ok(block.includes('SUMMARY:FYP Proposal Defence\\; Group A'));
  assert.ok(block.includes('LOCATION:Dewan Gemilang\\, Level 2'));
  assert.ok(block.includes('DESCRIPTION:Programme\\nBring slides\\nand rubric'));
  assert.ok(block.includes('TRIGGER:-P1D'));
  assert.ok(block.includes('TRIGGER:-PT1H'));
});

test('buildVEventFromCalendarEvent handles all-day date rollover cleanly with -P1D and PT8H alarms', () => {
  const event = {
    id: 'ev-nye',
    title: 'Semester Orientation',
    type: 'Event',
    date: '2026-12-31',
    allDay: true,
  };

  const lines = buildVEventFromCalendarEvent(event, NOW_ISO);
  const block = lines.join('\r\n');

  assert.ok(lines.includes('DTSTART;VALUE=DATE:20261231'));
  assert.ok(lines.includes('DTEND;VALUE=DATE:20270101'));
  assert.ok(block.includes('TRIGGER:-P1D'));
  assert.ok(block.includes('TRIGGER:PT8H'));
});

test('buildVEventFromTask handles timed due dates and untimed all-day due dates', () => {
  const timedTask = {
    id: 'task-1',
    title: 'Database ERD Report',
    courseCode: 'CSD 201',
    type: 'Assignment',
    dueDate: '2026-12-18',
    dueTime: '23:59',
    weightage: 20,
    status: 'Pending',
    notes: 'Submit PDF on VLE',
  };

  const timedBlock = buildVEventFromTask(timedTask, NOW_ISO).join('\r\n');
  assert.ok(timedBlock.includes('UID:unikl-task-task-1@student-unikl-dashboard.netlify.app'));
  assert.ok(timedBlock.includes('SUMMARY:[Assignment] CSD 201 · Database ERD Report'));
  assert.ok(timedBlock.includes('DTSTART:20261218T145900Z'));
  assert.ok(timedBlock.includes('DTEND:20261218T155900Z'));
  assert.ok(timedBlock.includes('TRIGGER:-P1D'));
  assert.ok(timedBlock.includes('TRIGGER:-PT1H'));

  const untimedTask = {
    id: 'task-2',
    title: 'Quiz 2 Revision',
    courseCode: 'BUS 201',
    type: 'Quiz',
    dueDate: '2026-12-20',
    status: 'Pending',
  };
  const untimedBlock = buildVEventFromTask(untimedTask, NOW_ISO).join('\r\n');
  assert.ok(untimedBlock.includes('DTSTART;VALUE=DATE:20261220'));
  assert.ok(untimedBlock.includes('DTEND;VALUE=DATE:20261221'));
  assert.ok(untimedBlock.includes('TRIGGER:PT8H'));
});

test('buildVEventFromExam converts MYT exam window to UTC and formats venue and seat', () => {
  const exam = {
    id: 'exam-9',
    courseCode: 'IKB 10304',
    courseName: 'Islamic Finance',
    examDate: '2027-01-12',
    startTime: '09:00',
    endTime: '11:30',
    venue: 'Exam Hall 1, Level 3',
    seatNumber: 'B-24',
  };

  const block = buildVEventFromExam(exam, NOW_ISO).join('\r\n');
  assert.ok(block.includes('UID:unikl-exam-exam-9@student-unikl-dashboard.netlify.app'));
  assert.ok(block.includes('SUMMARY:[Exam] IKB 10304 · Islamic Finance'));
  assert.ok(block.includes('DTSTART:20270112T010000Z'));
  assert.ok(block.includes('DTEND:20270112T033000Z'));
  assert.ok(block.includes('LOCATION:Exam Hall 1\\, Level 3 (Seat B-24)'));
  assert.ok(block.includes('TRIGGER:-P1D'));
  assert.ok(block.includes('TRIGGER:-PT1H'));
});

test('buildIcsFeed includes VCALENDAR headers, CRLF endings, excludes Submitted tasks, and wraps items', () => {
  const ics = buildIcsFeed({
    events: [
      {
        id: 'ev-1',
        title: 'Club Meeting',
        type: 'Event',
        date: '2026-12-10',
        allDay: true,
      },
    ],
    tasks: [
      {
        id: 't-pending',
        title: 'Pending Report',
        courseCode: 'CSD 101',
        type: 'Assignment',
        dueDate: '2026-12-11',
        status: 'Pending',
      },
      {
        id: 't-done',
        title: 'Already Submitted',
        courseCode: 'CSD 102',
        type: 'Lab Report',
        dueDate: '2026-12-12',
        status: 'Submitted',
      },
    ],
    exams: [
      {
        id: 'ex-1',
        courseCode: 'MAT 201',
        courseName: 'Linear Algebra',
        examDate: '2027-01-05',
        startTime: '14:30',
        endTime: '16:30',
        venue: 'Hall 2',
      },
    ],
    calendarName: 'UniKL Hub',
    nowIso: NOW_ISO,
  });

  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.ok(ics.includes('X-WR-CALNAME:UniKL Hub\r\n'));
  assert.ok(ics.includes('X-WR-TIMEZONE:Asia/Kuala_Lumpur\r\n'));
  assert.ok(ics.includes('REFRESH-INTERVAL;VALUE=DURATION:PT1H\r\n'));
  assert.ok(ics.includes('X-PUBLISHED-TTL:PT1H\r\n'));
  assert.ok(ics.includes('Pending Report'));
  assert.equal(ics.includes('Already Submitted'), false);
  assert.ok(ics.includes('MAT 201'));

  const single = buildSingleItemIcs(
    {
      kind: 'event',
      event: {
        id: 'ev-single',
        title: 'One Tap Item',
        type: 'Test',
        date: '2026-12-14',
        allDay: false,
        startTime: '10:00',
        endTime: '11:00',
      },
    },
    NOW_ISO
  );
  assert.ok(single.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(single.includes('One Tap Item'));
});

test('buildGoogleCalendarUrl builds TEMPLATE links for timed/all-day events, tasks, and exams', () => {
  const eventUrl = buildGoogleCalendarUrl({
    kind: 'event',
    event: {
      id: 'ev-1',
      title: 'FYP Seminar',
      type: 'Programme',
      date: '2026-12-15',
      allDay: false,
      startTime: '14:00',
      endTime: '15:30',
      location: 'Room 101',
      notes: 'Attendance compulsory',
    },
  });
  const parsedEvent = new URL(eventUrl);
  assert.equal(parsedEvent.origin + parsedEvent.pathname, 'https://calendar.google.com/calendar/render');
  assert.equal(parsedEvent.searchParams.get('action'), 'TEMPLATE');
  assert.equal(parsedEvent.searchParams.get('text'), 'FYP Seminar');
  assert.equal(parsedEvent.searchParams.get('dates'), '20261215T060000Z/20261215T073000Z');
  assert.equal(parsedEvent.searchParams.get('ctz'), 'Asia/Kuala_Lumpur');
  assert.equal(parsedEvent.searchParams.get('location'), 'Room 101');
  assert.ok((parsedEvent.searchParams.get('details') || '').includes('Attendance compulsory'));

  const allDayUrl = buildGoogleCalendarUrl({
    kind: 'task',
    task: {
      id: 't-1',
      title: 'Submit Ethics Form',
      courseCode: 'MPU 3123',
      type: 'Assignment',
      dueDate: '2026-12-31',
      status: 'Pending',
    },
  });
  const parsedAllDay = new URL(allDayUrl);
  assert.equal(parsedAllDay.searchParams.get('dates'), '20261231/20270101');
  assert.equal(parsedAllDay.searchParams.get('text'), '[Assignment] MPU 3123 · Submit Ethics Form');
});

test('buildCalendarSubscriptionUrls generates HTTPS, webcal, and Google Calendar cid subscription URLs', () => {
  const urls = buildCalendarSubscriptionUrls('https://tsmozdodmnjgyguchyhn.supabase.co/', 'abc123token');
  assert.equal(
    urls.httpsUrl,
    'https://tsmozdodmnjgyguchyhn.supabase.co/functions/v1/calendar-feed?token=abc123token'
  );
  assert.equal(
    urls.webcalUrl,
    'webcal://tsmozdodmnjgyguchyhn.supabase.co/functions/v1/calendar-feed?token=abc123token'
  );
  assert.equal(
    urls.googleSubscribeUrl,
    'https://calendar.google.com/calendar/u/0/r?cid=webcal%3A%2F%2Ftsmozdodmnjgyguchyhn.supabase.co%2Ffunctions%2Fv1%2Fcalendar-feed%3Ftoken%3Dabc123token'
  );
});

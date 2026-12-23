import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHolidayCalendarEvent,
  formatHolidayShortDate,
  getMalaysiaHolidayDatesInMonth,
  getMalaysiaHolidaysForDate,
  getMalaysiaHolidaysForRegion,
  getUpcomingMalaysiaHolidays,
  normalizeHolidayRegion,
} from '../.tmp-test/lib/malaysiaHolidays.js';

test('normalizeHolidayRegion defaults safely to kuala-lumpur', () => {
  assert.equal(normalizeHolidayRegion(undefined), 'kuala-lumpur');
  assert.equal(normalizeHolidayRegion('penang'), 'kuala-lumpur');
  assert.equal(normalizeHolidayRegion('selangor'), 'selangor');
  assert.equal(normalizeHolidayRegion('national'), 'national');
});

test('Kuala Lumpur default includes National + KL holidays and excludes Selangor-only Sultan birthday', () => {
  assert.equal(getMalaysiaHolidaysForDate('2026-12-25', 'kuala-lumpur').length, 1);
  assert.equal(getMalaysiaHolidaysForDate('2027-01-22', 'kuala-lumpur')[0]?.name, 'Thaipusam');
  assert.equal(
    getMalaysiaHolidaysForDate('2027-02-01', 'kuala-lumpur')[0]?.name,
    'Federal Territory Day'
  );
  assert.equal(
    getMalaysiaHolidaysForDate('2027-02-24', 'kuala-lumpur')[0]?.name,
    'Hari Nuzul Al-Quran'
  );
  assert.equal(getMalaysiaHolidaysForDate('2027-12-11', 'kuala-lumpur').length, 0);
});

test('Selangor includes Sultan of Selangor birthday and excludes Federal Territory Day', () => {
  assert.equal(
    getMalaysiaHolidaysForDate('2026-12-11', 'selangor')[0]?.name,
    "Sultan of Selangor's Birthday"
  );
  assert.equal(
    getMalaysiaHolidaysForDate('2027-12-11', 'selangor')[0]?.name,
    "Sultan of Selangor's Birthday"
  );
  assert.equal(getMalaysiaHolidaysForDate('2027-01-22', 'selangor')[0]?.name, 'Thaipusam');
  assert.equal(
    getMalaysiaHolidaysForDate('2027-02-24', 'selangor')[0]?.name,
    'Hari Nuzul Al-Quran'
  );
  assert.equal(getMalaysiaHolidaysForDate('2027-02-01', 'selangor').length, 0);
});

test('National-only excludes state holidays while keeping core Malaysian federal holidays', () => {
  assert.equal(getMalaysiaHolidaysForDate('2027-01-01', 'national').length, 0);
  assert.equal(getMalaysiaHolidaysForDate('2027-01-22', 'national').length, 0);
  assert.equal(getMalaysiaHolidaysForDate('2027-02-01', 'national').length, 0);
  assert.equal(getMalaysiaHolidaysForDate('2027-02-24', 'national').length, 0);
  assert.equal(getMalaysiaHolidaysForDate('2027-12-11', 'national').length, 0);

  const national2027Names = getMalaysiaHolidaysForRegion('national', 2027).map((h) => h.name);
  assert.ok(national2027Names.includes('Chinese New Year (Day 1)'));
  assert.ok(national2027Names.includes('Hari Raya Aidilfitri (Day 1)'));
  assert.ok(national2027Names.includes('Labour Day'));
  assert.ok(national2027Names.includes('Hari Raya Haji / Aidiladha'));
  assert.ok(national2027Names.includes('Wesak Day'));
  assert.ok(national2027Names.includes("Yang di-Pertuan Agong's Birthday"));
  assert.ok(national2027Names.includes('Awal Muharram (Maal Hijrah)'));
  assert.ok(national2027Names.includes('Maulidur Rasul'));
  assert.ok(national2027Names.includes('Merdeka Day / National Day'));
  assert.ok(national2027Names.includes('Malaysia Day'));
  assert.ok(national2027Names.includes('Deepavali'));
  assert.ok(national2027Names.includes('Christmas Day'));
});

test('getMalaysiaHolidayDatesInMonth maps February 2027 holidays accurately for Kuala Lumpur', () => {
  const map = getMalaysiaHolidayDatesInMonth(2027, 1, 'kuala-lumpur');
  assert.deepEqual(Array.from(map.keys()).sort(), [
    '2027-02-01',
    '2027-02-06',
    '2027-02-07',
    '2027-02-08',
    '2027-02-24',
  ]);
});

test('getUpcomingMalaysiaHolidays returns chronological upcoming KL holidays from 23 Dec 2026', () => {
  const upcoming = getUpcomingMalaysiaHolidays('2026-12-23', 'kuala-lumpur', 5);
  assert.deepEqual(
    upcoming.map((h) => [h.date, h.name]),
    [
      ['2026-12-25', 'Christmas Day'],
      ['2027-01-01', "New Year's Day"],
      ['2027-01-22', 'Thaipusam'],
      ['2027-02-01', 'Federal Territory Day'],
      ['2027-02-06', 'Chinese New Year (Day 1)'],
    ]
  );
  assert.equal(formatHolidayShortDate('2026-12-25'), '25 Dec 2026 (Fri)');
});

test('buildHolidayCalendarEvent produces deterministic all-day CalendarEvent', () => {
  const christmas = getMalaysiaHolidaysForDate('2026-12-25', 'kuala-lumpur')[0];
  assert.ok(christmas);
  const ev = buildHolidayCalendarEvent(christmas, '2026-12-23T00:00:00.000Z');
  assert.equal(ev.id, 'my-hol-2026-12-25-christmas');
  assert.equal(ev.title, '[MY Public Holiday] Christmas Day');
  assert.equal(ev.type, 'Event');
  assert.equal(ev.date, '2026-12-25');
  assert.equal(ev.allDay, true);
  assert.match(ev.notes || '', /Hari Krismas/);
});

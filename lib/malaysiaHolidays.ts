import type { CalendarEvent } from './types';

export type MalaysiaHolidayRegion = 'kuala-lumpur' | 'selangor' | 'national';
export type MalaysiaHolidayScope = 'national' | 'kuala-lumpur' | 'selangor';

export const MALAYSIA_HOLIDAY_REGIONS: ReadonlyArray<{
  id: MalaysiaHolidayRegion;
  label: string;
  shortLabel: string;
}> = [
  { id: 'kuala-lumpur', label: 'Kuala Lumpur', shortLabel: 'KL' },
  { id: 'selangor', label: 'Selangor', shortLabel: 'Selangor' },
  { id: 'national', label: 'National Only', shortLabel: 'National' },
];

export const MALAYSIA_HOLIDAY_COLOR = '#F43F5E';

export interface MalaysiaHoliday {
  id: string;
  date: string; // YYYY-MM-DD
  year: 2026 | 2027 | 2028;
  name: string;
  bmName: string;
  scopes: MalaysiaHolidayScope[];
  isReplacement?: boolean;
  isTentative?: boolean;
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/**
 * Verified Malaysian Public Holidays (2026–2028) covering National (Federal),
 * W.P. Kuala Lumpur, and Selangor schedules sourced from BKPP JPM (HKA-2026.pdf,
 * HKA_2027.pdf) and cross-checked with publicholidays.com.my & timeanddate.com.
 */
export const MALAYSIA_PUBLIC_HOLIDAYS: MalaysiaHoliday[] = [
  // 2026
  {
    id: '2026-01-01-new-year',
    date: '2026-01-01',
    year: 2026,
    name: "New Year's Day",
    bmName: 'Tahun Baharu 2026',
    scopes: ['kuala-lumpur', 'selangor'],
  },
  {
    id: '2026-02-01-ft-day',
    date: '2026-02-01',
    year: 2026,
    name: 'Federal Territory Day',
    bmName: 'Hari Wilayah Persekutuan',
    scopes: ['kuala-lumpur'],
  },
  {
    id: '2026-02-01-thaipusam',
    date: '2026-02-01',
    year: 2026,
    name: 'Thaipusam',
    bmName: 'Hari Thaipusam',
    scopes: ['kuala-lumpur', 'selangor'],
  },
  {
    id: '2026-02-02-thaipusam-repl',
    date: '2026-02-02',
    year: 2026,
    name: 'Thaipusam Replacement Holiday',
    bmName: 'Cuti Hari Thaipusam',
    scopes: ['kuala-lumpur', 'selangor'],
    isReplacement: true,
  },
  {
    id: '2026-02-03-ft-day-repl',
    date: '2026-02-03',
    year: 2026,
    name: 'Federal Territory Day Replacement Holiday',
    bmName: 'Cuti Hari Wilayah Persekutuan',
    scopes: ['kuala-lumpur'],
    isReplacement: true,
  },
  {
    id: '2026-02-17-cny-1',
    date: '2026-02-17',
    year: 2026,
    name: 'Chinese New Year (Day 1)',
    bmName: 'Tahun Baharu Cina',
    scopes: ['national'],
  },
  {
    id: '2026-02-18-cny-2',
    date: '2026-02-18',
    year: 2026,
    name: 'Chinese New Year (Day 2)',
    bmName: 'Tahun Baharu Cina Hari Kedua',
    scopes: ['national'],
  },
  {
    id: '2026-03-07-nuzul-quran',
    date: '2026-03-07',
    year: 2026,
    name: 'Hari Nuzul Al-Quran',
    bmName: 'Hari Nuzul Al-Quran',
    scopes: ['kuala-lumpur', 'selangor'],
  },
  {
    id: '2026-03-20-raya-puasa-hol',
    date: '2026-03-20',
    year: 2026,
    name: 'Hari Raya Aidilfitri Holiday',
    bmName: 'Cuti Hari Raya Puasa',
    scopes: ['national'],
    isTentative: true,
  },
  {
    id: '2026-03-21-raya-puasa-1',
    date: '2026-03-21',
    year: 2026,
    name: 'Hari Raya Aidilfitri (Day 1)',
    bmName: 'Hari Raya Puasa',
    scopes: ['national'],
    isTentative: true,
  },
  {
    id: '2026-03-22-raya-puasa-2',
    date: '2026-03-22',
    year: 2026,
    name: 'Hari Raya Aidilfitri (Day 2)',
    bmName: 'Hari Raya Puasa Hari Kedua',
    scopes: ['national'],
    isTentative: true,
  },
  {
    id: '2026-03-23-raya-puasa-repl',
    date: '2026-03-23',
    year: 2026,
    name: 'Hari Raya Aidilfitri Replacement Holiday',
    bmName: 'Cuti Hari Raya Aidilfitri',
    scopes: ['kuala-lumpur', 'selangor'],
    isReplacement: true,
    isTentative: true,
  },
  {
    id: '2026-05-01-labour',
    date: '2026-05-01',
    year: 2026,
    name: 'Labour Day',
    bmName: 'Hari Pekerja',
    scopes: ['national'],
  },
  {
    id: '2026-05-27-raya-haji',
    date: '2026-05-27',
    year: 2026,
    name: 'Hari Raya Haji / Aidiladha',
    bmName: 'Hari Raya Qurban',
    scopes: ['national'],
    isTentative: true,
  },
  {
    id: '2026-05-31-wesak',
    date: '2026-05-31',
    year: 2026,
    name: 'Wesak Day',
    bmName: 'Hari Wesak',
    scopes: ['national'],
  },
  {
    id: '2026-06-01-agong',
    date: '2026-06-01',
    year: 2026,
    name: "Yang di-Pertuan Agong's Birthday",
    bmName: 'Hari Keputeraan YDP Agong',
    scopes: ['national'],
  },
  {
    id: '2026-06-02-wesak-repl',
    date: '2026-06-02',
    year: 2026,
    name: 'Wesak Day Replacement Holiday',
    bmName: 'Cuti Hari Wesak',
    scopes: ['kuala-lumpur', 'selangor'],
    isReplacement: true,
  },
  {
    id: '2026-06-17-awal-muharram',
    date: '2026-06-17',
    year: 2026,
    name: 'Awal Muharram (Maal Hijrah)',
    bmName: 'Awal Muharam',
    scopes: ['national'],
  },
  {
    id: '2026-08-25-maulidur-rasul',
    date: '2026-08-25',
    year: 2026,
    name: 'Maulidur Rasul',
    bmName: 'Hari Keputeraan Nabi Muhammad S.A.W.',
    scopes: ['national'],
  },
  {
    id: '2026-08-31-merdeka',
    date: '2026-08-31',
    year: 2026,
    name: 'Merdeka Day / National Day',
    bmName: 'Hari Kebangsaan',
    scopes: ['national'],
  },
  {
    id: '2026-09-16-malaysia-day',
    date: '2026-09-16',
    year: 2026,
    name: 'Malaysia Day',
    bmName: 'Hari Malaysia',
    scopes: ['national'],
  },
  {
    id: '2026-11-08-deepavali',
    date: '2026-11-08',
    year: 2026,
    name: 'Deepavali',
    bmName: 'Hari Deepavali',
    scopes: ['national'],
    isTentative: true,
  },
  {
    id: '2026-11-09-deepavali-repl',
    date: '2026-11-09',
    year: 2026,
    name: 'Deepavali Replacement Holiday',
    bmName: 'Cuti Hari Deepavali',
    scopes: ['kuala-lumpur', 'selangor'],
    isReplacement: true,
  },
  {
    id: '2026-12-11-sultan-selangor',
    date: '2026-12-11',
    year: 2026,
    name: "Sultan of Selangor's Birthday",
    bmName: 'Hari Keputeraan Sultan Selangor',
    scopes: ['selangor'],
  },
  {
    id: '2026-12-25-christmas',
    date: '2026-12-25',
    year: 2026,
    name: 'Christmas Day',
    bmName: 'Hari Krismas',
    scopes: ['national'],
  },

  // 2027
  {
    id: '2027-01-01-new-year',
    date: '2027-01-01',
    year: 2027,
    name: "New Year's Day",
    bmName: 'Tahun Baharu 2027',
    scopes: ['kuala-lumpur', 'selangor'],
  },
  {
    id: '2027-01-22-thaipusam',
    date: '2027-01-22',
    year: 2027,
    name: 'Thaipusam',
    bmName: 'Hari Thaipusam',
    scopes: ['kuala-lumpur', 'selangor'],
  },
  {
    id: '2027-02-01-ft-day',
    date: '2027-02-01',
    year: 2027,
    name: 'Federal Territory Day',
    bmName: 'Hari Wilayah Persekutuan',
    scopes: ['kuala-lumpur'],
  },
  {
    id: '2027-02-06-cny-1',
    date: '2027-02-06',
    year: 2027,
    name: 'Chinese New Year (Day 1)',
    bmName: 'Tahun Baharu Cina',
    scopes: ['national'],
  },
  {
    id: '2027-02-07-cny-2',
    date: '2027-02-07',
    year: 2027,
    name: 'Chinese New Year (Day 2)',
    bmName: 'Tahun Baharu Cina Hari Kedua',
    scopes: ['national'],
  },
  {
    id: '2027-02-08-cny-repl',
    date: '2027-02-08',
    year: 2027,
    name: 'Chinese New Year Replacement Holiday',
    bmName: 'Cuti Tahun Baharu Cina',
    scopes: ['kuala-lumpur', 'selangor'],
    isReplacement: true,
  },
  {
    id: '2027-02-24-nuzul-quran',
    date: '2027-02-24',
    year: 2027,
    name: 'Hari Nuzul Al-Quran',
    bmName: 'Hari Nuzul Al-Quran',
    scopes: ['kuala-lumpur', 'selangor'],
    isTentative: true,
  },
  {
    id: '2027-03-10-raya-puasa-1',
    date: '2027-03-10',
    year: 2027,
    name: 'Hari Raya Aidilfitri (Day 1)',
    bmName: 'Hari Raya Puasa',
    scopes: ['national'],
    isTentative: true,
  },
  {
    id: '2027-03-11-raya-puasa-2',
    date: '2027-03-11',
    year: 2027,
    name: 'Hari Raya Aidilfitri (Day 2)',
    bmName: 'Hari Raya Puasa Hari Kedua',
    scopes: ['national'],
    isTentative: true,
  },
  {
    id: '2027-05-01-labour',
    date: '2027-05-01',
    year: 2027,
    name: 'Labour Day',
    bmName: 'Hari Pekerja',
    scopes: ['national'],
  },
  {
    id: '2027-05-17-raya-haji',
    date: '2027-05-17',
    year: 2027,
    name: 'Hari Raya Haji / Aidiladha',
    bmName: 'Hari Raya Qurban',
    scopes: ['national'],
    isTentative: true,
  },
  {
    id: '2027-05-20-wesak',
    date: '2027-05-20',
    year: 2027,
    name: 'Wesak Day',
    bmName: 'Hari Wesak',
    scopes: ['national'],
  },
  {
    id: '2027-06-06-awal-muharram',
    date: '2027-06-06',
    year: 2027,
    name: 'Awal Muharram (Maal Hijrah)',
    bmName: 'Awal Muharam',
    scopes: ['national'],
    isTentative: true,
  },
  {
    id: '2027-06-07-agong',
    date: '2027-06-07',
    year: 2027,
    name: "Yang di-Pertuan Agong's Birthday",
    bmName: 'Hari Keputeraan YDP Agong',
    scopes: ['national'],
  },
  {
    id: '2027-06-07-awal-muharram-repl',
    date: '2027-06-07',
    year: 2027,
    name: 'Awal Muharram Replacement Holiday',
    bmName: 'Cuti Awal Muharam',
    scopes: ['kuala-lumpur', 'selangor'],
    isReplacement: true,
    isTentative: true,
  },
  {
    id: '2027-08-15-maulidur-rasul',
    date: '2027-08-15',
    year: 2027,
    name: 'Maulidur Rasul',
    bmName: 'Hari Keputeraan Nabi Muhammad S.A.W.',
    scopes: ['national'],
    isTentative: true,
  },
  {
    id: '2027-08-16-maulidur-rasul-repl',
    date: '2027-08-16',
    year: 2027,
    name: 'Maulidur Rasul Replacement Holiday',
    bmName: 'Cuti Maulidur Rasul',
    scopes: ['kuala-lumpur', 'selangor'],
    isReplacement: true,
    isTentative: true,
  },
  {
    id: '2027-08-31-merdeka',
    date: '2027-08-31',
    year: 2027,
    name: 'Merdeka Day / National Day',
    bmName: 'Hari Kebangsaan',
    scopes: ['national'],
  },
  {
    id: '2027-09-16-malaysia-day',
    date: '2027-09-16',
    year: 2027,
    name: 'Malaysia Day',
    bmName: 'Hari Malaysia',
    scopes: ['national'],
  },
  {
    id: '2027-10-28-deepavali',
    date: '2027-10-28',
    year: 2027,
    name: 'Deepavali',
    bmName: 'Hari Deepavali',
    scopes: ['national'],
    isTentative: true,
  },
  {
    id: '2027-12-11-sultan-selangor',
    date: '2027-12-11',
    year: 2027,
    name: "Sultan of Selangor's Birthday",
    bmName: 'Hari Keputeraan Sultan Selangor',
    scopes: ['selangor'],
  },
  {
    id: '2027-12-25-christmas',
    date: '2027-12-25',
    year: 2027,
    name: 'Christmas Day',
    bmName: 'Hari Krismas',
    scopes: ['national'],
  },

  // 2028 (Estimated — not yet officially gazetted on kabinet.gov.my)
  {
    id: '2028-01-01-new-year',
    date: '2028-01-01',
    year: 2028,
    name: "New Year's Day",
    bmName: 'Tahun Baharu 2028',
    scopes: ['kuala-lumpur', 'selangor'],
    isTentative: true,
  },
  {
    id: '2028-01-26-cny-1',
    date: '2028-01-26',
    year: 2028,
    name: 'Chinese New Year (Day 1)',
    bmName: 'Tahun Baharu Cina',
    scopes: ['national'],
    isTentative: true,
  },
  {
    id: '2028-01-27-cny-2',
    date: '2028-01-27',
    year: 2028,
    name: 'Chinese New Year (Day 2)',
    bmName: 'Tahun Baharu Cina Hari Kedua',
    scopes: ['national'],
    isTentative: true,
  },
  {
    id: '2028-02-01-ft-day',
    date: '2028-02-01',
    year: 2028,
    name: 'Federal Territory Day',
    bmName: 'Hari Wilayah Persekutuan',
    scopes: ['kuala-lumpur'],
    isTentative: true,
  },
  {
    id: '2028-02-13-thaipusam',
    date: '2028-02-13',
    year: 2028,
    name: 'Thaipusam',
    bmName: 'Hari Thaipusam',
    scopes: ['kuala-lumpur', 'selangor'],
    isTentative: true,
  },
  {
    id: '2028-02-13-nuzul-quran',
    date: '2028-02-13',
    year: 2028,
    name: 'Hari Nuzul Al-Quran',
    bmName: 'Hari Nuzul Al-Quran',
    scopes: ['kuala-lumpur', 'selangor'],
    isTentative: true,
  },
  {
    id: '2028-02-14-thaipusam-nuzul-repl',
    date: '2028-02-14',
    year: 2028,
    name: 'Thaipusam & Nuzul Al-Quran Replacement',
    bmName: 'Cuti Ganti Thaipusam & Nuzul Al-Quran',
    scopes: ['kuala-lumpur', 'selangor'],
    isReplacement: true,
    isTentative: true,
  },
  {
    id: '2028-02-27-raya-puasa-1',
    date: '2028-02-27',
    year: 2028,
    name: 'Hari Raya Aidilfitri (Day 1)',
    bmName: 'Hari Raya Puasa',
    scopes: ['national'],
    isTentative: true,
  },
  {
    id: '2028-02-28-raya-puasa-2',
    date: '2028-02-28',
    year: 2028,
    name: 'Hari Raya Aidilfitri (Day 2)',
    bmName: 'Hari Raya Puasa Hari Kedua',
    scopes: ['national'],
    isTentative: true,
  },
  {
    id: '2028-02-29-raya-puasa-repl',
    date: '2028-02-29',
    year: 2028,
    name: 'Hari Raya Aidilfitri Replacement Holiday',
    bmName: 'Cuti Hari Raya Aidilfitri',
    scopes: ['kuala-lumpur', 'selangor'],
    isReplacement: true,
    isTentative: true,
  },
  {
    id: '2028-05-01-labour',
    date: '2028-05-01',
    year: 2028,
    name: 'Labour Day',
    bmName: 'Hari Pekerja',
    scopes: ['national'],
    isTentative: true,
  },
  {
    id: '2028-05-05-raya-haji',
    date: '2028-05-05',
    year: 2028,
    name: 'Hari Raya Haji / Aidiladha',
    bmName: 'Hari Raya Qurban',
    scopes: ['national'],
    isTentative: true,
  },
  {
    id: '2028-05-09-wesak',
    date: '2028-05-09',
    year: 2028,
    name: 'Wesak Day',
    bmName: 'Hari Wesak',
    scopes: ['national'],
    isTentative: true,
  },
  {
    id: '2028-05-25-awal-muharram',
    date: '2028-05-25',
    year: 2028,
    name: 'Awal Muharram (Maal Hijrah)',
    bmName: 'Awal Muharam',
    scopes: ['national'],
    isTentative: true,
  },
  {
    id: '2028-06-05-agong',
    date: '2028-06-05',
    year: 2028,
    name: "Yang di-Pertuan Agong's Birthday",
    bmName: 'Hari Keputeraan YDP Agong',
    scopes: ['national'],
    isTentative: true,
  },
  {
    id: '2028-08-03-maulidur-rasul',
    date: '2028-08-03',
    year: 2028,
    name: 'Maulidur Rasul',
    bmName: 'Hari Keputeraan Nabi Muhammad S.A.W.',
    scopes: ['national'],
    isTentative: true,
  },
  {
    id: '2028-08-31-merdeka',
    date: '2028-08-31',
    year: 2028,
    name: 'Merdeka Day / National Day',
    bmName: 'Hari Kebangsaan',
    scopes: ['national'],
    isTentative: true,
  },
  {
    id: '2028-09-16-malaysia-day',
    date: '2028-09-16',
    year: 2028,
    name: 'Malaysia Day',
    bmName: 'Hari Malaysia',
    scopes: ['national'],
    isTentative: true,
  },
  {
    id: '2028-10-17-deepavali',
    date: '2028-10-17',
    year: 2028,
    name: 'Deepavali',
    bmName: 'Hari Deepavali',
    scopes: ['national'],
    isTentative: true,
  },
  {
    id: '2028-12-11-sultan-selangor',
    date: '2028-12-11',
    year: 2028,
    name: "Sultan of Selangor's Birthday",
    bmName: 'Hari Keputeraan Sultan Selangor',
    scopes: ['selangor'],
    isTentative: true,
  },
  {
    id: '2028-12-25-christmas',
    date: '2028-12-25',
    year: 2028,
    name: 'Christmas Day',
    bmName: 'Hari Krismas',
    scopes: ['national'],
    isTentative: true,
  },
];

export function normalizeHolidayRegion(value?: string | null): MalaysiaHolidayRegion {
  if (value === 'selangor' || value === 'national' || value === 'kuala-lumpur') {
    return value;
  }
  return 'kuala-lumpur';
}

export function isHolidayInRegion(
  holiday: MalaysiaHoliday,
  region: MalaysiaHolidayRegion = 'kuala-lumpur'
): boolean {
  if (holiday.scopes.includes('national')) return true;
  if (region === 'national') return false;
  return holiday.scopes.includes(region);
}

export function getMalaysiaHolidaysForRegion(
  region: MalaysiaHolidayRegion = 'kuala-lumpur',
  year?: number
): MalaysiaHoliday[] {
  return MALAYSIA_PUBLIC_HOLIDAYS.filter((h) => {
    if (year !== undefined && h.year !== year) return false;
    return isHolidayInRegion(h, region);
  });
}

export function getMalaysiaHolidaysForDate(
  dateIso: string,
  region: MalaysiaHolidayRegion = 'kuala-lumpur'
): MalaysiaHoliday[] {
  if (!dateIso) return [];
  return MALAYSIA_PUBLIC_HOLIDAYS.filter(
    (h) => h.date === dateIso && isHolidayInRegion(h, region)
  );
}

export function getMalaysiaHolidayDatesInMonth(
  year: number,
  monthIndex: number,
  region: MalaysiaHolidayRegion = 'kuala-lumpur'
): Map<string, MalaysiaHoliday[]> {
  const prefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}-`;
  const map = new Map<string, MalaysiaHoliday[]>();

  for (const holiday of MALAYSIA_PUBLIC_HOLIDAYS) {
    if (!holiday.date.startsWith(prefix)) continue;
    if (!isHolidayInRegion(holiday, region)) continue;
    const list = map.get(holiday.date) ?? [];
    list.push(holiday);
    map.set(holiday.date, list);
  }

  return map;
}

export function getUpcomingMalaysiaHolidays(
  fromDateIso: string,
  region: MalaysiaHolidayRegion = 'kuala-lumpur',
  limit = 10
): MalaysiaHoliday[] {
  const upcoming = MALAYSIA_PUBLIC_HOLIDAYS.filter(
    (h) => h.date >= fromDateIso && isHolidayInRegion(h, region)
  );
  return limit > 0 ? upcoming.slice(0, limit) : upcoming;
}

export function formatHolidayShortDate(dateIso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateIso || '').trim());
  if (!match) return dateIso;
  const year = parseInt(match[1], 10);
  const monthIdx = parseInt(match[2], 10) - 1;
  const day = parseInt(match[3], 10);
  const utcDate = new Date(Date.UTC(year, monthIdx, day));
  const weekday = WEEKDAY_SHORT[utcDate.getUTCDay()] ?? '';
  const month = MONTH_SHORT[monthIdx] ?? '';
  return `${day} ${month} ${year} (${weekday})`;
}

export function getHolidayScopeLabel(holiday: MalaysiaHoliday): string {
  if (holiday.scopes.includes('national')) return 'National';
  const hasKl = holiday.scopes.includes('kuala-lumpur');
  const hasSgr = holiday.scopes.includes('selangor');
  if (hasKl && hasSgr) return 'KL / Selangor';
  if (hasKl) return 'KL Only';
  if (hasSgr) return 'Selangor Only';
  return 'State';
}

export function buildHolidayCalendarEvent(
  holiday: MalaysiaHoliday,
  updatedAt?: string
): CalendarEvent {
  const notesParts = [holiday.bmName, getHolidayScopeLabel(holiday)];
  if (holiday.isReplacement) notesParts.push('Replacement holiday');
  if (holiday.isTentative) notesParts.push('Subject to official confirmation');

  return {
    id: `my-hol-${holiday.id}`,
    title: `[MY Public Holiday] ${holiday.name}`,
    type: 'Event',
    date: holiday.date,
    allDay: true,
    notes: notesParts.join(' • '),
    updatedAt,
  };
}

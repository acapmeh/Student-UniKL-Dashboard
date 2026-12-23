import {
  Achievement,
  AttendanceRecord,
  CalendarEvent,
  ClassEntry,
  ExamPaper,
  FinanceItem,
  Profile,
  Semester,
  TaskItem,
  UniversityExamPeriod,
} from './types';

const PREFIX = 'unikl_dashboard_';

export const STORAGE_KEYS = {
  THEME: `${PREFIX}theme`,
  PROFILE: `${PREFIX}profile`,
  TIMETABLE: `${PREFIX}timetable`,
  RESULTS: `${PREFIX}results`,
  ACHIEVEMENTS: `${PREFIX}achievements`,
  TASKS: `${PREFIX}tasks`,
  EXAMS: `${PREFIX}exams`,
  CALENDAR_EVENTS: `${PREFIX}calendar_events`,
  ACADEMIC_CALENDAR: `${PREFIX}academic_calendar`,
  HOLIDAY_REGION: `${PREFIX}holiday_region`,
  SHOW_MY_HOLIDAYS: `${PREFIX}show_my_holidays`,
  POMODORO_SETTINGS: `${PREFIX}pomodoro_settings`,
  POMODORO_STATE: `${PREFIX}pomodoro_state`,
  POMODORO_STATS: `${PREFIX}pomodoro_stats`,
  STUDY_PLAN: `${PREFIX}study_plan`,
  SYNC_QUEUE: `${PREFIX}sync_queue`,
  SYNC_META: `${PREFIX}sync_meta`,
  NOTIFICATION_PREFS: `${PREFIX}notification_prefs`,
  NOTIFICATION_SENT: `${PREFIX}notification_sent`,
  ATTENDANCE_RECORDS: `${PREFIX}attendance_records`,
  ATTENDANCE_SETTINGS: `${PREFIX}attendance_settings`,
  FINANCE_ITEMS: `${PREFIX}finance_items`,
  UNIKL_NEWS: `${PREFIX}unikl_news`,
  NEWS_POPUP_SEEN_SIG: `${PREFIX}news_popup_seen_sig`,
  NEWS_READ_IDS: `${PREFIX}news_read_ids`,
  APP_GUIDE_SEEN_VERSION: 'unikl_app_guide_seen_version',
  ONBOARDING_DISMISSED: 'unikl_onboarding_dismissed',
};

// Seed default profile data
export const DEFAULT_PROFILE: Profile = {
  name: 'Asyraf Zulkifli',
  studentId: '52213123456',
  campus: 'Universiti Kuala Lumpur (UniKL)',
  program: 'Bachelor of Financial Technology',
  currentSemester: 'Semester 4',
  targetCgpa: 3.85,
  advisor: {
    name: '',
    email: '',
    phone: '',
  },
};

// Seed default timetable classes following Image 2 layout with code, subject, lecturer, venue/online
export const DEFAULT_TIMETABLE: ClassEntry[] = [
  {
    id: 'class-1',
    code: 'CSD 201',
    subject: 'Data Structures & Algorithms',
    classType: 'Lecture',
    lecturer: 'Ts. Dr. Rahim',
    room: '0.17 Lecture Theatre',
    isOnline: false,
    day: 0, // Monday
    startTime: '10:30',
    endTime: '12:30',
    color: '#fca5a5', // Soft rose/pink (Image 2 style)
  },
  {
    id: 'class-2',
    code: 'BUS 201',
    subject: 'Technopreneurship & Management',
    classType: 'Lecture',
    lecturer: 'Prof. Madya Dr. Hisham',
    room: '0.17 Lecture Theatre',
    isOnline: false,
    day: 1, // Tuesday
    startTime: '10:30',
    endTime: '12:30',
    color: '#93c5fd', // Soft blue (Image 2 style)
  },
  {
    id: 'class-3',
    code: 'INE 301',
    subject: 'Innovation and Entrepreneurship',
    classType: 'Tutorial',
    lecturer: 'Madam Faridah',
    room: '3.46 Classroom A',
    isOnline: false,
    day: 1, // Tuesday
    startTime: '12:30',
    endTime: '14:30',
    color: '#86efac', // Soft green (Image 2 style)
  },
  {
    id: 'class-4',
    code: 'CSD 201',
    subject: 'Data Structures & Algorithms',
    classType: 'Computer Lab',
    lecturer: 'Ts. Dr. Rahim',
    room: '6.39 Computer Lab',
    isOnline: false,
    day: 1, // Tuesday
    startTime: '14:30',
    endTime: '16:30',
    color: '#fca5a5', // Soft rose/pink
  },
  {
    id: 'class-5',
    code: 'INE 301',
    subject: 'Innovation and Entrepreneurship',
    classType: 'Lecture',
    lecturer: 'Madam Faridah',
    room: 'Online Class (MS Teams)',
    isOnline: true,
    day: 4, // Friday
    startTime: '10:00',
    endTime: '12:00',
    color: '#86efac', // Soft green
  },
  {
    id: 'class-6',
    code: 'BUS 201',
    subject: 'Technopreneurship & Management',
    classType: 'Tutorial',
    lecturer: 'En. Firdaus',
    room: '4.48 Classroom B',
    isOnline: false,
    day: 4, // Friday
    startTime: '14:00',
    endTime: '16:00',
    color: '#93c5fd', // Soft blue
  },
];

// Seed default semesters with UniKL grading
export const DEFAULT_RESULTS: Semester[] = [
  {
    id: 'sem-1',
    name: 'Semester 1 (Sept 2023)',
    subjects: [
      { id: 'sub-1', code: 'CSD10103', name: 'Programming Fundamentals', creditHours: 3, grade: 'A' },
      { id: 'sub-2', code: 'CSD10203', name: 'Mathematics for Computing', creditHours: 3, grade: 'A-' },
      { id: 'sub-3', code: 'CSD10303', name: 'Computer Architecture', creditHours: 3, grade: 'B+' },
      { id: 'sub-4', code: 'MPU3113', name: 'Hubungan Etnik', creditHours: 3, grade: 'A' },
      { id: 'sub-5', code: 'ENG10102', name: 'English for Academic Purposes', creditHours: 2, grade: 'B+' },
      { id: 'sub-6', code: 'MPU3001', name: 'Co-Curriculum Service', creditHours: 1, grade: 'S' },
    ],
  },
  {
    id: 'sem-2',
    name: 'Semester 2 (Feb 2024)',
    subjects: [
      { id: 'sub-7', code: 'CSD10403', name: 'Object Oriented Programming', creditHours: 3, grade: 'A' },
      { id: 'sub-8', code: 'CSD10503', name: 'Discrete Mathematics', creditHours: 3, grade: 'B+' },
      { id: 'sub-9', code: 'CSD10603', name: 'Operating Systems', creditHours: 3, grade: 'A-' },
      { id: 'sub-10', code: 'MPU3123', name: 'Tamadun Islam dan Tamadun Asia', creditHours: 3, grade: 'A' },
      { id: 'sub-11', code: 'CSD10703', name: 'Systems Analysis & Design', creditHours: 3, grade: 'B+' },
    ],
  },
  {
    id: 'sem-3',
    name: 'Semester 3 (Sept 2024)',
    subjects: [
      { id: 'sub-12', code: 'CSD20103', name: 'Data Structures & Algorithms', creditHours: 3, grade: 'A' },
      { id: 'sub-13', code: 'CSD20203', name: 'Database Systems & Design', creditHours: 3, grade: 'A' },
      { id: 'sub-14', code: 'CSD20403', name: 'Computer Networks', creditHours: 3, grade: 'A-' },
      { id: 'sub-15', code: 'MPU3212', name: 'Technopreneurship', creditHours: 2, grade: 'A' },
      { id: 'sub-16', code: 'TC1001', name: 'Credit Transfer Subject', creditHours: 3, grade: 'I' },
    ],
  },
];

// Seed default achievements with high quality data
export const DEFAULT_ACHIEVEMENTS: Achievement[] = [
  {
    id: 'ach-1',
    title: '1st Place — UniKL National Hackathon 2024',
    date: '2024-10-15',
    role: 'Team Lead & Full-Stack Developer',
    category: 'Competition & Hackathon',
    description:
      'Developed an AI-driven smart attendance and campus navigation system for UniKL students using Next.js and IoT beacons. Competed against 35 university teams across Malaysia and won the Gold Championship Trophy.',
    imageBase64: null,
  },
  {
    id: 'ach-2',
    title: 'Director — UniKL Cyber Security Awareness Day',
    date: '2024-05-20',
    role: 'Project Director',
    category: 'Club & Leadership',
    description:
      'Spearheaded a 2-day university-wide cyber security workshop and Capture-the-Flag (CTF) tournament with over 200 participants and corporate sponsors from CyberSecurity Malaysia.',
    imageBase64: null,
  },
  {
    id: 'ach-3',
    title: "Dean's List Award — Semester 1 & 2",
    date: '2024-03-10',
    role: 'Academic Honors',
    category: 'Academic & Dean’s List',
    description:
      'Awarded the Dean’s List Award for achieving GPA > 3.67 for two consecutive academic semesters in Bachelor of Information Technology.',
    imageBase64: null,
  },
];

export const DEFAULT_EXAM_PERIOD: UniversityExamPeriod = {
  startDate: '2026-12-14',
  endDate: '2026-12-24',
  semesterLabel: 'Semester 4 Final Examinations',
};

export const DEFAULT_EXAMS: ExamPaper[] = [
  {
    id: 'exam-1',
    courseCode: 'CSD 201',
    courseName: 'Data Structures & Algorithms',
    examDate: '2026-12-15',
    startTime: '09:00',
    endTime: '12:00',
    venue: 'Exam Hall 2, Level 3',
    seatNumber: 'C-12',
  },
  {
    id: 'exam-2',
    courseCode: 'IKB 10304',
    courseName: 'IT Security',
    examDate: '2026-12-18',
    startTime: '09:00',
    endTime: '12:00',
    venue: 'Exam Hall 1, Level 3',
    seatNumber: 'A-08',
  },
  {
    id: 'exam-3',
    courseCode: 'BUS 201',
    courseName: 'Technopreneurship & Management',
    examDate: '2026-12-21',
    startTime: '14:30',
    endTime: '17:30',
    venue: 'Dewan Gemilang, Level 1',
    seatNumber: 'F-31',
  },
];

// Helper to calculate realistic default task dates relative to current runtime
const getSampleDueDate = (daysOffset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().split('T')[0];
};

export const DEFAULT_TASKS: TaskItem[] = [
  {
    id: 'task-1',
    title: 'Lab Exercise 3: Binary Search Tree Implementation',
    courseCode: 'CSD 201',
    courseName: 'Data Structures & Algorithms',
    type: 'Lab Report',
    dueDate: getSampleDueDate(2),
    dueTime: '23:59',
    weightage: 10,
    status: 'Pending',
    submissionLink: 'https://vle.unikl.edu.my/',
    notes: 'Submit C++ source code and PDF report with runtime test cases.',
  },
  {
    id: 'task-2',
    title: 'Case Study: Network Vulnerability Assessment Report',
    courseCode: 'IKB 10304',
    courseName: 'IT Security',
    type: 'Assignment',
    dueDate: getSampleDueDate(4),
    dueTime: '23:59',
    weightage: 15,
    status: 'Pending',
    submissionLink: 'https://vle.unikl.edu.my/',
    notes: 'Include Wireshark packet captures and mitigation recommendations.',
  },
  {
    id: 'task-3',
    title: 'Technopreneurship Pitch Deck & Financial Model',
    courseCode: 'BUS 201',
    courseName: 'Technopreneurship & Management',
    type: 'Project',
    dueDate: getSampleDueDate(8),
    dueTime: '17:00',
    weightage: 20,
    status: 'Pending',
    submissionLink: 'https://vle.unikl.edu.my/',
    notes: 'Pitch deck in PDF format and Excel financial projection sheet.',
  },
  {
    id: 'task-4',
    title: 'Online Chapter 4 Formative Assessment Quiz',
    courseCode: 'INE 301',
    courseName: 'Innovation and Entrepreneurship',
    type: 'Quiz',
    dueDate: getSampleDueDate(-2),
    dueTime: '23:59',
    weightage: 5,
    status: 'Submitted',
    submissionLink: 'https://vle.unikl.edu.my/',
    notes: 'Scored 19/20.',
  },
];

export const DEFAULT_CALENDAR_EVENTS: CalendarEvent[] = [];

export const DEFAULT_ATTENDANCE_RECORDS: AttendanceRecord[] = [];

export const DEFAULT_FINANCE_ITEMS: FinanceItem[] = [];

/**
 * Returns the Monday 4 weeks before `now` formatted as local `YYYY-MM-DD`.
 */
export function getDefaultSemesterStartDate(now: Date = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const jsDay = d.getDay();
  const mondayOffset = jsDay === 0 ? 6 : jsDay - 1;
  d.setDate(d.getDate() - mondayOffset - 28);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const storage = {
  get<T>(key: string, defaultValue: T): T {
    if (typeof window === 'undefined') return defaultValue;
    try {
      const item = window.localStorage.getItem(key);
      if (item === null) {
        window.localStorage.setItem(key, JSON.stringify(defaultValue));
        return defaultValue;
      }
      return JSON.parse(item) as T;
    } catch (err) {
      console.warn(`Error reading localStorage key "${key}":`, err);
      return defaultValue;
    }
  },

  set<T>(key: string, value: T): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      window.dispatchEvent(new Event('dashboard_storage_update'));
    } catch (err) {
      console.error(`Error saving to localStorage key "${key}":`, err);
    }
  },

  remove(key: string): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.removeItem(key);
      window.dispatchEvent(new Event('dashboard_storage_update'));
    } catch (err) {
      console.error(`Error removing localStorage key "${key}":`, err);
    }
  },

  /**
   * Clears all user-scoped cached data on sign-out while keeping UI theme choice.
   */
  clearUserData(): void {
    if (typeof window === 'undefined') return;
    try {
      const preservedTheme = window.localStorage.getItem(STORAGE_KEYS.THEME);
      for (const key of Object.values(STORAGE_KEYS)) {
        if (key !== STORAGE_KEYS.THEME) {
          window.localStorage.removeItem(key);
        }
      }
      if (preservedTheme !== null) {
        window.localStorage.setItem(STORAGE_KEYS.THEME, preservedTheme);
      }
      window.dispatchEvent(new Event('dashboard_storage_update'));
    } catch (err) {
      console.error('Error clearing user localStorage data:', err);
    }
  },
};

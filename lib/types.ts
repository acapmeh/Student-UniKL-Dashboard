export type Grade =
  | 'A'
  | 'A-'
  | 'B+'
  | 'B'
  | 'B-'
  | 'C+'
  | 'C'
  | 'C-'
  | 'D'
  | 'F'
  | 'S'
  | 'I';

export interface Subject {
  id: string;
  code: string;
  name: string;
  creditHours: number;
  grade: Grade;
  category?: string;
}

export interface Semester {
  id: string;
  name: string; // e.g. "Semester 1", "Semester 2 (Jul 2024)"
  subjects: Subject[];
  updatedAt?: string;
}

export type ClassType = 'Lecture' | 'Tutorial' | 'Computer Lab' | 'Workshop' | 'Studio';

export interface ClassEntry {
  id: string;
  code: string; // e.g. "CSD20103"
  subject: string; // e.g. "Data Structures & Algorithms"
  classType?: ClassType; // e.g. "Lecture", "Tutorial", "Computer Lab"
  category?: string; // e.g. "CORE", "ELECTIVE #", "MPU"
  lecturer: string; // e.g. "Ts. Dr. Rahim"
  room: string; // e.g. "Lab 4, Level 5" or "MS Teams"
  isOnline?: boolean; // true if online class
  day: 0 | 1 | 2 | 3 | 4; // 0=Mon, 1=Tue, 2=Wed, 3=Thu, 4=Fri
  startTime: string; // "HH:MM" e.g. "10:30"
  endTime: string; // "HH:MM" e.g. "12:30"
  color: string; // Pastel/modern color e.g. "#fecdd3" (pink), "#bfdbfe" (blue), "#dcfce7" (green)
  updatedAt?: string;
}

export interface Achievement {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  role?: string; // e.g. "Lead Organizer", "Participant"
  description: string;
  category?: string; // e.g. "Competition", "Club", "Volunteering"
  imageBase64: string | null;
  photoUrl?: string | null;
  photoUrls?: string[]; // max 5 https URLs or local data URLs
  updatedAt?: string;
}

export type CalendarEventType = 'Event' | 'Programme' | 'Test' | 'Assignment' | 'Other';

export interface CalendarEvent {
  id: string;
  title: string;
  type: CalendarEventType;
  date: string; // YYYY-MM-DD (Date start)
  endDate?: string; // YYYY-MM-DD (Date end, inclusive, optional for single-day events)
  allDay: boolean;
  startTime?: string; // HH:MM
  endTime?: string; // HH:MM
  location?: string;
  notes?: string;
  updatedAt?: string;
}

export type FeedbackCategory = 'Suggestion' | 'Compliment';

export interface FeedbackInput {
  rating: number;
  category: FeedbackCategory;
  message: string;
  studentName?: string;
  studentId?: string;
  page?: string;
  appBuild?: string;
}

export interface AdminFeedbackItem {
  id: string;
  userId: string;
  studentName: string | null;
  studentId: string | null;
  rating: number;
  category: FeedbackCategory;
  message: string;
  page?: string | null;
  appBuild?: string | null;
  reviewed: boolean;
  reviewedAt?: string | null;
  createdAt: string;
}

export interface AcademicAdvisor {
  name: string;
  email: string;
  phone: string;
}

export interface PortalSubjectMeta {
  code: string;
  normalizedCode: string;
  name: string;
  lecturer: string;
  group?: string;
  totalAbsent: number;
  totalSession: number;
  portalAbsentPercent: number;
  recordedSessions: number;
  attendedSessions: number;
  latestSessionDate?: string; // YYYY-MM-DD
  summaryOnly?: boolean;
}

export interface PortalAttendanceSyncMeta {
  version: 1;
  semesterCode: string;
  semesterLabel: string;
  studentId?: string;
  syncedAt: string; // ISO
  subjects: Record<string, PortalSubjectMeta>;
}

export type PreferredAiProvider =
  | 'gemini'
  | 'chatgpt'
  | 'claude'
  | 'perplexity'
  | 'copilot';

export type FinanceCategory =
  | 'Semester Fee'
  | 'Hostel / Accommodation'
  | 'Registration Fee'
  | 'Other';

export type FinanceSponsor =
  | 'Self-Sponsored'
  | 'MARA'
  | 'PTPTN'
  | 'Scholarship'
  | 'Other';

export type FinanceStatus =
  | 'Paid'
  | 'Partial'
  | 'Unpaid'
  | 'Overdue'
  | 'MARA Covered';

export type AccommodationType =
  | 'unikl_hostel'
  | 'rented_house'
  | 'not_applicable';

export type FinanceBillingCycle = 'per_semester' | 'monthly' | 'one_time';

export type StudentFeeType = 'local' | 'international';

export interface FinancePrefs {
  programmeId?: string;
  studentType: StudentFeeType;
  hasMaraLoan: boolean;
  accommodationType: AccommodationType;
  updatedAt?: string;
}

export interface FinanceItem {
  id: string;
  title: string;
  category: FinanceCategory;
  semester: string;
  totalAmount: number;
  paidAmount: number;
  sponsor: FinanceSponsor;
  coveredByMara?: boolean;
  accommodationType?: AccommodationType;
  billingCycle?: FinanceBillingCycle;
  programmeId?: string;
  studentType?: StudentFeeType;
  dueDate?: string; // YYYY-MM-DD
  receiptRef?: string;
  notes?: string;
  updatedAt?: string;
}

export type NewsCategory =
  | 'Upcoming Programme'
  | 'Campus Update'
  | 'Leadership & Admin'
  | 'Academic Notice'
  | 'General';

export interface UniKLNewsItem {
  id: string;
  title: string;
  summary: string;
  content: string;
  category: NewsCategory;
  imageUrls: string[];
  eventDate?: string; // YYYY-MM-DD
  actionLabel?: string;
  actionUrl?: string;
  showInPopup: boolean;
  isPublished: boolean;
  isPinned: boolean;
  expiresAt?: string; // YYYY-MM-DD
  publishedAt: string; // ISO
  updatedAt?: string;
}

export interface Profile {
  name: string;
  studentId: string;
  campus: string; // e.g. "UniKL MIIT", "UniKL BMI", etc.
  program: string; // e.g. "Bachelor of Software Engineering"
  currentSemester: string; // e.g. "Semester 4"
  targetCgpa: number;
  semesterStartDate?: string; // YYYY-MM-DD
  portalAttendanceMeta?: PortalAttendanceSyncMeta | null;
  financePrefs?: FinancePrefs | null;
  onboardingCompleted?: boolean;
  isAdmin?: boolean;
  preferredAi?: PreferredAiProvider;
  advisor?: AcademicAdvisor;
  updatedAt?: string;
}

export type TaskType = 'Assignment' | 'Quiz' | 'Project' | 'Lab Report' | 'Midterm Test';
export type TaskStatus = 'Pending' | 'Submitted';

export interface TaskItem {
  id: string;
  title: string;
  courseCode: string; // e.g. "IKB 10304"
  courseName?: string;
  type: TaskType;
  dueDate: string; // YYYY-MM-DD
  dueTime?: string; // HH:MM e.g. "23:59"
  weightage?: number; // e.g. 15 (%)
  status: TaskStatus;
  submissionLink?: string;
  notes?: string;
  updatedAt?: string;
}

export interface ExamPaper {
  id: string;
  courseCode: string;
  courseName: string;
  examDate: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  venue: string; // e.g. "Exam Hall 1, Level 3"
  seatNumber?: string; // e.g. "B-24"
  updatedAt?: string;
}

export interface UniversityExamPeriod {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  semesterLabel: string;
}

export interface StudyPlanSubject {
  rowNumber: number;
  year: number;
  sem: number;
  code: string;
  name: string;
  creditHours: number;
  category: string;
  preRequisite?: string;
  semesterTaken?: string;
  status: string;
  creditGained?: number;
}

export interface StudyPlanData {
  reportId?: string;
  studentName?: string;
  studentId?: string;
  programme?: string;
  institute?: string;
  acadSem?: string;
  academicAdvisor?: string;
  totalCreditToGraduate: number;
  completedCredits: number;
  currentSemCredits: number;
  totalListedCredits: number;
  subjects: StudyPlanSubject[];
  importedAt: string;
  updatedAt?: string;
}

export type AttendanceStatus =
  | 'Present'
  | 'Late'
  | 'Absent'
  | 'Medical Leave'
  | 'Cancelled';

export type AttendanceSource = 'qr' | 'manual' | 'leave' | 'portal';

export type AttendanceLocationStatus =
  | 'on_campus'
  | 'off_campus_flagged'
  | 'online'
  | 'not_required';

export interface AttendanceRecord {
  id: string;
  classId: string;
  courseCode: string;
  subject: string;
  lecturer: string;
  classType?: string;
  room?: string;
  sessionDate: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  status: AttendanceStatus;
  source: AttendanceSource;
  qrFingerprint?: string;
  remark?: string;
  scannedAt?: string;
  scanLat?: number;
  scanLng?: number;
  scanAccuracyM?: number;
  scanLocationStatus?: AttendanceLocationStatus;
  scanLocationLabel?: string;
  scanCampusName?: string;
  scanDistanceM?: number;
  scanLocationAt?: string;
  updatedAt?: string;
}

export interface AttendanceSettings {
  semesterStartDate: string; // YYYY-MM-DD
}

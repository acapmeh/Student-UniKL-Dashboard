'use client';

import { supabase } from './supabaseClient';
import {
  DEFAULT_ACHIEVEMENTS,
  DEFAULT_ATTENDANCE_RECORDS,
  DEFAULT_CALENDAR_EVENTS,
  DEFAULT_EXAMS,
  DEFAULT_FINANCE_ITEMS,
  DEFAULT_PROFILE,
  DEFAULT_RESULTS,
  DEFAULT_TASKS,
  DEFAULT_TIMETABLE,
  storage,
  STORAGE_KEYS,
} from './storage';
import {
  AccommodationType,
  Achievement,
  AttendanceLocationStatus,
  AttendanceRecord,
  AttendanceSource,
  AttendanceStatus,
  CalendarEvent,
  CalendarEventType,
  ClassEntry,
  ExamPaper,
  FinanceBillingCycle,
  FinanceCategory,
  FinanceItem,
  FinanceSponsor,
  NewsCategory,
  Profile,
  Semester,
  StudentFeeType,
  StudyPlanData,
  Subject,
  TaskItem,
  TaskStatus,
  TaskType,
  UniKLNewsItem,
} from './types';
import {
  enqueueSyncOperation,
  extractPendingSyncSets,
  flushSyncQueue,
  mergeLwwCollections,
  parseTimestampMs,
  resolveLwwRecord,
  SyncActionType,
  SyncEntityType,
  SyncOperation,
} from './offlineSync';
import { reconcileSemestersWithCloud } from './semesterSyncHelper';
import {
  DEFAULT_SAMPLE_IDS,
  filterOutUneditedSamples,
  reconcileCollectionWithCloud,
} from './cloudReconcileHelper';
import {
  ACADEMIC_PHASE_COLORS,
  AcademicCalendarPhase,
  AcademicPhaseKind,
  getAllAcademicPhases,
} from './academicCalendar';
import type { NotificationPreferences } from './notificationHelper';
import type { SerializedPushSubscription } from './pushHelper';
import { hadLegacyAdvisorSample, sanitizeAdvisor } from './advisorHelper';
import {
  buildNewsImagePath,
  MAX_NEWS_PHOTOS,
  NEWS_CATEGORIES,
  sanitizeNewsActionUrl,
  sortNewsItems,
} from './newsHelper';
import { compressImageFile } from './imageCompression';

export interface SyncMeta {
  lastSyncedAt?: string;
  lastError?: string | null;
}

const SYNC_EVENT = 'unikl_sync_state_change';
let activeFlushPromise: Promise<{ syncedCount: number; remainingCount: number; error: string | null }> | null =
  null;

function emitSyncStateChange(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SYNC_EVENT));
  }
}

export function getSyncQueue(): SyncOperation[] {
  return storage.get<SyncOperation[]>(STORAGE_KEYS.SYNC_QUEUE, []);
}

export function setSyncQueue(queue: SyncOperation[]): void {
  storage.set(STORAGE_KEYS.SYNC_QUEUE, queue);
  emitSyncStateChange();
}

export function getSyncMeta(): SyncMeta {
  return storage.get<SyncMeta>(STORAGE_KEYS.SYNC_META, {});
}

export function setSyncMeta(meta: SyncMeta): void {
  storage.set(STORAGE_KEYS.SYNC_META, meta);
  emitSyncStateChange();
}

export function getPendingSyncCount(): number {
  return getSyncQueue().length;
}

function nowIso(): string {
  return new Date().toISOString();
}

function queueOperation(
  entity: SyncEntityType,
  recordId: string,
  action: SyncActionType,
  payload: unknown,
  updatedAt: string
): void {
  const current = getSyncQueue();
  const next = enqueueSyncOperation(current, {
    opId: `${entity}-${recordId}-${Date.now()}`,
    entity,
    recordId,
    action,
    payload,
    updatedAt,
  });
  setSyncQueue(next);
}

function isOnlineBrowser(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

function toDbClass(userId: string, entry: ClassEntry, updatedAt: string) {
  return {
    id: entry.id,
    user_id: userId,
    code: entry.code,
    subject: entry.subject,
    class_type: entry.classType || 'Lecture',
    category: entry.category || null,
    lecturer: entry.lecturer,
    room: entry.room,
    is_online: Boolean(entry.isOnline),
    day: entry.day,
    start_time: entry.startTime,
    end_time: entry.endTime,
    color: entry.color,
    updated_at: updatedAt,
  };
}

function toDbSemester(userId: string, sem: Semester, updatedAt: string) {
  return {
    id: sem.id,
    user_id: userId,
    name: sem.name,
    subjects: sem.subjects,
    updated_at: updatedAt,
  };
}

function toDbTask(userId: string, task: TaskItem, updatedAt: string) {
  return {
    id: task.id,
    user_id: userId,
    title: task.title,
    course_code: task.courseCode,
    course_name: task.courseName || null,
    type: task.type,
    due_date: task.dueDate,
    due_time: task.dueTime || null,
    weightage: task.weightage ?? null,
    status: task.status,
    submission_link: task.submissionLink || null,
    notes: task.notes || null,
    updated_at: updatedAt,
  };
}

function toDbAchievement(userId: string, item: Achievement, updatedAt: string) {
  const photoUrls = (item.photoUrls || [])
    .filter((u) => u.startsWith('https://'))
    .slice(0, 5);
  return {
    id: item.id,
    user_id: userId,
    title: item.title,
    role: item.role || null,
    category: item.category || 'General',
    date: item.date,
    description: item.description,
    photo_url: photoUrls[0] || item.photoUrl || null,
    photo_urls: photoUrls,
    updated_at: updatedAt,
  };
}

function toDbCalendarEvent(userId: string, event: CalendarEvent, updatedAt: string) {
  return {
    id: event.id,
    user_id: userId,
    title: event.title,
    type: event.type || 'Event',
    date: event.date,
    end_date: event.endDate || null,
    all_day: Boolean(event.allDay),
    start_time: event.startTime || null,
    end_time: event.endTime || null,
    location: event.location || null,
    notes: event.notes || null,
    updated_at: updatedAt,
  };
}

function toDbExam(userId: string, exam: ExamPaper, updatedAt: string) {
  return {
    id: exam.id,
    user_id: userId,
    course_code: exam.courseCode,
    course_name: exam.courseName,
    exam_date: exam.examDate,
    start_time: exam.startTime,
    end_time: exam.endTime,
    venue: exam.venue,
    seat_number: exam.seatNumber || null,
    updated_at: updatedAt,
  };
}

interface DbAttendanceRecord {
  id: string;
  class_id: string;
  course_code: string;
  subject: string;
  lecturer: string;
  class_type?: string | null;
  room?: string | null;
  session_date: string;
  start_time: string;
  end_time: string;
  status: AttendanceStatus;
  source: AttendanceSource;
  qr_fingerprint?: string | null;
  remark?: string | null;
  scanned_at?: string | null;
  scan_lat?: number | null;
  scan_lng?: number | null;
  scan_accuracy_m?: number | null;
  scan_location_status?: AttendanceLocationStatus | null;
  scan_location_label?: string | null;
  scan_campus_name?: string | null;
  scan_distance_m?: number | null;
  scan_location_at?: string | null;
  updated_at?: string;
  created_at?: string;
}

export function toDbAttendanceRecord(
  userId: string,
  record: AttendanceRecord,
  updatedAt: string
) {
  return {
    id: record.id,
    user_id: userId,
    class_id: record.classId,
    course_code: record.courseCode,
    subject: record.subject,
    lecturer: record.lecturer,
    class_type: record.classType || null,
    room: record.room || null,
    session_date: record.sessionDate,
    start_time: record.startTime,
    end_time: record.endTime,
    status: record.status,
    source: record.source,
    qr_fingerprint: record.qrFingerprint || null,
    remark: record.remark || null,
    scanned_at: record.scannedAt || null,
    scan_lat:
      typeof record.scanLat === 'number' && Number.isFinite(record.scanLat)
        ? record.scanLat
        : null,
    scan_lng:
      typeof record.scanLng === 'number' && Number.isFinite(record.scanLng)
        ? record.scanLng
        : null,
    scan_accuracy_m:
      typeof record.scanAccuracyM === 'number' && Number.isFinite(record.scanAccuracyM)
        ? Math.round(record.scanAccuracyM)
        : null,
    scan_location_status: record.scanLocationStatus || null,
    scan_location_label: record.scanLocationLabel || null,
    scan_campus_name: record.scanCampusName || null,
    scan_distance_m:
      typeof record.scanDistanceM === 'number' && Number.isFinite(record.scanDistanceM)
        ? Math.round(record.scanDistanceM)
        : null,
    scan_location_at: record.scanLocationAt || null,
    updated_at: updatedAt,
  };
}

export function fromDbAttendanceRecord(d: DbAttendanceRecord): AttendanceRecord {
  return {
    id: d.id,
    classId: d.class_id,
    courseCode: d.course_code,
    subject: d.subject,
    lecturer: d.lecturer,
    classType: d.class_type || undefined,
    room: d.room || undefined,
    sessionDate: d.session_date,
    startTime: d.start_time,
    endTime: d.end_time,
    status: d.status,
    source: d.source,
    qrFingerprint: d.qr_fingerprint || undefined,
    remark: d.remark || undefined,
    scannedAt: d.scanned_at || undefined,
    scanLat:
      typeof d.scan_lat === 'number' && Number.isFinite(d.scan_lat)
        ? d.scan_lat
        : undefined,
    scanLng:
      typeof d.scan_lng === 'number' && Number.isFinite(d.scan_lng)
        ? d.scan_lng
        : undefined,
    scanAccuracyM:
      typeof d.scan_accuracy_m === 'number' && Number.isFinite(d.scan_accuracy_m)
        ? d.scan_accuracy_m
        : undefined,
    scanLocationStatus: d.scan_location_status || undefined,
    scanLocationLabel: d.scan_location_label || undefined,
    scanCampusName: d.scan_campus_name || undefined,
    scanDistanceM:
      typeof d.scan_distance_m === 'number' && Number.isFinite(d.scan_distance_m)
        ? d.scan_distance_m
        : undefined,
    scanLocationAt: d.scan_location_at || undefined,
    updatedAt: d.updated_at || d.created_at,
  };
}

interface DbFinanceItem {
  id: string;
  title: string;
  category: FinanceCategory;
  semester: string;
  total_amount: number | string;
  paid_amount: number | string;
  sponsor: FinanceSponsor;
  covered_by_mara?: boolean;
  accommodation_type?: AccommodationType | null;
  billing_cycle?: FinanceBillingCycle | null;
  programme_id?: string | null;
  student_type?: StudentFeeType | null;
  due_date?: string | null;
  receipt_ref?: string | null;
  notes?: string | null;
  updated_at?: string;
  created_at?: string;
}

export function toDbFinanceItem(
  userId: string,
  item: FinanceItem,
  updatedAt: string
) {
  return {
    id: item.id,
    user_id: userId,
    title: item.title,
    category: item.category,
    semester: item.semester,
    total_amount: Number.isFinite(item.totalAmount) ? item.totalAmount : 0,
    paid_amount: Number.isFinite(item.paidAmount) ? item.paidAmount : 0,
    sponsor: item.sponsor || 'Self-Sponsored',
    covered_by_mara: Boolean(item.coveredByMara || item.sponsor === 'MARA'),
    accommodation_type: item.accommodationType || null,
    billing_cycle: item.billingCycle || 'per_semester',
    programme_id: item.programmeId || null,
    student_type: item.studentType || 'local',
    due_date: item.dueDate || null,
    receipt_ref: item.receiptRef || null,
    notes: item.notes || null,
    updated_at: updatedAt,
  };
}

export function fromDbFinanceItem(d: DbFinanceItem): FinanceItem {
  const total = Number(d.total_amount);
  const paid = Number(d.paid_amount);
  return {
    id: d.id,
    title: d.title,
    category: d.category,
    semester: d.semester,
    totalAmount: Number.isFinite(total) ? total : 0,
    paidAmount: Number.isFinite(paid) ? paid : 0,
    sponsor: d.sponsor || 'Self-Sponsored',
    coveredByMara: Boolean(d.covered_by_mara || d.sponsor === 'MARA'),
    accommodationType: d.accommodation_type || undefined,
    billingCycle: d.billing_cycle || undefined,
    programmeId: d.programme_id || undefined,
    studentType: d.student_type || undefined,
    dueDate: d.due_date || undefined,
    receiptRef: d.receipt_ref || undefined,
    notes: d.notes || undefined,
    updatedAt: d.updated_at || d.created_at,
  };
}

function toDbProfile(userId: string, profile: Profile, updatedAt: string) {
  return {
    id: userId,
    name: profile.name,
    student_id: profile.studentId,
    campus: profile.campus,
    program: profile.program,
    current_semester: profile.currentSemester,
    target_cgpa: profile.targetCgpa,
    semester_start_date: profile.semesterStartDate || null,
    portal_attendance_meta: profile.portalAttendanceMeta ?? null,
    finance_prefs: profile.financePrefs ?? null,
    onboarding_completed: Boolean(profile.onboardingCompleted),
    preferred_ai: profile.preferredAi || 'gemini',
    advisor: profile.advisor || null,
    updated_at: updatedAt,
  };
}

function assertNoSbError(error: { message: string } | null): void {
  if (error) {
    throw new Error(error.message);
  }
}

async function executeSyncOp(userId: string, op: SyncOperation): Promise<void> {
  const ts = op.updatedAt || nowIso();

  switch (op.entity) {
    case 'classes': {
      if (op.action === 'delete') {
        const { error } = await supabase
          .from('classes')
          .delete()
          .eq('id', op.recordId)
          .eq('user_id', userId);
        assertNoSbError(error);
        return;
      }
      if (op.action === 'replace_all') {
        const list = (op.payload as ClassEntry[]) || [];
        const { error: delErr } = await supabase
          .from('classes')
          .delete()
          .eq('user_id', userId);
        assertNoSbError(delErr);
        if (list.length > 0) {
          const { error: upErr } = await supabase
            .from('classes')
            .upsert(list.map((c) => toDbClass(userId, c, c.updatedAt || ts)));
          assertNoSbError(upErr);
        }
        return;
      }
      const entry = op.payload as ClassEntry;
      const { error } = await supabase
        .from('classes')
        .upsert(toDbClass(userId, entry, ts));
      assertNoSbError(error);
      return;
    }

    case 'semesters': {
      if (op.action === 'delete') {
        const { error } = await supabase
          .from('semesters')
          .delete()
          .eq('id', op.recordId)
          .eq('user_id', userId);
        assertNoSbError(error);
        return;
      }
      if (op.action === 'replace_all') {
        const list = (op.payload as Semester[]) || [];
        const { error: delErr } = await supabase
          .from('semesters')
          .delete()
          .eq('user_id', userId);
        assertNoSbError(delErr);
        if (list.length > 0) {
          const { error: upErr } = await supabase
            .from('semesters')
            .upsert(list.map((s) => toDbSemester(userId, s, s.updatedAt || ts)));
          assertNoSbError(upErr);
        }
        return;
      }
      const sem = op.payload as Semester;
      const { error } = await supabase
        .from('semesters')
        .upsert(toDbSemester(userId, sem, ts));
      assertNoSbError(error);
      return;
    }

    case 'tasks': {
      if (op.action === 'delete') {
        const { error } = await supabase
          .from('tasks')
          .delete()
          .eq('id', op.recordId)
          .eq('user_id', userId);
        assertNoSbError(error);
        return;
      }
      if (op.action === 'replace_all') {
        const list = (op.payload as TaskItem[]) || [];
        const { error: delErr } = await supabase
          .from('tasks')
          .delete()
          .eq('user_id', userId);
        assertNoSbError(delErr);
        if (list.length > 0) {
          const { error: upErr } = await supabase
            .from('tasks')
            .upsert(list.map((t) => toDbTask(userId, t, t.updatedAt || ts)));
          assertNoSbError(upErr);
        }
        return;
      }
      const task = op.payload as TaskItem;
      const { error } = await supabase
        .from('tasks')
        .upsert(toDbTask(userId, task, ts));
      assertNoSbError(error);
      return;
    }

    case 'achievements': {
      if (op.action === 'delete') {
        const { error } = await supabase
          .from('achievements')
          .delete()
          .eq('id', op.recordId)
          .eq('user_id', userId);
        assertNoSbError(error);
        return;
      }
      if (op.action === 'replace_all') {
        const list = (op.payload as Achievement[]) || [];
        const { error: delErr } = await supabase
          .from('achievements')
          .delete()
          .eq('user_id', userId);
        assertNoSbError(delErr);
        if (list.length > 0) {
          const { error: upErr } = await supabase
            .from('achievements')
            .upsert(list.map((a) => toDbAchievement(userId, a, a.updatedAt || ts)));
          assertNoSbError(upErr);
        }
        return;
      }
      const item = op.payload as Achievement;
      const { error } = await supabase
        .from('achievements')
        .upsert(toDbAchievement(userId, item, ts));
      assertNoSbError(error);
      return;
    }

    case 'exams': {
      if (op.action === 'delete') {
        const { error } = await supabase
          .from('exams')
          .delete()
          .eq('id', op.recordId)
          .eq('user_id', userId);
        assertNoSbError(error);
        return;
      }
      const exam = op.payload as ExamPaper;
      const { error } = await supabase
        .from('exams')
        .upsert(toDbExam(userId, exam, ts));
      assertNoSbError(error);
      return;
    }

    case 'calendar_events': {
      if (op.action === 'delete') {
        const { error } = await supabase
          .from('calendar_events')
          .delete()
          .eq('id', op.recordId)
          .eq('user_id', userId);
        assertNoSbError(error);
        return;
      }
      if (op.action === 'replace_all') {
        const list = (op.payload as CalendarEvent[]) || [];
        const { error: delErr } = await supabase
          .from('calendar_events')
          .delete()
          .eq('user_id', userId);
        assertNoSbError(delErr);
        if (list.length > 0) {
          const { error: upErr } = await supabase
            .from('calendar_events')
            .upsert(list.map((ev) => toDbCalendarEvent(userId, ev, ev.updatedAt || ts)));
          assertNoSbError(upErr);
        }
        return;
      }
      const event = op.payload as CalendarEvent;
      const { error } = await supabase
        .from('calendar_events')
        .upsert(toDbCalendarEvent(userId, event, ts));
      assertNoSbError(error);
      return;
    }

    case 'attendance_records': {
      if (op.action === 'delete') {
        const { error } = await supabase
          .from('attendance_records')
          .delete()
          .eq('id', op.recordId)
          .eq('user_id', userId);
        assertNoSbError(error);
        return;
      }
      if (op.action === 'replace_all') {
        const list = (op.payload as AttendanceRecord[]) || [];
        const { error: delErr } = await supabase
          .from('attendance_records')
          .delete()
          .eq('user_id', userId);
        assertNoSbError(delErr);
        if (list.length > 0) {
          const { error: upErr } = await supabase
            .from('attendance_records')
            .upsert(list.map((r) => toDbAttendanceRecord(userId, r, r.updatedAt || ts)));
          assertNoSbError(upErr);
        }
        return;
      }
      const record = op.payload as AttendanceRecord;
      const { error } = await supabase
        .from('attendance_records')
        .upsert(toDbAttendanceRecord(userId, record, ts));
      assertNoSbError(error);
      return;
    }

    case 'finance_items': {
      if (op.action === 'delete') {
        const { error } = await supabase
          .from('student_finance_items')
          .delete()
          .eq('id', op.recordId)
          .eq('user_id', userId);
        assertNoSbError(error);
        return;
      }
      if (op.action === 'replace_all') {
        const list = (op.payload as FinanceItem[]) || [];
        const { error: delErr } = await supabase
          .from('student_finance_items')
          .delete()
          .eq('user_id', userId);
        assertNoSbError(delErr);
        if (list.length > 0) {
          const { error: upErr } = await supabase
            .from('student_finance_items')
            .upsert(list.map((f) => toDbFinanceItem(userId, f, f.updatedAt || ts)));
          assertNoSbError(upErr);
        }
        return;
      }
      const item = op.payload as FinanceItem;
      const { error } = await supabase
        .from('student_finance_items')
        .upsert(toDbFinanceItem(userId, item, ts));
      assertNoSbError(error);
      return;
    }

    case 'profile': {
      const profile = op.payload as Profile;
      const { error } = await supabase
        .from('profiles')
        .upsert(toDbProfile(userId, profile, ts));
      assertNoSbError(error);
      return;
    }

    case 'study_plan': {
      if (op.action === 'delete') {
        const { error } = await supabase
          .from('study_plans')
          .delete()
          .eq('user_id', userId);
        assertNoSbError(error);
        return;
      }
      const plan = op.payload as StudyPlanData;
      const { error } = await supabase.from('study_plans').upsert({
        user_id: userId,
        plan,
        updated_at: ts,
      });
      assertNoSbError(error);
    }
  }
}

/**
 * Flushes any queued offline operations to Supabase when online and authenticated.
 */
export async function flushPendingSync(
  userId: string
): Promise<{ syncedCount: number; remainingCount: number; error: string | null }> {
  if (activeFlushPromise) {
    return activeFlushPromise;
  }

  activeFlushPromise = (async () => {
    const queue = getSyncQueue();
    if (!userId || !isOnlineBrowser()) {
      return { syncedCount: 0, remainingCount: queue.length, error: null };
    }

    if (queue.length === 0) {
      return { syncedCount: 0, remainingCount: 0, error: null };
    }

    let lastError: string | null = null;
    const result = await flushSyncQueue(
      queue,
      async (op) => {
        try {
          await executeSyncOp(userId, op);
        } catch (err) {
          lastError = err instanceof Error ? err.message : 'Sync failed';
          throw err;
        }
      },
      isOnlineBrowser()
    );

    setSyncQueue(result.remaining);
    if (result.syncedCount > 0 || result.remaining.length === 0) {
      setSyncMeta({
        lastSyncedAt: nowIso(),
        lastError: lastError,
      });
    } else if (lastError) {
      setSyncMeta({
        ...getSyncMeta(),
        lastError,
      });
    }

    return {
      syncedCount: result.syncedCount,
      remainingCount: result.remaining.length,
      error: lastError,
    };
  })();

  try {
    return await activeFlushPromise;
  } finally {
    activeFlushPromise = null;
  }
}

/**
 * Queues a record upsert and attempts immediate sync if online & signed in.
 */
export async function syncRecordUpsert<T extends { id: string; updatedAt?: string }>(
  entity: Exclude<SyncEntityType, 'profile' | 'study_plan'>,
  record: T,
  userId?: string | null
): Promise<T> {
  const ts = record.updatedAt || nowIso();
  const stamped = { ...record, updatedAt: ts };
  queueOperation(entity, stamped.id, 'upsert', stamped, ts);

  if (userId && isOnlineBrowser()) {
    await flushPendingSync(userId);
  }
  return stamped;
}

/**
 * Queues a record deletion and attempts immediate sync if online & signed in.
 */
export async function syncRecordDelete(
  entity: Exclude<SyncEntityType, 'profile' | 'study_plan'>,
  recordId: string,
  userId?: string | null
): Promise<void> {
  const ts = nowIso();
  queueOperation(entity, recordId, 'delete', undefined, ts);

  if (userId && isOnlineBrowser()) {
    await flushPendingSync(userId);
  }
}

/**
 * Queues a full-collection replacement (e.g. Study Plan sync or reset) and flushes when online.
 */
export async function syncReplaceAll<T extends { id?: string; updatedAt?: string }>(
  entity:
    | 'classes'
    | 'semesters'
    | 'tasks'
    | 'achievements'
    | 'attendance_records'
    | 'finance_items',
  items: T[],
  userId?: string | null
): Promise<T[]> {
  const ts = nowIso();
  const stamped = items.map((item) => ({ ...item, updatedAt: item.updatedAt || ts }));
  queueOperation(entity, '__all__', 'replace_all', stamped, ts);

  if (userId && isOnlineBrowser()) {
    await flushPendingSync(userId);
  }
  return stamped;
}

export async function syncProfileUpsert(
  profile: Profile,
  userId?: string | null
): Promise<Profile> {
  const ts = nowIso();
  const stamped: Profile = {
    ...profile,
    advisor: sanitizeAdvisor(profile.advisor),
    updatedAt: ts,
  };
  storage.set(STORAGE_KEYS.PROFILE, stamped);
  queueOperation('profile', userId || 'local', 'upsert', stamped, ts);

  if (userId && isOnlineBrowser()) {
    await flushPendingSync(userId);
  }
  return stamped;
}

export async function syncStudyPlanUpsert(
  plan: StudyPlanData | null,
  userId?: string | null
): Promise<void> {
  const ts = nowIso();
  if (!plan) {
    storage.remove(STORAGE_KEYS.STUDY_PLAN);
    queueOperation('study_plan', userId || 'local', 'delete', undefined, ts);
  } else {
    const stamped: StudyPlanData = { ...plan, updatedAt: ts };
    storage.set(STORAGE_KEYS.STUDY_PLAN, stamped);
    queueOperation('study_plan', userId || 'local', 'upsert', stamped, ts);
  }

  if (userId && isOnlineBrowser()) {
    await flushPendingSync(userId);
  }
}

export async function loadAndMergeClasses(userId?: string | null): Promise<ClassEntry[]> {
  const local = storage.get<ClassEntry[]>(STORAGE_KEYS.TIMETABLE, DEFAULT_TIMETABLE);
  if (!userId || !isOnlineBrowser()) return local;

  try {
    await flushPendingSync(userId);
    const { data, error } = await supabase
      .from('classes')
      .select('*')
      .eq('user_id', userId);
    if (error || !data || data.length === 0) return local;

    interface DbClass {
      id: string;
      code: string;
      subject: string;
      class_type?: ClassEntry['classType'];
      category?: string | null;
      lecturer: string;
      room: string;
      is_online?: boolean;
      day: number;
      start_time: string;
      end_time: string;
      color: string;
      updated_at?: string;
      created_at?: string;
    }

    const remote: ClassEntry[] = (data as unknown as DbClass[]).map((d) => ({
      id: d.id,
      code: d.code,
      subject: d.subject,
      classType: d.class_type,
      category: d.category || undefined,
      lecturer: d.lecturer,
      room: d.room,
      isOnline: d.is_online,
      day: (d.day >= 0 && d.day <= 4 ? d.day : 0) as 0 | 1 | 2 | 3 | 4,
      startTime: d.start_time,
      endTime: d.end_time,
      color: d.color,
      updatedAt: d.updated_at || d.created_at,
    }));

    const sets = extractPendingSyncSets(getSyncQueue(), 'classes');
    const merged = reconcileCollectionWithCloud(
      local,
      remote,
      sets,
      DEFAULT_SAMPLE_IDS.classes
    );
    storage.set(STORAGE_KEYS.TIMETABLE, merged);
    return merged;
  } catch (err) {
    console.warn('Offline/cloud merge fallback for classes:', err);
    return local;
  }
}

export async function loadAndMergeSemesters(userId?: string | null): Promise<Semester[]> {
  const local = storage.get<Semester[]>(STORAGE_KEYS.RESULTS, DEFAULT_RESULTS);
  if (!userId || !isOnlineBrowser()) return local;

  try {
    await flushPendingSync(userId);
    const { data, error } = await supabase
      .from('semesters')
      .select('*')
      .eq('user_id', userId);
    if (error || !data || data.length === 0) return local;

    interface DbSemester {
      id: string;
      name: string;
      subjects?: Subject[];
      updated_at?: string;
      created_at?: string;
    }

    const remote: Semester[] = (data as unknown as DbSemester[]).map((d) => ({
      id: d.id,
      name: d.name,
      subjects: Array.isArray(d.subjects) ? d.subjects : [],
      updatedAt: d.updated_at || d.created_at,
    }));

    const sets = extractPendingSyncSets(getSyncQueue(), 'semesters');
    const savedPlan = storage.get<StudyPlanData | null>(STORAGE_KEYS.STUDY_PLAN, null);
    const hasLocalStudyPlanSemesters =
      Boolean(savedPlan) && local.some((s) => s.id.startsWith('sp-sem-'));
    const remoteHasStudyPlan = remote.some((s) => s.id.startsWith('sp-sem-'));

    if (hasLocalStudyPlanSemesters && !remoteHasStudyPlan) {
      await syncReplaceAll('semesters', local, userId);
      return local;
    }

    const merged = reconcileSemestersWithCloud(local, remote, sets);
    storage.set(STORAGE_KEYS.RESULTS, merged);
    return merged;
  } catch (err) {
    console.warn('Offline/cloud merge fallback for semesters:', err);
    return local;
  }
}

export async function loadAndMergeTasks(userId?: string | null): Promise<TaskItem[]> {
  const local = storage.get<TaskItem[]>(STORAGE_KEYS.TASKS, DEFAULT_TASKS);
  if (!userId || !isOnlineBrowser()) return local;

  try {
    await flushPendingSync(userId);
    const { data, error } = await supabase
      .from('tasks')
      .select('*')
      .eq('user_id', userId);
    if (error) return local;

    if (!data || data.length === 0) {
      const sets = extractPendingSyncSets(getSyncQueue(), 'tasks');
      const userTasks = filterOutUneditedSamples(
        local,
        DEFAULT_SAMPLE_IDS.tasks,
        sets.pendingUpsertIds
      );
      // Seed remote tasks table only from real user-edited or newly created items
      if (userTasks.length > 0) {
        const ts = nowIso();
        const stamped = userTasks.map((t) => ({ ...t, updatedAt: t.updatedAt || ts }));
        await supabase
          .from('tasks')
          .upsert(stamped.map((t) => toDbTask(userId, t, t.updatedAt!)));
      }
      return local;
    }

    interface DbTask {
      id: string;
      title: string;
      course_code: string;
      course_name?: string | null;
      type: TaskType;
      due_date: string;
      due_time?: string | null;
      weightage?: number | null;
      status: TaskStatus;
      submission_link?: string | null;
      notes?: string | null;
      updated_at?: string;
      created_at?: string;
    }

    const remote: TaskItem[] = (data as unknown as DbTask[]).map((d) => ({
      id: d.id,
      title: d.title,
      courseCode: d.course_code,
      courseName: d.course_name || undefined,
      type: d.type,
      dueDate: d.due_date,
      dueTime: d.due_time || undefined,
      weightage: d.weightage ?? undefined,
      status: d.status,
      submissionLink: d.submission_link || undefined,
      notes: d.notes || undefined,
      updatedAt: d.updated_at || d.created_at,
    }));

    const sets = extractPendingSyncSets(getSyncQueue(), 'tasks');
    const merged = reconcileCollectionWithCloud(
      local,
      remote,
      sets,
      DEFAULT_SAMPLE_IDS.tasks
    );
    storage.set(STORAGE_KEYS.TASKS, merged);
    return merged;
  } catch (err) {
    console.warn('Offline/cloud merge fallback for tasks:', err);
    return local;
  }
}

export async function loadAndMergeAchievements(
  userId?: string | null
): Promise<Achievement[]> {
  const local = storage.get<Achievement[]>(
    STORAGE_KEYS.ACHIEVEMENTS,
    DEFAULT_ACHIEVEMENTS
  );
  if (!userId || !isOnlineBrowser()) return local;

  try {
    await flushPendingSync(userId);
    const { data, error } = await supabase
      .from('achievements')
      .select('*')
      .eq('user_id', userId)
      .order('date', { ascending: false });
    if (error || !data || data.length === 0) return local;

    interface DbAchievement {
      id: string;
      title: string;
      role?: string | null;
      category?: string | null;
      date: string;
      description: string;
      photo_url?: string | null;
      photo_urls?: string[] | null;
      updated_at?: string;
      created_at?: string;
    }

    const remote: Achievement[] = (data as unknown as DbAchievement[]).map((d) => ({
      id: d.id,
      title: d.title,
      role: d.role || undefined,
      category: d.category || undefined,
      date: d.date,
      description: d.description,
      imageBase64: null,
      photoUrl: d.photo_url,
      photoUrls: d.photo_urls?.length ? d.photo_urls : d.photo_url ? [d.photo_url] : [],
      updatedAt: d.updated_at || d.created_at,
    }));

    const sets = extractPendingSyncSets(getSyncQueue(), 'achievements');
    const merged = reconcileCollectionWithCloud(
      local,
      remote,
      sets,
      DEFAULT_SAMPLE_IDS.achievements
    );
    storage.set(STORAGE_KEYS.ACHIEVEMENTS, merged);
    return merged;
  } catch (err) {
    console.warn('Offline/cloud merge fallback for achievements:', err);
    return local;
  }
}

export async function loadAndMergeCalendarEvents(
  userId?: string | null
): Promise<CalendarEvent[]> {
  const local = storage.get<CalendarEvent[]>(
    STORAGE_KEYS.CALENDAR_EVENTS,
    DEFAULT_CALENDAR_EVENTS
  );
  if (!userId || !isOnlineBrowser()) return local;

  try {
    await flushPendingSync(userId);
    const { data, error } = await supabase
      .from('calendar_events')
      .select('*')
      .eq('user_id', userId);
    if (error) return local;

    if (!data || data.length === 0) {
      if (local.length > 0) {
        const ts = nowIso();
        const stamped = local.map((ev) => ({ ...ev, updatedAt: ev.updatedAt || ts }));
        await supabase
          .from('calendar_events')
          .upsert(stamped.map((ev) => toDbCalendarEvent(userId, ev, ev.updatedAt!)));
      }
      return local;
    }

    interface DbCalendarEvent {
      id: string;
      title: string;
      type: CalendarEventType;
      date: string;
      end_date?: string | null;
      all_day?: boolean;
      start_time?: string | null;
      end_time?: string | null;
      location?: string | null;
      notes?: string | null;
      updated_at?: string;
      created_at?: string;
    }

    const remote: CalendarEvent[] = (data as unknown as DbCalendarEvent[]).map((d) => ({
      id: d.id,
      title: d.title,
      type: d.type || 'Event',
      date: d.date,
      endDate: d.end_date || undefined,
      allDay: d.all_day ?? true,
      startTime: d.start_time || undefined,
      endTime: d.end_time || undefined,
      location: d.location || undefined,
      notes: d.notes || undefined,
      updatedAt: d.updated_at || d.created_at,
    }));

    const sets = extractPendingSyncSets(getSyncQueue(), 'calendar_events');
    const merged = mergeLwwCollections(local, remote, sets);
    storage.set(STORAGE_KEYS.CALENDAR_EVENTS, merged);
    return merged;
  } catch (err) {
    console.warn('Offline/cloud merge fallback for calendar_events:', err);
    return local;
  }
}

export async function loadAndMergeExams(userId?: string | null): Promise<ExamPaper[]> {
  const local = storage.get<ExamPaper[]>(STORAGE_KEYS.EXAMS, DEFAULT_EXAMS);
  if (!userId || !isOnlineBrowser()) return local;

  try {
    await flushPendingSync(userId);
    const { data, error } = await supabase
      .from('exams')
      .select('*')
      .eq('user_id', userId);
    if (error) return local;

    if (!data || data.length === 0) {
      const sets = extractPendingSyncSets(getSyncQueue(), 'exams');
      const userExams = filterOutUneditedSamples(
        local,
        DEFAULT_SAMPLE_IDS.exams,
        sets.pendingUpsertIds
      );
      if (userExams.length > 0) {
        const ts = nowIso();
        const stamped = userExams.map((e) => ({ ...e, updatedAt: e.updatedAt || ts }));
        await supabase
          .from('exams')
          .upsert(stamped.map((e) => toDbExam(userId, e, e.updatedAt!)));
      }
      return local;
    }

    interface DbExam {
      id: string;
      course_code: string;
      course_name: string;
      exam_date: string;
      start_time: string;
      end_time: string;
      venue: string;
      seat_number?: string | null;
      updated_at?: string;
      created_at?: string;
    }

    const remote: ExamPaper[] = (data as unknown as DbExam[]).map((d) => ({
      id: d.id,
      courseCode: d.course_code,
      courseName: d.course_name,
      examDate: d.exam_date,
      startTime: d.start_time,
      endTime: d.end_time,
      venue: d.venue,
      seatNumber: d.seat_number || undefined,
      updatedAt: d.updated_at || d.created_at,
    }));

    const sets = extractPendingSyncSets(getSyncQueue(), 'exams');
    const merged = reconcileCollectionWithCloud(
      local,
      remote,
      sets,
      DEFAULT_SAMPLE_IDS.exams
    );
    storage.set(STORAGE_KEYS.EXAMS, merged);
    return merged;
  } catch (err) {
    console.warn('Offline/cloud merge fallback for exams:', err);
    return local;
  }
}

export async function loadAndMergeProfile(userId?: string | null): Promise<Profile> {
  const rawLocal = storage.get<Profile>(STORAGE_KEYS.PROFILE, DEFAULT_PROFILE);
  const localHadLegacy = hadLegacyAdvisorSample(rawLocal.advisor);
  const local: Profile = localHadLegacy
    ? { ...rawLocal, advisor: sanitizeAdvisor(rawLocal.advisor) }
    : rawLocal;

  if (localHadLegacy) {
    storage.set(STORAGE_KEYS.PROFILE, local);
  }

  if (!userId || !isOnlineBrowser()) return local;

  try {
    await flushPendingSync(userId);
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    if (error || !data) return local;

    const remoteHadLegacy = hadLegacyAdvisorSample(data.advisor);
    const remoteMeta =
      (data.portal_attendance_meta as Profile['portalAttendanceMeta']) ?? null;
    const localMeta = local.portalAttendanceMeta ?? null;
    const resolvedPortalMeta = (() => {
      if (localMeta && remoteMeta) {
        return parseTimestampMs(localMeta.syncedAt) >= parseTimestampMs(remoteMeta.syncedAt)
          ? localMeta
          : remoteMeta;
      }
      return remoteMeta || localMeta || null;
    })();

    const remoteFinancePrefs = (data.finance_prefs as Profile['financePrefs']) ?? null;
    const localFinancePrefs = local.financePrefs ?? null;
    const resolvedFinancePrefs = (() => {
      if (localFinancePrefs && remoteFinancePrefs) {
        return parseTimestampMs(localFinancePrefs.updatedAt) >=
          parseTimestampMs(remoteFinancePrefs.updatedAt)
          ? localFinancePrefs
          : remoteFinancePrefs;
      }
      return remoteFinancePrefs || localFinancePrefs || null;
    })();

    const resolvedOnboardingCompleted =
      data.onboarding_completed === true || local.onboardingCompleted === true
        ? true
        : data.onboarding_completed === false
        ? false
        : local.onboardingCompleted;

    const resolvedPreferredAi =
      (data.preferred_ai as Profile['preferredAi']) || local.preferredAi || 'gemini';

    const remote: Profile & { id: string } = {
      id: userId,
      name: data.name || local.name,
      studentId: data.student_id || local.studentId,
      campus: data.campus || local.campus,
      program: data.program || local.program,
      currentSemester: data.current_semester || local.currentSemester,
      targetCgpa: data.target_cgpa ? parseFloat(data.target_cgpa) : local.targetCgpa,
      semesterStartDate: data.semester_start_date || local.semesterStartDate,
      portalAttendanceMeta: resolvedPortalMeta,
      financePrefs: resolvedFinancePrefs,
      onboardingCompleted: resolvedOnboardingCompleted,
      preferredAi: resolvedPreferredAi,
      advisor: sanitizeAdvisor(data.advisor || local.advisor),
      updatedAt: data.updated_at || data.created_at,
    };

    const winner = resolveLwwRecord({ ...local, id: userId }, remote);
    if (!winner) return local;
    const { id: _id, ...cleanProfile } = winner;
    void _id;
    const finalProfile: Profile = {
      ...cleanProfile,
      portalAttendanceMeta: resolvedPortalMeta ?? cleanProfile.portalAttendanceMeta ?? null,
      financePrefs: resolvedFinancePrefs ?? cleanProfile.financePrefs ?? null,
      onboardingCompleted: resolvedOnboardingCompleted,
      preferredAi: (cleanProfile.preferredAi as Profile['preferredAi']) || resolvedPreferredAi,
      advisor: sanitizeAdvisor(cleanProfile.advisor),
    };
    storage.set(STORAGE_KEYS.PROFILE, finalProfile);

    if (remoteHadLegacy) {
      await syncProfileUpsert(finalProfile, userId);
    }

    return finalProfile;
  } catch (err) {
    console.warn('Offline/cloud merge fallback for profile:', err);
    return local;
  }
}

export async function loadAndMergeStudyPlan(
  userId?: string | null
): Promise<StudyPlanData | null> {
  const local = storage.get<StudyPlanData | null>(STORAGE_KEYS.STUDY_PLAN, null);
  if (!userId || !isOnlineBrowser()) return local;

  try {
    await flushPendingSync(userId);
    const { data, error } = await supabase
      .from('study_plans')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error || !data || !data.plan) return local;

    const remote = {
      ...(data.plan as StudyPlanData),
      updatedAt: data.updated_at || data.created_at || (data.plan as StudyPlanData).importedAt,
    };

    if (!local) {
      storage.set(STORAGE_KEYS.STUDY_PLAN, remote);
      return remote;
    }

    const localMs = parseTimestampMs(local.updatedAt || local.importedAt);
    const remoteMs = parseTimestampMs(remote.updatedAt);
    const winner = localMs >= remoteMs ? local : remote;
    storage.set(STORAGE_KEYS.STUDY_PLAN, winner);
    return winner;
  } catch (err) {
    console.warn('Offline/cloud merge fallback for study_plan:', err);
    return local;
  }
}

export async function loadAndMergeAttendanceRecords(
  userId?: string | null
): Promise<AttendanceRecord[]> {
  const local = storage.get<AttendanceRecord[]>(
    STORAGE_KEYS.ATTENDANCE_RECORDS,
    DEFAULT_ATTENDANCE_RECORDS
  );
  if (!userId || !isOnlineBrowser()) return local;

  try {
    await flushPendingSync(userId);
    const { data, error } = await supabase
      .from('attendance_records')
      .select('*')
      .eq('user_id', userId);
    if (error) return local;

    if (!data || data.length === 0) {
      if (local.length > 0) {
        const ts = nowIso();
        const stamped = local.map((r) => ({ ...r, updatedAt: r.updatedAt || ts }));
        await supabase
          .from('attendance_records')
          .upsert(stamped.map((r) => toDbAttendanceRecord(userId, r, r.updatedAt!)));
      }
      return local;
    }

    const remote: AttendanceRecord[] = (data as unknown as DbAttendanceRecord[]).map(
      fromDbAttendanceRecord
    );

    const sets = extractPendingSyncSets(getSyncQueue(), 'attendance_records');
    const merged = mergeLwwCollections(local, remote, sets);
    storage.set(STORAGE_KEYS.ATTENDANCE_RECORDS, merged);
    return merged;
  } catch (err) {
    console.warn('Offline/cloud merge fallback for attendance_records:', err);
    return local;
  }
}

export async function loadAndMergeFinanceItems(
  userId?: string | null
): Promise<FinanceItem[]> {
  const local = storage.get<FinanceItem[]>(
    STORAGE_KEYS.FINANCE_ITEMS,
    DEFAULT_FINANCE_ITEMS
  );
  if (!userId || !isOnlineBrowser()) return local;

  try {
    await flushPendingSync(userId);
    const { data, error } = await supabase
      .from('student_finance_items')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false });
    if (error) return local;

    if (!data || data.length === 0) {
      if (local.length > 0) {
        const ts = nowIso();
        const stamped = local.map((item) => ({ ...item, updatedAt: item.updatedAt || ts }));
        await supabase
          .from('student_finance_items')
          .upsert(stamped.map((item) => toDbFinanceItem(userId, item, item.updatedAt!)));
      }
      return local;
    }

    const remote: FinanceItem[] = (data as unknown as DbFinanceItem[]).map(
      fromDbFinanceItem
    );

    const sets = extractPendingSyncSets(getSyncQueue(), 'finance_items');
    const merged = mergeLwwCollections(local, remote, sets);
    storage.set(STORAGE_KEYS.FINANCE_ITEMS, merged);
    return merged;
  } catch (err) {
    console.warn('Offline/cloud merge fallback for finance_items:', err);
    return local;
  }
}

export async function syncUpsertFinanceItem(
  item: FinanceItem,
  userId?: string | null
): Promise<FinanceItem> {
  const ts = nowIso();
  const stamped: FinanceItem = {
    ...item,
    coveredByMara: Boolean(item.coveredByMara || item.sponsor === 'MARA'),
    updatedAt: ts,
  };
  const current = storage.get<FinanceItem[]>(
    STORAGE_KEYS.FINANCE_ITEMS,
    DEFAULT_FINANCE_ITEMS
  );
  const exists = current.some((f) => f.id === stamped.id);
  const next = exists
    ? current.map((f) => (f.id === stamped.id ? stamped : f))
    : [stamped, ...current];
  storage.set(STORAGE_KEYS.FINANCE_ITEMS, next);
  return syncRecordUpsert('finance_items', stamped, userId);
}

export async function syncDeleteFinanceItem(
  id: string,
  userId?: string | null
): Promise<void> {
  const current = storage.get<FinanceItem[]>(
    STORAGE_KEYS.FINANCE_ITEMS,
    DEFAULT_FINANCE_ITEMS
  );
  storage.set(
    STORAGE_KEYS.FINANCE_ITEMS,
    current.filter((f) => f.id !== id)
  );
  await syncRecordDelete('finance_items', id, userId);
}

/**
 * Reconciles all pending offline mutations and refreshes all synced entities from Supabase.
 */
export async function syncAllEntitiesWithCloud(userId: string): Promise<void> {
  if (!userId || !isOnlineBrowser()) return;
  await flushPendingSync(userId);
  await Promise.allSettled([
    loadAndMergeProfile(userId),
    loadAndMergeClasses(userId),
    loadAndMergeSemesters(userId),
    loadAndMergeTasks(userId),
    loadAndMergeCalendarEvents(userId),
    loadAndMergeAchievements(userId),
    loadAndMergeExams(userId),
    loadAndMergeAttendanceRecords(userId),
    loadAndMergeFinanceItems(userId),
    loadAndMergeStudyPlan(userId),
  ]);
  setSyncMeta({ lastSyncedAt: nowIso(), lastError: null });
}

const PUSH_DISPATCH_URL = `${
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://tsmozdodmnjgyguchyhn.supabase.co'
}/functions/v1/push-dispatch`;

export async function fetchVapidPublicKey(): Promise<string | null> {
  const envKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  if (envKey) return envKey;
  if (!isOnlineBrowser()) return null;
  try {
    const res = await fetch(`${PUSH_DISPATCH_URL}?action=vapid-public-key`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { publicKey?: string };
    return typeof data.publicKey === 'string' && data.publicKey.trim()
      ? data.publicKey.trim()
      : null;
  } catch {
    return null;
  }
}

export async function upsertPushSubscription(
  userId: string,
  sub: SerializedPushSubscription,
  opts: {
    platform: string;
    userAgent?: string;
    prefs: NotificationPreferences;
  }
): Promise<boolean> {
  if (!userId || !isOnlineBrowser()) return false;
  try {
    const { error } = await supabase.from('push_subscriptions').upsert(
      {
        user_id: userId,
        endpoint: sub.endpoint,
        p256dh: sub.p256dh,
        auth: sub.auth,
        platform: opts.platform || 'unknown',
        user_agent: opts.userAgent || null,
        notifications_enabled: opts.prefs.enabled,
        class_reminders: opts.prefs.classReminders,
        task_reminders: opts.prefs.taskReminders,
        event_reminders: opts.prefs.eventReminders !== false,
        updated_at: nowIso(),
      },
      { onConflict: 'endpoint' }
    );
    return !error;
  } catch {
    return false;
  }
}

export async function deletePushSubscription(endpoint: string): Promise<void> {
  if (!endpoint || !isOnlineBrowser()) return;
  try {
    await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint);
  } catch {
    // best-effort cleanup
  }
}

export async function syncPomodoroScheduleToCloud(
  userId: string | null | undefined,
  schedule: {
    phase: 'study' | 'break';
    status: 'idle' | 'running' | 'paused' | 'ringing';
    phaseEndsAt: number | null;
    studyMinutes: number;
    breakMinutes: number;
  }
): Promise<void> {
  if (!isOnlineBrowser()) return;
  try {
    let resolvedUserId = userId || null;
    if (!resolvedUserId) {
      const { data } = await supabase.auth.getSession();
      resolvedUserId = data.session?.user?.id || null;
    }
    if (!resolvedUserId) return;

    await supabase.from('pomodoro_push_schedules').upsert(
      {
        user_id: resolvedUserId,
        phase: schedule.phase,
        status: schedule.status,
        phase_ends_at:
          schedule.phaseEndsAt !== null && Number.isFinite(schedule.phaseEndsAt)
            ? new Date(schedule.phaseEndsAt).toISOString()
            : null,
        study_minutes: schedule.studyMinutes,
        break_minutes: schedule.breakMinutes,
        notified_for_end_at: null,
        updated_at: nowIso(),
      },
      { onConflict: 'user_id' }
    );
  } catch {
    // background schedule sync is best-effort
  }
}

export async function triggerDelayedTestPush(
  delaySeconds = 5
): Promise<{
  ok: boolean;
  scheduled?: boolean;
  sent: number;
  failed: number;
  subscriptionCount: number;
  error: string | null;
}> {
  if (!isOnlineBrowser()) {
    return {
      ok: false,
      sent: 0,
      failed: 0,
      subscriptionCount: 0,
      error: 'Connect to the internet to test background push.',
    };
  }
  try {
    const { data } = await supabase.auth.getSession();
    const accessToken = data.session?.access_token;
    if (!accessToken) {
      return {
        ok: false,
        sent: 0,
        failed: 0,
        subscriptionCount: 0,
        error: 'Sign in with your UniKL account first to send a lock-screen push test.',
      };
    }

    const res = await fetch(`${PUSH_DISPATCH_URL}?action=test-push`, {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ delaySeconds }),
    });
    const payload = (await res.json()) as {
      ok?: boolean;
      scheduled?: boolean;
      sent?: number;
      failed?: number;
      subscriptionCount?: number;
      error?: string;
    };
    return {
      ok: Boolean(res.ok && payload.ok),
      scheduled: Boolean(payload.scheduled),
      sent: payload.sent ?? 0,
      failed: payload.failed ?? 0,
      subscriptionCount: payload.subscriptionCount ?? 0,
      error: payload.error ?? (!res.ok ? `HTTP ${res.status}` : null),
    };
  } catch (err) {
    return {
      ok: false,
      sent: 0,
      failed: 0,
      subscriptionCount: 0,
      error: err instanceof Error ? err.message : 'Unable to send background push test.',
    };
  }
}

export async function loadGlobalAcademicCalendarPhases(): Promise<AcademicCalendarPhase[]> {
  const fallback = storage.get<AcademicCalendarPhase[]>(
    STORAGE_KEYS.ACADEMIC_CALENDAR,
    getAllAcademicPhases()
  );
  if (!isOnlineBrowser()) return fallback.length > 0 ? fallback : getAllAcademicPhases();

  try {
    const { data, error } = await supabase
      .from('academic_calendar_phases')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('start_date', { ascending: true });

    if (error || !data || data.length === 0) {
      return fallback.length > 0 ? fallback : getAllAcademicPhases();
    }

    const mapped: AcademicCalendarPhase[] = data.map((row) => {
      const kind = (row.kind in ACADEMIC_PHASE_COLORS
        ? row.kind
        : 'lectures') as AcademicPhaseKind;
      return {
        id: row.id as string,
        sessionId: row.session_id as string,
        sessionLabel: row.session_title as string,
        sessionCode: row.session_code as string,
        sessionShortLabel: row.session_short_label as string,
        isShortSem: Boolean(row.is_short_sem),
        activity: row.activity as string,
        kind,
        startDate: row.start_date as string,
        endDate: row.end_date as string,
        durationLabel: row.duration_label as string,
        color: ACADEMIC_PHASE_COLORS[kind],
        sortOrder: typeof row.sort_order === 'number' ? row.sort_order : 0,
        updatedAt: (row.updated_at as string) || undefined,
      };
    });

    storage.set(STORAGE_KEYS.ACADEMIC_CALENDAR, mapped);
    return mapped;
  } catch (err) {
    console.warn('Offline fallback for global academic calendar:', err);
    return fallback.length > 0 ? fallback : getAllAcademicPhases();
  }
}

export async function upsertGlobalAcademicPhase(
  phase: AcademicCalendarPhase
): Promise<{ ok: boolean; error?: string }> {
  try {
    const { error } = await supabase.from('academic_calendar_phases').upsert({
      id: phase.id,
      session_id: phase.sessionId,
      session_title: phase.sessionLabel,
      session_code: phase.sessionCode || phase.sessionId,
      session_short_label: phase.sessionShortLabel,
      is_short_sem: Boolean(phase.isShortSem),
      activity: phase.activity,
      kind: phase.kind,
      start_date: phase.startDate,
      end_date: phase.endDate,
      duration_label: phase.durationLabel,
      sort_order: phase.sortOrder ?? 100,
      updated_at: new Date().toISOString(),
    });
    if (error) return { ok: false, error: error.message };
    await loadGlobalAcademicCalendarPhases();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to save academic calendar phase.',
    };
  }
}

export async function deleteGlobalAcademicPhase(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const { error } = await supabase
      .from('academic_calendar_phases')
      .delete()
      .eq('id', id);
    if (error) return { ok: false, error: error.message };
    await loadGlobalAcademicCalendarPhases();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to delete academic calendar phase.',
    };
  }
}

export async function loadGlobalUniKLNews(
  includeDrafts = false
): Promise<UniKLNewsItem[]> {
  const cached = storage.get<UniKLNewsItem[]>(STORAGE_KEYS.UNIKL_NEWS, []);
  if (!isOnlineBrowser()) {
    return includeDrafts ? sortNewsItems(cached) : sortNewsItems(cached.filter((n) => n.isPublished));
  }

  try {
    let query = supabase
      .from('unikl_news')
      .select('*')
      .order('is_pinned', { ascending: false })
      .order('published_at', { ascending: false });

    if (!includeDrafts) {
      query = query.eq('is_published', true);
    }

    const { data, error } = await query;
    if (error || !data) {
      return includeDrafts
        ? sortNewsItems(cached)
        : sortNewsItems(cached.filter((n) => n.isPublished));
    }

    const mapped: UniKLNewsItem[] = data.map((row) => {
      const cat = NEWS_CATEGORIES.includes(row.category as NewsCategory)
        ? (row.category as NewsCategory)
        : 'Campus Update';
      const rawImgs: unknown[] = Array.isArray(row.image_urls) ? row.image_urls : [];
      const imageUrls = rawImgs
        .filter((u: unknown): u is string => typeof u === 'string' && u.trim().length > 0)
        .slice(0, MAX_NEWS_PHOTOS);
      return {
        id: row.id as string,
        title: row.title as string,
        summary: row.summary as string,
        content: row.content as string,
        category: cat,
        imageUrls,
        eventDate: (row.event_date as string) || undefined,
        actionLabel: (row.action_label as string) || undefined,
        actionUrl: sanitizeNewsActionUrl(row.action_url as string | null) || undefined,
        showInPopup: row.show_in_popup !== false,
        isPublished: row.is_published !== false,
        isPinned: Boolean(row.is_pinned),
        expiresAt: (row.expires_at as string) || undefined,
        publishedAt: (row.published_at as string) || new Date().toISOString(),
        updatedAt: (row.updated_at as string) || undefined,
      };
    });

    const sorted = sortNewsItems(mapped);
    if (!includeDrafts) {
      storage.set(STORAGE_KEYS.UNIKL_NEWS, sorted);
    } else {
      storage.set(
        STORAGE_KEYS.UNIKL_NEWS,
        sorted.filter((item) => item.isPublished)
      );
    }
    return sorted;
  } catch (err) {
    console.warn('Offline fallback for global UniKL news:', err);
    return includeDrafts
      ? sortNewsItems(cached)
      : sortNewsItems(cached.filter((n) => n.isPublished));
  }
}

export async function upsertGlobalUniKLNews(
  item: UniKLNewsItem
): Promise<{ ok: boolean; error?: string }> {
  try {
    const safeUrl = sanitizeNewsActionUrl(item.actionUrl);
    const ts = new Date().toISOString();
    const { error } = await supabase.from('unikl_news').upsert({
      id: item.id,
      title: item.title.trim(),
      summary: item.summary.trim(),
      content: item.content.trim(),
      category: item.category,
      image_urls: (item.imageUrls || []).slice(0, MAX_NEWS_PHOTOS),
      event_date: item.eventDate || null,
      action_label: item.actionLabel?.trim() || null,
      action_url: safeUrl,
      show_in_popup: Boolean(item.showInPopup),
      is_published: Boolean(item.isPublished),
      is_pinned: Boolean(item.isPinned),
      expires_at: item.expiresAt || null,
      published_at: item.publishedAt || ts,
      updated_at: ts,
    });
    if (error) return { ok: false, error: error.message };
    await loadGlobalUniKLNews(true);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to save UniKL news item.',
    };
  }
}

export async function deleteGlobalUniKLNews(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const { error } = await supabase.from('unikl_news').delete().eq('id', id);
    if (error) return { ok: false, error: error.message };
    await loadGlobalUniKLNews(true);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to delete UniKL news item.',
    };
  }
}

export async function uploadNewsPhoto(
  file: File,
  newsId: string,
  index: number
): Promise<{ url: string | null; error?: string }> {
  if (!isOnlineBrowser()) {
    return { url: null, error: 'Connect to the internet to upload news photos.' };
  }
  try {
    const { blob } = await compressImageFile(file, 1440, 0.84);
    const path = buildNewsImagePath(newsId, index);
    const { error } = await supabase.storage
      .from('news-images')
      .upload(path, blob, {
        contentType: 'image/jpeg',
        upsert: true,
      });
    if (error) {
      return { url: null, error: error.message };
    }
    const { data } = supabase.storage.from('news-images').getPublicUrl(path);
    return { url: data.publicUrl || null };
  } catch (err) {
    return {
      url: null,
      error: err instanceof Error ? err.message : 'Failed to upload news photo.',
    };
  }
}

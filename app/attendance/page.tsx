'use client';

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  ScanLine,
  QrCode,
  ExternalLink,
  Info,
  Calendar,
  BookOpen,
  GraduationCap,
  Percent,
  CalendarPlus,
} from 'lucide-react';
import {
  AttendanceRecord,
  AttendanceSettings,
  ClassEntry,
  Profile,
} from '@/lib/types';
import {
  DEFAULT_ATTENDANCE_RECORDS,
  DEFAULT_PROFILE,
  DEFAULT_TIMETABLE,
  getDefaultSemesterStartDate,
  storage,
  STORAGE_KEYS,
} from '@/lib/storage';
import {
  buildAttendanceRecordId,
  buildUniKlLinkLaunchPlan,
  computeSubjectAttendanceSummaries,
  ScheduledClassSession,
} from '@/lib/attendanceHelper';
import {
  loadAndMergeAttendanceRecords,
  loadAndMergeClasses,
  loadAndMergeProfile,
  syncProfileUpsert,
  syncRecordDelete,
  syncRecordUpsert,
} from '@/lib/cloudSync';
import { unlockNotificationSound } from '@/lib/notificationSound';
import { useAuth } from '@/components/Auth/AuthProvider';
import { usePwa } from '@/components/PWA/PwaProvider';
import { QrScannerModal } from '@/components/Attendance/QrScannerModal';
import { TestQrModal } from '@/components/Attendance/TestQrModal';
import { LeaveRemarkModal } from '@/components/Attendance/LeaveRemarkModal';
import { SubjectAttendanceCard } from '@/components/Attendance/SubjectAttendanceCard';

function getTodayLocalYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function ScanQueryWatcher({
  onTriggerScan,
}: {
  onTriggerScan: () => void;
}) {
  const searchParams = useSearchParams();
  const scanFlag = searchParams.get('scan');

  useEffect(() => {
    if (scanFlag === '1' && typeof window !== 'undefined') {
      onTriggerScan();
      const url = new URL(window.location.href);
      url.searchParams.delete('scan');
      const cleaned = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState(null, '', cleaned);
    }
  }, [scanFlag, onTriggerScan]);

  return null;
}

export default function AttendancePage() {
  const { user } = useAuth();
  const { platform } = usePwa();
  const pathname = usePathname();

  const [profile, setProfile] = useState<Profile>(DEFAULT_PROFILE);
  const [classes, setClasses] = useState<ClassEntry[]>(DEFAULT_TIMETABLE);
  const [records, setRecords] = useState<AttendanceRecord[]>(
    DEFAULT_ATTENDANCE_RECORDS
  );
  const [semesterStartDate, setSemesterStartDate] = useState<string>(() =>
    getDefaultSemesterStartDate()
  );
  const [todayDate, setTodayDate] = useState<string>(() => getTodayLocalYmd());

  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [simulatedQrText, setSimulatedQrText] = useState<string | null>(null);
  const [isTestQrOpen, setIsTestQrOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState<{
    session: ScheduledClassSession;
    record: AttendanceRecord | null;
  } | null>(null);

  const loadFromStorage = useCallback(() => {
    const p = storage.get<Profile>(STORAGE_KEYS.PROFILE, DEFAULT_PROFILE);
    const cls = storage.get<ClassEntry[]>(
      STORAGE_KEYS.TIMETABLE,
      DEFAULT_TIMETABLE
    );
    const recs = storage.get<AttendanceRecord[]>(
      STORAGE_KEYS.ATTENDANCE_RECORDS,
      DEFAULT_ATTENDANCE_RECORDS
    );
    const fallbackStart = p.semesterStartDate || getDefaultSemesterStartDate();
    const settings = storage.get<AttendanceSettings>(
      STORAGE_KEYS.ATTENDANCE_SETTINGS,
      { semesterStartDate: fallbackStart }
    );

    setProfile(p);
    setClasses(cls);
    setRecords(recs);
    setSemesterStartDate(settings.semesterStartDate || fallbackStart);
    setTodayDate(getTodayLocalYmd());
  }, []);

  useEffect(() => {
    const localProfileBeforeMerge = storage.get<Profile>(
      STORAGE_KEYS.PROFILE,
      DEFAULT_PROFILE
    );
    const localStartBeforeMerge = localProfileBeforeMerge.semesterStartDate;
    loadFromStorage();

    if (user?.id) {
      void Promise.all([
        loadAndMergeProfile(user.id),
        loadAndMergeClasses(user.id),
        loadAndMergeAttendanceRecords(user.id),
      ]).then(([mergedProfile, mergedClasses, mergedRecords]) => {
        setProfile(mergedProfile);
        setClasses(mergedClasses);
        setRecords(mergedRecords);
        if (
          mergedProfile.semesterStartDate &&
          mergedProfile.semesterStartDate !== localStartBeforeMerge
        ) {
          storage.set<AttendanceSettings>(STORAGE_KEYS.ATTENDANCE_SETTINGS, {
            semesterStartDate: mergedProfile.semesterStartDate,
          });
          setSemesterStartDate(mergedProfile.semesterStartDate);
        }
      });
    }

    const handleStorageUpdate = () => loadFromStorage();
    window.addEventListener('dashboard_storage_update', handleStorageUpdate);
    return () =>
      window.removeEventListener('dashboard_storage_update', handleStorageUpdate);
  }, [user?.id, loadFromStorage]);

  // Also check window.location.search directly on mount & navigation
  const openScannerFromQuery = useCallback(() => {
    setSimulatedQrText(null);
    setIsScannerOpen(true);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('scan') === '1') {
      openScannerFromQuery();
      params.delete('scan');
      const nextSearch = params.toString();
      const cleaned = `${window.location.pathname}${
        nextSearch ? `?${nextSearch}` : ''
      }${window.location.hash}`;
      window.history.replaceState(null, '', cleaned);
    }
  }, [pathname, openScannerFromQuery]);

  const handleSemesterStartChange = (nextDate: string) => {
    if (!nextDate) return;
    setSemesterStartDate(nextDate);
    storage.set<AttendanceSettings>(STORAGE_KEYS.ATTENDANCE_SETTINGS, {
      semesterStartDate: nextDate,
    });

    const latestProfile = storage.get<Profile>(
      STORAGE_KEYS.PROFILE,
      DEFAULT_PROFILE
    );
    const updatedProfile: Profile = {
      ...latestProfile,
      semesterStartDate: nextDate,
    };
    setProfile(updatedProfile);
    void syncProfileUpsert(updatedProfile, user?.id);
  };

  const handleSaveAttendanceRecord = useCallback(
    (record: AttendanceRecord, replaceRecordId?: string) => {
      const current = storage.get<AttendanceRecord[]>(
        STORAGE_KEYS.ATTENDANCE_RECORDS,
        DEFAULT_ATTENDANCE_RECORDS
      );
      const filtered = replaceRecordId
        ? current.filter((r) => r.id !== replaceRecordId)
        : current;
      const exists = filtered.some((r) => r.id === record.id);
      const next = exists
        ? filtered.map((r) => (r.id === record.id ? record : r))
        : [...filtered, record];

      setRecords(next);
      storage.set(STORAGE_KEYS.ATTENDANCE_RECORDS, next);

      if (replaceRecordId && replaceRecordId !== record.id) {
        void syncRecordDelete('attendance_records', replaceRecordId, user?.id);
      }
      void syncRecordUpsert('attendance_records', record, user?.id);
    },
    [user?.id]
  );

  const handleQuickMarkPresent = useCallback(
    (
      session: ScheduledClassSession,
      existingRecord?: AttendanceRecord | null
    ) => {
      unlockNotificationSound();
      const nowIso = new Date().toISOString();
      const updated: AttendanceRecord = {
        id:
          existingRecord?.id ||
          buildAttendanceRecordId(session.classId, session.sessionDate),
        classId: session.classId,
        courseCode: session.courseCode,
        subject: session.subject,
        lecturer: session.lecturer,
        classType: session.classType,
        room: session.room,
        sessionDate: session.sessionDate,
        startTime: session.startTime,
        endTime: session.endTime,
        status: 'Present',
        source: existingRecord?.source === 'qr' ? 'qr' : 'manual',
        qrFingerprint: existingRecord?.qrFingerprint,
        remark: existingRecord?.remark,
        scannedAt: existingRecord?.scannedAt,
        updatedAt: nowIso,
      };
      handleSaveAttendanceRecord(updated);
    },
    [handleSaveAttendanceRecord]
  );

  const overallSummary = useMemo(
    () =>
      computeSubjectAttendanceSummaries(
        classes,
        records,
        semesterStartDate,
        todayDate
      ),
    [classes, records, semesterStartDate, todayDate]
  );

  const launchPlan = useMemo(
    () => buildUniKlLinkLaunchPlan(platform),
    [platform]
  );

  return (
    <>
      <div className="space-y-6 animate-fadeIn pb-12 max-w-6xl mx-auto">
        <Suspense fallback={null}>
          <ScanQueryWatcher onTriggerScan={openScannerFromQuery} />
        </Suspense>

      {/* Top Summary Card (UniKL Link Attendance style) */}
      <section className="rounded-3xl bg-card border border-border p-5 sm:p-6 shadow-card space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent/15 text-accent text-xs font-bold border border-accent/25 mb-2">
              <QrCode size={14} aria-hidden={true} />
              <span>UniKL Self-Attendance</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-fg tracking-tight">
              Attendance Tracker
            </h1>
            <p className="text-xs sm:text-sm text-muted mt-1">
              Scan class QR codes, track subject percentages, and monitor your 80% exam eligibility.
            </p>
          </div>

          {/* Editable Semester Start Date */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 p-3 rounded-2xl bg-bg/75 border border-border shrink-0">
            <label
              htmlFor="attendance-semester-start"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-muted whitespace-nowrap"
            >
              <Calendar size={14} className="text-accent" aria-hidden={true} />
              <span>Semester Start:</span>
            </label>
            <input
              id="attendance-semester-start"
              type="date"
              value={semesterStartDate}
              max={todayDate}
              onChange={(e) => handleSemesterStartChange(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-card border border-border text-xs sm:text-sm font-bold text-fg focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
        </div>

        {/* Summary Metrics Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-4 rounded-2xl bg-bg/75 border border-border flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-accent/15 text-accent shrink-0">
              <GraduationCap size={20} aria-hidden={true} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Semester
              </p>
              <p className="text-sm sm:text-base font-extrabold text-fg truncate">
                {profile.currentSemester || 'Current Semester'}
              </p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-bg/75 border border-border flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-accent/15 text-accent shrink-0">
              <BookOpen size={20} aria-hidden={true} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Total Courses
              </p>
              <p className="text-sm sm:text-base font-extrabold text-fg tabular-nums">
                {overallSummary.totalCourses}
              </p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-bg/75 border border-border flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-accent/15 text-accent shrink-0">
              <Percent size={20} aria-hidden={true} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Overall %
              </p>
              <p className="text-sm sm:text-base font-extrabold text-fg tabular-nums">
                {overallSummary.overallPercent.toFixed(2)}%{' '}
                <span className="text-xs font-semibold text-muted">
                  ({overallSummary.totalAttended} / {overallSummary.totalHeld})
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Primary Action Bar */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              unlockNotificationSound();
              setSimulatedQrText(null);
              setIsScannerOpen(true);
            }}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-accent text-accent-fg font-extrabold text-sm hover:opacity-95 transition-opacity shadow-glow cursor-pointer"
          >
            <ScanLine size={18} aria-hidden={true} />
            <span>Self-Attendance (Scan QR)</span>
          </button>

          <button
            type="button"
            onClick={() => setIsTestQrOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-bg hover:bg-card-hover border border-border text-fg font-bold text-sm transition-colors cursor-pointer"
          >
            <QrCode size={17} className="text-accent" aria-hidden={true} />
            <span>Test QR</span>
          </button>

          <a
            href={launchPlan.url}
            {...(launchPlan.isIntent
              ? {}
              : { target: '_blank', rel: 'noopener noreferrer' })}
            title={launchPlan.label}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-bg hover:bg-card-hover border border-border text-fg font-bold text-sm transition-colors"
          >
            <ExternalLink size={16} className="text-accent" aria-hidden={true} />
            <span>Open UniKL Link (Official)</span>
          </a>
        </div>
      </section>

      {/* Info Banner */}
      <div className="rounded-2xl bg-card border border-border p-4 flex items-start gap-3">
        <Info
          size={18}
          className="text-accent shrink-0 mt-0.5"
          aria-hidden={true}
        />
        <p className="text-xs sm:text-sm text-muted leading-relaxed">
          <strong className="text-fg">
            Personal Attendance Tracker &amp; Timetable Sync
          </strong>{' '}
          — UniKL requires ≥80% attendance per subject for exam eligibility. Official attendance must still be scanned inside UniKL Link.
        </p>
      </div>

      {/* Subject Attendance List */}
      {classes.length === 0 && overallSummary.summaries.length === 0 ? (
        <div className="rounded-3xl bg-card border border-border p-8 text-center shadow-card space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-accent/15 text-accent flex items-center justify-center">
            <CalendarPlus size={24} aria-hidden={true} />
          </div>
          <h2 className="text-lg font-extrabold text-fg">
            No Timetable Classes Found
          </h2>
          <p className="text-xs sm:text-sm text-muted max-w-md mx-auto">
            Add your weekly classes in My Timetable to automatically track scheduled sessions and attendance percentages per subject.
          </p>
          <div className="pt-1">
            <Link
              href="/timetable/"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-accent text-accent-fg font-bold text-sm hover:opacity-95 transition-opacity"
            >
              <span>Go to Timetable</span>
            </Link>
          </div>
        </div>
      ) : (
        <section aria-label="Course attendance summaries" className="space-y-4">
          {overallSummary.summaries.map((summary) => (
            <SubjectAttendanceCard
              key={summary.normalizedCode}
              summary={summary}
              classes={classes}
              records={records}
              semesterStartDate={semesterStartDate}
              todayDate={todayDate}
              onQuickMarkPresent={handleQuickMarkPresent}
              onEditSession={(session, record) =>
                setEditingTarget({ session, record: record ?? null })
              }
            />
          ))}
        </section>
      )}
      </div>

      {/* Modals rendered outside fadeIn container so fixed positioning locks cleanly to viewport */}
      <QrScannerModal
        isOpen={isScannerOpen}
        classes={classes}
        initialQrText={simulatedQrText}
        onClose={() => {
          setIsScannerOpen(false);
          setSimulatedQrText(null);
        }}
        onRecordAttendance={handleSaveAttendanceRecord}
        onOpenTestQr={() => setIsTestQrOpen(true)}
      />

      <TestQrModal
        isOpen={isTestQrOpen}
        classes={classes}
        onClose={() => setIsTestQrOpen(false)}
        onSimulateScan={(payload) => {
          unlockNotificationSound();
          setIsTestQrOpen(false);
          setSimulatedQrText(payload);
          setIsScannerOpen(true);
        }}
      />

      <LeaveRemarkModal
        isOpen={Boolean(editingTarget)}
        session={editingTarget?.session ?? null}
        existingRecord={editingTarget?.record ?? null}
        onClose={() => setEditingTarget(null)}
        onSave={(updatedRecord) => {
          handleSaveAttendanceRecord(updatedRecord);
          setEditingTarget(null);
        }}
      />
    </>
  );
}

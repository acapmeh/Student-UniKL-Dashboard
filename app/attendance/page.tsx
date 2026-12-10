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
  RefreshCw,
  CheckCircle2,
  Sparkles,
  X,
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
  decodePortalSyncPayload,
  extractPortalSyncTokenFromHash,
  findBestReturnScanClass,
  mergePortalSyncWithRecords,
  PENDING_OFFICIAL_SCAN_KEY,
  PortalSyncPayload,
} from '@/lib/portalAttendanceSync';
import {
  loadAndMergeAttendanceRecords,
  loadAndMergeClasses,
  loadAndMergeProfile,
  syncProfileUpsert,
  syncRecordDelete,
  syncRecordUpsert,
  syncReplaceAll,
} from '@/lib/cloudSync';
import { unlockNotificationSound } from '@/lib/notificationSound';
import { useAuth } from '@/components/Auth/AuthProvider';
import { usePwa } from '@/components/PWA/PwaProvider';
import { QrScannerModal } from '@/components/Attendance/QrScannerModal';
import { TestQrModal } from '@/components/Attendance/TestQrModal';
import { LeaveRemarkModal } from '@/components/Attendance/LeaveRemarkModal';
import { PortalSyncModal } from '@/components/Attendance/PortalSyncModal';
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
  onTriggerOfficial,
}: {
  onTriggerScan: () => void;
  onTriggerOfficial: () => void;
}) {
  const searchParams = useSearchParams();
  const scanFlag = searchParams.get('scan');
  const officialFlag = searchParams.get('official');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (scanFlag === '1' || officialFlag === '1') {
      if (scanFlag === '1') onTriggerScan();
      if (officialFlag === '1') onTriggerOfficial();
      const url = new URL(window.location.href);
      url.searchParams.delete('scan');
      url.searchParams.delete('official');
      const cleaned = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState(null, '', cleaned);
    }
  }, [scanFlag, officialFlag, onTriggerScan, onTriggerOfficial]);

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
  const [isPortalSyncOpen, setIsPortalSyncOpen] = useState(false);
  const [pendingPortalPayload, setPendingPortalPayload] =
    useState<PortalSyncPayload | null>(null);
  const [syncBannerMsg, setSyncBannerMsg] = useState<string | null>(null);
  const [showReturnScanBanner, setShowReturnScanBanner] = useState(false);
  const [selectedReturnClassId, setSelectedReturnClassId] = useState<string>('');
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

  // Also check window.location.search & #portal-sync= hash directly on mount & navigation
  const openScannerFromQuery = useCallback(() => {
    setSimulatedQrText(null);
    setIsScannerOpen(true);
  }, []);

  const openOfficialReturnPrompt = useCallback(() => {
    const latestClasses = storage.get<ClassEntry[]>(
      STORAGE_KEYS.TIMETABLE,
      DEFAULT_TIMETABLE
    );
    const best = findBestReturnScanClass(latestClasses, new Date());
    if (best.entry) {
      setSelectedReturnClassId(best.entry.id);
    }
    setShowReturnScanBanner(true);
  }, []);

  const checkPendingOfficialScan = useCallback(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(PENDING_OFFICIAL_SCAN_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { launchedAt?: number };
      const ageMs = Date.now() - (parsed?.launchedAt || 0);
      if (ageMs >= 0 && ageMs <= 15 * 60 * 1000) {
        openOfficialReturnPrompt();
      } else {
        window.localStorage.removeItem(PENDING_OFFICIAL_SCAN_KEY);
      }
    } catch {
      // Ignore malformed marker
    }
  }, [openOfficialReturnPrompt]);

  const checkPortalHashImport = useCallback(() => {
    if (typeof window === 'undefined') return;
    const token = extractPortalSyncTokenFromHash(window.location.hash);
    if (!token) return;
    const decoded = decodePortalSyncPayload(token);
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${window.location.search}`
    );
    if (decoded) {
      setPendingPortalPayload(decoded);
      setIsPortalSyncOpen(true);
    } else {
      setSyncBannerMsg(
        'UniKL Portal sync link was invalid or incomplete. Please re-run the bookmarklet or use Paste Fallback.'
      );
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('scan') === '1' || params.get('official') === '1') {
      if (params.get('scan') === '1') openScannerFromQuery();
      if (params.get('official') === '1') openOfficialReturnPrompt();
      params.delete('scan');
      params.delete('official');
      const nextSearch = params.toString();
      const cleaned = `${window.location.pathname}${
        nextSearch ? `?${nextSearch}` : ''
      }${window.location.hash}`;
      window.history.replaceState(null, '', cleaned);
    }
    checkPendingOfficialScan();
    checkPortalHashImport();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkPendingOfficialScan();
      }
    };
    window.addEventListener('hashchange', checkPortalHashImport);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('hashchange', checkPortalHashImport);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [
    pathname,
    openScannerFromQuery,
    openOfficialReturnPrompt,
    checkPendingOfficialScan,
    checkPortalHashImport,
  ]);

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
        todayDate,
        profile.portalAttendanceMeta
      ),
    [classes, records, semesterStartDate, todayDate, profile.portalAttendanceMeta]
  );

  const launchPlan = useMemo(
    () => buildUniKlLinkLaunchPlan(platform),
    [platform]
  );

  const handleLaunchSmartOfficialScan = () => {
    unlockNotificationSound();
    try {
      window.localStorage.setItem(
        PENDING_OFFICIAL_SCAN_KEY,
        JSON.stringify({ launchedAt: Date.now(), platform })
      );
    } catch {
      // Ignore storage errors
    }
    openOfficialReturnPrompt();

    if (platform === 'android') {
      window.location.href = launchPlan.url;
      return;
    }
    if (platform === 'ios') {
      window.open(launchPlan.url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleConfirmOfficialReturnScan = () => {
    const targetClass =
      classes.find((c) => c.id === selectedReturnClassId) ||
      findBestReturnScanClass(classes, new Date()).entry;
    if (!targetClass) return;

    unlockNotificationSound();
    const sessionDate = getTodayLocalYmd();
    const recordId = buildAttendanceRecordId(targetClass.id, sessionDate);
    const existing = records.find((r) => r.id === recordId);

    handleSaveAttendanceRecord({
      id: recordId,
      classId: targetClass.id,
      courseCode: targetClass.code,
      subject: targetClass.subject,
      lecturer: targetClass.lecturer,
      classType: targetClass.classType,
      room: targetClass.room,
      sessionDate,
      startTime: targetClass.startTime,
      endTime: targetClass.endTime,
      status: 'Present',
      source: 'manual',
      remark: existing?.remark || 'Confirmed via UniKL Link 1-Scan',
      scannedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    try {
      window.localStorage.removeItem(PENDING_OFFICIAL_SCAN_KEY);
    } catch {
      // Ignore
    }
    setShowReturnScanBanner(false);
    setSyncBannerMsg(
      `Marked ${targetClass.code} (${targetClass.subject}) Present for today.`
    );
  };

  const handleDismissReturnBanner = () => {
    try {
      window.localStorage.removeItem(PENDING_OFFICIAL_SCAN_KEY);
    } catch {
      // Ignore
    }
    setShowReturnScanBanner(false);
  };

  const handleApplyPortalSync = useCallback(
    (payload: PortalSyncPayload) => {
      const currentRecords = storage.get<AttendanceRecord[]>(
        STORAGE_KEYS.ATTENDANCE_RECORDS,
        DEFAULT_ATTENDANCE_RECORDS
      );
      const currentProfile = storage.get<Profile>(
        STORAGE_KEYS.PROFILE,
        DEFAULT_PROFILE
      );

      const { mergedRecords, portalMeta, stats } = mergePortalSyncWithRecords(
        currentRecords,
        classes,
        payload,
        currentProfile.portalAttendanceMeta
      );

      setRecords(mergedRecords);
      storage.set(STORAGE_KEYS.ATTENDANCE_RECORDS, mergedRecords);
      void syncReplaceAll('attendance_records', mergedRecords, user?.id);

      const updatedProfile: Profile = {
        ...currentProfile,
        portalAttendanceMeta: portalMeta,
        ...(payload.semesterLabel &&
        !payload.semesterLabel.toLowerCase().includes('summary')
          ? {}
          : {}),
      };
      setProfile(updatedProfile);
      void syncProfileUpsert(updatedProfile, user?.id);

      setPendingPortalPayload(null);
      setIsPortalSyncOpen(false);
      setSyncBannerMsg(
        `Synced ${stats.subjectCount} subjects${
          stats.sessionCount > 0 ? ` (${stats.sessionCount} official sessions)` : ''
        } from UniKL Portal.`
      );
    },
    [classes, user?.id]
  );

  const portalLastSyncedLabel = useMemo(() => {
    const meta = profile.portalAttendanceMeta;
    if (!meta?.syncedAt) return null;
    const d = new Date(meta.syncedAt);
    const ts = Number.isNaN(d.getTime())
      ? meta.syncedAt
      : d.toLocaleString(undefined, {
          day: 'numeric',
          month: 'short',
          hour: 'numeric',
          minute: '2-digit',
        });
    return `${meta.semesterLabel || 'UniKL Portal'} · ${ts}`;
  }, [profile.portalAttendanceMeta]);

  return (
    <>
      <div className="space-y-6 animate-fadeIn pb-12 max-w-6xl mx-auto">
        <Suspense fallback={null}>
          <ScanQueryWatcher
            onTriggerScan={openScannerFromQuery}
            onTriggerOfficial={openOfficialReturnPrompt}
          />
        </Suspense>

      {/* Top Summary Card (UniKL Link Attendance style) */}
      <section className="rounded-3xl bg-card border border-border p-5 sm:p-6 shadow-card space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent/15 text-accent text-xs font-bold border border-accent/25">
                <QrCode size={14} aria-hidden={true} />
                <span>UniKL Self-Attendance</span>
              </div>
              {portalLastSyncedLabel && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[11px] font-bold border border-sky-500/30">
                  <RefreshCw size={11} aria-hidden={true} />
                  <span>Portal Synced · {portalLastSyncedLabel}</span>
                </div>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-fg tracking-tight">
              Attendance Tracker
            </h1>
            <p className="text-xs sm:text-sm text-muted mt-1">
              Scan once in UniKL Link, sync official percentages from UniKL Portal, and monitor your 80% exam eligibility.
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
            onClick={handleLaunchSmartOfficialScan}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-accent text-accent-fg font-extrabold text-sm hover:opacity-95 transition-opacity shadow-glow cursor-pointer"
          >
            <ExternalLink size={17} aria-hidden={true} />
            <span>Scan in UniKL Link (1-Scan)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPendingPortalPayload(null);
              setIsPortalSyncOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-sky-500/15 hover:bg-sky-500/20 border border-sky-500/35 text-sky-700 dark:text-sky-300 font-bold text-sm transition-colors cursor-pointer"
          >
            <RefreshCw size={16} aria-hidden={true} />
            <span>Sync UniKL Portal</span>
          </button>

          <button
            type="button"
            onClick={() => {
              unlockNotificationSound();
              setSimulatedQrText(null);
              setIsScannerOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-bg hover:bg-card-hover border border-border text-fg font-bold text-sm transition-colors cursor-pointer"
          >
            <ScanLine size={16} className="text-accent" aria-hidden={true} />
            <span>Built-in QR Scanner</span>
          </button>

          <button
            type="button"
            onClick={() => setIsTestQrOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-bg hover:bg-card-hover border border-border text-fg font-bold text-sm transition-colors cursor-pointer"
          >
            <QrCode size={16} className="text-accent" aria-hidden={true} />
            <span>Test QR</span>
          </button>
        </div>
      </section>

      {/* Smart 1-Scan Return Confirmation Banner */}
      {showReturnScanBanner && classes.length > 0 && (
        <section
          aria-label="Smart 1-Scan confirmation"
          className="rounded-2xl bg-accent/12 border-2 border-accent/45 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
        >
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-fg">
              <Sparkles size={16} className="text-accent shrink-0" aria-hidden={true} />
              <span>Scanned in UniKL Link? Log it in 1 tap (no 2nd scan):</span>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <select
                aria-label="Select scanned class"
                value={selectedReturnClassId}
                onChange={(e) => setSelectedReturnClassId(e.target.value)}
                className="w-full sm:max-w-md px-3 py-2 rounded-xl bg-card border border-border text-xs sm:text-sm font-bold text-fg focus:outline-none focus:ring-2 focus:ring-accent"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.subject} ({c.classType || 'Lecture'}, {c.startTime})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleConfirmOfficialReturnScan}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-accent text-accent-fg font-extrabold text-xs sm:text-sm hover:opacity-95 transition-opacity cursor-pointer"
            >
              <CheckCircle2 size={15} aria-hidden={true} />
              <span>Confirm Present</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowReturnScanBanner(false);
                setSimulatedQrText(null);
                setIsScannerOpen(true);
              }}
              className="px-3.5 py-2.5 rounded-xl bg-card hover:bg-card-hover border border-border text-fg font-semibold text-xs cursor-pointer"
            >
              Built-in Scanner
            </button>
            <button
              type="button"
              onClick={handleDismissReturnBanner}
              aria-label="Dismiss 1-Scan prompt"
              className="p-2 rounded-xl bg-card hover:bg-card-hover border border-border text-muted hover:text-fg cursor-pointer"
            >
              <X size={15} aria-hidden={true} />
            </button>
          </div>
        </section>
      )}

      {/* Sync / Confirmation Toast Banner */}
      {syncBannerMsg && (
        <div
          role="status"
          className="rounded-2xl bg-emerald-500/15 border border-emerald-500/35 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm font-bold text-emerald-800 dark:text-emerald-200"
        >
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 size={16} className="shrink-0" aria-hidden={true} />
            <span className="truncate">{syncBannerMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSyncBannerMsg(null)}
            aria-label="Dismiss notification"
            className="p-1 rounded-lg hover:bg-emerald-500/20 cursor-pointer shrink-0"
          >
            <X size={14} aria-hidden={true} />
          </button>
        </div>
      )}

      {/* Info Banner */}
      <div className="rounded-2xl bg-card border border-border p-4 flex items-start gap-3">
        <Info
          size={18}
          className="text-accent shrink-0 mt-0.5"
          aria-hidden={true}
        />
        <p className="text-xs sm:text-sm text-muted leading-relaxed">
          <strong className="text-fg">
            UniKL Portal Sync + Smart 1-Scan Mode
          </strong>{' '}
          — UniKL requires ≥80% attendance per subject for exam eligibility. Tap{' '}
          <strong className="text-fg">Scan in UniKL Link (1-Scan)</strong> in class so you only scan once, or use{' '}
          <strong className="text-fg">Sync UniKL Portal</strong> to import official percentages across your devices.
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

      <PortalSyncModal
        isOpen={isPortalSyncOpen}
        onClose={() => {
          setIsPortalSyncOpen(false);
          setPendingPortalPayload(null);
        }}
        pendingPayload={pendingPortalPayload}
        onClearPendingPayload={() => setPendingPortalPayload(null)}
        onApplySync={handleApplyPortalSync}
        lastSyncedAt={profile.portalAttendanceMeta?.syncedAt}
        lastSemesterLabel={profile.portalAttendanceMeta?.semesterLabel}
      />
    </>
  );
}

'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CalendarPlus,
  Check,
  CheckCircle2,
  ExternalLink,
  GraduationCap,
  Home,
  Info,
  Pencil,
  Plus,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { AddFinanceModal } from '@/components/Finance/AddFinanceModal';
import { useAuth } from '@/components/Auth/AuthProvider';
import {
  loadAndMergeFinanceItems,
  loadAndMergeProfile,
  syncDeleteFinanceItem,
  syncProfileUpsert,
  syncRecordUpsert,
  syncUpsertFinanceItem,
} from '@/lib/cloudSync';
import {
  buildFinanceDueCalendarEvent,
  computeFinanceItemStatus,
  computeFinanceSummary,
  DEFAULT_FINANCE_PREFS,
  formatMYR,
  INTERNATIONAL_SST_RATE,
  isItemCoveredByMara,
  matchUbisProgramme,
  UBIS_PROGRAMME_FEES,
  UNIKL_FINANCE_PORTAL_URL,
} from '@/lib/financeHelper';
import {
  DEFAULT_CALENDAR_EVENTS,
  DEFAULT_FINANCE_ITEMS,
  DEFAULT_PROFILE,
  storage,
  STORAGE_KEYS,
} from '@/lib/storage';
import type {
  AccommodationType,
  CalendarEvent,
  FinanceBillingCycle,
  FinanceCategory,
  FinanceItem,
  FinancePrefs,
  FinanceStatus,
  Profile,
  StudentFeeType,
} from '@/lib/types';

type StatusFilter = 'all' | 'due' | 'mara' | 'paid';

function getDaysUntil(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function getBillingCycleLabel(cycle?: FinanceBillingCycle): string {
  switch (cycle) {
    case 'monthly':
      return 'Monthly';
    case 'one_time':
      return 'One-Time';
    case 'per_semester':
    default:
      return 'Per Semester';
  }
}

function getStatusBadgeClasses(status: FinanceStatus): string {
  switch (status) {
    case 'MARA Covered':
      return 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/35';
    case 'Paid':
      return 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/35';
    case 'Overdue':
      return 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/35';
    case 'Partial':
      return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/35';
    case 'Unpaid':
    default:
      return 'bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/35';
  }
}

function getCategoryBadgeClasses(category: FinanceCategory): string {
  switch (category) {
    case 'Semester Fee':
      return 'bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30';
    case 'Hostel / Accommodation':
      return 'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30';
    case 'Registration Fee':
      return 'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30';
    case 'Other':
    default:
      return 'bg-bg text-muted border-border';
  }
}

function formatDueDateShort(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString('en-MY', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function FinancePage() {
  const { user } = useAuth();
  const [items, setItems] = useState<FinanceItem[]>([]);
  const [profile, setProfile] = useState<Profile>(DEFAULT_PROFILE);
  const [financePrefs, setFinancePrefs] = useState<FinancePrefs>(DEFAULT_FINANCE_PREFS);
  const [selectedCategory, setSelectedCategory] = useState<FinanceCategory | 'All'>('All');
  const [selectedSemester, setSelectedSemester] = useState<string>('All');
  const [selectedStatus, setSelectedStatus] = useState<StatusFilter>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<FinanceItem | null>(null);
  const [initialDraft, setInitialDraft] = useState<Partial<FinanceItem> | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [calendarFeedback, setCalendarFeedback] = useState<{ id: string; message: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3000);
  }, []);

  const hydrateLocal = useCallback(() => {
    const storedProfile = storage.get<Profile>(STORAGE_KEYS.PROFILE, DEFAULT_PROFILE);
    setProfile(storedProfile);

    const storedPrefs = storedProfile.financePrefs;
    const autoMatched = !storedPrefs?.programmeId
      ? matchUbisProgramme(storedProfile.program)?.id
      : undefined;

    setFinancePrefs({
      studentType: storedPrefs?.studentType || DEFAULT_FINANCE_PREFS.studentType,
      hasMaraLoan: Boolean(storedPrefs?.hasMaraLoan),
      accommodationType:
        storedPrefs?.accommodationType || DEFAULT_FINANCE_PREFS.accommodationType,
      programmeId: storedPrefs?.programmeId || autoMatched,
      updatedAt: storedPrefs?.updatedAt,
    });

    const storedItems = storage.get<FinanceItem[]>(
      STORAGE_KEYS.FINANCE_ITEMS,
      DEFAULT_FINANCE_ITEMS
    );
    setItems(storedItems);
  }, []);

  useEffect(() => {
    hydrateLocal();

    void Promise.all([
      loadAndMergeProfile(user?.id),
      loadAndMergeFinanceItems(user?.id),
    ]).then(([mergedProfile, mergedItems]) => {
      setProfile(mergedProfile);
      const sp = mergedProfile.financePrefs;
      const autoId = !sp?.programmeId
        ? matchUbisProgramme(mergedProfile.program)?.id
        : undefined;
      setFinancePrefs({
        studentType: sp?.studentType || DEFAULT_FINANCE_PREFS.studentType,
        hasMaraLoan: Boolean(sp?.hasMaraLoan),
        accommodationType: sp?.accommodationType || DEFAULT_FINANCE_PREFS.accommodationType,
        programmeId: sp?.programmeId || autoId,
        updatedAt: sp?.updatedAt,
      });
      setItems(mergedItems);
    });

    const onUpdate = () => hydrateLocal();
    window.addEventListener('dashboard_storage_update', onUpdate);
    return () => window.removeEventListener('dashboard_storage_update', onUpdate);
  }, [user, hydrateLocal]);

  const persistFinancePrefs = useCallback(
    (patch: Partial<FinancePrefs>) => {
      const nextPrefs: FinancePrefs = {
        ...financePrefs,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      setFinancePrefs(nextPrefs);

      const latestProfile = storage.get<Profile>(STORAGE_KEYS.PROFILE, profile);
      const nextProfile: Profile = {
        ...latestProfile,
        financePrefs: nextPrefs,
        updatedAt: nextPrefs.updatedAt,
      };
      setProfile(nextProfile);
      storage.set(STORAGE_KEYS.PROFILE, nextProfile);
      void syncProfileUpsert(nextProfile, user?.id);
    },
    [financePrefs, profile, user]
  );

  const selectedProgramme = useMemo(() => {
    if (financePrefs.programmeId) {
      const found = UBIS_PROGRAMME_FEES.find((p) => p.id === financePrefs.programmeId);
      if (found) return found;
    }
    return matchUbisProgramme(profile.program);
  }, [financePrefs.programmeId, profile.program]);

  const isInternational = financePrefs.studentType === 'international';
  const officialPerSem = selectedProgramme
    ? isInternational
      ? selectedProgramme.internationalPerSemester
      : selectedProgramme.localPerSemester
    : null;
  const officialTotal = selectedProgramme
    ? isInternational
      ? selectedProgramme.internationalTotal
      : selectedProgramme.localTotal
    : null;
  const sstEstimate =
    officialPerSem !== null && isInternational
      ? Math.round(officialPerSem * INTERNATIONAL_SST_RATE * 100) / 100
      : 0;

  const summary = useMemo(() => computeFinanceSummary(items), [items]);
  const showMaraProminent = financePrefs.hasMaraLoan || summary.maraCoveredTotal > 0;

  const semesters = useMemo(() => {
    const set = new Set<string>();
    items.forEach((item) => {
      if (item.semester?.trim()) set.add(item.semester.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const hostelLabel =
    financePrefs.accommodationType === 'unikl_hostel'
      ? 'UniKL Hostel'
      : financePrefs.accommodationType === 'rented_house'
        ? 'Rented House'
        : 'Hostel / Rent';

  const filteredItems = useMemo(() => {
    return [...items]
      .filter((item) => {
        if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
        if (selectedSemester !== 'All' && item.semester !== selectedSemester) return false;
        if (selectedStatus !== 'all') {
          const status = computeFinanceItemStatus(item);
          if (selectedStatus === 'mara' && status !== 'MARA Covered') return false;
          if (selectedStatus === 'paid' && status !== 'Paid') return false;
          if (
            selectedStatus === 'due' &&
            status !== 'Unpaid' &&
            status !== 'Partial' &&
            status !== 'Overdue'
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        const sa = computeFinanceItemStatus(a);
        const sb = computeFinanceItemStatus(b);
        const rank = (s: FinanceStatus) => {
          if (s === 'Overdue') return 0;
          if (s === 'Unpaid') return 1;
          if (s === 'Partial') return 2;
          if (s === 'MARA Covered') return 3;
          return 4;
        };
        const rDiff = rank(sa) - rank(sb);
        if (rDiff !== 0) return rDiff;
        if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        if (a.dueDate) return -1;
        if (b.dueDate) return 1;
        return (b.updatedAt || '').localeCompare(a.updatedAt || '');
      });
  }, [items, selectedCategory, selectedSemester, selectedStatus]);

  const openNewModal = (draft?: Partial<FinanceItem> | null) => {
    setEditingItem(null);
    setInitialDraft(draft || null);
    setModalOpen(true);
  };

  const openQuickSemesterFee = () => {
    const semLabel = profile.currentSemester || 'Semester 1';
    openNewModal({
      title: selectedProgramme
        ? `Tuition Fee — ${selectedProgramme.name}`
        : `Semester Tuition Fee (${semLabel})`,
      category: 'Semester Fee',
      semester: semLabel,
      totalAmount: officialPerSem ?? undefined,
      paidAmount: 0,
      sponsor: financePrefs.hasMaraLoan ? 'MARA' : 'Self-Sponsored',
      coveredByMara: financePrefs.hasMaraLoan,
      billingCycle: 'per_semester',
      programmeId: selectedProgramme?.id,
      studentType: financePrefs.studentType,
      notes:
        isInternational && officialPerSem !== null
          ? `UBIS international rate (${formatMYR(officialPerSem)}/sem). Note: 6% SST may apply.`
          : selectedProgramme
            ? `Official UBIS ${isInternational ? 'international' : 'local'} tuition fee.`
            : undefined,
    });
  };

  const openQuickHostelFee = () => {
    const semLabel = profile.currentSemester || 'Semester 1';
    const isRented = financePrefs.accommodationType === 'rented_house';
    openNewModal({
      title: isRented ? `Monthly House / Room Rent` : `UniKL Hostel Fee — ${semLabel}`,
      category: 'Hostel / Accommodation',
      semester: semLabel,
      paidAmount: 0,
      sponsor: 'Self-Sponsored',
      coveredByMara: false,
      accommodationType: isRented ? 'rented_house' : 'unikl_hostel',
      billingCycle: isRented ? 'monthly' : 'per_semester',
      notes: isRented
        ? 'Off-campus accommodation rent (SST-exempt).'
        : 'On-campus UniKL hostel fee (SST-exempt).',
    });
  };

  const openQuickRegistrationFee = () => {
    const semLabel = profile.currentSemester || 'Semester 1';
    openNewModal({
      title: `Registration & Student Fee — ${semLabel}`,
      category: 'Registration Fee',
      semester: semLabel,
      paidAmount: 0,
      sponsor: 'Self-Sponsored',
      coveredByMara: false,
      billingCycle: 'one_time',
    });
  };

  const handleSaveItem = async (saved: FinanceItem, isEdit: boolean) => {
    setModalOpen(false);
    setEditingItem(null);
    setInitialDraft(null);
    await syncUpsertFinanceItem(saved, user?.id);
    showToast(isEdit ? 'Fee record updated.' : 'Fee record added.');
  };

  const handleQuickMarkPaid = async (item: FinanceItem) => {
    const updated: FinanceItem = {
      ...item,
      paidAmount: item.totalAmount,
      updatedAt: new Date().toISOString(),
    };
    await syncUpsertFinanceItem(updated, user?.id);
    showToast(`Marked "${item.title}" as Paid.`);
  };

  const handleDeleteItem = async (id: string) => {
    setConfirmDeleteId(null);
    await syncDeleteFinanceItem(id, user?.id);
    showToast('Fee record deleted.');
  };

  const handleAddDueToCalendar = async (item: FinanceItem) => {
    const event = buildFinanceDueCalendarEvent(item);
    if (!event) {
      showToast('Add a due date first to sync with Calendar.');
      return;
    }

    const existing = storage.get<CalendarEvent[]>(
      STORAGE_KEYS.CALENDAR_EVENTS,
      DEFAULT_CALENDAR_EVENTS
    );
    const exists = existing.some((ev) => ev.id === event.id);
    const next = exists
      ? existing.map((ev) => (ev.id === event.id ? event : ev))
      : [event, ...existing];
    storage.set(STORAGE_KEYS.CALENDAR_EVENTS, next);
    await syncRecordUpsert('calendar_events', event, user?.id);
    setCalendarFeedback({ id: item.id, message: 'Added to Calendar!' });
    showToast(`Due date synced to Calendar (${item.dueDate}).`);
    window.setTimeout(() => {
      setCalendarFeedback((prev) => (prev?.id === item.id ? null : prev));
    }, 2800);
  };

  const settlementPct =
    summary.totalBilled > 0
      ? Math.min(100, Math.round((summary.totalPaidIncludingMara / summary.totalBilled) * 100))
      : 0;

  return (
    <div className="space-y-6 animate-fadeIn pb-12 min-w-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-accent/15 border border-accent/25 text-accent text-[11px] font-bold uppercase tracking-wider mb-2">
            <Wallet size={12} />
            <span>UBIS Student Finance Tracker</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-fg tracking-tight">
            Student Finance
          </h1>
          <p className="text-sm text-muted mt-1 max-w-2xl">
            Track official UBIS semester tuition, hostel or rented accommodation, registration fees, and MARA loan coverage in one place.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <a
            href={UNIKL_FINANCE_PORTAL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-card hover:bg-card-hover border border-border text-fg text-xs sm:text-sm font-bold transition-colors whitespace-nowrap"
          >
            <ExternalLink size={15} className="text-accent shrink-0" />
            <span>UniKL Portal Finance</span>
          </a>

          <button
            type="button"
            onClick={() => openNewModal()}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-accent hover:opacity-90 text-accent-fg text-xs sm:text-sm font-black shadow-glow transition-opacity whitespace-nowrap cursor-pointer"
          >
            <Plus size={16} />
            <span>Add Fee Record</span>
          </button>
        </div>
      </div>

      {/* Inline Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-24 lg:bottom-6 right-4 z-50 rounded-2xl bg-card border border-accent/40 shadow-2xl px-4 py-3 text-xs font-bold text-fg flex items-center gap-2 animate-fadeIn"
        >
          <CheckCircle2 size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Student Finance Setup Card */}
      <section className="rounded-3xl bg-card border border-border p-5 sm:p-6 shadow-card space-y-5 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-accent/15 text-accent shrink-0">
              <Sparkles size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-fg">
                Student Finance Setup
              </h2>
              <p className="text-xs text-muted">
                Saved automatically to your profile for official UBIS fee estimates and MARA handling.
              </p>
            </div>
          </div>
          {selectedProgramme && (
            <span className="px-2.5 py-1 rounded-full bg-bg border border-border text-[11px] font-bold text-muted shrink-0">
              {selectedProgramme.level} • {selectedProgramme.duration}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-w-0">
          {/* 1. UBIS Programme + Local/International */}
          <div className="lg:col-span-5 space-y-3 min-w-0">
            <div className="space-y-1.5 min-w-0">
              <label
                htmlFor="ubis-programme-select"
                className="block text-xs font-bold uppercase tracking-wide text-muted"
              >
                UBIS Programme
              </label>
              <select
                id="ubis-programme-select"
                value={financePrefs.programmeId || selectedProgramme?.id || ''}
                onChange={(e) => persistFinancePrefs({ programmeId: e.target.value || undefined })}
                className="w-full max-w-full min-w-0 rounded-2xl bg-bg border border-border px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-fg focus:outline-none focus:ring-2 focus:ring-accent/60 cursor-pointer"
              >
                <option value="">Select your UBIS programme...</option>
                {UBIS_PROGRAMME_FEES.map((prog) => (
                  <option key={prog.id} value={prog.id}>
                    {prog.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Local / International Toggle */}
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'local', label: 'Local (Malaysian)' },
                  { id: 'international', label: 'International' },
                ] as { id: StudentFeeType; label: string }[]
              ).map((opt) => {
                const active = financePrefs.studentType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => persistFinancePrefs({ studentType: opt.id })}
                    aria-pressed={active}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-accent text-accent-fg border-accent shadow-xs'
                        : 'bg-bg text-fg border-border hover:bg-card-hover'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {selectedProgramme && officialPerSem !== null && officialTotal !== null && (
              <div className="rounded-2xl bg-bg/70 border border-border p-3.5 space-y-2 min-w-0">
                <p className="text-xs font-bold text-fg break-words leading-snug">
                  {selectedProgramme.name}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs min-w-0">
                  <div>
                    <span className="text-muted block text-[11px]">Official Per Semester</span>
                    <span className="text-base font-black text-accent tabular-nums">
                      {formatMYR(officialPerSem)}
                    </span>
                  </div>
                  <div className="text-left sm:text-right">
                    <span className="text-muted block text-[11px]">
                      Total Tuition ({selectedProgramme.semesters} sem)
                    </span>
                    <span className="text-sm font-extrabold text-fg tabular-nums">
                      {formatMYR(officialTotal)}
                    </span>
                  </div>
                </div>
                {isInternational ? (
                  <p className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-100/70 dark:bg-amber-500/10 border border-amber-300/70 dark:border-amber-500/25 rounded-xl px-2.5 py-1.5 flex items-start gap-1.5 leading-snug">
                    <Info size={13} className="shrink-0 mt-0.5" />
                    <span>
                      International student tuition may be subject to 6% SST (~<span className="tabular-nums font-bold">{formatMYR(sstEstimate)}</span>/sem). Hostel &amp; rent are SST-exempt.
                    </span>
                  </p>
                ) : (
                  <p className="text-[11px] text-muted flex items-center gap-1.5">
                    <Info size={12} className="shrink-0 text-accent" />
                    <span>Hostel &amp; house rent are SST-exempt. Verify final invoices in UniKL Portal.</span>
                  </p>
                )}
              </div>
            )}
          </div>

          {/* 2. MARA Education Loan Toggle */}
          <div className="lg:col-span-4 space-y-2.5 min-w-0">
            <span className="block text-xs font-bold uppercase tracking-wide text-muted">
              MARA Education Loan
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => persistFinancePrefs({ hasMaraLoan: true })}
                aria-pressed={financePrefs.hasMaraLoan}
                className={`min-h-[44px] px-3.5 py-2.5 rounded-xl border text-xs font-bold transition-colors flex items-center gap-2 text-left cursor-pointer ${
                  financePrefs.hasMaraLoan
                    ? 'bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-500 dark:border-emerald-500 shadow-xs'
                    : 'bg-bg text-fg border-border hover:bg-card-hover'
                }`}
              >
                <ShieldCheck size={16} className="shrink-0" />
                <span>Yes — MARA Loan</span>
              </button>
              <button
                type="button"
                onClick={() => persistFinancePrefs({ hasMaraLoan: false })}
                aria-pressed={!financePrefs.hasMaraLoan}
                className={`min-h-[44px] px-3.5 py-2.5 rounded-xl border text-xs font-bold transition-colors flex items-center gap-2 text-left cursor-pointer ${
                  !financePrefs.hasMaraLoan
                    ? 'bg-accent text-accent-fg border-accent shadow-xs'
                    : 'bg-bg text-fg border-border hover:bg-card-hover'
                }`}
              >
                <Wallet size={16} className="shrink-0" />
                <span>No — Self-Funded / PTPTN / Other</span>
              </button>
            </div>
            <div
              className={`rounded-2xl border p-3 text-[11px] leading-relaxed ${
                financePrefs.hasMaraLoan
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
                  : 'bg-bg/70 border-border text-muted'
              }`}
            >
              {financePrefs.hasMaraLoan ? (
                <>
                  Semester Tuition Fee is marked <strong>Covered by MARA</strong> (<span className="tabular-nums font-bold">RM 0.00</span> <strong>Self-Funded Due</strong>). Hostel / Rent and Registration Fee stay tracked under <strong>Self-Funded Due</strong>.
                </>
              ) : (
                <>
                  Tuition, Hostel / Rent, and Registration Fees are tracked under <strong>Self-Funded Due</strong> unless individually marked as MARA Covered.
                </>
              )}
            </div>
          </div>

          {/* 3. Living Arrangement Selector */}
          <div className="lg:col-span-3 space-y-2.5 min-w-0">
            <span className="block text-xs font-bold uppercase tracking-wide text-muted">
              Living Arrangement
            </span>
            <div className="grid grid-cols-1 gap-2">
              {(
                [
                  { value: 'unikl_hostel', label: 'UniKL Hostel', icon: Building2 },
                  { value: 'rented_house', label: 'Rented House / Room', icon: Home },
                  { value: 'not_applicable', label: 'Staying with Family', icon: Users },
                ] as { value: AccommodationType; label: string; icon: React.ElementType }[]
              ).map((opt) => {
                const Icon = opt.icon;
                const active = financePrefs.accommodationType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => persistFinancePrefs({ accommodationType: opt.value })}
                    aria-pressed={active}
                    className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors flex items-center gap-2 text-left cursor-pointer ${
                      active
                        ? 'bg-accent text-accent-fg border-accent shadow-xs'
                        : 'bg-bg text-fg border-border hover:bg-card-hover'
                    }`}
                  >
                    <Icon size={15} className="shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 1-Tap Quick-Add Bar */}
        <div className="pt-4 border-t border-border flex flex-wrap items-center gap-2.5 min-w-0">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted mr-1">
            Quick Add:
          </span>
          <button
            type="button"
            onClick={openQuickSemesterFee}
            className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent/15 hover:bg-accent text-accent hover:text-accent-fg border border-accent/30 text-xs font-bold transition-colors cursor-pointer"
          >
            <GraduationCap size={14} className="shrink-0" />
            <span>+ Add Official Semester Fee</span>
          </button>

          {financePrefs.accommodationType !== 'not_applicable' ? (
            <button
              type="button"
              onClick={openQuickHostelFee}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-500/10 hover:bg-teal-600 text-teal-800 dark:text-teal-300 hover:text-white border border-teal-500/30 text-xs font-bold transition-colors cursor-pointer"
            >
              {financePrefs.accommodationType === 'rented_house' ? (
                <Home size={14} className="shrink-0" />
              ) : (
                <Building2 size={14} className="shrink-0" />
              )}
              <span>
                {financePrefs.accommodationType === 'rented_house'
                  ? '+ Add Rented House Fee'
                  : '+ Add Hostel Fee'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled
              title="Switch Living Arrangement above if you pay hostel or rent"
              className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-bg border border-border/70 text-muted/60 text-xs font-bold cursor-not-allowed"
            >
              <Home size={14} className="shrink-0" />
              <span>Hostel / Rent (Family)</span>
            </button>
          )}

          <button
            type="button"
            onClick={openQuickRegistrationFee}
            className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-bg hover:bg-card-hover border border-border text-fg text-xs font-bold transition-colors cursor-pointer"
          >
            <ReceiptText size={14} className="text-accent shrink-0" />
            <span>+ Add Registration Fee</span>
          </button>
        </div>
      </section>

      {/* KPI Summary Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 min-w-0">
        {/* Primary: Self-Funded Due */}
        <div
          className={`rounded-3xl border p-5 shadow-card min-w-0 ${
            summary.selfFundedDue > 0
              ? 'bg-card border-amber-500/45'
              : 'bg-card border-border'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wide text-muted">
              Self-Funded Due
            </span>
            <Wallet size={17} className="text-accent shrink-0" />
          </div>
          <p className="text-2xl sm:text-3xl font-black text-fg tabular-nums mt-2">
            {formatMYR(summary.selfFundedDue)}
          </p>
          <p className="text-[11px] text-muted mt-1.5">
            {summary.overdueCount > 0
              ? `${summary.overdueCount} overdue fee${summary.overdueCount > 1 ? 's' : ''}`
              : summary.unpaidSelfFundedCount > 0
                ? `${summary.unpaidSelfFundedCount} pending item${summary.unpaidSelfFundedCount > 1 ? 's' : ''}`
                : 'All self-funded fees settled'}
          </p>
        </div>

        {/* Covered by MARA */}
        <div
          className={`rounded-3xl border p-5 shadow-card min-w-0 ${
            showMaraProminent
              ? 'bg-emerald-500/10 border-emerald-500/35'
              : 'bg-card border-border opacity-85'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
              Covered by MARA
            </span>
            <ShieldCheck size={17} className="text-emerald-700 dark:text-emerald-400 shrink-0" />
          </div>
          <p className="text-2xl sm:text-3xl font-black text-emerald-800 dark:text-emerald-300 tabular-nums mt-2">
            {formatMYR(summary.maraCoveredTotal)}
          </p>
          <p className="text-[11px] text-muted mt-1.5">
            {financePrefs.hasMaraLoan ? 'MARA Education Loan active' : 'Excluded from Self-Funded Due'}
          </p>
        </div>

        {/* Self-Funded Paid */}
        <div className="rounded-3xl bg-card border border-border p-5 shadow-card min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wide text-muted">
              Self-Funded Paid
            </span>
            <CheckCircle2 size={17} className="text-sky-600 dark:text-sky-400 shrink-0" />
          </div>
          <p className="text-2xl sm:text-3xl font-black text-fg tabular-nums mt-2">
            {formatMYR(summary.selfFundedPaid)}
          </p>
          <p className="text-[11px] text-muted mt-1.5 tabular-nums">
            Out of {formatMYR(summary.selfFundedTotal)} self-funded
          </p>
        </div>

        {/* Total Fees with Settlement Progress */}
        <div className="rounded-3xl bg-card border border-border p-5 shadow-card min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wide text-muted">
              Total Fees
            </span>
            <span className="text-[11px] font-black text-accent tabular-nums">
              {settlementPct}% Settled
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-fg tabular-nums mt-2">
            {formatMYR(summary.totalBilled)}
          </p>
          <div className="mt-2.5 h-2 w-full rounded-full bg-bg border border-border overflow-hidden">
            <div
              className="h-full bg-accent transition-all duration-300"
              style={{ width: `${settlementPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* 3 Category Filter Cards */}
      <section className="space-y-3 min-w-0">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 min-w-0">
          {(
            [
              {
                category: 'Semester Fee' as FinanceCategory,
                label: 'Semester Fee',
                icon: GraduationCap,
              },
              {
                category: 'Hostel / Accommodation' as FinanceCategory,
                label: hostelLabel,
                icon: financePrefs.accommodationType === 'rented_house' ? Home : Building2,
              },
              {
                category: 'Registration Fee' as FinanceCategory,
                label: 'Registration Fee',
                icon: ReceiptText,
              },
            ]
          ).map((card) => {
            const Icon = card.icon;
            const breakdown = summary.byCategory[card.category];
            const active = selectedCategory === card.category;
            return (
              <button
                key={card.category}
                type="button"
                onClick={() =>
                  setSelectedCategory(active ? 'All' : card.category)
                }
                aria-pressed={active}
                className={`rounded-2xl border p-4 text-left transition-all min-w-0 cursor-pointer ${
                  active
                    ? 'bg-accent/15 border-accent shadow-xs'
                    : 'bg-card border-border hover:bg-card-hover'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`p-1.5 rounded-lg shrink-0 ${
                        active ? 'bg-accent text-accent-fg' : 'bg-bg text-accent border border-border'
                      }`}
                    >
                      <Icon size={15} />
                    </div>
                    <span className="text-xs sm:text-sm font-extrabold text-fg truncate">
                      {card.label}
                    </span>
                  </div>
                  <span className="text-[11px] font-bold text-muted tabular-nums shrink-0">
                    {breakdown.count} item{breakdown.count === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 min-w-0">
                  <span className="text-base font-black text-fg tabular-nums">
                    {formatMYR(breakdown.due)}
                    <span className="text-[10px] font-semibold text-muted ml-1">due</span>
                  </span>
                  {breakdown.maraCovered > 0 ? (
                    <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                      MARA: {formatMYR(breakdown.maraCovered)}
                    </span>
                  ) : (
                    <span className="text-[10px] font-semibold text-muted tabular-nums">
                      Paid: {formatMYR(breakdown.paid)}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => setSelectedCategory('All')}
              className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                selectedCategory === 'All'
                  ? 'bg-accent text-accent-fg border-accent'
                  : 'bg-card text-fg border-border hover:bg-card-hover'
              }`}
            >
              All Categories
            </button>
            {summary.byCategory.Other.count > 0 && (
              <button
                type="button"
                onClick={() =>
                  setSelectedCategory(selectedCategory === 'Other' ? 'All' : 'Other')
                }
                className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                  selectedCategory === 'Other'
                    ? 'bg-accent text-accent-fg border-accent'
                    : 'bg-card text-fg border-border hover:bg-card-hover'
                }`}
              >
                Other ({summary.byCategory.Other.count})
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {/* Status Filter */}
            <div className="flex flex-wrap items-center gap-1 bg-card border border-border rounded-xl p-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'due', label: 'Self-Funded Due' },
                  { id: 'mara', label: 'MARA Covered' },
                  { id: 'paid', label: 'Paid' },
                ] as { id: StatusFilter; label: string }[]
              ).map((st) => {
                const active = selectedStatus === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSelectedStatus(st.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-accent text-accent-fg'
                        : 'text-muted hover:text-fg'
                    }`}
                  >
                    {st.label}
                  </button>
                );
              })}
            </div>

            {semesters.length > 0 && (
              <select
                aria-label="Filter by semester"
                value={selectedSemester}
                onChange={(e) => setSelectedSemester(e.target.value)}
                className="min-h-[36px] rounded-xl bg-card border border-border px-3 py-1.5 text-xs font-bold text-fg focus:outline-none focus:ring-2 focus:ring-accent/60 cursor-pointer"
              >
                <option value="All">All Semesters</option>
                {semesters.map((sem) => (
                  <option key={sem} value={sem}>
                    {sem}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      </section>

      {/* Fee Ledger Cards */}
      <section className="space-y-3 min-w-0">
        {items.length === 0 ? (
          <div className="rounded-3xl bg-card border border-dashed border-border p-8 sm:p-10 text-center space-y-4">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-accent/15 text-accent flex items-center justify-center">
              <Wallet size={24} />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h3 className="text-base sm:text-lg font-extrabold text-fg">
                No fee records yet
              </h3>
              <p className="text-xs sm:text-sm text-muted">
                Your ledger starts clean at RM 0.00. Pick your UBIS programme above or tap a starter button below to begin tracking.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={openQuickSemesterFee}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-accent text-accent-fg text-xs font-black shadow-glow hover:opacity-90 cursor-pointer"
              >
                <GraduationCap size={15} />
                <span>Add Official Semester Fee</span>
              </button>
              {financePrefs.accommodationType !== 'not_applicable' && (
                <button
                  type="button"
                  onClick={openQuickHostelFee}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-bg hover:bg-card-hover border border-border text-fg text-xs font-bold cursor-pointer"
                >
                  <Home size={15} className="text-accent" />
                  <span>
                    {financePrefs.accommodationType === 'rented_house'
                      ? 'Add Rented House Fee'
                      : 'Add Hostel Fee'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={openQuickRegistrationFee}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-bg hover:bg-card-hover border border-border text-fg text-xs font-bold cursor-pointer"
              >
                <ReceiptText size={15} className="text-accent" />
                <span>Add Registration Fee</span>
              </button>
            </div>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-3xl bg-card border border-border p-8 text-center space-y-2">
            <p className="text-sm font-bold text-fg">No fee records match these filters.</p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('All');
                setSelectedSemester('All');
                setSelectedStatus('all');
              }}
              className="text-xs font-bold text-accent hover:underline cursor-pointer"
            >
              Reset all filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-w-0">
            {filteredItems.map((item) => {
              const status = computeFinanceItemStatus(item);
              const mara = isItemCoveredByMara(item);
              const total = Math.max(0, Number(item.totalAmount) || 0);
              const paid = Math.min(Math.max(0, Number(item.paidAmount) || 0), total);
              const balance = mara ? 0 : Math.max(0, total - paid);
              const progressPct = mara
                ? 100
                : total > 0
                  ? Math.min(100, Math.round((paid / total) * 100))
                  : 100;
              const daysUntil = item.dueDate ? getDaysUntil(item.dueDate) : null;

              const isConfirmingDelete = confirmDeleteId === item.id;

              return (
                <article
                  key={item.id}
                  className="rounded-3xl bg-card border border-border p-5 shadow-card flex flex-col justify-between gap-4 min-w-0"
                >
                  <div className="space-y-3 min-w-0">
                    {/* Badges row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${getCategoryBadgeClasses(item.category)}`}
                        >
                          {item.category === 'Hostel / Accommodation'
                            ? item.accommodationType === 'rented_house'
                              ? 'Rented House'
                              : 'UniKL Hostel'
                            : item.category}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-bg border border-border text-muted">
                          {getBillingCycleLabel(item.billingCycle)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${getStatusBadgeClasses(status)}`}
                        >
                          {status === 'MARA Covered' ? 'MARA Covered' : status}
                        </span>
                      </div>

                      {!mara && item.sponsor && item.sponsor !== 'Self-Sponsored' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-accent/15 text-accent border border-accent/25 shrink-0">
                          {item.sponsor}
                        </span>
                      )}
                    </div>

                    {/* Title & Semester */}
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-extrabold text-fg break-words leading-snug">
                        {item.title}
                      </h3>
                      <p className="text-xs text-muted mt-0.5">{item.semester}</p>
                    </div>

                    {/* Paid vs Total progress */}
                    <div className="rounded-2xl bg-bg/70 border border-border p-3.5 space-y-2 min-w-0">
                      <div className="flex flex-wrap items-baseline justify-between gap-2 min-w-0">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wide text-muted block">
                            {mara ? 'Self-Funded Due' : 'Balance Due'}
                          </span>
                          <span
                            className={`text-lg font-black tabular-nums ${
                              mara
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : balance > 0
                                  ? 'text-fg'
                                  : 'text-sky-700 dark:text-sky-300'
                            }`}
                          >
                            {formatMYR(balance)}
                          </span>
                        </div>
                        <div className="text-left sm:text-right">
                          <span className="text-[10px] font-bold uppercase tracking-wide text-muted block">
                            {mara ? 'MARA Total' : 'Paid / Total'}
                          </span>
                          <span className="text-xs font-bold text-fg tabular-nums">
                            {mara ? formatMYR(total) : `${formatMYR(paid)} / ${formatMYR(total)}`}
                          </span>
                        </div>
                      </div>
                      <div className="h-2 rounded-full bg-card border border-border overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            mara
                              ? 'bg-emerald-500'
                              : status === 'Overdue'
                                ? 'bg-rose-500'
                                : balance <= 0
                                  ? 'bg-sky-500'
                                  : 'bg-accent'
                          }`}
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>

                    {/* Due Date / Receipt / Notes */}
                    <div className="space-y-1 text-xs text-muted">
                      {item.dueDate && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span>
                            Due: <strong className="text-fg font-mono">{formatDueDateShort(item.dueDate)}</strong>
                          </span>
                          {!mara && balance > 0 && daysUntil !== null && (
                            <span
                              className={`text-[11px] font-bold ${
                                daysUntil < 0
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : daysUntil <= 7
                                    ? 'text-amber-700 dark:text-amber-300'
                                    : 'text-muted'
                              }`}
                            >
                              {daysUntil < 0
                                ? `Overdue by ${Math.abs(daysUntil)} day${Math.abs(daysUntil) === 1 ? '' : 's'}`
                                : daysUntil === 0
                                  ? 'Due today'
                                  : `${daysUntil} day${daysUntil === 1 ? '' : 's'} left`}
                            </span>
                          )}
                        </div>
                      )}
                      {item.receiptRef && (
                        <p className="font-mono text-[11px] truncate">
                          Ref: <span className="text-fg">{item.receiptRef}</span>
                        </p>
                      )}
                      {item.notes && (
                        <p className="text-[11px] leading-relaxed break-words line-clamp-2">
                          {item.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      {!mara && balance > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleQuickMarkPaid(item)}
                          className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-600 text-sky-800 dark:text-sky-300 hover:text-white border border-sky-500/30 text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          <Check size={13} />
                          <span>Mark Paid</span>
                        </button>
                      )}

                      {item.dueDate && (
                        <button
                          type="button"
                          onClick={() => void handleAddDueToCalendar(item)}
                          className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-bg hover:bg-card-hover border border-border text-fg text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          <CalendarPlus size={13} className="text-accent shrink-0" />
                          <span>
                            {calendarFeedback?.id === item.id
                              ? calendarFeedback.message
                              : 'Add to Calendar'}
                          </span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {isConfirmingDelete ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleDeleteItem(item.id)}
                            className="min-h-[34px] px-2.5 py-1 rounded-xl bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[34px] px-2.5 py-1 rounded-xl bg-bg border border-border text-muted text-[11px] font-bold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingItem(item);
                              setInitialDraft(null);
                              setModalOpen(true);
                            }}
                            aria-label={`Edit ${item.title}`}
                            className="p-2 rounded-xl text-muted hover:text-fg hover:bg-bg border border-transparent hover:border-border transition-colors cursor-pointer"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            aria-label={`Delete ${item.title}`}
                            className="p-2 rounded-xl text-muted hover:text-rose-500 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/25 transition-colors cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <AddFinanceModal
        open={modalOpen}
        editingItem={editingItem}
        initialDraft={initialDraft}
        defaultSemester={profile.currentSemester || 'Semester 1'}
        financePrefs={financePrefs}
        profileProgram={profile.program}
        onClose={() => {
          setModalOpen(false);
          setEditingItem(null);
          setInitialDraft(null);
        }}
        onSave={(item, isEdit) => void handleSaveItem(item, isEdit)}
      />
    </div>
  );
}

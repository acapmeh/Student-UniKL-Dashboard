'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  FINANCE_CATEGORIES,
  FINANCE_SPONSORS,
  formatMYR,
  matchUbisProgramme,
  UBIS_PROGRAMME_FEES,
  validateFinanceDraft,
} from '@/lib/financeHelper';
import type {
  AccommodationType,
  FinanceBillingCycle,
  FinanceCategory,
  FinanceItem,
  FinancePrefs,
  FinanceSponsor,
  StudentFeeType,
} from '@/lib/types';

export interface AddFinanceModalProps {
  open: boolean;
  editingItem: FinanceItem | null;
  initialDraft?: Partial<FinanceItem> | null;
  defaultSemester: string;
  financePrefs: FinancePrefs;
  profileProgram?: string;
  onClose: () => void;
  onSave: (item: FinanceItem, isEdit: boolean) => void;
}

const ACCOMMODATION_OPTIONS: { value: AccommodationType; label: string }[] = [
  { value: 'unikl_hostel', label: 'UniKL Hostel' },
  { value: 'rented_house', label: 'Rented House / Room' },
];

const BILLING_CYCLE_OPTIONS: { value: FinanceBillingCycle; label: string }[] = [
  { value: 'per_semester', label: 'Per Semester' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'one_time', label: 'One-Time' },
];

export function AddFinanceModal({
  open,
  editingItem,
  initialDraft,
  defaultSemester,
  financePrefs,
  profileProgram,
  onClose,
  onSave,
}: AddFinanceModalProps) {
  const [mounted, setMounted] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<FinanceCategory>('Semester Fee');
  const [semester, setSemester] = useState(defaultSemester || 'Semester 1');
  const [totalAmountInput, setTotalAmountInput] = useState('');
  const [paidAmountInput, setPaidAmountInput] = useState('0');
  const [sponsor, setSponsor] = useState<FinanceSponsor>('Self-Sponsored');
  const [coveredByMara, setCoveredByMara] = useState(false);
  const [accommodationType, setAccommodationType] = useState<AccommodationType>('unikl_hostel');
  const [billingCycle, setBillingCycle] = useState<FinanceBillingCycle>('per_semester');
  const [programmeId, setProgrammeId] = useState<string | undefined>(undefined);
  const [studentType, setStudentType] = useState<StudentFeeType>('local');
  const [dueDate, setDueDate] = useState('');
  const [receiptRef, setReceiptRef] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const resolvedProgramme = useMemo(() => {
    const id = programmeId || financePrefs.programmeId;
    if (id) {
      const byId = UBIS_PROGRAMME_FEES.find((p) => p.id === id);
      if (byId) return byId;
    }
    return matchUbisProgramme(profileProgram);
  }, [programmeId, financePrefs.programmeId, profileProgram]);

  useEffect(() => {
    if (!open) return;
    setErrors([]);

    if (editingItem) {
      const mara = Boolean(editingItem.coveredByMara || editingItem.sponsor === 'MARA');
      setTitle(editingItem.title);
      setCategory(editingItem.category);
      setSemester(editingItem.semester || defaultSemester || 'Semester 1');
      setTotalAmountInput(String(editingItem.totalAmount ?? ''));
      setPaidAmountInput(String(editingItem.paidAmount ?? 0));
      setSponsor(mara ? 'MARA' : editingItem.sponsor || 'Self-Sponsored');
      setCoveredByMara(mara);
      setAccommodationType(
        editingItem.accommodationType && editingItem.accommodationType !== 'not_applicable'
          ? editingItem.accommodationType
          : financePrefs.accommodationType !== 'not_applicable'
            ? financePrefs.accommodationType
            : 'unikl_hostel'
      );
      setBillingCycle(editingItem.billingCycle || (editingItem.category === 'Registration Fee' ? 'one_time' : 'per_semester'));
      setProgrammeId(editingItem.programmeId || financePrefs.programmeId);
      setStudentType(editingItem.studentType || financePrefs.studentType || 'local');
      setDueDate(editingItem.dueDate || '');
      setReceiptRef(editingItem.receiptRef || '');
      setNotes(editingItem.notes || '');
      return;
    }

    const draft = initialDraft || {};
    const nextCategory: FinanceCategory = draft.category || 'Semester Fee';
    const nextMara =
      typeof draft.coveredByMara === 'boolean'
        ? draft.coveredByMara
        : draft.sponsor === 'MARA'
          ? true
          : nextCategory === 'Semester Fee' && financePrefs.hasMaraLoan;

    const nextAccom: AccommodationType =
      draft.accommodationType && draft.accommodationType !== 'not_applicable'
        ? draft.accommodationType
        : financePrefs.accommodationType !== 'not_applicable'
          ? financePrefs.accommodationType
          : 'unikl_hostel';

    const nextCycle: FinanceBillingCycle =
      draft.billingCycle ||
      (nextCategory === 'Registration Fee'
        ? 'one_time'
        : nextCategory === 'Hostel / Accommodation' && nextAccom === 'rented_house'
          ? 'monthly'
          : 'per_semester');

    setTitle(draft.title || '');
    setCategory(nextCategory);
    setSemester(draft.semester || defaultSemester || 'Semester 1');
    setTotalAmountInput(
      typeof draft.totalAmount === 'number' && Number.isFinite(draft.totalAmount)
        ? String(draft.totalAmount)
        : ''
    );
    setPaidAmountInput(
      typeof draft.paidAmount === 'number' && Number.isFinite(draft.paidAmount)
        ? String(draft.paidAmount)
        : '0'
    );
    setCoveredByMara(nextMara);
    setSponsor(nextMara ? 'MARA' : draft.sponsor || 'Self-Sponsored');
    setAccommodationType(nextAccom);
    setBillingCycle(nextCycle);
    setProgrammeId(draft.programmeId || financePrefs.programmeId);
    setStudentType(draft.studentType || financePrefs.studentType || 'local');
    setDueDate(draft.dueDate || '');
    setReceiptRef(draft.receiptRef || '');
    setNotes(draft.notes || '');
  }, [open, editingItem, initialDraft, defaultSemester, financePrefs]);

  const handleCategoryChange = (next: FinanceCategory) => {
    setCategory(next);
    if (next === 'Registration Fee') {
      setBillingCycle('one_time');
      if (coveredByMara && !editingItem) {
        setCoveredByMara(false);
        setSponsor('Self-Sponsored');
      }
    } else if (next === 'Hostel / Accommodation') {
      if (accommodationType === 'rented_house') {
        setBillingCycle('monthly');
      } else {
        setBillingCycle('per_semester');
      }
      if (coveredByMara && !editingItem) {
        setCoveredByMara(false);
        setSponsor('Self-Sponsored');
      }
    } else if (next === 'Semester Fee') {
      setBillingCycle('per_semester');
      if (!editingItem && financePrefs.hasMaraLoan) {
        setCoveredByMara(true);
        setSponsor('MARA');
      }
    }
  };

  const handleMaraToggle = (checked: boolean) => {
    setCoveredByMara(checked);
    if (checked) {
      setSponsor('MARA');
    } else if (sponsor === 'MARA') {
      setSponsor('Self-Sponsored');
    }
  };

  const handleSponsorChange = (next: FinanceSponsor) => {
    setSponsor(next);
    setCoveredByMara(next === 'MARA');
  };

  const handleApplyUbisPreset = () => {
    if (!resolvedProgramme) return;
    const activeType: StudentFeeType = financePrefs.studentType || studentType || 'local';
    const perSem =
      activeType === 'international'
        ? resolvedProgramme.internationalPerSemester
        : resolvedProgramme.localPerSemester;

    setCategory('Semester Fee');
    setProgrammeId(resolvedProgramme.id);
    setStudentType(activeType);
    setBillingCycle('per_semester');
    setTotalAmountInput(String(perSem));
    setTitle(
      `Tuition Fee — ${resolvedProgramme.name} (${activeType === 'international' ? 'International' : 'Local'})`
    );
    if (financePrefs.hasMaraLoan) {
      setCoveredByMara(true);
      setSponsor('MARA');
    }
    if (!notes.trim()) {
      setNotes(
        activeType === 'international'
          ? 'Official UBIS international tuition rate (note: 6% SST may apply to international students).'
          : 'Official UBIS local tuition rate (per semester).'
      );
    }
  };

  const handleMarkFullyPaid = () => {
    const parsedTotal = Number(totalAmountInput);
    if (Number.isFinite(parsedTotal) && parsedTotal >= 0) {
      setPaidAmountInput(String(parsedTotal));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedTotal = totalAmountInput.trim() === '' ? NaN : Number(totalAmountInput);
    const parsedPaid = paidAmountInput.trim() === '' ? 0 : Number(paidAmountInput);
    const finalMara = Boolean(coveredByMara || sponsor === 'MARA');
    const finalSponsor: FinanceSponsor = finalMara ? 'MARA' : sponsor;

    const draft: Partial<FinanceItem> = {
      title: title.trim(),
      category,
      semester: semester.trim(),
      totalAmount: parsedTotal,
      paidAmount: parsedPaid,
      sponsor: finalSponsor,
      coveredByMara: finalMara,
      accommodationType:
        category === 'Hostel / Accommodation' ? accommodationType : undefined,
      billingCycle,
      programmeId: category === 'Semester Fee' ? programmeId || resolvedProgramme?.id : undefined,
      studentType: category === 'Semester Fee' ? studentType : undefined,
      dueDate: dueDate.trim() || undefined,
      receiptRef: receiptRef.trim() || undefined,
      notes: notes.trim() || undefined,
    };

    const validationErrors = validateFinanceDraft(draft);
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }

    const nowIso = new Date().toISOString();
    const saved: FinanceItem = {
      id: editingItem ? editingItem.id : `fin-${Date.now()}`,
      title: draft.title!,
      category: draft.category!,
      semester: draft.semester!,
      totalAmount: Math.round(parsedTotal * 100) / 100,
      paidAmount: Math.round(Math.max(0, parsedPaid) * 100) / 100,
      sponsor: finalSponsor,
      coveredByMara: finalMara,
      accommodationType: draft.accommodationType,
      billingCycle: draft.billingCycle,
      programmeId: draft.programmeId,
      studentType: draft.studentType,
      dueDate: draft.dueDate,
      receiptRef: draft.receiptRef,
      notes: draft.notes,
      updatedAt: nowIso,
    };

    onSave(saved, Boolean(editingItem));
  };

  if (!mounted || !open) return null;

  const presetRate = resolvedProgramme
    ? financePrefs.studentType === 'international'
      ? resolvedProgramme.internationalPerSemester
      : resolvedProgramme.localPerSemester
    : null;

  return createPortal(
    <div
      className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="finance-modal-title"
        className="w-full sm:max-w-lg max-h-[92dvh] sm:max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-card border border-b-0 sm:border-b border-border shadow-2xl overflow-hidden"
      >
        {/* Mobile drag handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0">
          <div className="w-10 h-1 rounded-full bg-border" />
        </div>

        {/* Pinned Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-3.5 sm:px-6 sm:py-4 border-b border-border bg-bg/40">
          <div className="min-w-0">
            <h2 id="finance-modal-title" className="text-base sm:text-lg font-black text-fg truncate">
              {editingItem ? 'Edit Fee Record' : 'Add Fee Record'}
            </h2>
            <p className="text-[11px] text-muted">
              Track tuition, hostel/rent, and registration payments.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close fee dialog"
            className="p-2 rounded-xl text-muted hover:text-fg hover:bg-card-hover transition-colors shrink-0 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4">
            {errors.length > 0 && (
              <div
                role="alert"
                className="rounded-2xl bg-rose-500/10 border border-rose-500/35 p-3 text-xs font-semibold text-rose-600 dark:text-rose-400 space-y-1"
              >
                {errors.map((err) => (
                  <p key={err}>{err}</p>
                ))}
              </div>
            )}

            {/* Category */}
            <div className="space-y-1.5">
              <span className="block text-xs font-bold uppercase tracking-wide text-muted">
                Fee Category
              </span>
              <div className="grid grid-cols-2 gap-2">
                {FINANCE_CATEGORIES.map((cat) => {
                  const active = category === cat;
                  const shortLabel = cat === 'Hostel / Accommodation' ? 'Hostel / Rent' : cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleCategoryChange(cat)}
                      aria-pressed={active}
                      className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold transition-colors text-left cursor-pointer ${
                        active
                          ? 'bg-accent text-accent-fg border-accent shadow-xs'
                          : 'bg-bg text-fg border-border hover:bg-card-hover'
                      }`}
                    >
                      {shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* UBIS Preset Quick-Fill for Semester Fee */}
            {category === 'Semester Fee' && resolvedProgramme && presetRate !== null && (
              <div className="rounded-2xl bg-accent/10 border border-accent/25 p-3.5 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-accent flex items-center gap-1">
                      <Sparkles size={12} />
                      <span>UBIS Official Fee Preset</span>
                    </p>
                    <p className="text-xs font-semibold text-fg mt-0.5 break-words">
                      {resolvedProgramme.name}
                    </p>
                    <p className="text-[11px] text-muted tabular-nums mt-0.5">
                      {financePrefs.studentType === 'international' ? 'International' : 'Local'} rate: <strong className="text-fg">{formatMYR(presetRate)}</strong> / semester
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyUbisPreset}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-accent text-accent-fg text-xs font-bold hover:opacity-90 transition-opacity shrink-0 cursor-pointer"
                  >
                    Use Preset
                  </button>
                </div>
              </div>
            )}

            {/* Hostel / Accommodation specific options */}
            {category === 'Hostel / Accommodation' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-bg/70 border border-border">
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-bold uppercase text-muted">
                    Accommodation Type
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ACCOMMODATION_OPTIONS.map((opt) => {
                      const active = accommodationType === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            setAccommodationType(opt.value);
                            setBillingCycle(opt.value === 'rented_house' ? 'monthly' : 'per_semester');
                          }}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-accent text-accent-fg border-accent'
                              : 'bg-card text-fg border-border hover:bg-card-hover'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="fin-billing-cycle" className="block text-[11px] font-bold uppercase text-muted">
                    Billing Cycle
                  </label>
                  <select
                    id="fin-billing-cycle"
                    value={billingCycle}
                    onChange={(e) => setBillingCycle(e.target.value as FinanceBillingCycle)}
                    className="w-full rounded-xl bg-card border border-border px-3 py-2 text-xs font-semibold text-fg focus:outline-none focus:ring-2 focus:ring-accent/60 cursor-pointer"
                  >
                    {BILLING_CYCLE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* MARA Covered Toggle */}
            <label className="flex items-start justify-between gap-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-3.5 cursor-pointer">
              <div className="min-w-0 flex-1">
                <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                  <ShieldCheck size={15} className="shrink-0" />
                  <span>Covered by MARA Loan</span>
                </span>
                <p className="text-[11px] text-muted mt-0.5 leading-snug">
                  Marks this item as <strong className="text-fg">MARA Covered</strong> (RM 0.00 Self-Funded Due) and syncs sponsor to MARA.
                </p>
              </div>
              <input
                type="checkbox"
                checked={coveredByMara}
                onChange={(e) => handleMaraToggle(e.target.checked)}
                className="mt-0.5 w-5 h-5 accent-emerald-600 rounded shrink-0 cursor-pointer"
              />
            </label>

            {/* Title */}
            <div className="space-y-1.5">
              <label htmlFor="fin-title" className="block text-xs font-bold uppercase tracking-wide text-muted">
                Title <span className="text-rose-500">*</span>
              </label>
              <input
                id="fin-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  category === 'Hostel / Accommodation'
                    ? accommodationType === 'rented_house'
                      ? 'e.g. Monthly House Rent — Oct 2026'
                      : 'e.g. UniKL Hostel Fee — Sem 4'
                    : category === 'Registration Fee'
                      ? 'e.g. Semester Registration & Student Activity Fee'
                      : 'e.g. Tuition Fee — Semester 4'
                }
                className="w-full rounded-xl bg-bg border border-border px-3.5 py-2.5 text-sm font-semibold text-fg placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/60"
              />
            </div>

            {/* Semester & Billing Cycle (non-hostel) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="fin-semester" className="block text-xs font-bold uppercase tracking-wide text-muted">
                  Semester <span className="text-rose-500">*</span>
                </label>
                <input
                  id="fin-semester"
                  type="text"
                  required
                  value={semester}
                  onChange={(e) => setSemester(e.target.value)}
                  placeholder="e.g. Semester 4 (2026/2027)"
                  className="w-full rounded-xl bg-bg border border-border px-3.5 py-2.5 text-sm font-semibold text-fg placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/60"
                />
              </div>

              {category !== 'Hostel / Accommodation' ? (
                <div className="space-y-1.5">
                  <label htmlFor="fin-cycle-general" className="block text-xs font-bold uppercase tracking-wide text-muted">
                    Billing Cycle
                  </label>
                  <select
                    id="fin-cycle-general"
                    value={billingCycle}
                    onChange={(e) => setBillingCycle(e.target.value as FinanceBillingCycle)}
                    className="w-full rounded-xl bg-bg border border-border px-3.5 py-2.5 text-sm font-semibold text-fg focus:outline-none focus:ring-2 focus:ring-accent/60 cursor-pointer"
                  >
                    {BILLING_CYCLE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label htmlFor="fin-sponsor-hostel" className="block text-xs font-bold uppercase tracking-wide text-muted">
                    Sponsor
                  </label>
                  <select
                    id="fin-sponsor-hostel"
                    value={sponsor}
                    onChange={(e) => handleSponsorChange(e.target.value as FinanceSponsor)}
                    className="w-full rounded-xl bg-bg border border-border px-3.5 py-2.5 text-sm font-semibold text-fg focus:outline-none focus:ring-2 focus:ring-accent/60 cursor-pointer"
                  >
                    {FINANCE_SPONSORS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Total RM & Paid RM */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="fin-total" className="block text-xs font-bold uppercase tracking-wide text-muted">
                  Total Amount (RM) <span className="text-rose-500">*</span>
                </label>
                <input
                  id="fin-total"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  inputMode="decimal"
                  value={totalAmountInput}
                  onChange={(e) => setTotalAmountInput(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-xl bg-bg border border-border px-3.5 py-2.5 text-sm font-bold font-mono tabular-nums text-fg placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/60"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="fin-paid" className="block text-xs font-bold uppercase tracking-wide text-muted">
                    Paid Amount (RM)
                  </label>
                  <button
                    type="button"
                    onClick={handleMarkFullyPaid}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-accent hover:underline cursor-pointer"
                  >
                    <CheckCircle2 size={12} />
                    <span>Mark Fully Paid</span>
                  </button>
                </div>
                <input
                  id="fin-paid"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={paidAmountInput}
                  onChange={(e) => setPaidAmountInput(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-xl bg-bg border border-border px-3.5 py-2.5 text-sm font-bold font-mono tabular-nums text-fg placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/60"
                />
              </div>
            </div>

            {/* Sponsor & Due Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {category !== 'Hostel / Accommodation' && (
                <div className="space-y-1.5">
                  <label htmlFor="fin-sponsor" className="block text-xs font-bold uppercase tracking-wide text-muted">
                    Sponsor
                  </label>
                  <select
                    id="fin-sponsor"
                    value={sponsor}
                    onChange={(e) => handleSponsorChange(e.target.value as FinanceSponsor)}
                    className="w-full rounded-xl bg-bg border border-border px-3.5 py-2.5 text-sm font-semibold text-fg focus:outline-none focus:ring-2 focus:ring-accent/60 cursor-pointer"
                  >
                    {FINANCE_SPONSORS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className={`space-y-1.5 ${category === 'Hostel / Accommodation' ? 'sm:col-span-2' : ''}`}>
                <label htmlFor="fin-due-date" className="block text-xs font-bold uppercase tracking-wide text-muted">
                  Due Date <span className="text-muted font-medium lowercase">(optional)</span>
                </label>
                <input
                  id="fin-due-date"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full rounded-xl bg-bg border border-border px-3.5 py-2.5 text-sm font-mono text-fg focus:outline-none focus:ring-2 focus:ring-accent/60"
                />
              </div>
            </div>

            {/* Receipt Ref */}
            <div className="space-y-1.5">
              <label htmlFor="fin-receipt" className="block text-xs font-bold uppercase tracking-wide text-muted">
                Receipt Reference <span className="text-muted font-medium lowercase">(optional)</span>
              </label>
              <input
                id="fin-receipt"
                type="text"
                value={receiptRef}
                onChange={(e) => setReceiptRef(e.target.value)}
                placeholder="e.g. RCPT-2026-00142 or FPX Ref"
                className="w-full rounded-xl bg-bg border border-border px-3.5 py-2.5 text-sm font-mono text-fg placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/60"
              />
            </div>

            {/* Notes */}
            <div className="space-y-1.5">
              <label htmlFor="fin-notes" className="block text-xs font-bold uppercase tracking-wide text-muted">
                Notes <span className="text-muted font-medium lowercase">(optional)</span>
              </label>
              <textarea
                id="fin-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Payment instructions, landlord info, or scholarship notes..."
                className="w-full rounded-xl bg-bg border border-border px-3.5 py-2.5 text-sm text-fg placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/60 resize-none"
              />
            </div>
          </div>

          {/* Pinned safe-area footer */}
          <div className="shrink-0 px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] sm:pb-4 border-t border-border bg-card flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-bg hover:bg-card-hover border border-border text-xs sm:text-sm font-bold text-fg transition-colors whitespace-nowrap cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-xl bg-accent hover:opacity-90 text-accent-fg text-xs sm:text-sm font-black shadow-glow transition-opacity whitespace-nowrap cursor-pointer"
            >
              {editingItem ? 'Save Changes' : 'Save Fee Record'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

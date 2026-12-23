'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowRight, CalendarClock, Wallet } from 'lucide-react';
import { DEFAULT_FINANCE_ITEMS, storage, STORAGE_KEYS } from '@/lib/storage';
import { computeFinanceSummary, formatMYR } from '@/lib/financeHelper';
import { loadAndMergeFinanceItems } from '@/lib/cloudSync';
import { useAuth } from '@/components/Auth/AuthProvider';
import type { FinanceItem } from '@/lib/types';

function getDaysUntil(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function FinanceAlertWidget() {
  const { user } = useAuth();
  const [items, setItems] = useState<FinanceItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const readLocal = () => {
      const list = storage.get<FinanceItem[]>(
        STORAGE_KEYS.FINANCE_ITEMS,
        DEFAULT_FINANCE_ITEMS
      );
      setItems(list);
      setLoaded(true);
    };

    readLocal();
    void loadAndMergeFinanceItems(user?.id).then((merged) => {
      setItems(merged);
      setLoaded(true);
    });

    window.addEventListener('dashboard_storage_update', readLocal);
    return () => window.removeEventListener('dashboard_storage_update', readLocal);
  }, [user]);

  const summary = useMemo(() => computeFinanceSummary(items), [items]);

  if (!loaded) return null;
  if (summary.selfFundedDue <= 0 && !summary.upcomingDueItem) return null;

  const upcoming = summary.upcomingDueItem;
  const daysUntil = upcoming?.dueDate ? getDaysUntil(upcoming.dueDate) : null;
  const isOverdue = summary.overdueCount > 0 || (daysUntil !== null && daysUntil < 0);

  const dueBadgeText =
    daysUntil === null
      ? `${summary.unpaidSelfFundedCount} unpaid item${summary.unpaidSelfFundedCount === 1 ? '' : 's'}`
      : daysUntil < 0
        ? `Overdue by ${Math.abs(daysUntil)}d`
        : daysUntil === 0
          ? 'Due today'
          : `Due in ${daysUntil}d`;

  return (
    <section
      className={`rounded-3xl border p-5 shadow-card min-w-0 transition-colors ${
        isOverdue
          ? 'bg-rose-500/10 border-rose-500/35'
          : 'bg-card border-amber-500/35'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`p-2 rounded-xl shrink-0 ${
              isOverdue
                ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
            }`}
          >
            {isOverdue ? <AlertCircle size={17} /> : <Wallet size={17} />}
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-muted">
              Self-Funded Due
            </h3>
            <p className="text-xl font-black text-fg tabular-nums leading-tight mt-0.5">
              {formatMYR(summary.selfFundedDue)}
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0 ${
            isOverdue
              ? 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-500/40'
              : 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-500/40'
          }`}
        >
          <CalendarClock size={12} />
          <span>{dueBadgeText}</span>
        </span>
      </div>

      {upcoming && (
        <p className="text-xs text-muted mt-3 truncate">
          Next: <span className="font-semibold text-fg">{upcoming.title}</span>
          {upcoming.dueDate ? <span className="font-mono"> • {upcoming.dueDate}</span> : null}
        </p>
      )}

      <div className="mt-3.5 pt-3 border-t border-border/70 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-muted">
          {summary.maraCoveredTotal > 0
            ? `MARA covers ${formatMYR(summary.maraCoveredTotal)}`
            : `${summary.unpaidSelfFundedCount} pending fee record${summary.unpaidSelfFundedCount === 1 ? '' : 's'}`}
        </span>
        <Link
          href="/finance"
          className="inline-flex items-center gap-1 text-xs font-bold text-accent hover:underline group shrink-0"
        >
          <span>Open Finance</span>
          <ArrowRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
        </Link>
      </div>
    </section>
  );
}

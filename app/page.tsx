'use client';

import React from 'react';
import { WelcomeCard } from '@/components/DashboardHome/WelcomeCard';
import { QuickLaunchDock } from '@/components/Dashboard/QuickLaunchDock';
import { TodaySchedule } from '@/components/DashboardHome/TodaySchedule';
import { DeadlineTrackerWidget } from '@/components/Dashboard/DeadlineTrackerWidget';
import { ExamCountdownCard } from '@/components/Dashboard/ExamCountdownCard';
import { RecentResultsPreview } from '@/components/DashboardHome/RecentResultsPreview';
import { CgpaCard } from '@/components/DashboardHome/CgpaCard';
import { FinanceAlertWidget } from '@/components/Dashboard/FinanceAlertWidget';

export default function DashboardPage() {
  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* 1. Compact Greeting Banner */}
      <WelcomeCard />

      {/* 2. Two-Column Student Hub: Main Academic Column + Right Status Rail */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-6 min-w-0">
          <section>
            <TodaySchedule />
          </section>
          <section>
            <QuickLaunchDock />
          </section>
          <section>
            <RecentResultsPreview />
          </section>
        </div>

        <aside className="xl:col-span-4 space-y-6 min-w-0">
          <FinanceAlertWidget />
          <section>
            <DeadlineTrackerWidget />
          </section>
          <section>
            <CgpaCard layout="grid" />
          </section>
          <section>
            <ExamCountdownCard />
          </section>
        </aside>
      </div>
    </div>
  );
}

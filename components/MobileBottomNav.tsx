'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  CalendarDays,
  ScanLine,
  CheckSquare,
  LayoutGrid,
  type LucideIcon,
} from 'lucide-react';
import { DEFAULT_TASKS, storage, STORAGE_KEYS } from '@/lib/storage';
import { TaskItem } from '@/lib/types';
import { buildUniKlLinkLaunchPlan } from '@/lib/attendanceHelper';
import { PENDING_OFFICIAL_SCAN_KEY } from '@/lib/portalAttendanceSync';
import { usePwa } from '@/components/PWA/PwaProvider';

interface NavTabLinkProps {
  href: string;
  label: string;
  ariaLabel: string;
  isActive: boolean;
  icon: LucideIcon;
  showBadgeDot?: boolean;
}

function NavTabLink({
  href,
  label,
  ariaLabel,
  isActive,
  icon: Icon,
  showBadgeDot = false,
}: NavTabLinkProps) {
  return (
    <Link
      href={href}
      aria-label={ariaLabel}
      aria-current={isActive ? 'page' : undefined}
      className={`relative flex flex-col items-center justify-center gap-1 h-full min-h-[48px] px-1 transition-colors ${
        isActive ? 'text-accent' : 'text-muted hover:text-fg'
      }`}
    >
      {isActive && (
        <span
          aria-hidden="true"
          className="absolute top-0 left-1/2 -translate-x-1/2 w-10 h-[2px] bg-accent rounded-b-full"
        />
      )}
      <span className="relative inline-flex items-center justify-center">
        <Icon size={20} aria-hidden={true} />
        {showBadgeDot && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-1.5 w-2 h-2 rounded-full bg-accent ring-2 ring-card"
          />
        )}
      </span>
      <span className="text-[11px] font-bold leading-none tracking-tight">
        {label}
      </span>
    </Link>
  );
}

export function MobileBottomNav() {
  const pathname = usePathname() ?? '';
  const router = useRouter();
  const { platform } = usePwa();
  const [pendingTasksCount, setPendingTasksCount] = useState(0);

  const handleSmartScanClick = () => {
    try {
      window.localStorage.setItem(
        PENDING_OFFICIAL_SCAN_KEY,
        JSON.stringify({ launchedAt: Date.now(), platform })
      );
    } catch {
      // Ignore storage quota errors cleanly
    }

    const plan = buildUniKlLinkLaunchPlan(platform);
    if (platform === 'android') {
      router.push('/attendance');
      window.location.href = plan.url;
      return;
    }
    if (platform === 'ios') {
      window.open(plan.url, '_blank', 'noopener,noreferrer');
      router.push('/attendance');
      return;
    }
    router.push('/attendance?official=1');
  };

  useEffect(() => {
    const loadTasks = () => {
      const tasks = storage.get<TaskItem[]>(STORAGE_KEYS.TASKS, DEFAULT_TASKS);
      setPendingTasksCount(tasks.filter((t) => t.status !== 'Submitted').length);
    };
    loadTasks();

    window.addEventListener('dashboard_storage_update', loadTasks);
    return () => window.removeEventListener('dashboard_storage_update', loadTasks);
  }, []);

  const isHomeActive = pathname === '/';
  const isTimetableActive = pathname.startsWith('/timetable');
  const isAttendanceActive = pathname.startsWith('/attendance');
  const isTasksActive = pathname.startsWith('/tasks');

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-[35] bg-card/95 backdrop-blur-md border-t border-border pb-[var(--safe-bottom)] shadow-[0_-4px_20px_rgba(0,0,0,0.12)]"
    >
      <div className="h-16 grid grid-cols-5 items-center max-w-md md:max-w-lg mx-auto px-2">
        <NavTabLink
          href="/"
          label="Home"
          ariaLabel="Home"
          isActive={isHomeActive}
          icon={LayoutDashboard}
        />

        <NavTabLink
          href="/timetable"
          label="Timetable"
          ariaLabel="Timetable"
          isActive={isTimetableActive}
          icon={CalendarDays}
        />

        <div className="flex items-center justify-center h-full min-h-[48px]">
          <button
            type="button"
            onClick={handleSmartScanClick}
            aria-label="Scan attendance QR code"
            aria-current={isAttendanceActive ? 'page' : undefined}
            className={`-mt-3 h-[52px] min-w-[74px] px-4 rounded-full bg-accent text-accent-fg ring-4 ring-card shadow-[0_6px_20px_var(--color-accent-glow)] flex flex-col items-center justify-center gap-0.5 font-extrabold hover:opacity-95 transition-all cursor-pointer ${
              isAttendanceActive
                ? 'brightness-110 outline outline-2 outline-accent/60 outline-offset-2'
                : ''
            }`}
          >
            <ScanLine size={20} strokeWidth={2.4} aria-hidden={true} />
            <span className="text-[10px] font-extrabold uppercase tracking-wider leading-none">
              Scan
            </span>
          </button>
        </div>

        <NavTabLink
          href="/tasks"
          label="Tasks"
          ariaLabel={
            pendingTasksCount > 0
              ? `Tasks (${pendingTasksCount} pending)`
              : 'Tasks'
          }
          isActive={isTasksActive}
          icon={CheckSquare}
          showBadgeDot={pendingTasksCount > 0}
        />

        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event('unikl_open_mobile_drawer'))}
          aria-label="Open full navigation menu"
          className="relative flex flex-col items-center justify-center gap-1 h-full min-h-[48px] px-1 text-muted hover:text-fg transition-colors cursor-pointer"
        >
          <LayoutGrid size={20} aria-hidden={true} />
          <span className="text-[11px] font-bold leading-none tracking-tight">
            More
          </span>
        </button>
      </div>
    </nav>
  );
}

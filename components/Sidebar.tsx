'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  CalendarDays,
  CalendarRange,
  GraduationCap,
  Trophy,
  Timer,
  Palette,
  CheckSquare,
  MessageSquareHeart,
  Menu,
  X,
  LogOut,
  Sun,
  Moon,
  Download,
  QrCode,
  Compass,
  Sparkles,
  Newspaper,
  Wallet,
} from 'lucide-react';
import { useAuth } from './Auth/AuthProvider';
import {
  DEFAULT_FINANCE_ITEMS,
  DEFAULT_PROFILE,
  DEFAULT_TASKS,
  storage,
  STORAGE_KEYS,
} from '@/lib/storage';
import { FinanceItem, Profile, TaskItem, UniKLNewsItem } from '@/lib/types';
import { countUnreadNews } from '@/lib/newsHelper';
import { computeFinanceSummary } from '@/lib/financeHelper';
import { APP_GUIDE_VERSION } from '@/lib/onboardingHelper';
import { useTheme } from './ThemeProvider';
import { usePwa } from './PWA/PwaProvider';
import { NextClassTopBar } from './Dashboard/NextClassTopBar';
import { FeedbackDialog } from './Feedback/FeedbackDialog';

export function Sidebar() {
  const pathname = usePathname();
  const [profile, setProfile] = useState<Profile>(DEFAULT_PROFILE);
  const [pendingTasksCount, setPendingTasksCount] = useState(0);
  const [unreadNewsCount, setUnreadNewsCount] = useState(0);
  const [financeHasDue, setFinanceHasDue] = useState(false);
  const [appGuideHasNew, setAppGuideHasNew] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const { currentTheme, themePreset, setTheme } = useTheme();
  const { user, signOut } = useAuth();
  const { isInstalled, platform, canPromptInstall, triggerInstall } = usePwa();
  const showInstallButton =
    !isInstalled && (canPromptInstall || platform === 'ios' || platform === 'desktop');

  useEffect(() => {
    const loadData = () => {
      const now = new Date();
      const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}`;
      const p = storage.get<Profile>(STORAGE_KEYS.PROFILE, DEFAULT_PROFILE);
      setProfile(p);
      const tasks = storage.get<TaskItem[]>(STORAGE_KEYS.TASKS, DEFAULT_TASKS);
      setPendingTasksCount(tasks.filter((t) => t.status !== 'Submitted').length);
      const news = storage.get<UniKLNewsItem[]>(STORAGE_KEYS.UNIKL_NEWS, []);
      const readIds = storage.get<string[]>(STORAGE_KEYS.NEWS_READ_IDS, []);
      setUnreadNewsCount(countUnreadNews(news, readIds, todayIso));
      const financeItems = storage.get<FinanceItem[]>(
        STORAGE_KEYS.FINANCE_ITEMS,
        DEFAULT_FINANCE_ITEMS
      );
      setFinanceHasDue(computeFinanceSummary(financeItems, todayIso).selfFundedDue > 0);
      const seenGuideVersion = storage.get<number>(STORAGE_KEYS.APP_GUIDE_SEEN_VERSION, 0);
      setAppGuideHasNew(
        typeof seenGuideVersion !== 'number' || seenGuideVersion < APP_GUIDE_VERSION
      );
    };
    loadData();

    const handleStorage = () => {
      loadData();
    };

    window.addEventListener('dashboard_storage_update', handleStorage);
    return () => window.removeEventListener('dashboard_storage_update', handleStorage);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const handleOpenDrawer = () => setMobileOpen(true);
    const handleCloseDrawer = () => setMobileOpen(false);
    window.addEventListener('unikl_open_mobile_drawer', handleOpenDrawer);
    window.addEventListener('unikl_close_mobile_drawer', handleCloseDrawer);
    return () => {
      window.removeEventListener('unikl_open_mobile_drawer', handleOpenDrawer);
      window.removeEventListener('unikl_close_mobile_drawer', handleCloseDrawer);
    };
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [mobileOpen]);

  const navLinks = [
    {
      name: 'Dashboard',
      href: '/',
      icon: LayoutDashboard,
      badge: null,
      tourId: 'sidebar-dashboard',
    },
    {
      name: 'My Timetable',
      href: '/timetable',
      icon: CalendarDays,
      badge: 'Weekly',
      tourId: 'sidebar-timetable',
    },
    {
      name: 'Attendance',
      href: '/attendance',
      icon: QrCode,
      badge: 'QR Scan',
      tourId: 'sidebar-attendance',
    },
    {
      name: 'Tasks & Deadlines',
      href: '/tasks',
      icon: CheckSquare,
      badge: pendingTasksCount > 0 ? `${pendingTasksCount} Due` : null,
      tourId: 'sidebar-tasks',
    },
    {
      name: 'Calendar',
      href: '/calendar',
      icon: CalendarRange,
      badge: null,
      tourId: 'sidebar-calendar',
    },
    {
      name: 'UniKL News',
      href: '/news',
      icon: Newspaper,
      badge: unreadNewsCount > 0 ? `${unreadNewsCount} New` : null,
      tourId: 'sidebar-news',
    },
    {
      name: 'Finance',
      href: '/finance',
      icon: Wallet,
      badge: financeHasDue ? 'Due' : null,
      tourId: 'sidebar-finance',
    },
    {
      name: 'Results & CGPA',
      href: '/results',
      icon: GraduationCap,
      badge: 'Auto Calc',
      tourId: 'sidebar-results',
    },
    {
      name: 'Achievements',
      href: '/achievements',
      icon: Trophy,
      badge: null,
      tourId: 'sidebar-achievements',
    },
    {
      name: 'Pomodoro Time',
      href: '/pomodoro',
      icon: Timer,
      badge: null,
      tourId: 'sidebar-pomodoro',
    },
    {
      name: 'Theme & Settings',
      href: '/settings',
      icon: Palette,
      badge: null,
      tourId: 'sidebar-settings',
    },
  ];

  return (
    <>
      {/* Mobile Top Bar */}
      <header className="lg:hidden fixed top-0 left-0 right-0 bg-card border-b border-border z-40 shadow-xs mobile-safe-header">
        <div className="h-16 w-full flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="p-2 rounded-xl bg-bg text-muted hover:text-fg transition-colors"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X size={24} /> : <Menu size={24} />}
          </button>

          {/* Exact Image 1 Logo on Mobile */}
          <Link href="/" className="flex items-center gap-2">
            <div className="bg-white px-2 py-1 rounded-xl shadow-xs border-2 border-[#F0A71B] shadow-[0_0_10px_rgba(240,167,27,0.25)] flex items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/unikl-logo-clean.png"
                alt="UniKL Logo"
                className="h-7 w-auto object-contain"
              />
            </div>
            <span className="text-xs text-muted font-bold tracking-wider uppercase">Portal</span>
          </Link>
        </div>

          <div className="flex items-center gap-2 min-w-0">
            <NextClassTopBar variant="mobile" fallbackLabel={profile.currentSemester} />
          </div>
        </div>
      </header>

      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="lg:hidden fixed inset-0 bg-black/60 backdrop-blur-xs z-40 transition-opacity"
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed top-0 bottom-0 left-0 w-72 bg-card border-r border-border z-50 flex flex-col transition-transform duration-300 ease-in-out lg:translate-x-0 shadow-lg mobile-safe-drawer lg:pt-0 lg:pb-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header: Exact Image 1 in crisp white container (Zero Overblending) */}
        <div className="p-4 border-b border-border bg-card flex items-center justify-between">
          <Link href="/" className="w-full flex items-center justify-center">
            <div className="w-full bg-white px-3 py-2 rounded-2xl shadow-sm border-2 border-[#F0A71B] shadow-[0_0_14px_rgba(240,167,27,0.25)] flex items-center justify-center hover:scale-[1.02] transition-transform">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/unikl-logo-clean.png"
                alt="Universiti Kuala Lumpur Logo"
                className="h-10 sm:h-11 w-auto max-h-12 object-contain"
              />
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden ml-2 p-1.5 rounded-lg text-muted hover:text-fg hover:bg-card-hover cursor-pointer"
          >
            <X size={22} />
          </button>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 px-4 py-6 space-y-2 overflow-y-auto">
          <div className="px-3 pb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-muted">Main Menu</span>
          </div>

          {navLinks.map((item) => {
            const isActive =
              item.href === '/'
                ? pathname === '/'
                : pathname === item.href || Boolean(pathname?.startsWith(`${item.href}/`));
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                data-tour={item.tourId}
                className={`group flex items-center justify-between gap-2 px-3.5 py-3 rounded-2xl font-bold text-[15px] transition-all duration-200 ${
                  isActive
                    ? 'bg-accent/15 border border-accent/40 text-accent shadow-xs translate-x-1'
                    : 'text-muted hover:text-fg hover:bg-card-hover'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <Icon
                    size={20}
                    className={`shrink-0 transition-colors ${
                      isActive ? 'text-accent' : 'text-muted group-hover:text-fg'
                    }`}
                  />
                  <span className="truncate whitespace-nowrap">{item.name}</span>
                </div>
                {item.badge && (
                  <span
                    className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-accent text-accent-fg'
                        : 'bg-bg border border-border text-muted'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}

          {/* Theme Quick Toggle Section */}
          <div className="pt-6 px-3 pb-2 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-muted">Theme</span>
            <span className="text-[10px] text-accent font-bold">1-Click Switch</span>
          </div>

          <button
            type="button"
            onClick={() => setTheme(currentTheme === 'unikl-navy' ? 'unikl-cream' : 'unikl-navy')}
            className="w-full p-3.5 rounded-2xl bg-bg border border-border hover:border-accent/50 transition-all flex items-center justify-between group cursor-pointer text-left shadow-2xs"
            title="Click to toggle Dark Navy / Warm Campus Cream"
          >
            <div className="flex items-center gap-3">
              <div
                className="w-5 h-5 rounded-full border border-accent/40 shadow-xs shrink-0"
                style={{ backgroundColor: themePreset.accentPreview }}
              />
              <div className="min-w-0">
                <p className="text-sm font-bold text-fg leading-tight truncate">{themePreset.name}</p>
                <p className="text-xs text-muted font-medium truncate">
                  {currentTheme === 'unikl-navy' ? 'Switch to Light Mode' : 'Switch to Dark Navy'}
                </p>
              </div>
            </div>
            <div className="p-1.5 rounded-xl bg-card border border-border group-hover:border-accent/40 text-accent transition-colors">
              {currentTheme === 'unikl-navy' ? (
                <Sun size={16} />
              ) : (
                <Moon size={16} />
              )}
            </div>
          </button>
        </nav>

        {/* Footer Profile Mini Card */}
        <div className="p-4 border-t border-border bg-card space-y-2">
          <button
            type="button"
            data-tour="ai-study-helper"
            onClick={() => {
              setMobileOpen(false);
              window.dispatchEvent(new Event('unikl_open_ai_study_helper'));
            }}
            className="w-full py-2.5 px-3 rounded-2xl bg-accent/15 hover:bg-accent/25 text-accent border border-accent/40 text-xs font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Sparkles size={15} />
            AI Study Helper
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              window.dispatchEvent(new Event('unikl_open_onboarding_tour'));
            }}
            className="w-full py-2.5 px-3 rounded-2xl bg-card hover:bg-card-hover text-muted hover:text-fg border border-border text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Compass size={15} className="text-accent" />
            <span>App Guide</span>
            {appGuideHasNew && (
              <span className="text-[10px] font-black uppercase tracking-wide px-1.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-500 leading-none">
                New
              </span>
            )}
          </button>

          <button
            type="button"
            data-tour="sidebar-feedback"
            onClick={() => {
              setMobileOpen(false);
              setFeedbackOpen(true);
            }}
            className="w-full py-2.5 px-3 rounded-2xl bg-card hover:bg-card-hover text-muted hover:text-fg border border-border text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <MessageSquareHeart size={15} />
            Send Feedback
          </button>

          {showInstallButton && (
            <button
              type="button"
              onClick={() => triggerInstall()}
              className="w-full py-2.5 px-3 rounded-2xl bg-accent/15 hover:bg-accent/25 text-accent border border-accent/35 text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Download size={15} />
              Install App
            </button>
          )}

          <Link
            href="/settings"
            className="flex items-center gap-3.5 p-3 rounded-2xl hover:bg-card-hover transition-colors group"
          >
            <div className="w-11 h-11 rounded-full bg-accent/20 border border-accent/40 text-accent font-black flex items-center justify-center text-base shadow-xs">
              {profile.name.charAt(0)}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-fg truncate group-hover:text-accent transition-colors">
                {profile.name}
              </p>
              <p className="text-xs text-muted truncate font-medium">{user?.email || profile.currentSemester}</p>
            </div>
          </Link>

          {user && (
            <button
              onClick={() => signOut()}
              className="w-full py-2 px-3 rounded-xl bg-bg hover:bg-rose-500/15 text-muted hover:text-rose-400 border border-border hover:border-rose-400/30 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LogOut size={14} />
              Sign Out
            </button>
          )}
        </div>
      </aside>

      <FeedbackDialog open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </>
  );
}

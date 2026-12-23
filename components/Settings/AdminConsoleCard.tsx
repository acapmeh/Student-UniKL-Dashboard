'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  CalendarRange,
  Check,
  ImagePlus,
  KeyRound,
  Lock,
  MessageSquareHeart,
  Newspaper,
  Pin,
  Plus,
  RefreshCw,
  ShieldCheck,
  Star,
  Trash2,
  Unlock,
  Pencil,
  X,
} from 'lucide-react';
import { useAuth } from '@/components/Auth/AuthProvider';
import { supabase } from '@/lib/supabaseClient';
import {
  ACADEMIC_PHASE_COLORS,
  ACADEMIC_PHASE_KINDS,
  AcademicCalendarPhase,
  AcademicPhaseKind,
  formatAcademicDateRange,
  validateAcademicPhaseDraft,
} from '@/lib/academicCalendar';
import {
  FeedbackFilter,
  MIN_ADMIN_PASSCODE_LENGTH,
  computeFeedbackStats,
  filterFeedbackItems,
  validateAdminPasscodePair,
} from '@/lib/adminHelper';
import {
  MAX_NEWS_PHOTOS,
  NEWS_CATEGORIES,
  validateNewsDraft,
} from '@/lib/newsHelper';
import {
  deleteGlobalAcademicPhase,
  deleteGlobalUniKLNews,
  loadGlobalAcademicCalendarPhases,
  loadGlobalUniKLNews,
  uploadNewsPhoto,
  upsertGlobalAcademicPhase,
  upsertGlobalUniKLNews,
} from '@/lib/cloudSync';
import type {
  AdminFeedbackItem,
  FeedbackCategory,
  NewsCategory,
  UniKLNewsItem,
} from '@/lib/types';

type AdminTab = 'feedback' | 'calendar' | 'news' | 'password';

function createDraftNewsId(): string {
  return `news-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

const EMPTY_NEWS_DRAFT: Partial<UniKLNewsItem> = {
  title: '',
  summary: '',
  content: '',
  category: 'Campus Update',
  imageUrls: [],
  eventDate: '',
  actionLabel: '',
  actionUrl: '',
  showInPopup: true,
  isPublished: true,
  isPinned: false,
  expiresAt: '',
};

const FILTER_OPTIONS: { id: FeedbackFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'unreviewed', label: 'Unreviewed' },
  { id: 'reviewed', label: 'Reviewed' },
  { id: 'Suggestion', label: 'Suggestions' },
  { id: 'Compliment', label: 'Compliments' },
];

const EMPTY_PHASE_DRAFT: Partial<AcademicCalendarPhase> = {
  id: '',
  sessionId: '2028-2029-1',
  sessionLabel: 'MARCH 2028',
  sessionCode: '2028/2029-1',
  sessionShortLabel: 'Mar 2028',
  isShortSem: false,
  activity: '',
  kind: 'lectures',
  startDate: '2028-03-01',
  endDate: '2028-04-15',
  durationLabel: '7 weeks',
  sortOrder: 30,
};

export function AdminConsoleCard() {
  const { user, profile } = useAuth();

  const [checkingSetup, setCheckingSetup] = useState(true);
  const [hasPasscode, setHasPasscode] = useState<boolean>(false);
  const [unlocked, setUnlocked] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>('feedback');

  // Auth/lock form states
  const [setupPass, setSetupPass] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');
  const [unlockPass, setUnlockPass] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Change password states
  const [currPass, setCurrPass] = useState('');
  const [nextPass, setNextPass] = useState('');
  const [nextConfirm, setNextConfirm] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwStatus, setPwStatus] = useState<{ ok: boolean; text: string } | null>(null);

  // Feedback Inbox states
  const [feedbackItems, setFeedbackItems] = useState<AdminFeedbackItem[]>([]);
  const [feedbackFilter, setFeedbackFilter] = useState<FeedbackFilter>('all');
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  // Global Academic Calendar states
  const [phases, setPhases] = useState<AcademicCalendarPhase[]>([]);
  const [phasesLoading, setPhasesLoading] = useState(false);
  const [editingPhaseId, setEditingPhaseId] = useState<string | null>(null);
  const [phaseDraft, setPhaseDraft] = useState<Partial<AcademicCalendarPhase>>(EMPTY_PHASE_DRAFT);
  const [phaseErrors, setPhaseErrors] = useState<string[]>([]);
  const [phaseNotice, setPhaseNotice] = useState<string | null>(null);
  const [phaseBusy, setPhaseBusy] = useState(false);

  // Global UniKL News states
  const [newsItems, setNewsItems] = useState<UniKLNewsItem[]>([]);
  const [newsLoading, setNewsLoading] = useState(false);
  const [editingNewsId, setEditingNewsId] = useState<string | null>(null);
  const [newsDraftId, setNewsDraftId] = useState<string>(() => createDraftNewsId());
  const [newsDraft, setNewsDraft] = useState<Partial<UniKLNewsItem>>(EMPTY_NEWS_DRAFT);
  const [newsErrors, setNewsErrors] = useState<string[]>([]);
  const [newsNotice, setNewsNotice] = useState<string | null>(null);
  const [newsBusy, setNewsBusy] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  const newsFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('adminTab');
    if (
      tabParam === 'news' ||
      tabParam === 'calendar' ||
      tabParam === 'feedback' ||
      tabParam === 'password'
    ) {
      setActiveTab(tabParam);
    }
  }, []);

  const checkPasscodeStatus = useCallback(async () => {
    if (!user || !profile.isAdmin) return;
    setCheckingSetup(true);
    try {
      const { data, error } = await supabase.rpc('admin_has_passcode');
      if (!error) {
        setHasPasscode(Boolean(data));
      }
    } finally {
      setCheckingSetup(false);
    }
  }, [user, profile.isAdmin]);

  useEffect(() => {
    void checkPasscodeStatus();
  }, [checkPasscodeStatus]);

  const loadFeedback = useCallback(async () => {
    setFeedbackLoading(true);
    setFeedbackError(null);
    try {
      const { data, error } = await supabase
        .from('feedback')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        setFeedbackError(error.message);
        return;
      }

      const mapped: AdminFeedbackItem[] = (data || []).map((row) => ({
        id: row.id as string,
        userId: row.user_id as string,
        studentName: (row.student_name as string) || null,
        studentId: (row.student_id as string) || null,
        rating: Number(row.rating || 0),
        category: ((row.category as FeedbackCategory) || 'Suggestion') as FeedbackCategory,
        message: (row.message as string) || '',
        page: (row.page as string) || null,
        appBuild: (row.app_build as string) || null,
        reviewed: Boolean(row.reviewed),
        reviewedAt: (row.reviewed_at as string) || null,
        createdAt: (row.created_at as string) || '',
      }));
      setFeedbackItems(mapped);
    } finally {
      setFeedbackLoading(false);
    }
  }, []);

  const loadPhases = useCallback(async () => {
    setPhasesLoading(true);
    try {
      const data = await loadGlobalAcademicCalendarPhases();
      setPhases(data);
    } finally {
      setPhasesLoading(false);
    }
  }, []);

  const loadNews = useCallback(async () => {
    setNewsLoading(true);
    try {
      const data = await loadGlobalUniKLNews(true);
      setNewsItems(data);
    } finally {
      setNewsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!unlocked) return;
    void loadFeedback();
    void loadPhases();
    void loadNews();
  }, [unlocked, loadFeedback, loadPhases, loadNews]);

  const filteredFeedback = useMemo(
    () => filterFeedbackItems(feedbackItems, feedbackFilter),
    [feedbackItems, feedbackFilter]
  );

  const feedbackStats = useMemo(
    () => computeFeedbackStats(feedbackItems),
    [feedbackItems]
  );

  if (!user || !profile.isAdmin) {
    return null;
  }

  const handleSetupPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const err = validateAdminPasscodePair(setupPass, setupConfirm);
    if (err) {
      setAuthError(err);
      return;
    }

    setAuthBusy(true);
    try {
      const { data, error } = await supabase.rpc('admin_setup_passcode', {
        new_passcode: setupPass,
      });
      if (error) {
        setAuthError(error.message);
        return;
      }
      const res = (data || {}) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setAuthError(res.error || 'Could not set admin password.');
        return;
      }
      setSetupPass('');
      setSetupConfirm('');
      setHasPasscode(true);
      setUnlocked(true);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!unlockPass) {
      setAuthError('Please enter your admin password.');
      return;
    }

    setAuthBusy(true);
    try {
      const { data, error } = await supabase.rpc('admin_verify_passcode', {
        passcode: unlockPass,
      });
      if (error) {
        setAuthError(error.message);
        return;
      }
      const res = (data || {}) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setAuthError(res.error || 'Incorrect admin password.');
        return;
      }
      setUnlockPass('');
      setUnlocked(true);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleChangePasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwStatus(null);
    const pairErr = validateAdminPasscodePair(nextPass, nextConfirm);
    if (pairErr) {
      setPwStatus({ ok: false, text: pairErr });
      return;
    }

    setPwBusy(true);
    try {
      const { data, error } = await supabase.rpc('admin_change_passcode', {
        current_passcode: currPass,
        new_passcode: nextPass,
      });
      if (error) {
        setPwStatus({ ok: false, text: error.message });
        return;
      }
      const res = (data || {}) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setPwStatus({ ok: false, text: res.error || 'Failed to update admin password.' });
        return;
      }
      setCurrPass('');
      setNextPass('');
      setNextConfirm('');
      setPwStatus({ ok: true, text: 'Admin password updated successfully.' });
    } finally {
      setPwBusy(false);
    }
  };

  const handleToggleReviewed = async (item: AdminFeedbackItem) => {
    const nextReviewed = !item.reviewed;
    const nextReviewedAt = nextReviewed ? new Date().toISOString() : null;
    const { error } = await supabase
      .from('feedback')
      .update({ reviewed: nextReviewed, reviewed_at: nextReviewedAt })
      .eq('id', item.id);

    if (error) {
      setFeedbackError(error.message);
      return;
    }

    setFeedbackItems((prev) =>
      prev.map((row) =>
        row.id === item.id
          ? { ...row, reviewed: nextReviewed, reviewedAt: nextReviewedAt }
          : row
      )
    );
  };

  const handleStartEditPhase = (phase: AcademicCalendarPhase) => {
    setEditingPhaseId(phase.id);
    setPhaseDraft({ ...phase });
    setPhaseErrors([]);
    setPhaseNotice(null);
  };

  const handleResetPhaseDraft = () => {
    setEditingPhaseId(null);
    setPhaseDraft({
      ...EMPTY_PHASE_DRAFT,
      sortOrder: phases.length > 0 ? Math.max(...phases.map((p) => p.sortOrder ?? 0)) + 1 : 1,
    });
    setPhaseErrors([]);
  };

  const handleSavePhase = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhaseErrors([]);
    setPhaseNotice(null);

    const validation = validateAcademicPhaseDraft(phaseDraft);
    if (validation.length > 0) {
      setPhaseErrors(validation);
      return;
    }

    const kind = (phaseDraft.kind || 'lectures') as AcademicPhaseKind;
    const cleanId =
      editingPhaseId ||
      `${(phaseDraft.sessionId || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-')}-${(
        phaseDraft.activity || ''
      )
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36).slice(-4)}`;

    const payload: AcademicCalendarPhase = {
      id: cleanId,
      sessionId: (phaseDraft.sessionId || '').trim(),
      sessionLabel: (phaseDraft.sessionLabel || '').trim(),
      sessionCode: (phaseDraft.sessionCode || phaseDraft.sessionId || '').trim(),
      sessionShortLabel: (phaseDraft.sessionShortLabel || '').trim(),
      isShortSem: Boolean(phaseDraft.isShortSem),
      activity: (phaseDraft.activity || '').trim(),
      kind,
      startDate: (phaseDraft.startDate || '').trim(),
      endDate: (phaseDraft.endDate || '').trim(),
      durationLabel: (phaseDraft.durationLabel || '').trim(),
      color: ACADEMIC_PHASE_COLORS[kind],
      sortOrder: Number(phaseDraft.sortOrder ?? phases.length + 1),
    };

    setPhaseBusy(true);
    try {
      const res = await upsertGlobalAcademicPhase(payload);
      if (!res.ok) {
        setPhaseErrors([res.error || 'Could not save academic calendar phase.']);
        return;
      }
      await loadPhases();
      handleResetPhaseDraft();
      setPhaseNotice(
        `Saved "${payload.activity}" — live across all student accounts & Phone Calendar (.ics) feeds.`
      );
    } finally {
      setPhaseBusy(false);
    }
  };

  const handleDeletePhase = async (phase: AcademicCalendarPhase) => {
    if (!window.confirm(`Delete "${phase.sessionShortLabel}: ${phase.activity}" for ALL students?`)) {
      return;
    }
    setPhaseBusy(true);
    try {
      const res = await deleteGlobalAcademicPhase(phase.id);
      if (!res.ok) {
        setPhaseErrors([res.error || 'Failed to delete phase.']);
        return;
      }
      await loadPhases();
      if (editingPhaseId === phase.id) handleResetPhaseDraft();
      setPhaseNotice(`Deleted "${phase.activity}".`);
    } finally {
      setPhaseBusy(false);
    }
  };

  const handleResetNewsDraft = () => {
    setEditingNewsId(null);
    setNewsDraftId(createDraftNewsId());
    setNewsDraft({ ...EMPTY_NEWS_DRAFT, imageUrls: [] });
    setNewsErrors([]);
  };

  const handleStartEditNews = (item: UniKLNewsItem) => {
    setEditingNewsId(item.id);
    setNewsDraftId(item.id);
    setNewsDraft({
      ...item,
      imageUrls: [...(item.imageUrls || [])],
      eventDate: item.eventDate || '',
      expiresAt: item.expiresAt || '',
      actionLabel: item.actionLabel || '',
      actionUrl: item.actionUrl || '',
    });
    setNewsErrors([]);
    setNewsNotice(null);
  };

  const handleNewsPhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const currentUrls = [...(newsDraft.imageUrls || [])];
    const remainingSlots = MAX_NEWS_PHOTOS - currentUrls.length;
    if (remainingSlots <= 0) {
      setNewsErrors([`Maximum ${MAX_NEWS_PHOTOS} photos allowed per news post.`]);
      return;
    }

    const toUpload = files.slice(0, remainingSlots);
    setNewsErrors([]);
    setPhotoUploading(true);
    try {
      const uploadedUrls: string[] = [];
      const uploadErrors: string[] = [];
      for (let i = 0; i < toUpload.length; i++) {
        const res = await uploadNewsPhoto(toUpload[i], newsDraftId, currentUrls.length + i);
        if (res.url) {
          uploadedUrls.push(res.url);
        } else {
          uploadErrors.push(res.error || `Failed to upload ${toUpload[i].name}.`);
        }
      }
      if (uploadedUrls.length > 0) {
        setNewsDraft((prev) => ({
          ...prev,
          imageUrls: [...(prev.imageUrls || []), ...uploadedUrls].slice(0, MAX_NEWS_PHOTOS),
        }));
      }
      if (uploadErrors.length > 0) {
        setNewsErrors(uploadErrors);
      }
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleRemoveNewsPhoto = (removeIdx: number) => {
    setNewsDraft((prev) => ({
      ...prev,
      imageUrls: (prev.imageUrls || []).filter((_, idx) => idx !== removeIdx),
    }));
  };

  const handleMakeCoverPhoto = (targetIdx: number) => {
    setNewsDraft((prev) => {
      const urls = [...(prev.imageUrls || [])];
      if (targetIdx <= 0 || targetIdx >= urls.length) return prev;
      const [selected] = urls.splice(targetIdx, 1);
      urls.unshift(selected);
      return { ...prev, imageUrls: urls };
    });
  };

  const handleSaveNews = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewsErrors([]);
    setNewsNotice(null);

    const validation = validateNewsDraft(newsDraft);
    if (validation.length > 0) {
      setNewsErrors(validation);
      return;
    }

    const existingItem = editingNewsId
      ? newsItems.find((n) => n.id === editingNewsId)
      : undefined;
    const payload: UniKLNewsItem = {
      id: editingNewsId || newsDraftId,
      title: (newsDraft.title || '').trim(),
      summary: (newsDraft.summary || '').trim(),
      content: (newsDraft.content || '').trim(),
      category: (newsDraft.category || 'Campus Update') as NewsCategory,
      imageUrls: (newsDraft.imageUrls || []).slice(0, MAX_NEWS_PHOTOS),
      eventDate: newsDraft.eventDate?.trim() || undefined,
      actionLabel: newsDraft.actionLabel?.trim() || undefined,
      actionUrl: newsDraft.actionUrl?.trim() || undefined,
      showInPopup: Boolean(newsDraft.showInPopup),
      isPublished: Boolean(newsDraft.isPublished),
      isPinned: Boolean(newsDraft.isPinned),
      expiresAt: newsDraft.expiresAt?.trim() || undefined,
      publishedAt: existingItem?.publishedAt || new Date().toISOString(),
    };

    setNewsBusy(true);
    try {
      const res = await upsertGlobalUniKLNews(payload);
      if (!res.ok) {
        setNewsErrors([res.error || 'Could not save news post.']);
        return;
      }
      await loadNews();
      handleResetNewsDraft();
      setNewsNotice(
        payload.isPublished
          ? `Published "${payload.title}" to all students${payload.showInPopup ? ' (active in pop-up)' : ''}.`
          : `Saved draft "${payload.title}".`
      );
    } finally {
      setNewsBusy(false);
    }
  };

  const handleToggleNewsPopup = async (item: UniKLNewsItem) => {
    setNewsBusy(true);
    setNewsErrors([]);
    setNewsNotice(null);
    try {
      const nextPopup = !item.showInPopup;
      const res = await upsertGlobalUniKLNews({ ...item, showInPopup: nextPopup });
      if (!res.ok) {
        setNewsErrors([res.error || 'Failed to update pop-up status.']);
        return;
      }
      await loadNews();
      setNewsNotice(
        nextPopup
          ? `"${item.title}" will now appear in the student welcome pop-up.`
          : `"${item.title}" removed from welcome pop-up.`
      );
    } finally {
      setNewsBusy(false);
    }
  };

  const handleDeleteNews = async (item: UniKLNewsItem) => {
    if (!window.confirm(`Delete "${item.title}" for ALL students?`)) {
      return;
    }
    setNewsBusy(true);
    setNewsErrors([]);
    setNewsNotice(null);
    try {
      const res = await deleteGlobalUniKLNews(item.id);
      if (!res.ok) {
        setNewsErrors([res.error || 'Failed to delete news post.']);
        return;
      }
      await loadNews();
      if (editingNewsId === item.id) handleResetNewsDraft();
      setNewsNotice(`Deleted "${item.title}".`);
    } finally {
      setNewsBusy(false);
    }
  };

  return (
    <section
      id="admin-console"
      className="p-6 sm:p-8 rounded-3xl bg-card border border-accent/40 shadow-card space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-accent/15 border border-accent/35 text-accent flex items-center justify-center shrink-0">
            <ShieldCheck size={20} />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-black text-fg truncate">
              Admin Console
            </h2>
            <p className="text-xs text-muted truncate">
              Private owner workspace • Feedback, Calendar & UniKL News
            </p>
          </div>
        </div>

        {unlocked && (
          <button
            type="button"
            onClick={() => {
              setUnlocked(false);
              setAuthError(null);
              setPwStatus(null);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-bg hover:bg-card-hover border border-border text-xs font-bold text-fg transition-colors cursor-pointer"
          >
            <Lock size={14} className="text-accent" />
            <span>Lock Console</span>
          </button>
        )}
      </div>

      {checkingSetup ? (
        <p className="text-xs text-muted py-4">Checking admin security status...</p>
      ) : !unlocked ? (
        hasPasscode ? (
          <form onSubmit={handleUnlock} className="max-w-sm space-y-3.5">
            <p className="text-xs text-muted leading-relaxed">
              Enter your dedicated Admin Console password to view student feedback submissions or update the global Academic Calendar.
            </p>

            {authError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-400 text-xs font-semibold"
              >
                {authError}
              </div>
            )}

            <div>
              <label
                htmlFor="admin-unlock-passcode"
                className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5"
              >
                Admin Password
              </label>
              <input
                id="admin-unlock-passcode"
                type="password"
                autoComplete="current-password"
                required
                value={unlockPass}
                onChange={(e) => setUnlockPass(e.target.value)}
                placeholder="Enter admin password"
                className="w-full px-3.5 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={authBusy}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-accent text-accent-fg text-xs font-black hover:opacity-90 disabled:opacity-60 cursor-pointer"
            >
              <Unlock size={14} />
              <span>{authBusy ? 'Verifying...' : 'Unlock Admin Console'}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleSetupPasscode} className="max-w-sm space-y-3.5">
            <p className="text-xs text-muted leading-relaxed">
              First-time setup: create a dedicated Admin Console password (minimum {MIN_ADMIN_PASSCODE_LENGTH} characters). It is bcrypt-hashed securely in Supabase and can be changed anytime.
            </p>

            {authError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-400 text-xs font-semibold"
              >
                {authError}
              </div>
            )}

            <div>
              <label
                htmlFor="admin-setup-passcode"
                className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5"
              >
                New Admin Password
              </label>
              <input
                id="admin-setup-passcode"
                type="password"
                autoComplete="new-password"
                required
                minLength={MIN_ADMIN_PASSCODE_LENGTH}
                value={setupPass}
                onChange={(e) => setSetupPass(e.target.value)}
                placeholder={`Minimum ${MIN_ADMIN_PASSCODE_LENGTH} characters`}
                className="w-full px-3.5 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="admin-setup-confirm"
                className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5"
              >
                Confirm Admin Password
              </label>
              <input
                id="admin-setup-confirm"
                type="password"
                autoComplete="new-password"
                required
                minLength={MIN_ADMIN_PASSCODE_LENGTH}
                value={setupConfirm}
                onChange={(e) => setSetupConfirm(e.target.value)}
                placeholder="Re-enter admin password"
                className="w-full px-3.5 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={authBusy}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-accent text-accent-fg text-xs font-black hover:opacity-90 disabled:opacity-60 cursor-pointer"
            >
              <KeyRound size={14} />
              <span>{authBusy ? 'Saving...' : 'Set Password & Unlock'}</span>
            </button>
          </form>
        )
      ) : (
        <div className="space-y-5">
          {/* Tabs */}
          <div className="flex flex-wrap sm:inline-flex items-center gap-1.5 bg-bg p-1.5 rounded-2xl border border-border w-full sm:w-auto max-w-full">
            <button
              type="button"
              onClick={() => setActiveTab('feedback')}
              className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'feedback'
                  ? 'bg-accent text-accent-fg'
                  : 'text-muted hover:text-fg'
              }`}
            >
              <MessageSquareHeart size={14} className="shrink-0" />
              <span>Feedback ({feedbackStats.unreviewed})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('calendar')}
              className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'calendar'
                  ? 'bg-accent text-accent-fg'
                  : 'text-muted hover:text-fg'
              }`}
            >
              <CalendarRange size={14} className="shrink-0" />
              <span>Calendar ({phases.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('news')}
              className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'news'
                  ? 'bg-accent text-accent-fg'
                  : 'text-muted hover:text-fg'
              }`}
            >
              <Newspaper size={14} className="shrink-0" />
              <span>UniKL News ({newsItems.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('password')}
              className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'password'
                  ? 'bg-accent text-accent-fg'
                  : 'text-muted hover:text-fg'
              }`}
            >
              <KeyRound size={14} className="shrink-0" />
              <span>Password</span>
            </button>
          </div>

          {/* Tab 1: Feedback Inbox */}
          {activeTab === 'feedback' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
                <div className="p-3.5 rounded-2xl bg-bg border border-border">
                  <p className="text-[11px] font-bold text-muted uppercase">Total</p>
                  <p className="text-xl font-black text-fg tabular-nums mt-0.5">
                    {feedbackStats.total}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-bg border border-border">
                  <p className="text-[11px] font-bold text-muted uppercase">Unreviewed</p>
                  <p className="text-xl font-black text-accent tabular-nums mt-0.5">
                    {feedbackStats.unreviewed}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-bg border border-border">
                  <p className="text-[11px] font-bold text-muted uppercase">Avg Rating</p>
                  <p className="text-xl font-black text-fg tabular-nums mt-0.5 flex items-center gap-1">
                    {feedbackStats.avgRating || '—'}
                    <Star size={14} className="text-accent fill-accent" />
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {FILTER_OPTIONS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFeedbackFilter(f.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                        feedbackFilter === f.id
                          ? 'bg-accent/15 border-accent text-accent'
                          : 'bg-bg border-border text-muted hover:text-fg'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => void loadFeedback()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-bg border border-border text-xs font-bold text-fg hover:bg-card-hover cursor-pointer"
                >
                  <RefreshCw size={13} className={feedbackLoading ? 'animate-spin' : ''} />
                  <span>Refresh</span>
                </button>
              </div>

              {feedbackError && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-400 text-xs">
                  {feedbackError}
                </div>
              )}

              {filteredFeedback.length === 0 ? (
                <p className="text-xs text-muted py-6 text-center rounded-2xl bg-bg border border-dashed border-border">
                  {feedbackLoading ? 'Loading feedback...' : 'No feedback entries match this filter.'}
                </p>
              ) : (
                <div className="space-y-3">
                  {filteredFeedback.map((item) => (
                    <div
                      key={item.id}
                      className={`p-4 rounded-2xl border space-y-2.5 ${
                        item.reviewed
                          ? 'bg-bg/60 border-border opacity-85'
                          : 'bg-bg border-accent/35'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-0.5 text-accent">
                              {[1, 2, 3, 4, 5].map((n) => (
                                <Star
                                  key={n}
                                  size={13}
                                  className={n <= item.rating ? 'fill-accent text-accent' : 'text-muted/35'}
                                />
                              ))}
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-card border border-border text-fg">
                              {item.category}
                            </span>
                            {item.reviewed && (
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                                Reviewed
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-muted">
                            <span className="font-bold text-fg">
                              {item.studentName || 'Student'}
                            </span>
                            {item.studentId ? ` • ${item.studentId}` : ''}
                            {item.page ? ` • ${item.page}` : ''}
                            {item.createdAt
                              ? ` • ${new Date(item.createdAt).toLocaleString()}`
                              : ''}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleToggleReviewed(item)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-card border border-border hover:border-accent/40 text-xs font-bold text-fg cursor-pointer shrink-0"
                        >
                          <Check size={13} className={item.reviewed ? 'text-emerald-500' : 'text-muted'} />
                          <span>{item.reviewed ? 'Reopen' : 'Mark Reviewed'}</span>
                        </button>
                      </div>

                      <p className="text-sm text-fg leading-relaxed whitespace-pre-wrap">
                        {item.message}
                      </p>
                      {item.appBuild && (
                        <p className="text-[11px] font-mono text-muted">Build: {item.appBuild}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Global Academic Calendar Manager */}
          {activeTab === 'calendar' && (
            <div className="space-y-5">
              {phaseNotice && (
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-600 dark:text-emerald-300 text-xs font-semibold">
                  {phaseNotice}
                </div>
              )}

              <form
                onSubmit={handleSavePhase}
                className="p-4 sm:p-5 rounded-2xl bg-bg border border-border space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-black text-fg">
                    {editingPhaseId ? 'Edit Academic Calendar Phase' : 'Add Global Academic Calendar Phase'}
                  </h3>
                  {editingPhaseId && (
                    <button
                      type="button"
                      onClick={handleResetPhaseDraft}
                      className="text-xs font-bold text-muted hover:text-fg cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                {phaseErrors.length > 0 && (
                  <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-400 text-xs space-y-1">
                    {phaseErrors.map((err) => (
                      <p key={err}>{err}</p>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <input
                    type="text"
                    placeholder="Session ID (e.g. 2028-2029-1)"
                    value={phaseDraft.sessionId || ''}
                    onChange={(e) => setPhaseDraft({ ...phaseDraft, sessionId: e.target.value })}
                    className="px-3 py-2 rounded-xl bg-card border border-border focus:border-accent text-fg outline-none"
                    required
                  />
                  <input
                    type="text"
                    placeholder="Session Title (e.g. MARCH 2028)"
                    value={phaseDraft.sessionLabel || ''}
                    onChange={(e) => setPhaseDraft({ ...phaseDraft, sessionLabel: e.target.value })}
                    className="px-3 py-2 rounded-xl bg-card border border-border focus:border-accent text-fg outline-none"
                    required
                  />
                  <input
                    type="text"
                    placeholder="Code (e.g. 2028/2029-1)"
                    value={phaseDraft.sessionCode || ''}
                    onChange={(e) => setPhaseDraft({ ...phaseDraft, sessionCode: e.target.value })}
                    className="px-3 py-2 rounded-xl bg-card border border-border focus:border-accent text-fg outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Short Label (e.g. Mar 2028)"
                    value={phaseDraft.sessionShortLabel || ''}
                    onChange={(e) =>
                      setPhaseDraft({ ...phaseDraft, sessionShortLabel: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl bg-card border border-border focus:border-accent text-fg outline-none"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                  <input
                    type="text"
                    placeholder="Activity (e.g. Final Examination)"
                    value={phaseDraft.activity || ''}
                    onChange={(e) => setPhaseDraft({ ...phaseDraft, activity: e.target.value })}
                    className="px-3 py-2 rounded-xl bg-card border border-border focus:border-accent text-fg outline-none"
                    required
                  />
                  <select
                    value={phaseDraft.kind || 'lectures'}
                    onChange={(e) =>
                      setPhaseDraft({
                        ...phaseDraft,
                        kind: e.target.value as AcademicPhaseKind,
                      })
                    }
                    className="px-3 py-2 rounded-xl bg-card border border-border focus:border-accent text-fg outline-none cursor-pointer"
                  >
                    {ACADEMIC_PHASE_KINDS.map((k) => (
                      <option key={k.value} value={k.value}>
                        {k.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={phaseDraft.startDate || ''}
                    onChange={(e) => setPhaseDraft({ ...phaseDraft, startDate: e.target.value })}
                    className="px-3 py-2 rounded-xl bg-card border border-border focus:border-accent text-fg outline-none"
                    required
                  />
                  <input
                    type="date"
                    value={phaseDraft.endDate || ''}
                    onChange={(e) => setPhaseDraft({ ...phaseDraft, endDate: e.target.value })}
                    className="px-3 py-2 rounded-xl bg-card border border-border focus:border-accent text-fg outline-none"
                    required
                  />
                  <input
                    type="text"
                    placeholder="Duration (e.g. 2 weeks)"
                    value={phaseDraft.durationLabel || ''}
                    onChange={(e) =>
                      setPhaseDraft({ ...phaseDraft, durationLabel: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl bg-card border border-border focus:border-accent text-fg outline-none"
                    required
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-muted cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(phaseDraft.isShortSem)}
                      onChange={(e) =>
                        setPhaseDraft({ ...phaseDraft, isShortSem: e.target.checked })
                      }
                      className="accent-[var(--color-accent)]"
                    />
                    Short semester
                  </label>

                  <button
                    type="submit"
                    disabled={phaseBusy}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-accent-fg text-xs font-black hover:opacity-90 disabled:opacity-60 cursor-pointer"
                  >
                    <Plus size={14} />
                    <span>{editingPhaseId ? 'Update Phase for All Students' : 'Add Phase for All Students'}</span>
                  </button>
                </div>
              </form>

              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {phasesLoading ? (
                  <p className="text-xs text-muted py-4">Loading shared academic calendar...</p>
                ) : (
                  phases.map((p) => (
                    <div
                      key={p.id}
                      className="p-3 rounded-2xl bg-bg border border-border flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: p.color }}
                        />
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-bold text-fg truncate">
                            {p.sessionShortLabel} · {p.activity}
                          </p>
                          <p className="text-[11px] text-muted tabular-nums truncate">
                            {formatAcademicDateRange(p.startDate, p.endDate)} ({p.durationLabel})
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEditPhase(p)}
                          aria-label={`Edit ${p.activity}`}
                          className="p-2 rounded-xl bg-card border border-border hover:border-accent/40 text-muted hover:text-fg cursor-pointer"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeletePhase(p)}
                          aria-label={`Delete ${p.activity}`}
                          className="p-2 rounded-xl bg-card border border-border hover:border-rose-500/40 text-muted hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Tab 3: UniKL News Manager */}
          {activeTab === 'news' && (
            <div className="space-y-5">
              {newsNotice && (
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-600 dark:text-emerald-300 text-xs font-semibold">
                  {newsNotice}
                </div>
              )}

              <form
                onSubmit={handleSaveNews}
                className="p-4 sm:p-5 rounded-2xl bg-bg border border-border space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-black text-fg">
                    {editingNewsId ? 'Edit UniKL News Post' : 'Create UniKL News Post'}
                  </h3>
                  {editingNewsId && (
                    <button
                      type="button"
                      onClick={handleResetNewsDraft}
                      className="min-h-[36px] px-2.5 text-xs font-bold text-muted hover:text-fg cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                {newsErrors.length > 0 && (
                  <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-400 text-xs space-y-1">
                    {newsErrors.map((err) => (
                      <p key={err}>{err}</p>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="md:col-span-2 space-y-1">
                    <label className="block font-bold uppercase tracking-wider text-muted text-[11px]">
                      Headline Title *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. UniKL Campus Innovation Week 2027"
                      value={newsDraft.title || ''}
                      onChange={(e) => setNewsDraft({ ...newsDraft, title: e.target.value })}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-card border border-border focus:border-accent text-fg outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-bold uppercase tracking-wider text-muted text-[11px]">
                      Category *
                    </label>
                    <select
                      value={newsDraft.category || 'Campus Update'}
                      onChange={(e) =>
                        setNewsDraft({
                          ...newsDraft,
                          category: e.target.value as NewsCategory,
                        })
                      }
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-card border border-border focus:border-accent text-fg outline-none cursor-pointer"
                    >
                      {NEWS_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1 text-xs">
                  <label className="block font-bold uppercase tracking-wider text-muted text-[11px]">
                    Short Summary (shown on pop-up & cards) *
                  </label>
                  <textarea
                    required
                    rows={2}
                    placeholder="Concise 1–2 sentence preview..."
                    value={newsDraft.summary || ''}
                    onChange={(e) => setNewsDraft({ ...newsDraft, summary: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-card border border-border focus:border-accent text-fg outline-none resize-y"
                  />
                </div>

                <div className="space-y-1 text-xs">
                  <label className="block font-bold uppercase tracking-wider text-muted text-[11px]">
                    Full Content *
                  </label>
                  <textarea
                    required
                    rows={5}
                    placeholder="Write full announcement details, schedule, venue, registration info..."
                    value={newsDraft.content || ''}
                    onChange={(e) => setNewsDraft({ ...newsDraft, content: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-card border border-border focus:border-accent text-fg outline-none resize-y"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="space-y-1">
                    <label className="block font-bold uppercase tracking-wider text-muted text-[11px]">
                      Event Date (optional)
                    </label>
                    <input
                      type="date"
                      value={newsDraft.eventDate || ''}
                      onChange={(e) => setNewsDraft({ ...newsDraft, eventDate: e.target.value })}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-card border border-border focus:border-accent text-fg outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-bold uppercase tracking-wider text-muted text-[11px]">
                      Pop-up Expiry (optional)
                    </label>
                    <input
                      type="date"
                      value={newsDraft.expiresAt || ''}
                      onChange={(e) => setNewsDraft({ ...newsDraft, expiresAt: e.target.value })}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-card border border-border focus:border-accent text-fg outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-bold uppercase tracking-wider text-muted text-[11px]">
                      CTA Button Label
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Register Now"
                      value={newsDraft.actionLabel || ''}
                      onChange={(e) => setNewsDraft({ ...newsDraft, actionLabel: e.target.value })}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-card border border-border focus:border-accent text-fg outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-bold uppercase tracking-wider text-muted text-[11px]">
                      CTA Link (https://)
                    </label>
                    <input
                      type="url"
                      placeholder="https://..."
                      value={newsDraft.actionUrl || ''}
                      onChange={(e) => setNewsDraft({ ...newsDraft, actionUrl: e.target.value })}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-card border border-border focus:border-accent text-fg outline-none"
                    />
                  </div>
                </div>

                {/* Photo Uploader (up to 5 photos) */}
                <div className="space-y-2.5 p-3.5 rounded-2xl bg-card border border-border">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-black text-fg">
                        Photos ({(newsDraft.imageUrls || []).length} / {MAX_NEWS_PHOTOS})
                      </p>
                      <p className="text-[11px] text-muted">
                        First photo is used as the Cover on the pop-up & card grid.
                      </p>
                    </div>
                    <input
                      ref={newsFileInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(e) => void handleNewsPhotoSelect(e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={
                        photoUploading || (newsDraft.imageUrls || []).length >= MAX_NEWS_PHOTOS
                      }
                      onClick={() => newsFileInputRef.current?.click()}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-accent/15 hover:bg-accent/25 border border-accent/40 text-accent text-xs font-bold disabled:opacity-50 cursor-pointer"
                    >
                      <ImagePlus size={14} />
                      <span>{photoUploading ? 'Uploading...' : 'Add Photos'}</span>
                    </button>
                  </div>

                  {(newsDraft.imageUrls || []).length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                      {(newsDraft.imageUrls || []).map((url, idx) => (
                        <div
                          key={`${url}-${idx}`}
                          className="relative group aspect-[16/10] rounded-xl overflow-hidden bg-bg border border-border"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={url} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
                          {idx === 0 ? (
                            <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-accent text-accent-fg text-[10px] font-black shadow-xs">
                              Cover
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleMakeCoverPhoto(idx)}
                              className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-bold hover:bg-black cursor-pointer"
                            >
                              Set Cover
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveNewsPhoto(idx)}
                            aria-label={`Remove photo ${idx + 1}`}
                            className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/70 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Visibility Toggles */}
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1">
                  <label className="min-h-[36px] inline-flex items-center gap-2 text-xs font-bold text-fg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(newsDraft.showInPopup)}
                      onChange={(e) =>
                        setNewsDraft({ ...newsDraft, showInPopup: e.target.checked })
                      }
                      className="w-4 h-4 accent-[var(--color-accent)]"
                    />
                    Show in Student Pop-up
                  </label>
                  <label className="min-h-[36px] inline-flex items-center gap-2 text-xs font-bold text-fg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(newsDraft.isPinned)}
                      onChange={(e) =>
                        setNewsDraft({ ...newsDraft, isPinned: e.target.checked })
                      }
                      className="w-4 h-4 accent-[var(--color-accent)]"
                    />
                    Pin to Top
                  </label>
                  <label className="min-h-[36px] inline-flex items-center gap-2 text-xs font-bold text-fg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(newsDraft.isPublished)}
                      onChange={(e) =>
                        setNewsDraft({ ...newsDraft, isPublished: e.target.checked })
                      }
                      className="w-4 h-4 accent-[var(--color-accent)]"
                    />
                    Published (Live to All Students)
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void loadNews()}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-card border border-border text-xs font-bold text-fg hover:bg-card-hover cursor-pointer"
                  >
                    <RefreshCw size={13} className={newsLoading ? 'animate-spin' : ''} />
                    <span>Refresh</span>
                  </button>
                  <button
                    type="submit"
                    disabled={newsBusy || photoUploading}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-5 rounded-xl bg-accent text-accent-fg text-xs font-black hover:opacity-90 disabled:opacity-60 cursor-pointer"
                  >
                    <Plus size={15} />
                    <span>
                      {newsBusy
                        ? 'Saving...'
                        : editingNewsId
                          ? 'Update News Post'
                          : 'Save News Post'}
                    </span>
                  </button>
                </div>
              </form>

              {/* Existing News List */}
              <div className="space-y-2.5 max-h-[28rem] overflow-y-auto pr-1">
                {newsLoading ? (
                  <p className="text-xs text-muted py-4">Loading UniKL news...</p>
                ) : newsItems.length === 0 ? (
                  <p className="text-xs text-muted py-6 text-center rounded-2xl bg-bg border border-dashed border-border">
                    No news posts yet. Create your first announcement above!
                  </p>
                ) : (
                  newsItems.map((item) => (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-2xl bg-bg border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        {item.imageUrls?.[0] ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={item.imageUrls[0]}
                            alt=""
                            className="w-14 h-10 rounded-xl object-cover shrink-0 border border-border"
                          />
                        ) : (
                          <div className="w-14 h-10 rounded-xl bg-card border border-border flex items-center justify-center text-muted shrink-0">
                            <Newspaper size={16} />
                          </div>
                        )}
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                item.isPublished
                                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-500'
                                  : 'bg-card border-border text-muted'
                              }`}
                            >
                              {item.isPublished ? 'Live' : 'Draft'}
                            </span>
                            {item.showInPopup && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 border border-amber-500/35 text-amber-500">
                                Pop-up
                              </span>
                            )}
                            {item.isPinned && (
                              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/15 border border-sky-500/35 text-sky-400">
                                <Pin size={9} />
                                Pinned
                              </span>
                            )}
                            <span className="text-[10px] font-semibold text-muted">
                              {item.imageUrls?.length || 0} photo
                              {(item.imageUrls?.length || 0) === 1 ? '' : 's'}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm font-bold text-fg truncate">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-muted truncate">
                            {item.category}
                            {item.eventDate ? ` • Event ${item.eventDate}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={newsBusy}
                          onClick={() => void handleToggleNewsPopup(item)}
                          title={item.showInPopup ? 'Remove from Pop-up' : 'Show in Pop-up'}
                          aria-label={item.showInPopup ? `Hide ${item.title} from popup` : `Show ${item.title} in popup`}
                          className={`min-h-[40px] min-w-[40px] px-2.5 rounded-xl border flex items-center justify-center cursor-pointer disabled:opacity-50 ${
                            item.showInPopup
                              ? 'bg-amber-500/15 border-amber-500/35 text-amber-500'
                              : 'bg-card border-border text-muted hover:text-fg'
                          }`}
                        >
                          {item.showInPopup ? <Bell size={14} /> : <BellOff size={14} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartEditNews(item)}
                          aria-label={`Edit ${item.title}`}
                          className="min-h-[40px] min-w-[40px] rounded-xl bg-card border border-border hover:border-accent/40 text-muted hover:text-fg flex items-center justify-center cursor-pointer"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          disabled={newsBusy}
                          onClick={() => void handleDeleteNews(item)}
                          aria-label={`Delete ${item.title}`}
                          className="min-h-[40px] min-w-[40px] rounded-xl bg-card border border-border hover:border-rose-500/40 text-muted hover:text-rose-400 flex items-center justify-center cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Tab 4: Change Admin Password */}
          {activeTab === 'password' && (
            <form onSubmit={handleChangePasscode} className="max-w-sm space-y-3.5">
              <p className="text-xs text-muted leading-relaxed">
                Change your Admin Console password anytime. Stored bcrypt-hashed inside Supabase.
              </p>

              {pwStatus && (
                <div
                  role="status"
                  className={`p-3 rounded-xl text-xs font-semibold border ${
                    pwStatus.ok
                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-600 dark:text-emerald-300'
                      : 'bg-rose-500/15 border-rose-500/35 text-rose-400'
                  }`}
                >
                  {pwStatus.text}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-muted mb-1">
                  Current Admin Password
                </label>
                <input
                  type="password"
                  required
                  value={currPass}
                  onChange={(e) => setCurrPass(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-muted mb-1">
                  New Admin Password
                </label>
                <input
                  type="password"
                  required
                  minLength={MIN_ADMIN_PASSCODE_LENGTH}
                  value={nextPass}
                  onChange={(e) => setNextPass(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-muted mb-1">
                  Confirm New Admin Password
                </label>
                <input
                  type="password"
                  required
                  minLength={MIN_ADMIN_PASSCODE_LENGTH}
                  value={nextConfirm}
                  onChange={(e) => setNextConfirm(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={pwBusy}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-accent text-accent-fg text-xs font-black hover:opacity-90 disabled:opacity-60 cursor-pointer"
              >
                <KeyRound size={14} />
                <span>{pwBusy ? 'Updating...' : 'Update Admin Password'}</span>
              </button>
            </form>
          )}
        </div>
      )}
    </section>
  );
}

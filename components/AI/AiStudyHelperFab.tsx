'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Sparkles,
  X,
  ExternalLink,
  Copy,
  Check,
  CalendarClock,
  CheckSquare,
  ShieldCheck,
  TrendingUp,
  BookOpen,
  MessageCircleQuestion,
  RotateCcw,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '@/components/Auth/AuthProvider';
import {
  DEFAULT_ATTENDANCE_RECORDS,
  DEFAULT_CALENDAR_EVENTS,
  DEFAULT_EXAMS,
  DEFAULT_RESULTS,
  DEFAULT_TASKS,
  DEFAULT_TIMETABLE,
  storage,
  STORAGE_KEYS,
} from '@/lib/storage';
import type {
  AttendanceRecord,
  CalendarEvent,
  ClassEntry,
  ExamPaper,
  PreferredAiProvider,
  Semester,
  TaskItem,
} from '@/lib/types';
import {
  AI_PROVIDERS,
  AI_STUDY_PRESETS,
  AiContextToggle,
  AiPresetId,
  buildAiLaunchPlan,
  buildAiStudyPrompt,
  getAiProviderMeta,
  normalizePreferredAi,
} from '@/lib/aiStudyHelper';
import { buildTimetableExamOptions } from '@/lib/examSubjectHelper';

const PRESET_ICONS: Record<AiPresetId, React.ReactNode> = {
  'exam-planner': <CalendarClock size={15} />,
  'task-prioritizer': <CheckSquare size={15} />,
  'attendance-advisor': <ShieldCheck size={15} />,
  'cgpa-strategy': <TrendingUp size={15} />,
  'subject-notes': <BookOpen size={15} />,
  'custom-ask': <MessageCircleQuestion size={15} />,
};

const CONTEXT_CHIPS: { id: AiContextToggle; label: string }[] = [
  { id: 'timetable', label: 'Timetable' },
  { id: 'exams', label: 'Final Exams' },
  { id: 'tasks', label: 'Tasks & Calendar' },
  { id: 'attendance', label: 'Attendance %' },
  { id: 'cgpa', label: 'Results & CGPA' },
];

export function AiStudyHelperFab() {
  const { user, profile, isPasswordRecovery, needsMfaVerification, updatePreferredAi } =
    useAuth();

  const [open, setOpen] = useState(false);
  const [activePreset, setActivePreset] = useState<AiPresetId>('exam-planner');
  const [selectedSubjectCode, setSelectedSubjectCode] = useState('');
  const [topic, setTopic] = useState('');
  const [customQuestion, setCustomQuestion] = useState('');
  const [enabledContexts, setEnabledContexts] = useState<AiContextToggle[]>([
    'timetable',
    'tasks',
  ]);
  const [editedPrompt, setEditedPrompt] = useState<string | null>(null);
  const [copiedBanner, setCopiedBanner] = useState<string | null>(null);
  const [syncedAiBadge, setSyncedAiBadge] = useState(false);

  // Live academic data snapshots
  const [classes, setClasses] = useState<ClassEntry[]>([]);
  const [exams, setExams] = useState<ExamPaper[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);

  const loadSnapshot = useCallback(() => {
    setClasses(storage.get<ClassEntry[]>(STORAGE_KEYS.TIMETABLE, DEFAULT_TIMETABLE));
    setExams(storage.get<ExamPaper[]>(STORAGE_KEYS.EXAMS, DEFAULT_EXAMS));
    setTasks(storage.get<TaskItem[]>(STORAGE_KEYS.TASKS, DEFAULT_TASKS));
    setCalendarEvents(
      storage.get<CalendarEvent[]>(STORAGE_KEYS.CALENDAR_EVENTS, DEFAULT_CALENDAR_EVENTS)
    );
    setSemesters(storage.get<Semester[]>(STORAGE_KEYS.RESULTS, DEFAULT_RESULTS));
    setAttendanceRecords(
      storage.get<AttendanceRecord[]>(
        STORAGE_KEYS.ATTENDANCE_RECORDS,
        DEFAULT_ATTENDANCE_RECORDS
      )
    );
  }, []);

  useEffect(() => {
    if (!open) return;
    loadSnapshot();
    const onStorage = () => loadSnapshot();
    window.addEventListener('dashboard_storage_update', onStorage);
    return () => window.removeEventListener('dashboard_storage_update', onStorage);
  }, [open, loadSnapshot]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const subjectOptions = useMemo(
    () => buildTimetableExamOptions(classes, []),
    [classes]
  );

  const activeProviderId: PreferredAiProvider = normalizePreferredAi(profile.preferredAi);
  const activeProvider = getAiProviderMeta(activeProviderId);

  const generatedPrompt = useMemo(
    () =>
      buildAiStudyPrompt({
        presetId: activePreset,
        profile,
        classes,
        exams,
        tasks,
        calendarEvents,
        semesters,
        attendanceRecords,
        selectedSubjectCode: selectedSubjectCode || subjectOptions[0]?.key || '',
        topic,
        customQuestion,
        enabledContexts: activePreset === 'custom-ask' ? enabledContexts : undefined,
      }),
    [
      activePreset,
      profile,
      classes,
      exams,
      tasks,
      calendarEvents,
      semesters,
      attendanceRecords,
      selectedSubjectCode,
      subjectOptions,
      topic,
      customQuestion,
      enabledContexts,
    ]
  );

  const finalPrompt = editedPrompt ?? generatedPrompt;

  if (!user || isPasswordRecovery || needsMfaVerification) {
    return null;
  }

  const handleSelectProvider = async (providerId: PreferredAiProvider) => {
    setCopiedBanner(null);
    await updatePreferredAi(providerId);
    setSyncedAiBadge(true);
    setTimeout(() => setSyncedAiBadge(false), 2200);
  };

  const handleSelectPreset = (presetId: AiPresetId) => {
    setActivePreset(presetId);
    setEditedPrompt(null);
    setCopiedBanner(null);
  };

  const toggleContext = (ctx: AiContextToggle) => {
    setEditedPrompt(null);
    setEnabledContexts((prev) =>
      prev.includes(ctx) ? prev.filter((item) => item !== ctx) : [...prev, ctx]
    );
  };

  const copyToClipboard = async (text: string): Promise<boolean> => {
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
      return false;
    }
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  };

  const handleCopyOnly = async () => {
    const ok = await copyToClipboard(finalPrompt);
    setCopiedBanner(
      ok
        ? 'Study prompt copied to clipboard!'
        : 'Copy unavailable here — select and copy from the prompt box below.'
    );
  };

  const handleLaunchAi = async () => {
    const plan = buildAiLaunchPlan(activeProviderId, finalPrompt);
    const copied = await copyToClipboard(finalPrompt);
    window.open(plan.url, '_blank', 'noopener,noreferrer');

    if (plan.prefilled) {
      setCopiedBanner(
        copied
          ? `Opened ${plan.provider.shortName} with your prompt ready (also copied to clipboard).`
          : `Opened ${plan.provider.shortName} with your prompt prefilled.`
      );
    } else {
      setCopiedBanner(
        copied
          ? `Prompt copied! Tap Paste & Send in your ${plan.provider.shortName} account.`
          : `Opened ${plan.provider.shortName}. Copy the prompt below and paste it into your chat.`
      );
    }
  };

  return (
    <>
      {/* Floating Action Button */}
      <button
        type="button"
        data-tour="ai-study-helper"
        onClick={() => {
          loadSnapshot();
          setCopiedBanner(null);
          setOpen(true);
        }}
        aria-label="Open AI Study Helper"
        className="fixed right-4 bottom-[calc(5.25rem+var(--safe-bottom))] lg:bottom-6 lg:right-6 z-[34] inline-flex items-center gap-2 px-4 py-3 rounded-full bg-accent text-accent-fg font-black text-xs sm:text-sm shadow-[0_10px_28px_rgba(240,167,27,0.4)] hover:scale-[1.03] active:scale-[0.98] border-2 border-card transition-transform cursor-pointer"
      >
        <Sparkles size={17} className="shrink-0" />
        <span>AI Study Helper</span>
      </button>

      {/* AI Helper Sheet / Modal */}
      {open && (
        <div
          className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ai-study-helper-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="w-full max-w-xl max-h-[88dvh] flex flex-col rounded-3xl bg-card border border-border shadow-2xl overflow-hidden">
            {/* Header */}
            <div className="px-5 py-4 border-b border-border flex items-start justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-accent/15 border border-accent/35 text-accent flex items-center justify-center shrink-0">
                  <Sparkles size={19} />
                </div>
                <div className="min-w-0">
                  <h2
                    id="ai-study-helper-title"
                    className="text-base sm:text-lg font-black text-fg leading-tight"
                  >
                    AI Study Helper
                  </h2>
                  <p className="text-xs text-muted mt-0.5 truncate">
                    Uses your own AI account • Preferred AI synced across all devices
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close AI Study Helper"
                className="p-2 rounded-xl bg-bg border border-border text-muted hover:text-fg transition-colors shrink-0 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
              {/* Preferred AI Account Switcher */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted">
                    My Preferred AI Account
                  </span>
                  <span className="text-[11px] font-bold text-emerald-500 flex items-center gap-1">
                    {syncedAiBadge ? (
                      <>
                        <Check size={12} /> Synced to your account
                      </>
                    ) : (
                      <>
                        <RefreshCw size={11} /> Cross-device synced
                      </>
                    )}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {AI_PROVIDERS.map((provider) => {
                    const selected = provider.id === activeProviderId;
                    return (
                      <button
                        key={provider.id}
                        type="button"
                        onClick={() => void handleSelectProvider(provider.id)}
                        className={`px-2.5 py-2 rounded-xl border text-xs font-bold transition-all text-center cursor-pointer ${
                          selected
                            ? 'bg-accent text-accent-fg border-accent shadow-xs'
                            : 'bg-bg border-border text-muted hover:text-fg hover:border-accent/40'
                        }`}
                      >
                        {provider.shortName}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 6 Smart Function Cards */}
              <div className="space-y-2">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-muted">
                  Choose a Study Function
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {AI_STUDY_PRESETS.map((preset) => {
                    const selected = preset.id === activePreset;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPreset(preset.id)}
                        className={`p-3 rounded-2xl border text-left transition-all flex flex-col gap-1.5 cursor-pointer ${
                          selected
                            ? 'bg-accent/15 border-accent text-fg shadow-xs'
                            : 'bg-bg/80 border-border text-muted hover:text-fg hover:border-accent/35'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-fg">
                          <span className={selected ? 'text-accent' : 'text-muted'}>
                            {PRESET_ICONS[preset.id]}
                          </span>
                          <span className="truncate">{preset.shortLabel}</span>
                        </div>
                        <p className="text-[11px] text-muted leading-snug line-clamp-2">
                          {preset.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Conditional Controls for Subject Notes & Quiz */}
              {activePreset === 'subject-notes' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-2xl bg-bg border border-border">
                  <div>
                    <label
                      htmlFor="ai-subject-select"
                      className="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1"
                    >
                      Timetable Subject
                    </label>
                    <select
                      id="ai-subject-select"
                      value={selectedSubjectCode || subjectOptions[0]?.key || ''}
                      onChange={(e) => {
                        setEditedPrompt(null);
                        setSelectedSubjectCode(e.target.value);
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-card border border-border focus:border-accent text-fg text-xs font-semibold outline-none"
                    >
                      {subjectOptions.length === 0 ? (
                        <option value="">General Course</option>
                      ) : (
                        subjectOptions.map((opt) => (
                          <option key={opt.key} value={opt.key}>
                            {opt.code} — {opt.name}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="ai-topic-input"
                      className="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1"
                    >
                      Topic / Chapter (Optional)
                    </label>
                    <input
                      id="ai-topic-input"
                      type="text"
                      value={topic}
                      onChange={(e) => {
                        setEditedPrompt(null);
                        setTopic(e.target.value);
                      }}
                      placeholder="e.g. Chapter 4 Normalization"
                      className="w-full px-3 py-2 rounded-xl bg-card border border-border focus:border-accent text-fg text-xs font-semibold outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Conditional Controls for Ask Anything */}
              {activePreset === 'custom-ask' && (
                <div className="space-y-2.5 p-3 rounded-2xl bg-bg border border-border">
                  <div>
                    <label
                      htmlFor="ai-custom-question"
                      className="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1"
                    >
                      Your Question for {activeProvider.shortName}
                    </label>
                    <textarea
                      id="ai-custom-question"
                      rows={2}
                      value={customQuestion}
                      onChange={(e) => {
                        setEditedPrompt(null);
                        setCustomQuestion(e.target.value);
                      }}
                      placeholder="e.g. Build me a 3-hour study block tonight before tomorrow's 9am class..."
                      className="w-full px-3 py-2 rounded-xl bg-card border border-border focus:border-accent text-fg text-xs font-medium outline-none resize-none"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted mr-1">
                      Include:
                    </span>
                    {CONTEXT_CHIPS.map((chip) => {
                      const active = enabledContexts.includes(chip.id);
                      return (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => toggleContext(chip.id)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-accent/15 border-accent text-accent'
                              : 'bg-card border-border text-muted hover:text-fg'
                          }`}
                        >
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Live Editable Prompt Preview */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted">
                    Ready-to-Send Prompt Preview (Anonymized)
                  </span>
                  {editedPrompt !== null && (
                    <button
                      type="button"
                      onClick={() => setEditedPrompt(null)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-accent hover:underline cursor-pointer"
                    >
                      <RotateCcw size={11} /> Reset
                    </button>
                  )}
                </div>
                <textarea
                  rows={5}
                  value={finalPrompt}
                  onChange={(e) => setEditedPrompt(e.target.value)}
                  className="w-full p-3 rounded-2xl bg-bg border border-border focus:border-accent text-fg text-xs font-mono leading-relaxed outline-none"
                />
              </div>

              {copiedBanner && (
                <div className="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
                  <Check size={15} className="shrink-0" />
                  <span>{copiedBanner}</span>
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div className="px-4 sm:px-5 py-3.5 border-t border-border bg-bg/70 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyOnly}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-card border border-border hover:border-accent/45 text-xs font-bold text-fg transition-colors cursor-pointer"
              >
                <Copy size={14} />
                <span>Copy Prompt</span>
              </button>

              <button
                type="button"
                onClick={handleLaunchAi}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-accent text-accent-fg text-xs font-black hover:opacity-90 shadow-glow transition-opacity cursor-pointer"
              >
                <span>Open in {activeProvider.shortName}</span>
                <ExternalLink size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

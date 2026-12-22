'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  CheckSquare,
  Plus,
  Search,
  CheckCircle2,
  Circle,
  Calendar,
  CalendarPlus,
  Download,
  ExternalLink,
  Smartphone,
  Trash2,
  Edit2,
  X,
  Sparkles,
  ArrowUpDown,
} from 'lucide-react';
import {
  downloadSingleItemIcs,
  getGoogleCalendarItemUrl,
} from '@/components/Calendar/calendarExportClient';
import { storage, STORAGE_KEYS, DEFAULT_TASKS, DEFAULT_TIMETABLE } from '@/lib/storage';
import { ClassEntry, TaskItem, TaskType } from '@/lib/types';
import {
  buildTimetableExamOptions,
  findTimetableExamOption,
} from '@/lib/examSubjectHelper';
import { formatDateDMY, formatTime12h } from '@/lib/timeUtils';
import { sortAndGroupTasks, TaskSortMode } from '@/lib/dashboardHelper';
import { UrgencyBadgePill } from '@/components/Tasks/UrgencyBadgePill';
import { VleSmartLink } from '@/components/Dashboard/VleSmartLink';
import { useAuth } from '@/components/Auth/AuthProvider';
import {
  loadAndMergeTasks,
  syncRecordDelete,
  syncRecordUpsert,
} from '@/lib/cloudSync';

export default function TasksPage() {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [classes, setClasses] = useState<ClassEntry[]>([]);
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'all' | 'pending' | 'due-this-week' | 'submitted'>('all');
  const [sortBy, setSortBy] = useState<TaskSortMode>('dueDate');
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [expandedSyncTaskId, setExpandedSyncTaskId] = useState<string | null>(null);
  const [courseSelection, setCourseSelection] = useState<string>('CUSTOM');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [isModalOpen]);

  const subjectOptions = useMemo(
    () => buildTimetableExamOptions(classes, []),
    [classes]
  );

  const [formData, setFormData] = useState<Partial<TaskItem>>({
    title: '',
    courseCode: '',
    courseName: '',
    type: 'Assignment',
    dueDate: new Date().toISOString().split('T')[0],
    dueTime: '23:59',
    weightage: 10,
    status: 'Pending',
    submissionLink: 'https://vle.unikl.edu.my/',
    notes: '',
  });

  const loadTasks = () => {
    const list = storage.get<TaskItem[]>(STORAGE_KEYS.TASKS, DEFAULT_TASKS);
    setTasks(list);
    setClasses(storage.get<ClassEntry[]>(STORAGE_KEYS.TIMETABLE, DEFAULT_TIMETABLE));
  };

  useEffect(() => {
    loadTasks();
    void loadAndMergeTasks(user?.id).then((merged) => setTasks(merged));
    const handleUpdate = () => loadTasks();
    window.addEventListener('dashboard_storage_update', handleUpdate);
    return () => window.removeEventListener('dashboard_storage_update', handleUpdate);
  }, [user]);

  const saveTasks = (newTasks: TaskItem[]) => {
    setTasks(newTasks);
    storage.set(STORAGE_KEYS.TASKS, newTasks);
  };

  const toggleStatus = (id: string) => {
    let changedTask: TaskItem | null = null;
    const ts = new Date().toISOString();
    const updated = tasks.map((t) => {
      if (t.id === id) {
        changedTask = {
          ...t,
          status: (t.status === 'Submitted' ? 'Pending' : 'Submitted') as 'Pending' | 'Submitted',
          updatedAt: ts,
        };
        return changedTask;
      }
      return t;
    });
    saveTasks(updated);
    if (changedTask) {
      void syncRecordUpsert('tasks', changedTask, user?.id);
    }
  };

  const handleDelete = (id: string) => {
    if (confirm('Are you sure you want to delete this assignment task?')) {
      const updated = tasks.filter((t) => t.id !== id);
      saveTasks(updated);
      void syncRecordDelete('tasks', id, user?.id);
    }
  };

  const handleOpenAdd = () => {
    setEditingTaskId(null);
    const firstOpt = subjectOptions[0];
    setCourseSelection(firstOpt ? firstOpt.key : 'CUSTOM');
    setFormData({
      title: '',
      courseCode: firstOpt ? firstOpt.code : '',
      courseName: firstOpt ? firstOpt.name : '',
      type: 'Assignment',
      dueDate: new Date().toISOString().split('T')[0],
      dueTime: '23:59',
      weightage: 10,
      status: 'Pending',
      submissionLink: 'https://vle.unikl.edu.my/',
      notes: '',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (task: TaskItem) => {
    setEditingTaskId(task.id);
    const matched = findTimetableExamOption(subjectOptions, task.courseCode);
    setCourseSelection(matched ? matched.key : 'CUSTOM');
    setFormData({ ...task });
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title?.trim() || !formData.courseCode?.trim()) return;

    const ts = new Date().toISOString();
    if (editingTaskId) {
      let updatedTask: TaskItem | null = null;
      const updated = tasks.map((t) => {
        if (t.id === editingTaskId) {
          updatedTask = {
            ...t,
            title: formData.title!.trim(),
            courseCode: formData.courseCode!.trim(),
            courseName: formData.courseName || '',
            type: (formData.type as TaskType) || 'Assignment',
            dueDate: formData.dueDate || new Date().toISOString().split('T')[0],
            dueTime: formData.dueTime || '23:59',
            weightage: Number(formData.weightage) || 0,
            status: formData.status || 'Pending',
            submissionLink: formData.submissionLink || 'https://vle.unikl.edu.my/',
            notes: formData.notes || '',
            updatedAt: ts,
          };
          return updatedTask;
        }
        return t;
      });
      saveTasks(updated);
      if (updatedTask) {
        void syncRecordUpsert('tasks', updatedTask, user?.id);
      }
    } else {
      const newTask: TaskItem = {
        id: `task-${Date.now()}`,
        title: formData.title!.trim(),
        courseCode: formData.courseCode!.trim(),
        courseName: formData.courseName || '',
        type: (formData.type as TaskType) || 'Assignment',
        dueDate: formData.dueDate || new Date().toISOString().split('T')[0],
        dueTime: formData.dueTime || '23:59',
        weightage: Number(formData.weightage) || 0,
        status: 'Pending',
        submissionLink: formData.submissionLink || 'https://vle.unikl.edu.my/',
        notes: formData.notes || '',
        updatedAt: ts,
      };
      saveTasks([newTask, ...tasks]);
      void syncRecordUpsert('tasks', newTask, user?.id);
    }

    setIsModalOpen(false);
  };

  const now = new Date();
  const allGrouped = sortAndGroupTasks(tasks, now, sortBy);

  const searchedTasks = tasks.filter((task) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      task.title.toLowerCase().includes(q) ||
      task.courseCode.toLowerCase().includes(q) ||
      (task.notes && task.notes.toLowerCase().includes(q))
    );
  });

  const filteredGrouped = sortAndGroupTasks(searchedTasks, now, sortBy);

  const filteredPendingSorted = [...filteredGrouped.dueThisWeek, ...filteredGrouped.upcoming].sort((a, b) => {
    if (sortBy === 'weightage') {
      const wDiff = (b.weightage ?? 0) - (a.weightage ?? 0);
      if (wDiff !== 0) return wDiff;
    }
    return a.dueDate.localeCompare(b.dueDate);
  });

  const singleTabTasks =
    activeTab === 'due-this-week'
      ? filteredGrouped.dueThisWeek
      : activeTab === 'pending'
      ? filteredPendingSorted
      : activeTab === 'submitted'
      ? filteredGrouped.submitted
      : [];

  const totalCount = tasks.length;
  const submittedCount = allGrouped.submitted.length;
  const pendingCount = totalCount - submittedCount;
  const dueThisWeekCount = allGrouped.dueThisWeek.length;
  const completionRate = totalCount > 0 ? Math.round((submittedCount / totalCount) * 100) : 0;

  const renderTaskCard = (task: TaskItem) => {
    const isSubmitted = task.status === 'Submitted';

    return (
      <div
        key={task.id}
        className={`p-4 sm:p-5 rounded-3xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-4 ${
          isSubmitted
            ? 'bg-card/60 border-border/60 opacity-85'
            : 'bg-card border-border hover:border-accent/40 shadow-xs'
        }`}
      >
        <div className="flex items-start gap-3.5 sm:gap-4 flex-1 min-w-0">
          <button
            onClick={() => toggleStatus(task.id)}
            className={`mt-1 p-1.5 rounded-full border transition-all shrink-0 ${
              isSubmitted
                ? 'bg-emerald-600 dark:bg-emerald-500 text-white border-emerald-600 dark:border-emerald-500'
                : 'bg-bg border-border hover:border-accent text-muted hover:text-accent'
            }`}
            title={isSubmitted ? 'Mark as Pending' : 'Mark as Submitted'}
          >
            {isSubmitted ? <CheckCircle2 size={20} /> : <Circle size={20} />}
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-mono font-bold text-accent px-2 py-0.5 rounded-lg bg-accent/15">
                {task.courseCode}
              </span>
              <span className="text-xs font-bold uppercase text-muted bg-bg px-2 py-0.5 rounded-lg border border-border">
                {task.type}
              </span>
              {task.weightage ? (
                <span className="text-xs font-semibold text-muted">
                  {task.weightage}% weightage
                </span>
              ) : null}
            </div>

            <h3
              className={`text-base font-bold text-fg mt-2 break-words ${
                isSubmitted ? 'line-through text-muted' : ''
              }`}
            >
              {task.title}
            </h3>

            {task.notes && (
              <p className="text-xs text-muted mt-1 leading-relaxed max-w-2xl">
                {task.notes}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-3 text-xs text-muted">
              <span className="flex items-center gap-1.5 font-medium">
                <Calendar size={13} className="text-accent shrink-0" />
                Due: <strong className="text-fg">{formatDateDMY(task.dueDate)}</strong> {formatTime12h(task.dueTime)}
              </span>
              {task.submissionLink && (
                <VleSmartLink
                  url={task.submissionLink}
                  className="flex items-center gap-1 text-accent font-semibold hover:underline"
                >
                  <ExternalLink size={12} />
                  <span>Submit via VLE</span>
                </VleSmartLink>
              )}
            </div>

            {!isSubmitted && expandedSyncTaskId === task.id && (
              <div className="pt-2.5 flex flex-wrap items-center gap-2">
                <a
                  href={getGoogleCalendarItemUrl({ kind: 'task', task })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-accent text-accent-fg text-[11px] font-extrabold hover:opacity-95 transition-opacity"
                >
                  <ExternalLink size={12} />
                  <span>Google Calendar</span>
                </a>
                <button
                  type="button"
                  onClick={() => downloadSingleItemIcs({ kind: 'task', task })}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-bg hover:bg-card-hover border border-border text-fg text-[11px] font-bold transition-colors cursor-pointer"
                >
                  <Download size={12} className="text-accent" />
                  <span>Apple / .ics</span>
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between md:justify-end gap-3 pt-3 md:pt-0 border-t md:border-t-0 border-border/60 shrink-0">
          <UrgencyBadgePill dueDate={task.dueDate} status={task.status} size="md" />

          <div className="flex items-center gap-1.5">
            {!isSubmitted && (
              <button
                type="button"
                onClick={() =>
                  setExpandedSyncTaskId((prev) => (prev === task.id ? null : task.id))
                }
                aria-expanded={expandedSyncTaskId === task.id}
                aria-label={`Add ${task.title} to phone calendar`}
                title="Add to Phone Calendar"
                className={`p-2 rounded-xl transition-colors cursor-pointer ${
                  expandedSyncTaskId === task.id
                    ? 'bg-accent/15 text-accent'
                    : 'text-muted hover:text-accent hover:bg-bg'
                }`}
              >
                <CalendarPlus size={16} />
              </button>
            )}
            <button
              onClick={() => handleOpenEdit(task)}
              className="p-2 rounded-xl text-muted hover:text-accent hover:bg-bg transition-colors"
              title="Edit Task"
            >
              <Edit2 size={16} />
            </button>
            <button
              onClick={() => handleDelete(task.id)}
              className="p-2 rounded-xl text-muted hover:text-rose-400 hover:bg-bg transition-colors"
              title="Delete Task"
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-14 max-w-6xl mx-auto">
      {/* Compact Header & Metrics */}
      <div className="p-5 sm:p-6 rounded-3xl bg-card border border-border shadow-card">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="text-xs px-3 py-1 rounded-full bg-accent/20 text-accent font-bold border border-accent/30 flex items-center gap-1.5">
                <Sparkles size={13} />
                Semester 4 Academic Deadlines
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-fg tracking-tight">
              Assignments, Quizzes & Tasks
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              href="/calendar/"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold bg-bg border border-border hover:border-accent/40 text-fg transition-colors shrink-0"
            >
              <Smartphone size={16} className="text-accent" />
              <span>Sync Phone Calendar</span>
            </Link>

            <button
              onClick={handleOpenAdd}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-sm font-bold bg-accent text-accent-fg hover:opacity-90 shadow-glow transition-all shrink-0 w-fit"
            >
              <Plus size={18} />
              <span>Add New Assignment</span>
            </button>
          </div>
        </div>

        {/* Progress & Metrics */}
        <div className="mt-5 pt-5 border-t border-border grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-2xl bg-bg/60 border border-border">
            <span className="text-xs text-muted font-bold uppercase">Total Tasks</span>
            <p className="text-2xl font-black text-fg mt-0.5">{totalCount}</p>
          </div>
          <div className="p-3.5 rounded-2xl bg-bg/60 border border-border">
            <span className="text-xs text-muted font-bold uppercase">Pending</span>
            <p className="text-2xl font-black text-amber-700 dark:text-amber-400 mt-0.5">{pendingCount}</p>
          </div>
          <div className="p-3.5 rounded-2xl bg-bg/60 border border-border">
            <span className="text-xs text-muted font-bold uppercase">Due This Week</span>
            <p className="text-2xl font-black text-rose-700 dark:text-rose-400 mt-0.5">{dueThisWeekCount}</p>
          </div>
          <div className="p-3.5 rounded-2xl bg-bg/60 border border-border">
            <span className="text-xs text-muted font-bold uppercase">Completion</span>
            <p className="text-2xl font-black text-emerald-700 dark:text-emerald-400 mt-0.5">{completionRate}%</p>
          </div>
        </div>
      </div>

      {/* Filter Tabs, Sort & Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-card border border-border w-full lg:w-auto">
          <button
            onClick={() => setActiveTab('all')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'all'
                ? 'bg-accent text-accent-fg shadow-xs'
                : 'text-muted hover:text-fg'
            }`}
          >
            All ({totalCount})
          </button>
          <button
            onClick={() => setActiveTab('due-this-week')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'due-this-week'
                ? 'bg-accent text-accent-fg shadow-xs'
                : 'text-muted hover:text-fg'
            }`}
          >
            Due This Week ({dueThisWeekCount})
          </button>
          <button
            onClick={() => setActiveTab('pending')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'pending'
                ? 'bg-accent text-accent-fg shadow-xs'
                : 'text-muted hover:text-fg'
            }`}
          >
            Pending ({pendingCount})
          </button>
          <button
            onClick={() => setActiveTab('submitted')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'submitted'
                ? 'bg-accent text-accent-fg shadow-xs'
                : 'text-muted hover:text-fg'
            }`}
          >
            Submitted ({submittedCount})
          </button>
        </div>

        {/* Sort Toggle & Search */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
          <button
            onClick={() => setSortBy((prev) => (prev === 'dueDate' ? 'weightage' : 'dueDate'))}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-card border border-border hover:border-accent/50 text-xs font-bold text-fg transition-colors shrink-0"
            title="Toggle task sort order"
          >
            <ArrowUpDown size={14} className="text-accent" />
            <span>Sort: {sortBy === 'dueDate' ? 'Due Date' : 'Weightage'}</span>
          </button>

          <div className="relative w-full sm:w-64">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="text"
              placeholder="Search by title or subject..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-card border border-border focus:border-accent text-fg text-xs font-semibold outline-none transition-colors"
            />
          </div>
        </div>
      </div>

      {/* Task List Cards (Time-horizon groups on All tab) */}
      <div className="space-y-6">
        {searchedTasks.length === 0 || (activeTab !== 'all' && singleTabTasks.length === 0) ? (
          <div className="p-12 text-center rounded-3xl bg-card border border-border text-muted">
            <CheckSquare size={36} className="mx-auto mb-3 opacity-30 text-accent" />
            <p className="text-sm font-bold text-fg">No tasks match your filter.</p>
            <p className="text-xs text-muted mt-1">Try switching tabs or click &quot;Add New Assignment&quot;.</p>
          </div>
        ) : activeTab === 'all' ? (
          [
            { key: 'dueThisWeek', label: 'Due This Week', items: filteredGrouped.dueThisWeek },
            { key: 'upcoming', label: 'Upcoming', items: filteredGrouped.upcoming },
            { key: 'submitted', label: 'Submitted', items: filteredGrouped.submitted },
          ]
            .filter((group) => group.items.length > 0)
            .map((group) => (
              <section key={group.key} className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-muted flex items-center gap-2">
                    <span>{group.label}</span>
                    <span className="px-2 py-0.5 rounded-full bg-card border border-border text-fg">
                      {group.items.length}
                    </span>
                  </h2>
                </div>
                <div className="space-y-3">{group.items.map(renderTaskCard)}</div>
              </section>
            ))
        ) : (
          <div className="space-y-3">{singleTabTasks.map(renderTaskCard)}</div>
        )}
      </div>

      {/* Add / Edit Task Modal (portaled bottom sheet on mobile) */}
      {mounted &&
        isModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsModalOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              className="bg-card border border-b-0 sm:border-b border-border rounded-t-3xl sm:rounded-3xl sm:max-w-lg w-full max-h-[92dvh] sm:max-h-[88dvh] flex flex-col shadow-2xl overflow-hidden"
            >
              {/* Mobile drag handle */}
              <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0">
                <div className="w-10 h-1 rounded-full bg-border" />
              </div>

              <div className="shrink-0 flex items-center justify-between px-5 py-3.5 sm:px-6 sm:py-4 border-b border-border bg-bg/40">
                <h3 className="text-base sm:text-lg font-bold text-fg flex items-center gap-2">
                  <Sparkles size={18} className="text-accent" />
                  <span>{editingTaskId ? 'Edit Assignment / Task' : 'Add New Assignment or Quiz'}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  aria-label="Close modal"
                  className="p-2 rounded-xl text-muted hover:text-fg hover:bg-bg transition-colors cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-4">
                  <div>
                    <label className="block text-xs font-bold uppercase text-muted mb-1.5">
                      Assignment Title <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Lab Exercise 3 or Group Project Report"
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm font-semibold outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="task-course-select"
                        className="block text-xs font-bold uppercase text-muted mb-1.5"
                      >
                        Subject / Course Code <span className="text-rose-400">*</span>
                      </label>
                      {subjectOptions.length > 0 ? (
                        <select
                          id="task-course-select"
                          value={courseSelection}
                          onChange={(e) => {
                            const key = e.target.value;
                            setCourseSelection(key);
                            if (key === 'CUSTOM') return;
                            const found = findTimetableExamOption(subjectOptions, key);
                            if (found) {
                              setFormData({
                                ...formData,
                                courseCode: found.code,
                                courseName: found.name,
                              });
                            }
                          }}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm font-semibold outline-none cursor-pointer"
                        >
                          {subjectOptions.map((opt) => (
                            <option key={opt.key} value={opt.key}>
                              {opt.code} — {opt.name}
                            </option>
                          ))}
                          <option value="CUSTOM">Custom / Other subject...</option>
                        </select>
                      ) : null}

                      {(subjectOptions.length === 0 || courseSelection === 'CUSTOM') && (
                        <input
                          type="text"
                          required
                          placeholder="e.g. IKB 10304"
                          value={formData.courseCode}
                          onChange={(e) => setFormData({ ...formData, courseCode: e.target.value })}
                          className={`w-full px-4 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm font-mono font-bold outline-none ${
                            subjectOptions.length > 0 ? 'mt-2' : ''
                          }`}
                        />
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase text-muted mb-1.5">
                        Category Type
                      </label>
                      <select
                        value={formData.type}
                        onChange={(e) =>
                          setFormData({ ...formData, type: e.target.value as TaskType })
                        }
                        className="w-full px-4 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm font-semibold outline-none cursor-pointer"
                      >
                        <option value="Assignment">Assignment</option>
                        <option value="Quiz">Quiz</option>
                        <option value="Project">Project</option>
                        <option value="Lab Report">Lab Report</option>
                        <option value="Midterm Test">Midterm Test</option>
                      </select>
                    </div>
                  </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-muted mb-1.5">
                    Due Date <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.dueDate}
                    onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm font-mono font-semibold outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-muted mb-1.5">
                    Weightage (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    placeholder="15"
                    value={formData.weightage || ''}
                    onChange={(e) => setFormData({ ...formData, weightage: Number(e.target.value) })}
                    className="w-full px-4 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm font-mono font-semibold outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-muted mb-1.5">
                  VLE Submission Link
                </label>
                <input
                  type="url"
                  placeholder="https://vle.unikl.edu.my/..."
                  value={formData.submissionLink || ''}
                  onChange={(e) => setFormData({ ...formData, submissionLink: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-xs font-mono outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-muted mb-1.5">
                  Notes & Instructions
                </label>
                <textarea
                  rows={2}
                  placeholder="Additional submission guidelines or rubric notes..."
                  value={formData.notes || ''}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-xs outline-none"
                />
              </div>

                </div>

                <div className="shrink-0 px-5 sm:px-6 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] sm:pb-4 flex justify-end gap-2.5 border-t border-border bg-card">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="min-h-[44px] px-4 sm:px-5 py-2 rounded-xl text-xs font-bold text-muted hover:text-fg bg-bg border border-border whitespace-nowrap cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="min-h-[44px] px-5 sm:px-6 py-2 rounded-xl text-xs font-bold bg-accent text-accent-fg hover:opacity-90 shadow-glow whitespace-nowrap cursor-pointer"
                  >
                    {editingTaskId ? 'Update Task' : 'Save Task'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

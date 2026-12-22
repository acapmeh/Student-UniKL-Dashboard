'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  Clock,
  CheckCircle2,
  Circle,
  Plus,
  ArrowRight,
  Sparkles,
  X,
} from 'lucide-react';
import { storage, STORAGE_KEYS, DEFAULT_TASKS, DEFAULT_TIMETABLE } from '@/lib/storage';
import { ClassEntry, TaskItem, TaskType } from '@/lib/types';
import {
  buildTimetableExamOptions,
  findTimetableExamOption,
} from '@/lib/examSubjectHelper';
import { UrgencyBadgePill } from '@/components/Tasks/UrgencyBadgePill';
import { useAuth } from '@/components/Auth/AuthProvider';
import { loadAndMergeTasks, syncRecordUpsert } from '@/lib/cloudSync';

export function DeadlineTrackerWidget() {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [classes, setClasses] = useState<ClassEntry[]>([]);
  const { user } = useAuth();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [courseSelection, setCourseSelection] = useState<string>('CUSTOM');
  const [mounted, setMounted] = useState(false);
  const [newTask, setNewTask] = useState<Partial<TaskItem>>({
    title: '',
    courseCode: '',
    courseName: '',
    type: 'Assignment',
    dueDate: new Date().toISOString().split('T')[0],
    dueTime: '23:59',
    weightage: 10,
    status: 'Pending',
    submissionLink: 'https://vle.unikl.edu.my/',
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isAddOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsAddOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [isAddOpen]);

  const subjectOptions = useMemo(
    () => buildTimetableExamOptions(classes, []),
    [classes]
  );

  const loadTasks = () => {
    const list = storage.get<TaskItem[]>(STORAGE_KEYS.TASKS, DEFAULT_TASKS);
    setTasks(list);
    setClasses(storage.get<ClassEntry[]>(STORAGE_KEYS.TIMETABLE, DEFAULT_TIMETABLE));
  };

  useEffect(() => {
    if (!isAddOpen) return;
    const firstOpt = subjectOptions[0];
    if (firstOpt && !newTask.courseCode) {
      setCourseSelection(firstOpt.key);
      setNewTask((prev) => ({
        ...prev,
        courseCode: firstOpt.code,
        courseName: firstOpt.name,
      }));
    } else if (newTask.courseCode) {
      const matched = findTimetableExamOption(subjectOptions, newTask.courseCode);
      setCourseSelection(matched ? matched.key : 'CUSTOM');
    } else {
      setCourseSelection('CUSTOM');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAddOpen]);

  useEffect(() => {
    loadTasks();
    void loadAndMergeTasks(user?.id).then((merged) => setTasks(merged));
    const handleUpdate = () => loadTasks();
    window.addEventListener('dashboard_storage_update', handleUpdate);
    return () => window.removeEventListener('dashboard_storage_update', handleUpdate);
  }, [user]);

  const toggleTaskStatus = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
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
    setTasks(updated);
    storage.set(STORAGE_KEYS.TASKS, updated);
    if (changedTask) {
      void syncRecordUpsert('tasks', changedTask, user?.id);
    }
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask.title?.trim() || !newTask.courseCode?.trim()) return;

    const taskToAdd: TaskItem = {
      id: `task-${Date.now()}`,
      title: newTask.title.trim(),
      courseCode: newTask.courseCode.trim(),
      courseName: newTask.courseName || '',
      type: (newTask.type as TaskType) || 'Assignment',
      dueDate: newTask.dueDate || new Date().toISOString().split('T')[0],
      dueTime: newTask.dueTime || '23:59',
      weightage: Number(newTask.weightage) || 10,
      status: 'Pending',
      submissionLink: newTask.submissionLink || 'https://vle.unikl.edu.my/',
      notes: newTask.notes || '',
      updatedAt: new Date().toISOString(),
    };

    const updated = [taskToAdd, ...tasks];
    setTasks(updated);
    storage.set(STORAGE_KEYS.TASKS, updated);
    void syncRecordUpsert('tasks', taskToAdd, user?.id);
    setIsAddOpen(false);
    setNewTask({
      title: '',
      courseCode: subjectOptions[0]?.code || '',
      courseName: subjectOptions[0]?.name || '',
      type: 'Assignment',
      dueDate: new Date().toISOString().split('T')[0],
      dueTime: '23:59',
      weightage: 10,
      status: 'Pending',
      submissionLink: 'https://vle.unikl.edu.my/',
    });
    setCourseSelection(subjectOptions[0]?.key || 'CUSTOM');
  };

  // Filter tasks to show top 4 most pressing
  const sortedTasks = [...tasks]
    .sort((a, b) => {
      if (a.status === 'Submitted' && b.status !== 'Submitted') return 1;
      if (a.status !== 'Submitted' && b.status === 'Submitted') return -1;
      return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
    })
    .slice(0, 4);

  const pendingCount = tasks.filter((t) => t.status !== 'Submitted').length;

  return (
    <div className="rounded-3xl bg-card border border-border p-5 sm:p-6 shadow-card flex flex-col justify-between min-w-0">
      <div className="min-w-0">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-border">
          <div className="flex items-center gap-2 min-w-0">
            <div className="p-1.5 rounded-xl bg-accent/15 text-accent">
              <Clock size={18} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-fg tracking-wide uppercase">
                Assignments & Deadlines
              </h3>
              <p className="text-xs text-muted">
                {pendingCount > 0
                  ? `${pendingCount} upcoming pending submission${pendingCount > 1 ? 's' : ''}`
                  : 'All coursework submitted!'}
              </p>
            </div>
          </div>

          <button
            onClick={() => setIsAddOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent/15 hover:bg-accent text-accent hover:text-accent-fg border border-accent/25 text-xs font-bold transition-all shadow-xs"
          >
            <Plus size={14} />
            <span>Add Task</span>
          </button>
        </div>

        {/* Task Items List */}
        <div className="space-y-2.5">
          {sortedTasks.length === 0 ? (
            <div className="text-center py-8 text-muted text-xs">
              No assignments recorded. Click &quot;Add Task&quot; to track your coursework.
            </div>
          ) : (
            sortedTasks.map((task) => {
              const isSubmitted = task.status === 'Submitted';

              return (
                <div
                  key={task.id}
                  className={`p-3.5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 ${
                    isSubmitted
                      ? 'bg-bg/40 border-border/50 opacity-85'
                      : 'bg-bg/80 hover:bg-card-hover border-border'
                  }`}
                >
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <button
                      onClick={(e) => toggleTaskStatus(task.id, e)}
                      className={`mt-0.5 p-1 rounded-full border transition-all shrink-0 ${
                        isSubmitted
                          ? 'bg-emerald-600 dark:bg-emerald-500 text-white border-emerald-600 dark:border-emerald-500'
                          : 'bg-card border-border hover:border-accent text-muted hover:text-accent'
                      }`}
                      title={isSubmitted ? 'Mark as Pending' : 'Mark as Submitted'}
                    >
                      {isSubmitted ? <CheckCircle2 size={16} /> : <Circle size={16} />}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-mono font-bold text-accent px-1.5 py-0.5 rounded-md bg-accent/10">
                          {task.courseCode}
                        </span>
                        <span className="text-[10px] uppercase font-bold text-muted bg-card px-1.5 py-0.5 rounded-md border border-border">
                          {task.type}
                        </span>
                        {task.weightage ? (
                          <span className="text-[10px] font-bold text-muted">
                            {task.weightage}% marks
                          </span>
                        ) : null}
                      </div>

                      <h4
                        className={`text-xs sm:text-sm font-bold text-fg mt-1 truncate ${
                          isSubmitted ? 'line-through text-muted' : ''
                        }`}
                      >
                        {task.title}
                      </h4>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <UrgencyBadgePill dueDate={task.dueDate} status={task.status} size="sm" />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Footer Navigation Link */}
      <div className="mt-4 pt-3 border-t border-border/80 flex items-center justify-between text-xs">
        <span className="text-muted text-[11px]">Auto-sorted by due date</span>
        <Link
          href="/tasks"
          className="font-bold text-accent hover:underline flex items-center gap-1 group"
        >
          <span>View All Tasks & Manager</span>
          <ArrowRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
        </Link>
      </div>

      {/* Quick Add Task Modal (portaled bottom sheet on mobile) */}
      {mounted &&
        isAddOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsAddOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              className="bg-card border border-b-0 sm:border-b border-border rounded-t-3xl sm:rounded-3xl sm:max-w-md w-full max-h-[92dvh] sm:max-h-[88dvh] flex flex-col shadow-2xl overflow-hidden"
            >
              {/* Mobile drag handle */}
              <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0">
                <div className="w-10 h-1 rounded-full bg-border" />
              </div>

              <div className="shrink-0 flex items-center justify-between px-5 py-3.5 sm:px-6 sm:py-4 border-b border-border bg-bg/40">
                <h3 className="text-base font-bold text-fg flex items-center gap-2">
                  <Sparkles size={16} className="text-accent" />
                  <span>Add Assignment or Quiz</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  aria-label="Close modal"
                  className="p-2 rounded-xl text-muted hover:text-fg hover:bg-bg transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleAddTask} className="flex flex-col flex-1 min-h-0 overflow-hidden">
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-3">
                  <div>
                    <label className="block text-xs font-bold uppercase text-muted mb-1">
                      Task Title <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Lab Report 2 or Chapter 5 Quiz"
                      value={newTask.title}
                      onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm font-semibold outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="quick-task-course-select"
                        className="block text-xs font-bold uppercase text-muted mb-1"
                      >
                        Subject / Course Code <span className="text-rose-400">*</span>
                      </label>
                      {subjectOptions.length > 0 ? (
                        <select
                          id="quick-task-course-select"
                          value={courseSelection}
                          onChange={(e) => {
                            const key = e.target.value;
                            setCourseSelection(key);
                            if (key === 'CUSTOM') return;
                            const found = findTimetableExamOption(subjectOptions, key);
                            if (found) {
                              setNewTask({
                                ...newTask,
                                courseCode: found.code,
                                courseName: found.name,
                              });
                            }
                          }}
                          className="w-full px-3 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-xs font-semibold outline-none cursor-pointer"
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
                          value={newTask.courseCode}
                          onChange={(e) => setNewTask({ ...newTask, courseCode: e.target.value })}
                          className={`w-full px-3.5 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm font-mono font-bold outline-none ${
                            subjectOptions.length > 0 ? 'mt-2' : ''
                          }`}
                        />
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase text-muted mb-1">
                        Category Type
                      </label>
                      <select
                        value={newTask.type}
                        onChange={(e) =>
                          setNewTask({ ...newTask, type: e.target.value as TaskType })
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm font-semibold outline-none cursor-pointer"
                      >
                        <option value="Assignment">Assignment</option>
                        <option value="Quiz">Quiz</option>
                        <option value="Project">Project</option>
                        <option value="Lab Report">Lab Report</option>
                        <option value="Midterm Test">Midterm Test</option>
                      </select>
                    </div>
                  </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-muted mb-1">
                    Due Date <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={newTask.dueDate}
                    onChange={(e) => setNewTask({ ...newTask, dueDate: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm font-mono font-semibold outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-muted mb-1">
                    Weightage (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    placeholder="15"
                    value={newTask.weightage || ''}
                    onChange={(e) => setNewTask({ ...newTask, weightage: Number(e.target.value) })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm font-mono font-semibold outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-muted mb-1">
                  VLE Submission Link
                </label>
                <input
                  type="url"
                  placeholder="https://vle.unikl.edu.my/..."
                  value={newTask.submissionLink || ''}
                  onChange={(e) => setNewTask({ ...newTask, submissionLink: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-xs font-mono outline-none"
                />
              </div>

                </div>

                <div className="shrink-0 px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] sm:pb-4 flex justify-end gap-2 border-t border-border bg-card">
                  <button
                    type="button"
                    onClick={() => setIsAddOpen(false)}
                    className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold text-muted hover:text-fg bg-bg border border-border whitespace-nowrap cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="min-h-[44px] px-5 py-2 rounded-xl text-xs font-bold bg-accent text-accent-fg hover:opacity-90 shadow-glow whitespace-nowrap cursor-pointer"
                  >
                    Save Task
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

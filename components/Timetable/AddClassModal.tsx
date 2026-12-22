'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, AlertTriangle, Clock, MapPin, BookOpen, User, Globe, Search } from 'lucide-react';
import { ClassEntry, ClassType, StudyPlanData } from '@/lib/types';
import { STORAGE_KEYS, storage } from '@/lib/storage';
import { SUBJECT_COLOR_PRESETS } from '@/lib/colorUtils';
import {
  groupStudyPlanSubjects,
  lookupStudyPlanSubject,
  normalizeCourseCode,
} from '@/lib/studyPlanHelper';
import { SubjectColorPicker } from './SubjectColorPicker';
import { StudyPlanOptions } from '@/components/Shared/StudyPlanOptions';

interface AddClassModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (classEntry: ClassEntry) => void;
  onDelete?: (id: string) => void;
  existingClasses: ClassEntry[];
  editingClass?: ClassEntry | null;
}

const CLASS_TYPES: ClassType[] = ['Lecture', 'Tutorial', 'Computer Lab', 'Workshop', 'Studio'];

const DAYS = [
  { value: 0, label: 'Monday' },
  { value: 1, label: 'Tuesday' },
  { value: 2, label: 'Wednesday' },
  { value: 3, label: 'Thursday' },
  { value: 4, label: 'Friday' },
];

export function AddClassModal({
  isOpen,
  onClose,
  onSave,
  onDelete,
  existingClasses,
  editingClass,
}: AddClassModalProps) {
  const [code, setCode] = useState('');
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('');
  const [classType, setClassType] = useState<ClassType>('Lecture');
  const [lecturer, setLecturer] = useState('');
  const [room, setRoom] = useState('');
  const [isOnline, setIsOnline] = useState(false);
  const [day, setDay] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [startTime, setStartTime] = useState('10:30');
  const [endTime, setEndTime] = useState('12:30');
  const [color, setColor] = useState(SUBJECT_COLOR_PRESETS[0].hex);
  const [conflictError, setConflictError] = useState<string | null>(null);
  const [studyPlan, setStudyPlan] = useState<StudyPlanData | null>(null);
  const [planSearch, setPlanSearch] = useState('');
  const [selectedPlanCode, setSelectedPlanCode] = useState('CUSTOM');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  useEffect(() => {
    const plan = storage.get<StudyPlanData | null>(STORAGE_KEYS.STUDY_PLAN, null);
    setStudyPlan(plan);
    setPlanSearch('');

    if (editingClass) {
      setCode(editingClass.code || '');
      setSubject(editingClass.subject);
      const matched = lookupStudyPlanSubject(editingClass.code || '', plan);
      setCategory(editingClass.category || matched?.category || '');
      setClassType(editingClass.classType || 'Lecture');
      setLecturer(editingClass.lecturer || '');
      setRoom(editingClass.room || '');
      setIsOnline(Boolean(editingClass.isOnline));
      setDay(editingClass.day);
      setStartTime(editingClass.startTime);
      setEndTime(editingClass.endTime);
      setColor(editingClass.color || SUBJECT_COLOR_PRESETS[0].hex);
      setSelectedPlanCode(matched ? matched.code : 'CUSTOM');
    } else {
      setCode('');
      setSubject('');
      setCategory('');
      setClassType('Lecture');
      setLecturer('');
      setRoom('');
      setIsOnline(false);
      setDay(0);
      setStartTime('10:30');
      setEndTime('12:30');
      setColor(SUBJECT_COLOR_PRESETS[Math.floor(Math.random() * SUBJECT_COLOR_PRESETS.length)].hex);
      setSelectedPlanCode('CUSTOM');
    }
    setConflictError(null);
  }, [editingClass, isOpen]);

  const groupedPlanSubjects = useMemo(
    () => groupStudyPlanSubjects(studyPlan, planSearch),
    [studyPlan, planSearch]
  );

  const matchedPlanSubject = useMemo(
    () => lookupStudyPlanSubject(code, studyPlan),
    [studyPlan, code]
  );

  if (!mounted || !isOpen) return null;

  const checkForCollision = (): boolean => {
    if (startTime >= endTime) {
      setConflictError('End time must be after start time.');
      return true;
    }

    const otherClasses = existingClasses.filter((c) =>
      editingClass ? c.id !== editingClass.id : true
    );

    const collision = otherClasses.find((c) => {
      if (c.day !== day) return false;
      return startTime < c.endTime && endTime > c.startTime;
    });

    if (collision) {
      setConflictError(
        `Time collision: Overlaps with "${collision.code ? collision.code + ' - ' : ''}${collision.subject}" (${collision.startTime} - ${collision.endTime}).`
      );
      return true;
    }

    setConflictError(null);
    return false;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) {
      setConflictError('Please enter subject name.');
      return;
    }
    if (!room.trim() && !isOnline) {
      setConflictError('Please enter class venue or check Online Class.');
      return;
    }

    if (checkForCollision()) {
      return;
    }

    const resolvedCategory = category.trim() || matchedPlanSubject?.category || '';

    const newEntry: ClassEntry = {
      id: editingClass ? editingClass.id : `class-${Date.now()}`,
      code: code.trim().toUpperCase(),
      subject: subject.trim(),
      classType,
      ...(resolvedCategory ? { category: resolvedCategory } : {}),
      lecturer: lecturer.trim() || 'Not Specified',
      room: isOnline ? (room.trim() || 'Online Class (MS Teams / Zoom)') : room.trim(),
      isOnline,
      day,
      startTime,
      endTime,
      color,
    };

    onSave(newEntry);
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-class-modal-title"
        className="relative w-full sm:max-w-xl max-h-[92dvh] sm:max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-card border border-b-0 sm:border-b border-border shadow-card overflow-hidden"
      >
        {/* Mobile drag handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0">
          <div className="w-10 h-1 rounded-full bg-border" />
        </div>

        {/* Pinned Header */}
        <div className="shrink-0 flex items-center justify-between px-4 py-3.5 sm:p-5 border-b border-border bg-bg/50">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-xl bg-accent/20 text-accent flex items-center justify-center font-bold">
              <BookOpen size={20} />
            </div>
            <div className="min-w-0">
              <h2 id="add-class-modal-title" className="text-base sm:text-lg font-bold text-fg truncate">
                {editingClass ? 'Edit Schedule Slot' : 'Add Class to Weekly Schedule'}
              </h2>
              <p className="text-xs text-muted truncate">Enter subject code, name, lecturer & venue</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="shrink-0 p-2 rounded-xl text-muted hover:text-fg hover:bg-card-hover transition-colors cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable Form Body + Pinned Footer */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4 text-sm">
          {conflictError && (
            <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2.5">
              <AlertTriangle size={18} className="shrink-0 text-rose-400 mt-0.5" />
              <span>{conflictError}</span>
            </div>
          )}

          {/* Study Plan Grouped Searchable Subject Dropdown */}
          {studyPlan && studyPlan.subjects.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-bg/80 border border-border space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="study-plan-subject-select"
                  className="text-xs font-bold uppercase tracking-wider text-accent flex items-center gap-1.5"
                >
                  <BookOpen size={13} />
                  <span>Select Subject from Study Plan PDF</span>
                </label>
                {matchedPlanSubject && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30">
                    {matchedPlanSubject.creditHours} Credits • {matchedPlanSubject.category} • {matchedPlanSubject.status}
                  </span>
                )}
              </div>

              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  type="text"
                  value={planSearch}
                  onChange={(e) => setPlanSearch(e.target.value)}
                  placeholder="Quick search code or subject (e.g. EHB, Security)..."
                  aria-label="Filter Study Plan subjects"
                  className="w-full pl-8 pr-20 py-2 rounded-xl bg-card border border-border focus:border-accent text-fg text-xs outline-none"
                />
                {planSearch.trim() && (
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-muted font-medium">
                    {groupedPlanSubjects.totalMatches} found
                  </span>
                )}
              </div>

              <select
                id="study-plan-subject-select"
                value={selectedPlanCode}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedPlanCode(val);
                  if (val === 'CUSTOM') return;
                  const found = studyPlan.subjects.find((s) => s.code === val);
                  if (found) {
                    setCode(found.code);
                    setSubject(found.name);
                    setCategory(found.category || '');
                    setConflictError(null);
                  }
                }}
                className="w-full max-w-full min-w-0 px-3 py-2.5 rounded-xl bg-card border border-border focus:border-accent text-fg text-xs sm:text-sm font-semibold outline-none cursor-pointer"
              >
                <option value="CUSTOM">Custom / Manual Entry (type below)</option>
                <StudyPlanOptions grouped={groupedPlanSubjects} keyPrefix="tt" />
              </select>
            </div>
          )}

          {/* Code Subject & Name Subject */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5">
                Code Subject <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. CSD 201"
                value={code}
                onChange={(e) => {
                  const nextCode = e.target.value.toUpperCase();
                  setCode(nextCode);
                  setConflictError(null);
                  const found = lookupStudyPlanSubject(nextCode, studyPlan);
                  setSelectedPlanCode(found ? found.code : 'CUSTOM');
                  if (found) {
                    setCategory(found.category || '');
                  } else if (normalizeCourseCode(nextCode) === '') {
                    setCategory('');
                  }
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg font-mono uppercase font-bold text-sm outline-none transition-colors"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5">
                Name Subject <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Data Structures & Algorithms"
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setConflictError(null);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm font-semibold placeholder:text-muted/60 outline-none transition-colors"
              />
            </div>
          </div>

          {(!studyPlan || studyPlan.subjects.length === 0) && (
            <p className="text-[11px] text-muted">
              Tip: Upload your UniKL Study Plan PDF on the Timetable page to unlock subject auto-fill dropdown.
            </p>
          )}

          {/* Class Type & Lecturer */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5">
                Class Type
              </label>
              <select
                value={classType}
                onChange={(e) => setClassType(e.target.value as ClassType)}
                className="w-full px-3 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm font-medium outline-none cursor-pointer"
              >
                {CLASS_TYPES.map((t) => (
                  <option key={t} value={t} className="bg-card text-fg">
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5 flex items-center gap-1.5">
                <User size={13} className="text-accent" /> Who is the Lecturer
              </label>
              <input
                type="text"
                placeholder="e.g. Ts. Dr. Rahim / Madam Faridah"
                value={lecturer}
                onChange={(e) => setLecturer(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm placeholder:text-muted/60 outline-none transition-colors"
              />
            </div>
          </div>

          {/* Venue & Online Mode Toggle */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold uppercase tracking-wider text-muted flex items-center gap-1.5">
                {isOnline ? <Globe size={13} className="text-sky-400" /> : <MapPin size={13} className="text-accent" />}
                {isOnline ? 'Online Platform' : 'Class Venue (F2F)'} <span className="text-rose-400">*</span>
              </label>

              {/* Online toggle */}
              <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-fg">
                <input
                  type="checkbox"
                  checked={isOnline}
                  onChange={(e) => {
                    setIsOnline(e.target.checked);
                    if (e.target.checked && !room) {
                      setRoom('Online Class (MS Teams)');
                    }
                  }}
                  className="rounded border-border text-accent focus:ring-accent"
                />
                <span className={isOnline ? 'text-accent font-bold' : 'text-muted font-bold'}>
                  {isOnline ? '🌐 Online Class' : '🏫 F2F Class'}
                </span>
              </label>
            </div>

            <div className="relative">
              <input
                type="text"
                placeholder={isOnline ? 'e.g. Online Class (MS Teams / Zoom)' : 'e.g. 0.17 Lecture Theatre / Lab 4'}
                value={room}
                onChange={(e) => {
                  setRoom(e.target.value);
                  setConflictError(null);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm placeholder:text-muted/60 outline-none transition-colors"
              />
            </div>
          </div>

          {/* Day & Time Slots */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5">
                Day of Week
              </label>
              <select
                value={day}
                onChange={(e) => {
                  setDay(Number(e.target.value) as 0 | 1 | 2 | 3 | 4);
                  setConflictError(null);
                }}
                className="w-full px-3 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm font-semibold outline-none cursor-pointer"
              >
                {DAYS.map((d) => (
                  <option key={d.value} value={d.value} className="bg-card text-fg">
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5 flex items-center gap-1">
                <Clock size={12} /> Start Time
              </label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => {
                  setStartTime(e.target.value);
                  setConflictError(null);
                }}
                className="w-full px-3 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm font-mono outline-none transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5 flex items-center gap-1">
                <Clock size={12} /> End Time
              </label>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => {
                  setEndTime(e.target.value);
                  setConflictError(null);
                }}
                className="w-full px-3 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm font-mono outline-none transition-colors"
              />
            </div>
          </div>

          {/* Subject Color Theme & Custom Picture-4 Style Picker */}
          <SubjectColorPicker value={color} onChange={setColor} />

          </div>

          {/* Pinned Actions Footer */}
          <div className="shrink-0 px-4 sm:px-6 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] sm:pb-4 border-t border-border bg-card flex items-center justify-between gap-2">
            {editingClass && onDelete ? (
              <button
                type="button"
                onClick={() => {
                  onDelete(editingClass.id);
                  onClose();
                }}
                className="min-h-[44px] px-3 sm:px-4 py-2 rounded-xl text-xs font-bold text-rose-400 hover:bg-rose-500/10 transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>Delete</span>
                <span className="hidden sm:inline"> Slot</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-3.5 sm:px-5 py-2 rounded-xl text-xs font-semibold text-muted hover:text-fg hover:bg-card-hover transition-colors whitespace-nowrap cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-4 sm:px-6 py-2 rounded-xl text-xs font-bold bg-accent text-accent-fg hover:opacity-90 shadow-glow transition-all whitespace-nowrap cursor-pointer"
              >
                {editingClass ? (
                  <>
                    <span className="sm:hidden">Save</span>
                    <span className="hidden sm:inline">Save Changes</span>
                  </>
                ) : (
                  <>
                    <span className="sm:hidden">Save</span>
                    <span className="hidden sm:inline">Add to Schedule</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import { TimetableGrid } from '@/components/Timetable/TimetableGrid';
import { DEFAULT_TIMETABLE, storage, STORAGE_KEYS } from '@/lib/storage';
import { ClassEntry } from '@/lib/types';
import { useAuth } from '@/components/Auth/AuthProvider';
import {
  loadAndMergeClasses,
  syncRecordDelete,
  syncRecordUpsert,
  syncReplaceAll,
} from '@/lib/cloudSync';
import { RotateCcw } from 'lucide-react';

export default function TimetablePage() {
  const [classes, setClasses] = useState<ClassEntry[]>(DEFAULT_TIMETABLE);
  const { user } = useAuth();

  useEffect(() => {
    const loadClasses = async () => {
      const merged = await loadAndMergeClasses(user?.id);
      setClasses(merged);
    };

    void loadClasses();

    const handleUpdate = () => {
      setClasses(storage.get<ClassEntry[]>(STORAGE_KEYS.TIMETABLE, DEFAULT_TIMETABLE));
    };
    window.addEventListener('dashboard_storage_update', handleUpdate);
    return () => window.removeEventListener('dashboard_storage_update', handleUpdate);
  }, [user]);

  const handleSaveClass = async (updatedClass: ClassEntry) => {
    const stamped: ClassEntry = { ...updatedClass, updatedAt: new Date().toISOString() };
    const exists = classes.some((c) => c.id === stamped.id);
    const next = exists
      ? classes.map((c) => (c.id === stamped.id ? stamped : c))
      : [...classes, stamped];

    setClasses(next);
    storage.set(STORAGE_KEYS.TIMETABLE, next);
    await syncRecordUpsert('classes', stamped, user?.id);
  };

  const handleDeleteClass = async (id: string) => {
    const next = classes.filter((c) => c.id !== id);
    setClasses(next);
    storage.set(STORAGE_KEYS.TIMETABLE, next);
    await syncRecordDelete('classes', id, user?.id);
  };

  const handleResetToDefault = () => {
    if (window.confirm('Reset timetable back to UniKL sample schedule?')) {
      const ts = new Date().toISOString();
      const stamped = DEFAULT_TIMETABLE.map((c) => ({ ...c, updatedAt: ts }));
      setClasses(stamped);
      storage.set(STORAGE_KEYS.TIMETABLE, stamped);
      void syncReplaceAll('classes', stamped, user?.id);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      <TimetableGrid
        classes={classes}
        onSaveClass={handleSaveClass}
        onDeleteClass={handleDeleteClass}
      />

      <div className="flex justify-end">
        <button
          onClick={handleResetToDefault}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-muted hover:text-fg font-semibold transition-colors"
        >
          <RotateCcw size={14} />
          <span>Reset Sample Timetable</span>
        </button>
      </div>
    </div>
  );
}

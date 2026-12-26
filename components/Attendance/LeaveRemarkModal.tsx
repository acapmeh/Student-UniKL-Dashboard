'use client';

import React, { useEffect, useState } from 'react';
import {
  X,
  Calendar,
  Clock,
  User,
  CheckCircle2,
  FileText,
  Save,
} from 'lucide-react';
import { AttendanceRecord, AttendanceStatus } from '@/lib/types';
import {
  buildAttendanceRecordId,
  formatAttendanceDisplayDate,
  ScheduledClassSession,
} from '@/lib/attendanceHelper';
import { formatTimeRange12h } from '@/lib/timeUtils';

export interface LeaveRemarkModalProps {
  isOpen: boolean;
  session: ScheduledClassSession | null;
  existingRecord?: AttendanceRecord | null;
  onClose: () => void;
  onSave: (record: AttendanceRecord) => void;
}

const STATUS_OPTIONS: {
  value: AttendanceStatus;
  label: string;
  hint: string;
}[] = [
  { value: 'Present', label: 'Present', hint: 'Attended on time' },
  { value: 'Late', label: 'Late', hint: 'Counts as attended' },
  { value: 'Medical Leave', label: 'Medical Leave', hint: 'MC / excused (attended)' },
  { value: 'Absent', label: 'Absent', hint: 'Reduces percentage' },
  { value: 'Cancelled', label: 'Cancelled', hint: 'Excluded from total held' },
];

function getStatusPillClass(status: AttendanceStatus, active: boolean): string {
  if (!active) {
    return 'bg-bg hover:bg-card-hover border-border text-fg';
  }
  switch (status) {
    case 'Present':
      return 'bg-emerald-500/20 border-emerald-500 text-emerald-700 dark:text-emerald-300';
    case 'Late':
      return 'bg-amber-500/20 border-amber-500 text-amber-800 dark:text-amber-300';
    case 'Medical Leave':
      return 'bg-sky-500/20 border-sky-500 text-sky-700 dark:text-sky-300';
    case 'Absent':
      return 'bg-rose-500/20 border-rose-500 text-rose-700 dark:text-rose-300';
    case 'Cancelled':
      return 'bg-card-hover border-accent text-accent';
  }
}

export function LeaveRemarkModal({
  isOpen,
  session,
  existingRecord,
  onClose,
  onSave,
}: LeaveRemarkModalProps) {
  const [status, setStatus] = useState<AttendanceStatus>('Medical Leave');
  const [remark, setRemark] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setStatus(existingRecord?.status ?? 'Medical Leave');
    setRemark(existingRecord?.remark ?? '');
  }, [isOpen, existingRecord, session]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !session) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedRemark = remark.trim();
    const nowIso = new Date().toISOString();

    const source: AttendanceRecord['source'] =
      status === 'Medical Leave'
        ? 'leave'
        : existingRecord?.source === 'qr' && existingRecord.status === status
          ? 'qr'
          : 'manual';

    const updated: AttendanceRecord = {
      id:
        existingRecord?.id ||
        buildAttendanceRecordId(session.classId, session.sessionDate),
      classId: session.classId,
      courseCode: session.courseCode,
      subject: session.subject,
      lecturer: session.lecturer,
      classType: session.classType,
      room: session.room,
      sessionDate: session.sessionDate,
      startTime: session.startTime,
      endTime: session.endTime,
      status,
      source,
      qrFingerprint: existingRecord?.qrFingerprint,
      remark: trimmedRemark || undefined,
      scannedAt: existingRecord?.scannedAt,
      scanLat: existingRecord?.scanLat,
      scanLng: existingRecord?.scanLng,
      scanAccuracyM: existingRecord?.scanAccuracyM,
      scanLocationStatus: existingRecord?.scanLocationStatus,
      scanLocationLabel: existingRecord?.scanLocationLabel,
      scanCampusName: existingRecord?.scanCampusName,
      scanDistanceM: existingRecord?.scanDistanceM,
      scanLocationAt: existingRecord?.scanLocationAt,
      updatedAt: nowIso,
    };

    onSave(updated);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="leave-remark-modal-title"
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-3xl bg-card border border-border shadow-card overflow-hidden flex flex-col max-h-[88dvh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-accent">
              Update Session &amp; Apply Leave
            </p>
            <h2
              id="leave-remark-modal-title"
              className="text-base sm:text-lg font-extrabold text-fg truncate"
            >
              {session.courseCode} — {session.subject}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close session editor"
            className="p-2 rounded-xl bg-bg hover:bg-card-hover border border-border text-muted hover:text-fg transition-colors shrink-0 cursor-pointer"
          >
            <X size={18} aria-hidden={true} />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-5 overflow-y-auto">
          {/* Session summary pill */}
          <div className="p-3.5 rounded-2xl bg-bg/75 border border-border grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="flex items-center gap-2 text-fg font-semibold min-w-0">
              <Calendar size={14} className="text-accent shrink-0" aria-hidden={true} />
              <span className="truncate">
                {formatAttendanceDisplayDate(session.sessionDate)}
              </span>
            </div>
            <div className="flex items-center gap-2 text-fg font-semibold min-w-0">
              <Clock size={14} className="text-accent shrink-0" aria-hidden={true} />
              <span className="truncate">
                {formatTimeRange12h(session.startTime, session.endTime)}
              </span>
            </div>
            {session.lecturer && (
              <div className="flex items-center gap-2 text-muted font-medium sm:col-span-2 min-w-0">
                <User size={14} className="text-muted shrink-0" aria-hidden={true} />
                <span className="truncate">{session.lecturer}</span>
              </div>
            )}
          </div>

          {/* Status selection */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-muted mb-2.5">
              Attendance Status
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {STATUS_OPTIONS.map((opt) => {
                const active = status === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setStatus(opt.value)}
                    aria-pressed={active}
                    className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${getStatusPillClass(
                      opt.value,
                      active
                    )}`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold leading-tight">
                        {opt.label}
                      </p>
                      <p className="text-[11px] opacity-80 leading-tight mt-0.5">
                        {opt.hint}
                      </p>
                    </div>
                    {active && (
                      <CheckCircle2
                        size={16}
                        className="shrink-0"
                        aria-hidden={true}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Remark */}
          <div>
            <label
              htmlFor="attendance-leave-remark"
              className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted mb-2"
            >
              <FileText size={13} className="text-accent" aria-hidden={true} />
              <span>Reason / Remark (Optional)</span>
            </label>
            <textarea
              id="attendance-leave-remark"
              rows={3}
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
              placeholder="e.g. MC clinic slip submitted on UniKL Link"
              className="w-full px-3.5 py-2.5 rounded-xl bg-bg border border-border text-sm text-fg placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-accent resize-none"
            />
          </div>

          {/* Actions */}
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-bg hover:bg-card-hover border border-border text-fg font-semibold text-sm transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-accent text-accent-fg font-bold text-sm hover:opacity-95 transition-opacity shadow-glow cursor-pointer"
            >
              <Save size={16} aria-hidden={true} />
              <span>Save Attendance</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

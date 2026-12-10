'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import * as QRCode from 'qrcode';
import {
  X,
  QrCode,
  Download,
  ScanLine,
  Calendar,
  Clock,
  User,
  CalendarPlus,
} from 'lucide-react';
import { ClassEntry } from '@/lib/types';
import {
  buildTestQrPayload,
  formatAttendanceDisplayDate,
} from '@/lib/attendanceHelper';
import { formatTimeRange12h } from '@/lib/timeUtils';

export interface TestQrModalProps {
  isOpen: boolean;
  classes: ClassEntry[];
  onClose: () => void;
  onSimulateScan: (qrPayload: string) => void;
}

function getTodayLocalYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function TestQrModal({
  isOpen,
  classes,
  onClose,
  onSimulateScan,
}: TestQrModalProps) {
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [sessionDate, setSessionDate] = useState<string>(() => getTodayLocalYmd());
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrError, setQrError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSessionDate(getTodayLocalYmd());
    if (classes.length > 0) {
      setSelectedClassId((prev) =>
        prev && classes.some((c) => c.id === prev) ? prev : classes[0].id
      );
    } else {
      setSelectedClassId('');
    }
  }, [isOpen, classes]);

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

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) ?? classes[0] ?? null,
    [classes, selectedClassId]
  );

  const payload = useMemo(() => {
    if (!selectedClass || !sessionDate) return '';
    return buildTestQrPayload(selectedClass, sessionDate);
  }, [selectedClass, sessionDate]);

  useEffect(() => {
    if (!isOpen || !payload) {
      setQrDataUrl('');
      return;
    }

    let cancelled = false;
    setQrError(null);

    QRCode.toDataURL(payload, {
      width: 280,
      margin: 3,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#081226',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) {
          setQrDataUrl(url);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setQrError(
            err instanceof Error ? err.message : 'Unable to generate test QR code.'
          );
          setQrDataUrl('');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, payload]);

  if (!isOpen) return null;

  const downloadFilename = selectedClass
    ? `unikl-qr-${selectedClass.code.replace(/\s+/g, '')}-${sessionDate}.png`
    : `unikl-qr-${sessionDate}.png`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="test-qr-modal-title"
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-3xl bg-card border border-border shadow-card overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-accent/15 text-accent shrink-0">
              <QrCode size={18} aria-hidden={true} />
            </div>
            <div className="min-w-0">
              <h2
                id="test-qr-modal-title"
                className="text-base sm:text-lg font-extrabold text-fg truncate"
              >
                Test QR Code Generator
              </h2>
              <p className="text-xs text-muted truncate">
                Generate or simulate a class attendance QR
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close test QR modal"
            className="p-2 rounded-xl bg-bg hover:bg-card-hover border border-border text-muted hover:text-fg transition-colors shrink-0 cursor-pointer"
          >
            <X size={18} aria-hidden={true} />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {!selectedClass ? (
            <div className="p-6 rounded-2xl bg-bg border border-border text-center space-y-3">
              <CalendarPlus
                size={28}
                className="mx-auto text-accent"
                aria-hidden={true}
              />
              <p className="text-sm font-bold text-fg">No classes in timetable yet</p>
              <p className="text-xs text-muted">
                Add at least one class in your timetable before generating a Test QR code.
              </p>
              <Link
                href="/timetable/"
                onClick={onClose}
                className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-accent text-accent-fg font-bold text-xs"
              >
                Go to Timetable
              </Link>
            </div>
          ) : (
            <>
              {/* Selectors */}
              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label
                    htmlFor="test-qr-class-select"
                    className="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1.5"
                  >
                    Class Session
                  </label>
                  <select
                    id="test-qr-class-select"
                    value={selectedClass.id}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                    className="w-full min-w-0 px-3 py-2.5 rounded-xl bg-bg border border-border text-xs sm:text-sm font-semibold text-fg focus:outline-none focus:ring-2 focus:ring-accent"
                  >
                    {classes.map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.code} — {entry.subject} ({entry.classType || 'Lecture'},{' '}
                        {formatTimeRange12h(entry.startTime, entry.endTime)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="test-qr-date-input"
                    className="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1.5"
                  >
                    Session Date
                  </label>
                  <input
                    id="test-qr-date-input"
                    type="date"
                    value={sessionDate}
                    onChange={(e) => setSessionDate(e.target.value)}
                    className="w-full min-w-0 px-3 py-2 rounded-xl bg-bg border border-border text-xs sm:text-sm font-semibold text-fg focus:outline-none focus:ring-2 focus:ring-accent"
                  />
                </div>
              </div>

              {/* Crisp white-padded QR preview */}
              <div className="flex flex-col items-center justify-center p-4 rounded-2xl bg-bg/70 border border-border">
                {qrError ? (
                  <p className="text-xs text-rose-500 font-semibold py-10 text-center">
                    {qrError}
                  </p>
                ) : qrDataUrl ? (
                  <div className="bg-white p-3 rounded-2xl shadow-sm border border-black/10">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qrDataUrl}
                      alt={`QR code for ${selectedClass.code} on ${sessionDate}`}
                      className="w-48 h-48 sm:w-56 sm:h-56 object-contain block"
                    />
                  </div>
                ) : (
                  <div className="w-48 h-48 sm:w-56 sm:h-56 rounded-2xl bg-card animate-pulse flex items-center justify-center text-xs text-muted">
                    Generating QR...
                  </div>
                )}

                {/* Details below QR */}
                <div className="mt-4 w-full text-center space-y-1">
                  <p className="text-xs font-extrabold text-accent uppercase tracking-wider">
                    {selectedClass.code}
                  </p>
                  <p className="text-sm font-bold text-fg break-words">
                    {selectedClass.subject}
                  </p>
                  <div className="pt-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-muted">
                    <span className="inline-flex items-center gap-1">
                      <User size={12} aria-hidden={true} />
                      <span>{selectedClass.lecturer || 'Lecturer'}</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock size={12} aria-hidden={true} />
                      <span>
                        {formatTimeRange12h(
                          selectedClass.startTime,
                          selectedClass.endTime
                        )}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar size={12} aria-hidden={true} />
                      <span>{formatAttendanceDisplayDate(sessionDate)}</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Action buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                {qrDataUrl ? (
                  <a
                    href={qrDataUrl}
                    download={downloadFilename}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-bg hover:bg-card-hover border border-border text-fg font-semibold text-xs sm:text-sm transition-colors"
                  >
                    <Download size={15} className="text-accent" aria-hidden={true} />
                    <span>Download QR PNG</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-bg border border-border text-muted font-semibold text-xs sm:text-sm opacity-60"
                  >
                    <Download size={15} aria-hidden={true} />
                    <span>Download QR PNG</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={!payload}
                  onClick={() => {
                    if (payload) {
                      onSimulateScan(payload);
                    }
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-accent text-accent-fg font-bold text-xs sm:text-sm hover:opacity-95 transition-opacity shadow-glow disabled:opacity-50 cursor-pointer"
                >
                  <ScanLine size={15} aria-hidden={true} />
                  <span>Simulate Scan Now</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

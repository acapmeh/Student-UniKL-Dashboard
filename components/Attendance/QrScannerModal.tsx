'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import jsQR from 'jsqr';
import {
  X,
  Camera,
  CameraOff,
  ImageUp,
  Zap,
  QrCode,
  Loader2,
} from 'lucide-react';
import { AttendanceRecord, ClassEntry } from '@/lib/types';
import {
  buildAttendanceRecordId,
  buildTestQrPayload,
  matchQrToTimetable,
  parseQrAttendancePayload,
  QrTimetableMatchResult,
} from '@/lib/attendanceHelper';
import { getClassTimingStatus } from '@/lib/timeUtils';
import {
  playNotificationSound,
  shouldPlayNotificationSound,
  unlockNotificationSound,
} from '@/lib/notificationSound';
import { usePwa } from '@/components/PWA/PwaProvider';
import { AttendanceResultCard } from './AttendanceResultCard';

interface BarcodeDetectorLike {
  detect(source: ImageBitmapSource): Promise<Array<{ rawValue?: string }>>;
}

interface BarcodeDetectorConstructorLike {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
}

export interface QrScannerModalProps {
  isOpen: boolean;
  classes: ClassEntry[];
  initialQrText?: string | null;
  onClose: () => void;
  onRecordAttendance: (
    record: AttendanceRecord,
    replaceRecordId?: string
  ) => void;
  onOpenTestQr?: () => void;
}

type ScanOutcomeState =
  | {
      kind: 'result';
      outcome: 'success' | 'error';
      record: AttendanceRecord | null;
      matchResult: QrTimetableMatchResult | null;
      errorReason?: string;
      rawQrText?: string;
    }
  | null;

function getTodayLocalYmd(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function pickDemoClass(classes: ClassEntry[]): ClassEntry | null {
  if (classes.length === 0) return null;
  const now = new Date();
  const live = classes.find((c) => getClassTimingStatus(c, now).isLive);
  if (live) return live;
  const upcoming = classes.find((c) => getClassTimingStatus(c, now).isStartingSoon);
  if (upcoming) return upcoming;
  const jsDay = now.getDay();
  const mondayBased = jsDay === 0 ? 6 : jsDay - 1;
  const todayClass =
    mondayBased <= 4 ? classes.find((c) => c.day === mondayBased) : undefined;
  return todayClass || classes[0];
}

function buildQrAttendanceRecord(
  entry: ClassEntry,
  sessionDate: string,
  fingerprint: string
): AttendanceRecord {
  const nowIso = new Date().toISOString();
  return {
    id: buildAttendanceRecordId(entry.id, sessionDate),
    classId: entry.id,
    courseCode: entry.code,
    subject: entry.subject,
    lecturer: entry.lecturer,
    classType: entry.classType,
    room: entry.room,
    sessionDate,
    startTime: entry.startTime,
    endTime: entry.endTime,
    status: 'Present',
    source: 'qr',
    qrFingerprint: fingerprint || undefined,
    scannedAt: nowIso,
    updatedAt: nowIso,
  };
}

export function QrScannerModal({
  isOpen,
  classes,
  initialQrText,
  onClose,
  onRecordAttendance,
  onOpenTestQr,
}: QrScannerModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const { notificationPrefs } = usePwa();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const isDecodingFrameRef = useRef(false);
  const detectorRef = useRef<BarcodeDetectorLike | null>(null);
  const detectorDisabledRef = useRef(false);
  const handledScanRef = useRef(false);

  const [cameraStatus, setCameraStatus] = useState<
    'starting' | 'active' | 'unavailable'
  >('starting');
  const [cameraMessage, setCameraMessage] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ScanOutcomeState>(null);
  const [scannerEpoch, setScannerEpoch] = useState(0);

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    isDecodingFrameRef.current = false;
  }, []);

  const handleClose = useCallback(() => {
    stopCamera();
    onClose();
  }, [stopCamera, onClose]);

  const processDecodedQrText = useCallback(
    (rawText: string) => {
      if (handledScanRef.current) return;
      handledScanRef.current = true;
      stopCamera();

      const parsed = parseQrAttendancePayload(rawText);
      const matchResult = matchQrToTimetable(parsed, classes, new Date());

      if (matchResult.matched && matchResult.entry) {
        const record = buildQrAttendanceRecord(
          matchResult.entry,
          matchResult.sessionDate,
          matchResult.fingerprint
        );

        if (shouldPlayNotificationSound(notificationPrefs)) {
          void playNotificationSound();
        }

        onRecordAttendance(record);
        setScanResult({
          kind: 'result',
          outcome: 'success',
          record,
          matchResult,
          rawQrText: rawText,
        });
        return;
      }

      const reason =
        parsed.kind === 'invalid'
          ? parsed.reason
          : matchResult.matchReason === 'manual-select-required'
            ? classes.length === 0
              ? 'No classes found in your timetable yet. Add your timetable classes or select a class manually.'
              : 'No scheduled classes found for today to auto-match this UniKL QR token. Pick your replacement class below or try again.'
            : String(matchResult.matchReason || 'Could not match QR code to a class.');

      setScanResult({
        kind: 'result',
        outcome: 'error',
        record: null,
        matchResult,
        errorReason: reason,
        rawQrText: rawText,
      });
    },
    [classes, notificationPrefs, onRecordAttendance, stopCamera]
  );

  // Escape key handler
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleClose]);

  // Reset & start camera (or process initialQrText) when modal opens
  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setScanResult(null);
      setScannerEpoch(0);
      handledScanRef.current = false;
      return;
    }

    handledScanRef.current = false;

    if (initialQrText && scannerEpoch === 0) {
      processDecodedQrText(initialQrText);
      return;
    }

    let cancelled = false;
    setScanResult(null);
    setCameraStatus('starting');
    setCameraMessage(null);

    const startScanner = async () => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        if (!cancelled) {
          setCameraStatus('unavailable');
          setCameraMessage(
            'Camera unavailable — upload a QR photo or use Test QR / Quick Demo Scan below.'
          );
        }
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });

        if (cancelled || handledScanRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          try {
            await video.play();
          } catch {
            // AutoPlay muted playsInline usually resolves; ignore transient abort
          }
        }

        if (cancelled || handledScanRef.current) {
          stopCamera();
          return;
        }

        setCameraStatus('active');

        // Prepare native BarcodeDetector fast-path if supported
        if (!detectorDisabledRef.current && !detectorRef.current) {
          const DetectorCtor = (
            window as unknown as {
              BarcodeDetector?: BarcodeDetectorConstructorLike;
            }
          ).BarcodeDetector;
          if (DetectorCtor) {
            try {
              detectorRef.current = new DetectorCtor({ formats: ['qr_code'] });
            } catch {
              detectorDisabledRef.current = true;
              detectorRef.current = null;
            }
          } else {
            detectorDisabledRef.current = true;
          }
        }

        const scanFrame = async () => {
          if (
            cancelled ||
            handledScanRef.current ||
            isDecodingFrameRef.current
          ) {
            return;
          }
          const videoEl = videoRef.current;
          if (
            !videoEl ||
            videoEl.readyState < HTMLMediaElement.HAVE_ENOUGH_DATA ||
            videoEl.videoWidth === 0 ||
            videoEl.videoHeight === 0
          ) {
            return;
          }

          isDecodingFrameRef.current = true;
          try {
            // 1. Native BarcodeDetector fast-path
            if (detectorRef.current && !detectorDisabledRef.current) {
              try {
                const barcodes = await detectorRef.current.detect(videoEl);
                const first = barcodes.find(
                  (b) => typeof b.rawValue === 'string' && b.rawValue.trim().length > 0
                );
                if (first?.rawValue) {
                  processDecodedQrText(first.rawValue);
                  return;
                }
              } catch {
                // Disable failing BarcodeDetector and fall through to jsQR
                detectorDisabledRef.current = true;
                detectorRef.current = null;
              }
            }

            // 2. Canvas + jsQR fallback (works reliably on iOS Safari & Android Chrome)
            let canvas = canvasRef.current;
            if (!canvas) {
              canvas = document.createElement('canvas');
              canvasRef.current = canvas;
            }

            const maxDim = 720;
            const scale = Math.min(
              1,
              maxDim / Math.max(videoEl.videoWidth, videoEl.videoHeight)
            );
            const targetW = Math.max(1, Math.round(videoEl.videoWidth * scale));
            const targetH = Math.max(1, Math.round(videoEl.videoHeight * scale));

            if (canvas.width !== targetW || canvas.height !== targetH) {
              canvas.width = targetW;
              canvas.height = targetH;
            }

            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (!ctx) return;

            ctx.drawImage(videoEl, 0, 0, targetW, targetH);
            const imageData = ctx.getImageData(0, 0, targetW, targetH);
            const decoded = jsQR(imageData.data, targetW, targetH, {
              inversionAttempts: 'attemptBoth',
            });

            if (decoded && decoded.data) {
              processDecodedQrText(decoded.data);
            }
          } finally {
            isDecodingFrameRef.current = false;
          }
        };

        scanTimerRef.current = window.setInterval(() => {
          void scanFrame();
        }, 150);
      } catch {
        if (!cancelled) {
          setCameraStatus('unavailable');
          setCameraMessage(
            'Camera unavailable — upload a QR photo or use Test QR / Quick Demo Scan below.'
          );
        }
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [isOpen, initialQrText, scannerEpoch, processDecodedQrText, stopCamera]);

  const handleUploadQrImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    unlockNotificationSound();

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        const maxDim = 1200;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          handledScanRef.current = true;
          stopCamera();
          setScanResult({
            kind: 'result',
            outcome: 'error',
            record: null,
            matchResult: null,
            errorReason: 'Unable to process the uploaded image in this browser.',
          });
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const imageData = ctx.getImageData(0, 0, width, height);
        const decoded = jsQR(imageData.data, width, height, {
          inversionAttempts: 'attemptBoth',
        });

        if (decoded && decoded.data) {
          processDecodedQrText(decoded.data);
        } else {
          handledScanRef.current = true;
          stopCamera();
          setScanResult({
            kind: 'result',
            outcome: 'error',
            record: null,
            matchResult: null,
            errorReason:
              'No QR code detected in that image. Crop closer to the QR code or try Quick Demo Scan.',
          });
        }
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      handledScanRef.current = true;
      stopCamera();
      setScanResult({
        kind: 'result',
        outcome: 'error',
        record: null,
        matchResult: null,
        errorReason: 'Could not load that image file. Please select a valid PNG or JPG.',
      });
    };

    img.src = objectUrl;
  };

  const handleQuickDemoScan = () => {
    unlockNotificationSound();
    const demoClass = pickDemoClass(classes);
    if (!demoClass) {
      handledScanRef.current = true;
      stopCamera();
      setScanResult({
        kind: 'result',
        outcome: 'error',
        record: null,
        matchResult: null,
        errorReason:
          'Your timetable has no classes yet. Add a class in Timetable first to run Quick Demo Scan.',
      });
      return;
    }

    const payload = buildTestQrPayload(demoClass, getTodayLocalYmd());
    processDecodedQrText(payload);
  };

  const handleSwitchSubject = (nextClass: ClassEntry) => {
    if (!scanResult) return;
    const prevRecord = scanResult.record;
    const sessionDate =
      prevRecord?.sessionDate ||
      scanResult.matchResult?.sessionDate ||
      getTodayLocalYmd();
    const fingerprint =
      prevRecord?.qrFingerprint || scanResult.matchResult?.fingerprint || '';

    const nextRecord = buildQrAttendanceRecord(nextClass, sessionDate, fingerprint);
    const replaceId =
      prevRecord && prevRecord.id !== nextRecord.id ? prevRecord.id : undefined;

    if (shouldPlayNotificationSound(notificationPrefs)) {
      void playNotificationSound();
    }

    onRecordAttendance(nextRecord, replaceId);
    setScanResult({
      kind: 'result',
      outcome: 'success',
      record: nextRecord,
      matchResult: scanResult.matchResult
        ? {
            ...scanResult.matchResult,
            matched: true,
            entry: nextClass,
          }
        : null,
      rawQrText: scanResult.rawQrText,
    });
  };

  const handleTryAgain = () => {
    handledScanRef.current = false;
    setScanResult(null);
    setScannerEpoch((e) => e + 1);
  };

  const demoPreviewClass = useMemo(() => pickDemoClass(classes), [classes]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-scanner-modal-title"
      className="fixed inset-0 z-[60] bg-bg text-fg flex flex-col overflow-hidden"
    >
      {/* Top Bar */}
      <header className="shrink-0 px-4 sm:px-6 py-3.5 bg-card border-b border-border flex items-center justify-between gap-3 pt-[max(0.875rem,env(safe-area-inset-top,0px))]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-xl bg-accent/15 text-accent shrink-0">
            <QrCode size={18} aria-hidden={true} />
          </div>
          <div className="min-w-0">
            <h2
              id="qr-scanner-modal-title"
              className="text-sm sm:text-base font-extrabold text-fg truncate"
            >
              Self-Attendance QR Scanner
            </h2>
            <p className="text-[11px] sm:text-xs text-muted truncate">
              Scan lecturer QR or upload / simulate a class QR
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleClose}
          aria-label="Close QR scanner"
          className="p-2 rounded-xl bg-bg hover:bg-card-hover border border-border text-muted hover:text-fg transition-colors shrink-0 cursor-pointer"
        >
          <X size={20} aria-hidden={true} />
        </button>
      </header>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] flex flex-col items-center justify-center">
        {scanResult ? (
          <div className="w-full max-w-md my-auto">
            <AttendanceResultCard
              outcome={scanResult.outcome}
              record={scanResult.record}
              matchReason={scanResult.matchResult?.matchReason}
              errorReason={scanResult.errorReason}
              rawQrText={scanResult.rawQrText}
              classes={classes}
              candidates={scanResult.matchResult?.candidates ?? []}
              onSwitchSubject={handleSwitchSubject}
              onDone={handleClose}
              onTryAgain={handleTryAgain}
            />
          </div>
        ) : (
          <div className="w-full max-w-lg mx-auto space-y-4 my-auto">
            {/* Viewfinder Frame */}
            <div className="relative w-full aspect-[4/3] sm:aspect-video max-h-[50vh] rounded-3xl overflow-hidden bg-black border border-border shadow-card flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className={`w-full h-full object-cover ${
                  cameraStatus === 'active' ? 'opacity-100' : 'opacity-0'
                }`}
              />

              {/* Camera starting overlay */}
              {cameraStatus === 'starting' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-card/95 text-fg p-5 text-center">
                  <Loader2
                    size={28}
                    className="animate-spin text-accent"
                    aria-hidden={true}
                  />
                  <p className="text-sm font-bold">Requesting rear camera...</p>
                  <p className="text-xs text-muted max-w-xs">
                    Allow camera access when prompted, or use the Upload / Quick Demo Scan controls below.
                  </p>
                </div>
              )}

              {/* Camera unavailable overlay */}
              {cameraStatus === 'unavailable' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-card text-fg p-6 text-center">
                  <div className="w-12 h-12 rounded-2xl bg-accent/15 text-accent flex items-center justify-center">
                    <CameraOff size={24} aria-hidden={true} />
                  </div>
                  <p className="text-sm sm:text-base font-extrabold text-fg">
                    Camera Unavailable
                  </p>
                  <p className="text-xs sm:text-sm text-muted max-w-sm leading-relaxed">
                    {cameraMessage ||
                      'Camera unavailable — upload a QR photo or use Test QR / Quick Demo Scan below.'}
                  </p>
                </div>
              )}

              {/* UniKL-inspired 4-corner scanner viewfinder + animated scan beam */}
              {cameraStatus === 'active' && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center justify-center p-6"
                >
                  <div className="relative w-52 h-52 sm:w-60 sm:h-60 max-w-full max-h-full">
                    {/* Subtle vignette frame */}
                    <div className="absolute inset-0 rounded-2xl border border-white/20 shadow-[0_0_0_9999px_rgba(8,18,38,0.42)]" />

                    {/* 4 UniKL accent corners */}
                    <span className="absolute -top-0.5 -left-0.5 w-8 h-8 border-t-4 border-l-4 border-accent rounded-tl-xl" />
                    <span className="absolute -top-0.5 -right-0.5 w-8 h-8 border-t-4 border-r-4 border-accent rounded-tr-xl" />
                    <span className="absolute -bottom-0.5 -left-0.5 w-8 h-8 border-b-4 border-l-4 border-accent rounded-bl-xl" />
                    <span className="absolute -bottom-0.5 -right-0.5 w-8 h-8 border-b-4 border-r-4 border-accent rounded-br-xl" />

                    {/* Animated scan beam */}
                    {prefersReducedMotion ? (
                      <div className="absolute left-3 right-3 top-1/2 -translate-y-1/2 h-0.5 bg-accent shadow-[0_0_12px_var(--color-accent)]" />
                    ) : (
                      <motion.div
                        className="absolute left-3 right-3 top-0 h-0.5 bg-accent shadow-[0_0_14px_var(--color-accent)]"
                        animate={{ y: [14, 196, 14] }}
                        transition={{
                          duration: 2.2,
                          repeat: Infinity,
                          ease: 'easeInOut',
                        }}
                      />
                    )}
                  </div>
                </div>
              )}

              {/* Live camera indicator badge */}
              {cameraStatus === 'active' && (
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/70 text-white text-[11px] font-semibold flex items-center gap-1.5 backdrop-blur-sm whitespace-nowrap">
                  <Camera size={12} className="text-accent" aria-hidden={true} />
                  <span>Align QR code inside frame</span>
                </div>
              )}
            </div>

            {/* Fallback & Demo Controls */}
            <div className="rounded-3xl bg-card border border-border p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-muted">
                  Alternative &amp; Demo Options
                </p>
                {onOpenTestQr && (
                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      onOpenTestQr();
                    }}
                    className="text-xs font-bold text-accent hover:underline cursor-pointer"
                  >
                    Open Test QR Generator
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* Upload QR Image */}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadQrImage}
                  className="sr-only"
                  aria-label="Upload QR Image"
                />
                <button
                  type="button"
                  onClick={() => {
                    unlockNotificationSound();
                    fileInputRef.current?.click();
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-bg hover:bg-card-hover border border-border text-fg font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
                >
                  <ImageUp size={16} className="text-accent shrink-0" aria-hidden={true} />
                  <span>Upload QR Image</span>
                </button>

                {/* Quick Demo Scan */}
                <button
                  type="button"
                  onClick={handleQuickDemoScan}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-accent text-accent-fg font-bold text-xs sm:text-sm hover:opacity-95 transition-opacity shadow-glow cursor-pointer"
                >
                  <Zap size={16} className="shrink-0" aria-hidden={true} />
                  <span>Quick Demo Scan</span>
                </button>
              </div>

              {demoPreviewClass && (
                <p className="text-[11px] text-muted text-center">
                  Quick Demo Scan will check you into{' '}
                  <span className="font-bold text-fg">{demoPreviewClass.code}</span> —{' '}
                  {demoPreviewClass.subject}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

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
  ZoomIn,
  ZoomOut,
  Flashlight,
  FlashlightOff,
} from 'lucide-react';
import { AttendanceRecord, ClassEntry } from '@/lib/types';
import {
  buildAttendanceRecordId,
  buildTestQrPayload,
  matchQrToTimetable,
  parseQrAttendancePayload,
  QrTimetableMatchResult,
  UniKlEcitieQrMeta,
} from '@/lib/attendanceHelper';
import {
  CameraZoomCapabilities,
  clampZoomValue,
  computeDigitalCropRect,
  computePinchZoom,
  DEFAULT_DIGITAL_ZOOM_CAPS,
  formatZoomLabel,
  getZoomPresets,
  resolveCameraZoomCapabilities,
} from '@/lib/cameraZoomHelper';
import { getClassTimingStatus } from '@/lib/timeUtils';
import {
  DEFAULT_QR_IMAGE_ACCEPT,
  getLocalPhotoInputAccept,
  isSupportedImageFile,
} from '@/lib/imagePickerHelper';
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

type ExtendedTrackCapabilities = MediaTrackCapabilities & {
  zoom?: { min?: number; max?: number; step?: number };
  torch?: boolean;
};

const INITIAL_ZOOM_CAPS: CameraZoomCapabilities = {
  ...DEFAULT_DIGITAL_ZOOM_CAPS,
  supportsTorch: false,
};

function getTouchDistance(
  t0: { clientX: number; clientY: number },
  t1: { clientX: number; clientY: number }
): number {
  return Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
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
  fingerprint: string,
  ecitieMeta?: UniKlEcitieQrMeta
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
    remark: ecitieMeta
      ? `UniKL ECITIE Session #${ecitieMeta.sessionId} (${ecitieMeta.datetimeRaw})`
      : undefined,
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
  const videoTrackRef = useRef<MediaStreamTrack | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const isDecodingFrameRef = useRef(false);
  const detectorRef = useRef<BarcodeDetectorLike | null>(null);
  const detectorDisabledRef = useRef(false);
  const handledScanRef = useRef(false);
  const pinchRef = useRef<{ startDist: number; startZoom: number } | null>(null);
  const zoomApplyInFlightRef = useRef(false);
  const pendingHardwareZoomRef = useRef<number | null>(null);

  const [cameraStatus, setCameraStatus] = useState<
    'starting' | 'active' | 'unavailable'
  >('starting');
  const [cameraMessage, setCameraMessage] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ScanOutcomeState>(null);
  const [scannerEpoch, setScannerEpoch] = useState(0);
  const [zoomCaps, setZoomCaps] = useState<CameraZoomCapabilities>(INITIAL_ZOOM_CAPS);
  const [zoom, setZoom] = useState(1);
  const [torchOn, setTorchOn] = useState(false);
  const [qrInputAccept, setQrInputAccept] = useState(DEFAULT_QR_IMAGE_ACCEPT);

  useEffect(() => {
    setQrInputAccept(
      getLocalPhotoInputAccept(
        typeof navigator !== 'undefined' ? navigator.userAgent : '',
        'qr'
      )
    );
  }, []);

  const zoomCapsRef = useRef<CameraZoomCapabilities>(INITIAL_ZOOM_CAPS);
  const zoomRef = useRef(1);

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    const activeTrack = videoTrackRef.current;
    if (activeTrack) {
      try {
        void activeTrack
          .applyConstraints({
            advanced: [{ torch: false }],
          } as unknown as MediaTrackConstraints)
          .catch(() => {});
      } catch {
        // Ignore torch reset errors cleanly
      }
      videoTrackRef.current = null;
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
    pendingHardwareZoomRef.current = null;
    zoomApplyInFlightRef.current = false;
    pinchRef.current = null;
    isDecodingFrameRef.current = false;
    setTorchOn(false);
  }, []);

  const flushHardwareZoom = useCallback(async () => {
    if (zoomApplyInFlightRef.current) return;
    zoomApplyInFlightRef.current = true;
    try {
      while (
        pendingHardwareZoomRef.current !== null &&
        videoTrackRef.current
      ) {
        const target = pendingHardwareZoomRef.current;
        pendingHardwareZoomRef.current = null;
        try {
          await videoTrackRef.current.applyConstraints({
            advanced: [{ zoom: target }],
          } as unknown as MediaTrackConstraints);
        } catch {
          // Hardware zoom rejected at runtime — fall back to smooth center-crop digital zoom
          const fallbackCaps: CameraZoomCapabilities = {
            ...DEFAULT_DIGITAL_ZOOM_CAPS,
            supportsTorch: zoomCapsRef.current.supportsTorch,
          };
          zoomCapsRef.current = fallbackCaps;
          setZoomCaps(fallbackCaps);
          pendingHardwareZoomRef.current = null;
          break;
        }
      }
    } finally {
      zoomApplyInFlightRef.current = false;
    }
  }, []);

  const applyZoom = useCallback(
    (rawNextZoom: number) => {
      const caps = zoomCapsRef.current;
      const clamped = clampZoomValue(rawNextZoom, caps.min, caps.max, caps.step);
      zoomRef.current = clamped;
      setZoom(clamped);

      if (caps.mode === 'hardware' && videoTrackRef.current) {
        pendingHardwareZoomRef.current = clamped;
        void flushHardwareZoom();
      }
    },
    [flushHardwareZoom]
  );

  const handleToggleTorch = useCallback(async () => {
    const track = videoTrackRef.current;
    if (!track || !zoomCapsRef.current.supportsTorch) return;
    const nextTorch = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: nextTorch }],
      } as unknown as MediaTrackConstraints);
      setTorchOn(nextTorch);
    } catch {
      setTorchOn(false);
    }
  }, [torchOn]);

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
          matchResult.fingerprint,
          matchResult.ecitieMeta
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
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'environment' } },
            audio: false,
          });
        }

        if (cancelled || handledScanRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const track = stream.getVideoTracks()[0] ?? null;
        videoTrackRef.current = track;

        let rawCaps: ExtendedTrackCapabilities | null = null;
        if (track && typeof track.getCapabilities === 'function') {
          try {
            rawCaps = track.getCapabilities() as ExtendedTrackCapabilities;
          } catch {
            rawCaps = null;
          }
        }
        const resolvedCaps = resolveCameraZoomCapabilities(rawCaps);
        zoomCapsRef.current = resolvedCaps;
        setZoomCaps(resolvedCaps);

        const initialZoom = clampZoomValue(
          1,
          resolvedCaps.min,
          resolvedCaps.max,
          resolvedCaps.step
        );
        zoomRef.current = initialZoom;
        setZoom(initialZoom);
        setTorchOn(false);
        if (resolvedCaps.mode === 'hardware' && track) {
          pendingHardwareZoomRef.current = initialZoom;
          void flushHardwareZoom();
        }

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
            const activeZoom = zoomRef.current;
            const useDigitalCrop =
              zoomCapsRef.current.mode === 'digital' && activeZoom > 1;

            // 1. Native BarcodeDetector fast-path when uncropped
            if (
              !useDigitalCrop &&
              detectorRef.current &&
              !detectorDisabledRef.current
            ) {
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

            // 2. Canvas draw (centered 1/zoom crop for digital zoom) + BarcodeDetector/jsQR
            let canvas = canvasRef.current;
            if (!canvas) {
              canvas = document.createElement('canvas');
              canvasRef.current = canvas;
            }

            const { sx, sy, sw, sh } = useDigitalCrop
              ? computeDigitalCropRect(
                  videoEl.videoWidth,
                  videoEl.videoHeight,
                  activeZoom
                )
              : {
                  sx: 0,
                  sy: 0,
                  sw: videoEl.videoWidth,
                  sh: videoEl.videoHeight,
                };

            const maxDim = 720;
            const scale = Math.min(1, maxDim / Math.max(sw, sh));
            const targetW = Math.max(1, Math.round(sw * scale));
            const targetH = Math.max(1, Math.round(sh * scale));

            if (canvas.width !== targetW || canvas.height !== targetH) {
              canvas.width = targetW;
              canvas.height = targetH;
            }

            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (!ctx) return;

            ctx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, targetW, targetH);

            if (
              useDigitalCrop &&
              detectorRef.current &&
              !detectorDisabledRef.current
            ) {
              try {
                const croppedCodes = await detectorRef.current.detect(canvas);
                const firstCropped = croppedCodes.find(
                  (b) => typeof b.rawValue === 'string' && b.rawValue.trim().length > 0
                );
                if (firstCropped?.rawValue) {
                  processDecodedQrText(firstCropped.rawValue);
                  return;
                }
              } catch {
                detectorDisabledRef.current = true;
                detectorRef.current = null;
              }
            }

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
  }, [isOpen, initialQrText, scannerEpoch, processDecodedQrText, stopCamera, flushHardwareZoom]);

  const handleUploadQrImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!isSupportedImageFile(file)) {
      handledScanRef.current = true;
      stopCamera();
      setScanResult({
        kind: 'result',
        outcome: 'error',
        record: null,
        matchResult: null,
        errorReason: 'Please select a photo image (PNG, JPG, or WEBP) containing a QR code.',
      });
      return;
    }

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

    const nextRecord = buildQrAttendanceRecord(
      nextClass,
      sessionDate,
      fingerprint,
      scanResult.matchResult?.ecitieMeta
    );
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

  const zoomPresets = useMemo(
    () => getZoomPresets(zoomCaps.min, zoomCaps.max),
    [zoomCaps.min, zoomCaps.max]
  );

  const zoomStepDelta = zoomCaps.max >= 3 ? 0.5 : 0.2;

  const handleViewfinderTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (cameraStatus !== 'active' || e.touches.length !== 2) return;
    const dist = getTouchDistance(e.touches[0], e.touches[1]);
    if (dist > 0) {
      pinchRef.current = { startDist: dist, startZoom: zoomRef.current };
    }
  };

  const handleViewfinderTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (
      cameraStatus !== 'active' ||
      !pinchRef.current ||
      e.touches.length !== 2
    ) {
      return;
    }
    const currentDist = getTouchDistance(e.touches[0], e.touches[1]);
    const next = computePinchZoom(
      pinchRef.current.startZoom,
      pinchRef.current.startDist,
      currentDist,
      zoomCapsRef.current.min,
      zoomCapsRef.current.max,
      zoomCapsRef.current.step
    );
    applyZoom(next);
  };

  const handleViewfinderTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length < 2) {
      pinchRef.current = null;
    }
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
              ecitieMeta={scanResult.matchResult?.ecitieMeta}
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
            <div
              onTouchStart={handleViewfinderTouchStart}
              onTouchMove={handleViewfinderTouchMove}
              onTouchEnd={handleViewfinderTouchEnd}
              onTouchCancel={handleViewfinderTouchEnd}
              className={`relative w-full aspect-[4/3] sm:aspect-video max-h-[50vh] rounded-3xl overflow-hidden bg-black border border-border shadow-card flex items-center justify-center ${
                cameraStatus === 'active' ? 'touch-none' : ''
              }`}
            >
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                style={
                  zoomCaps.mode === 'digital' && zoom > 1
                    ? {
                        transform: `scale(${zoom})`,
                        transformOrigin: 'center center',
                      }
                    : undefined
                }
                className={`w-full h-full object-cover transition-transform duration-75 ${
                  cameraStatus === 'active' ? 'opacity-100' : 'opacity-0'
                }`}
              />

              {/* Live Zoom Pill & Torch Toggle */}
              {cameraStatus === 'active' && (
                <div className="absolute top-3 right-3 z-10 flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-full bg-black/70 text-white text-[11px] font-extrabold tabular-nums backdrop-blur-sm border border-white/15">
                    {formatZoomLabel(zoom)}
                  </span>
                  {zoomCaps.supportsTorch && (
                    <button
                      type="button"
                      onClick={() => void handleToggleTorch()}
                      aria-label={
                        torchOn ? 'Turn off flashlight' : 'Turn on flashlight'
                      }
                      aria-pressed={torchOn}
                      className={`p-2 rounded-full border backdrop-blur-sm transition-colors cursor-pointer ${
                        torchOn
                          ? 'bg-accent text-accent-fg border-accent'
                          : 'bg-black/70 text-white border-white/15 hover:bg-black/85'
                      }`}
                    >
                      {torchOn ? (
                        <FlashlightOff size={15} aria-hidden={true} />
                      ) : (
                        <Flashlight size={15} aria-hidden={true} />
                      )}
                    </button>
                  )}
                </div>
              )}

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
                  <span>Align QR code inside frame · Pinch to zoom</span>
                </div>
              )}
            </div>

            {/* Camera Zoom Controls (Optical Hardware or Center-Crop Digital) */}
            {cameraStatus === 'active' && (
              <div className="rounded-2xl bg-card border border-border p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {zoomPresets.map((preset) => {
                      const isSelected = Math.abs(zoom - preset) < 0.06;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => applyZoom(preset)}
                          className={`px-2.5 py-1 rounded-full text-xs font-extrabold tabular-nums border transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-accent text-accent-fg border-accent shadow-sm'
                              : 'bg-bg hover:bg-card-hover text-fg border-border'
                          }`}
                        >
                          {formatZoomLabel(preset)}
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-[11px] font-bold text-muted tabular-nums">
                    {formatZoomLabel(zoom)} ·{' '}
                    {zoomCaps.mode === 'hardware' ? 'Optical' : 'Digital'}
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => applyZoom(zoom - zoomStepDelta)}
                    disabled={zoom <= zoomCaps.min + 1e-4}
                    aria-label="Zoom out"
                    className="p-2 rounded-xl bg-bg hover:bg-card-hover border border-border text-fg disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
                  >
                    <ZoomOut size={16} aria-hidden={true} />
                  </button>

                  <input
                    type="range"
                    aria-label="Camera zoom"
                    min={zoomCaps.min}
                    max={zoomCaps.max}
                    step={zoomCaps.step}
                    value={zoom}
                    onChange={(e) => applyZoom(parseFloat(e.target.value))}
                    className="w-full accent-[var(--color-accent)] cursor-pointer h-2"
                  />

                  <button
                    type="button"
                    onClick={() => applyZoom(zoom + zoomStepDelta)}
                    disabled={zoom >= zoomCaps.max - 1e-4}
                    aria-label="Zoom in"
                    className="p-2 rounded-xl bg-bg hover:bg-card-hover border border-border text-fg disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
                  >
                    <ZoomIn size={16} aria-hidden={true} />
                  </button>
                </div>
              </div>
            )}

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
                  accept={qrInputAccept}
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

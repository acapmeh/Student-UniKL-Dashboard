'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion, type PanInfo } from 'motion/react';

interface PhotoLightboxProps {
  photos: string[];
  title: string;
  initialIndex?: number;
  isOpen: boolean;
  onClose: () => void;
}

export function PhotoLightbox({
  photos,
  title,
  initialIndex = 0,
  isOpen,
  onClose,
}: PhotoLightboxProps) {
  const prefersReducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (isOpen && photos.length > 0) {
      const clamped = Math.min(Math.max(0, initialIndex), photos.length - 1);
      setActiveIndex(clamped);
    }
  }, [isOpen, initialIndex, photos.length]);

  const goPrev = useCallback(() => {
    if (photos.length <= 1) return;
    setActiveIndex((prev) => (prev - 1 + photos.length) % photos.length);
  }, [photos.length]);

  const goNext = useCallback(() => {
    if (photos.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % photos.length);
  }, [photos.length]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, goPrev, goNext]);

  if (!mounted || !isOpen || photos.length === 0) {
    return null;
  }

  const safeIndex = Math.min(activeIndex, photos.length - 1);
  const currentSrc = photos[safeIndex];

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (photos.length <= 1) return;
    if (info.offset.x <= -50 || info.velocity.x <= -300) {
      goNext();
    } else if (info.offset.x >= 50 || info.velocity.x >= 300) {
      goPrev();
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${title} photo gallery`}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 backdrop-blur-sm p-3 sm:p-6"
      onClick={onClose}
    >
      {/* Top Bar */}
      <div
        className="w-full max-w-4xl flex items-center justify-between gap-3 mb-3 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0 flex items-center gap-2.5">
          <span className="shrink-0 px-3 py-1 rounded-full bg-black/60 border border-white/15 text-xs font-bold tabular-nums">
            {safeIndex + 1} / {photos.length}
          </span>
          <p className="text-sm font-semibold truncate">{title}</p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close photo viewer"
          className="shrink-0 p-2 rounded-xl bg-black/60 hover:bg-white/15 border border-white/15 text-white transition-colors"
        >
          <X size={20} />
        </button>
      </div>

      {/* Main Image Stage */}
      <div
        className="relative w-full max-w-4xl flex-1 min-h-0 flex items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        {photos.length > 1 && (
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous photo"
            className="absolute left-1 sm:left-3 z-20 p-2.5 rounded-full bg-black/65 hover:bg-black/85 border border-white/15 text-white transition-colors"
          >
            <ChevronLeft size={22} />
          </button>
        )}

        <AnimatePresence mode="wait">
          <motion.div
            key={`${safeIndex}-${currentSrc.slice(0, 40)}`}
            drag={photos.length > 1 ? 'x' : false}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.2}
            onDragEnd={handleDragEnd}
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.97 }}
            transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.18 }}
            className="w-full h-full flex items-center justify-center px-10 sm:px-14 cursor-grab active:cursor-grabbing select-none"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={currentSrc}
              alt={`${title} (${safeIndex + 1} of ${photos.length})`}
              draggable={false}
              className="max-w-full max-h-[72vh] object-contain rounded-2xl border border-white/15 shadow-card select-none"
            />
          </motion.div>
        </AnimatePresence>

        {photos.length > 1 && (
          <button
            type="button"
            onClick={goNext}
            aria-label="Next photo"
            className="absolute right-1 sm:right-3 z-20 p-2.5 rounded-full bg-black/65 hover:bg-black/85 border border-white/15 text-white transition-colors"
          >
            <ChevronRight size={22} />
          </button>
        )}
      </div>

      {/* Dot Pagination */}
      {photos.length > 1 && (
        <div
          className="mt-4 flex items-center justify-center gap-2"
          onClick={(e) => e.stopPropagation()}
        >
          {photos.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`View photo ${idx + 1}`}
              aria-current={idx === safeIndex ? 'true' : undefined}
              className={`h-2 rounded-full transition-all ${
                idx === safeIndex ? 'w-6 bg-accent' : 'w-2 bg-white/40 hover:bg-white/70'
              }`}
            />
          ))}
        </div>
      )}
    </div>,
    document.body
  );
}

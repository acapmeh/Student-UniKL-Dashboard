'use client';

import React, { useState, useRef, useEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { motion, useReducedMotion, type PanInfo } from 'motion/react';
import { MAX_ACHIEVEMENT_PHOTOS } from '@/lib/achievementPhotos';
import { PhotoLightbox } from './PhotoLightbox';

interface WigglingPhotoCardsProps {
  photos: string[];
  title: string;
  heightClassName?: string;
  className?: string;
}

const BACK_TILTS = [0, -3, 2.5, -4, 3];
const DRAG_THRESHOLD_PX = 60;

export function WigglingPhotoCards({
  photos,
  title,
  heightClassName = 'h-48 sm:h-52',
  className = '',
}: WigglingPhotoCardsProps) {
  const safePhotos = photos.slice(0, MAX_ACHIEVEMENT_PHOTOS);
  const prefersReducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const didDragRef = useRef(false);

  useEffect(() => {
    if (activeIndex >= safePhotos.length) {
      setActiveIndex(0);
    }
  }, [activeIndex, safePhotos.length]);

  if (safePhotos.length === 0) {
    return null;
  }

  const total = safePhotos.length;
  const hasMultiple = total > 1;
  const currentIndex = Math.min(activeIndex, total - 1);

  const goPrev = () => {
    if (!hasMultiple) return;
    setActiveIndex((prev) => (prev - 1 + total) % total);
  };

  const goNext = () => {
    if (!hasMultiple) return;
    setActiveIndex((prev) => (prev + 1) % total);
  };

  const handleDragStart = () => {
    didDragRef.current = true;
  };

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (hasMultiple) {
      if (info.offset.x <= -DRAG_THRESHOLD_PX || info.velocity.x <= -320) {
        goNext();
      } else if (info.offset.x >= DRAG_THRESHOLD_PX || info.velocity.x >= 320) {
        goPrev();
      }
    }
    window.setTimeout(() => {
      didDragRef.current = false;
    }, 100);
  };

  const handleFrontCardClick = () => {
    if (didDragRef.current) return;
    setLightboxOpen(true);
  };

  const handleFrontCardKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setLightboxOpen(true);
    } else if (hasMultiple && e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    } else if (hasMultiple && e.key === 'ArrowRight') {
      e.preventDefault();
      goNext();
    }
  };

  // Order cards back-to-front so active card renders last on top
  const stackOrder = safePhotos
    .map((src, idx) => ({
      src,
      idx,
      offset: (idx - currentIndex + total) % total,
    }))
    .sort((a, b) => b.offset - a.offset);

  return (
    <div className={`w-full max-w-full min-w-0 select-none ${className}`}>
      <div className="relative group/stack px-3 pt-3 pb-2 overflow-hidden">
        <div className={`relative w-full ${heightClassName}`}>
          {stackOrder.map(({ src, idx, offset }) => {
            const isFront = offset === 0;
            const tilt = BACK_TILTS[offset] ?? (offset % 2 === 0 ? 2 : -2);
            const scale = isFront ? 1 : Math.max(0.86, 1 - offset * 0.035);
            const translateY = isFront ? 0 : offset * 3;
            const translateX = isFront ? 0 : (offset % 2 === 1 ? -4 : 4) * Math.min(offset, 2);

            if (!isFront) {
              return (
                <div
                  key={`${idx}-${src.slice(0, 32)}`}
                  aria-hidden="true"
                  style={{
                    zIndex: total - offset,
                    transform: `translate3d(${translateX}px, ${translateY}px, 0) rotate(${tilt}deg) scale(${scale})`,
                  }}
                  className="absolute inset-0 rounded-2xl overflow-hidden border border-border bg-card shadow-card pointer-events-none transition-transform duration-200"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={src}
                    alt=""
                    draggable={false}
                    className="w-full h-full object-cover object-center opacity-75"
                  />
                </div>
              );
            }

            return (
              <motion.div
                key={`front-${idx}-${src.slice(0, 32)}`}
                role="button"
                tabIndex={0}
                aria-label={`View photo ${currentIndex + 1} of ${total} for ${title}`}
                onClick={handleFrontCardClick}
                onKeyDown={handleFrontCardKeyDown}
                drag={hasMultiple ? 'x' : false}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.28}
                onDragStart={handleDragStart}
                onDragEnd={handleDragEnd}
                initial={false}
                animate={
                  prefersReducedMotion
                    ? { rotate: 0, scale: 1 }
                    : { rotate: 0, scale: 1, transition: { type: 'spring', stiffness: 320, damping: 24 } }
                }
                whileHover={
                  prefersReducedMotion
                    ? undefined
                    : {
                        rotate: [0, -3, 3, -2, 2, 0],
                        transition: { duration: 0.45, ease: 'easeInOut' },
                      }
                }
                whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                style={{ zIndex: total + 1 }}
                className={`absolute inset-0 rounded-2xl overflow-hidden border border-border bg-bg shadow-card focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  hasMultiple ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt={`${title} (${currentIndex + 1} of ${total})`}
                  draggable={false}
                  className="w-full h-full object-cover object-center"
                />

                {hasMultiple && (
                  <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-sm border border-white/15 text-[11px] font-bold text-white tabular-nums pointer-events-none">
                    {currentIndex + 1} / {total}
                  </div>
                )}
              </motion.div>
            );
          })}

          {hasMultiple && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goPrev();
                }}
                aria-label="Previous photo"
                style={{ zIndex: total + 5 }}
                className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/65 hover:bg-black/85 text-white border border-white/15 transition-opacity opacity-90 sm:opacity-0 sm:group-hover/stack:opacity-100 focus:opacity-100"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goNext();
                }}
                aria-label="Next photo"
                style={{ zIndex: total + 5 }}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/65 hover:bg-black/85 text-white border border-white/15 transition-opacity opacity-90 sm:opacity-0 sm:group-hover/stack:opacity-100 focus:opacity-100"
              >
                <ChevronRight size={16} />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Dot pagination below when multiple photos */}
      {hasMultiple && (
        <div className="flex items-center justify-center gap-1.5 pb-1.5 pt-0.5">
          {safePhotos.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`Go to photo ${idx + 1}`}
              aria-current={idx === currentIndex ? 'true' : undefined}
              className={`h-1.5 rounded-full transition-all ${
                idx === currentIndex
                  ? 'w-5 bg-accent'
                  : 'w-1.5 bg-border hover:bg-muted'
              }`}
            />
          ))}
        </div>
      )}

      <PhotoLightbox
        photos={safePhotos}
        title={title}
        initialIndex={currentIndex}
        isOpen={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
      />
    </div>
  );
}

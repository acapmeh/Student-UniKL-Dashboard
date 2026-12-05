'use client';

import React, { useCallback, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { angleToValue, valueToAngle } from '@/lib/pomodoroHelper';

interface KnobSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  disabled?: boolean;
  onChange: (nextValue: number) => void;
}

const TICK_COUNT = 60;
const TICK_INDICES = Array.from({ length: TICK_COUNT }, (_, i) => i);

export function KnobSlider({
  label,
  value,
  min,
  max,
  step = 1,
  unit = 'min',
  disabled = false,
  onChange,
}: KnobSliderProps) {
  const shouldReduceMotion = useReducedMotion();
  const dialRef = useRef<HTMLDivElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const lastRawAngleRef = useRef<number | null>(null);
  const clampedSideRef = useRef<'min' | 'max' | null>(null);

  const clampedValue = Math.max(min, Math.min(max, value));
  const angle = valueToAngle(clampedValue, min, max);

  const commitAngle = useCallback(
    (rawAngle: number, isStart: boolean) => {
      const prevAngle = lastRawAngleRef.current;

      if (isStart) {
        clampedSideRef.current =
          rawAngle > 135 ? 'max' : rawAngle < -135 ? 'min' : null;
      } else if (prevAngle !== null) {
        if (clampedSideRef.current === 'max') {
          if (rawAngle >= 0 && rawAngle <= 135) {
            clampedSideRef.current = null;
          }
        } else if (clampedSideRef.current === 'min') {
          if (rawAngle <= 0 && rawAngle >= -135) {
            clampedSideRef.current = null;
          }
        } else {
          if (prevAngle > 90 && rawAngle < -90) {
            clampedSideRef.current = 'max';
          } else if (prevAngle < -90 && rawAngle > 90) {
            clampedSideRef.current = 'min';
          } else if (rawAngle > 135) {
            clampedSideRef.current = 'max';
          } else if (rawAngle < -135) {
            clampedSideRef.current = 'min';
          }
        }
      }

      lastRawAngleRef.current = rawAngle;

      if (clampedSideRef.current === 'max') {
        onChange(max);
        return;
      }
      if (clampedSideRef.current === 'min') {
        onChange(min);
        return;
      }

      onChange(angleToValue(rawAngle, min, max, step));
    },
    [max, min, onChange, step]
  );

  const computeRawAngleFromPointer = useCallback(
    (clientX: number, clientY: number): number | null => {
      const el = dialRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      if (Math.hypot(dx, dy) < 6) {
        return null;
      }
      return (Math.atan2(dx, -dy) * 180) / Math.PI;
    },
    []
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.preventDefault();
    e.currentTarget.focus();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported in synthetic environments
    }
    setIsDragging(true);
    const rawAngle = computeRawAngleFromPointer(e.clientX, e.clientY);
    if (rawAngle !== null) {
      commitAngle(rawAngle, true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || !isDragging) return;
    const rawAngle = computeRawAngleFromPointer(e.clientX, e.clientY);
    if (rawAngle !== null) {
      commitAngle(rawAngle, false);
    }
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setIsDragging(false);
    lastRawAngleRef.current = null;
    clampedSideRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    let delta = 0;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      delta = step;
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      delta = -step;
    } else if (e.key === 'PageUp') {
      delta = step * 5;
    } else if (e.key === 'PageDown') {
      delta = -step * 5;
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(min);
      return;
    } else if (e.key === 'End') {
      e.preventDefault();
      onChange(max);
      return;
    } else {
      return;
    }

    e.preventDefault();
    const next = Math.max(min, Math.min(max, clampedValue + delta));
    onChange(next);
  };

  const springTransition = shouldReduceMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 420, damping: 32, mass: 0.6 };

  return (
    <div className="flex flex-col items-center gap-2.5 select-none">
      <div className="flex items-center gap-2">
        <span className="text-xs font-extrabold uppercase tracking-wider text-muted">
          {label}
        </span>
        <span className="text-[11px] font-bold text-muted">
          ({min}–{max} {unit})
        </span>
      </div>

      <div
        ref={dialRef}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={`${label} duration in ${unit}`}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={clampedValue}
        aria-valuetext={`${clampedValue} ${unit}`}
        aria-disabled={disabled}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={handleKeyDown}
        className={`relative w-[156px] h-[156px] sm:w-[180px] sm:h-[180px] rounded-full flex items-center justify-center touch-none outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg transition-opacity ${
          disabled
            ? 'opacity-55 cursor-not-allowed'
            : isDragging
              ? 'cursor-grabbing'
              : 'cursor-grab'
        }`}
      >
        {/* 60 Circular Perimeter Ticks */}
        <svg
          viewBox="0 0 200 200"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          {TICK_INDICES.map((i) => {
            const tickAngleDeg = -135 + (i / (TICK_COUNT - 1)) * 270;
            const rad = (tickAngleDeg * Math.PI) / 180;
            const radius = 88;
            const cx = 100 + radius * Math.sin(rad);
            const cy = 100 - radius * Math.cos(rad);
            const isActive = tickAngleDeg <= angle + 0.5;
            const isMajor = i % 5 === 0 || i === TICK_COUNT - 1;

            return (
              <circle
                key={i}
                cx={cx.toFixed(2)}
                cy={cy.toFixed(2)}
                r={isMajor ? 2.4 : 1.5}
                className={isActive ? 'fill-accent' : 'fill-border'}
                opacity={isActive ? 1 : 0.75}
              />
            );
          })}
        </svg>

        {/* Tactile Raised Inner Knob */}
        <motion.div
          animate={{
            scale: isDragging && !shouldReduceMotion ? 1.03 : 1,
          }}
          transition={springTransition}
          className="relative w-[108px] h-[108px] sm:w-[126px] sm:h-[126px] rounded-full bg-card border-2 border-border shadow-[0_8px_22px_rgba(0,0,0,0.22)] flex items-center justify-center"
        >
          {/* Inner recessed groove ring */}
          <div className="absolute inset-2 rounded-full border border-border/70 bg-bg/70 pointer-events-none" />

          {/* Rotating Directional Pointer */}
          <motion.div
            animate={{ rotate: angle }}
            transition={springTransition}
            className="absolute inset-0 pointer-events-none"
          >
            <div className="absolute top-2.5 left-1/2 -translate-x-1/2 flex flex-col items-center">
              <span className="w-2.5 h-2.5 rounded-full bg-accent shadow-sm" />
            </div>
          </motion.div>

          {/* Center Numeric Readout */}
          <div className="relative z-10 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-3xl sm:text-4xl font-black tabular-nums leading-none text-fg">
              {clampedValue}
            </span>
            <span className="mt-1 text-[10px] font-extrabold uppercase tracking-widest text-muted">
              {unit}
            </span>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

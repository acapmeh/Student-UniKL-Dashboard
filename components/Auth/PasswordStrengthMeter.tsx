'use client';

import React from 'react';
import { Check, Circle } from 'lucide-react';
import { evaluatePasswordStrength } from '@/lib/authRecoveryHelper';

interface PasswordStrengthMeterProps {
  password: string;
  surface?: 'auth-dark' | 'theme';
}

const SCORE_COLORS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-rose-500',
  1: 'bg-orange-500',
  2: 'bg-amber-400',
  3: 'bg-emerald-400',
  4: 'bg-emerald-500',
};

const TEXT_COLORS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'text-rose-400',
  1: 'text-orange-400',
  2: 'text-amber-400',
  3: 'text-emerald-400',
  4: 'text-emerald-400',
};

export function PasswordStrengthMeter({
  password,
  surface = 'auth-dark',
}: PasswordStrengthMeterProps) {
  if (!password) return null;

  const strength = evaluatePasswordStrength(password);
  const trackBg = surface === 'auth-dark' ? 'bg-[#1B325C]' : 'bg-border';
  const mutedText = surface === 'auth-dark' ? 'text-slate-400' : 'text-muted';
  const passText = surface === 'auth-dark' ? 'text-emerald-300' : 'text-emerald-600 dark:text-emerald-400';

  const rules = [
    { ok: strength.checks.minLength, label: '8+ characters' },
    { ok: strength.checks.hasUpper, label: 'Uppercase (A-Z)' },
    { ok: strength.checks.hasLower, label: 'Lowercase (a-z)' },
    { ok: strength.checks.hasNumber, label: 'Number (0-9)' },
  ];

  return (
    <div className="space-y-1.5 pt-1">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-1 gap-1">
          {[1, 2, 3, 4].map((bar) => (
            <span
              key={bar}
              className={`h-1.5 flex-1 rounded-full transition-colors ${
                strength.score >= bar ? SCORE_COLORS[strength.score] : trackBg
              }`}
            />
          ))}
        </div>
        <span className={`font-bold shrink-0 ${TEXT_COLORS[strength.score]}`}>
          {strength.label}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px]">
        {rules.map((rule) => (
          <div
            key={rule.label}
            className={`flex items-center gap-1 ${rule.ok ? passText : mutedText}`}
          >
            {rule.ok ? <Check size={11} className="shrink-0" /> : <Circle size={9} className="shrink-0" />}
            <span>{rule.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

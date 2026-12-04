'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { UserCheck, X, Save, ExternalLink } from 'lucide-react';
import { AcademicAdvisor } from '@/lib/types';
import { ADVISOR_PLACEHOLDERS, EMPTY_ADVISOR } from '@/lib/advisorHelper';

interface AdvisorEditModalProps {
  isOpen: boolean;
  initialAdvisor: AcademicAdvisor;
  onClose: () => void;
  onSave: (advisor: AcademicAdvisor) => Promise<void> | void;
}

export function AdvisorEditModal({
  isOpen,
  initialAdvisor,
  onClose,
  onSave,
}: AdvisorEditModalProps) {
  const [name, setName] = useState(initialAdvisor.name || '');
  const [email, setEmail] = useState(initialAdvisor.email || '');
  const [phone, setPhone] = useState(initialAdvisor.phone || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setName(initialAdvisor.name || '');
    setEmail(initialAdvisor.email || '');
    setPhone(initialAdvisor.phone || '');

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, initialAdvisor, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleClearFields = () => {
    setName(EMPTY_ADVISOR.name);
    setEmail(EMPTY_ADVISOR.email);
    setPhone(EMPTY_ADVISOR.phone);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="advisor-modal-title"
        className="bg-card border border-border rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5"
      >
        <div className="flex items-center justify-between pb-3.5 border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-accent/15 text-accent flex items-center justify-center shrink-0">
              <UserCheck size={18} />
            </div>
            <div>
              <h3 id="advisor-modal-title" className="text-base font-bold text-fg">
                Academic Advisor Details
              </h3>
              <p className="text-xs text-muted">Penasihat Akademik (PA)</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-muted hover:text-fg hover:bg-bg transition-colors"
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="quick-advisor-name"
              className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5"
            >
              Advisor Name
            </label>
            <input
              id="quick-advisor-name"
              type="text"
              placeholder={ADVISOR_PLACEHOLDERS.name}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-bg border border-border focus:border-accent text-fg text-sm font-semibold outline-none transition-colors"
            />
          </div>

          <div>
            <label
              htmlFor="quick-advisor-email"
              className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5"
            >
              Advisor Email
            </label>
            <input
              id="quick-advisor-email"
              type="email"
              placeholder={ADVISOR_PLACEHOLDERS.email}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-bg border border-border focus:border-accent text-fg text-sm font-semibold outline-none transition-colors"
            />
          </div>

          <div>
            <label
              htmlFor="quick-advisor-phone"
              className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5"
            >
              Phone / WhatsApp
            </label>
            <input
              id="quick-advisor-phone"
              type="tel"
              placeholder={ADVISOR_PLACEHOLDERS.phone}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-bg border border-border focus:border-accent text-fg text-sm font-mono font-bold outline-none transition-colors"
            />
          </div>

          <div className="flex items-center justify-between pt-1 text-xs">
            <Link
              href="/settings#advisor"
              onClick={onClose}
              className="inline-flex items-center gap-1 text-muted hover:text-accent font-semibold transition-colors"
            >
              <span>Open Profile Settings</span>
              <ExternalLink size={12} />
            </Link>

            {(name || email || phone) && (
              <button
                type="button"
                onClick={handleClearFields}
                className="text-muted hover:text-rose-400 font-semibold transition-colors"
              >
                Clear fields
              </button>
            )}
          </div>

          <div className="pt-3 border-t border-border flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-2xl bg-bg border border-border hover:bg-card-hover text-fg text-xs font-bold transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl bg-accent text-accent-fg text-xs font-bold hover:opacity-90 shadow-glow transition-all disabled:opacity-60"
            >
              <Save size={14} />
              <span>{saving ? 'Saving...' : 'Save Advisor'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

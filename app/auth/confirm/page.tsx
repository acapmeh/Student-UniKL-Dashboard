'use client';

import React, { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabaseClient';
import { useAuth } from '@/components/Auth/AuthProvider';
import { parseConfirmTokenParams } from '@/lib/authRecoveryHelper';
import {
  ShieldCheck,
  KeyRound,
  MailCheck,
  ArrowRight,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';

function AuthConfirmContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { enterPasswordRecovery, refreshProfile } = useAuth();

  const parsed = parseConfirmTokenParams(searchParams?.toString() || '');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);

  const isRecovery = parsed?.type === 'recovery';

  // CRITICAL: Do NOT call verifyOtp inside useEffect!
  // Microsoft Outlook Safe Links pre-fetches email URLs with automated GET requests.
  // Verifying strictly inside onClick guarantees only the real student consumes the token.
  const handleConfirm = async () => {
    if (!parsed || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const { data, error } = await supabase.auth.verifyOtp({
        token_hash: parsed.tokenHash,
        type: parsed.type,
      });

      if (error) {
        setErrorMsg(
          error.message ||
            'This confirmation link has expired or was already used. Please request a new code or link.'
        );
        setSubmitting(false);
        return;
      }

      if (parsed.type === 'recovery') {
        enterPasswordRecovery();
        setDoneMsg('Verified! Opening the Set New Password screen...');
        router.replace('/');
        return;
      }

      if (data.session?.user) {
        await refreshProfile();
        setDoneMsg('Email verified! Opening your UniKL Hub dashboard...');
      } else {
        setDoneMsg('Email verified! Redirecting you to sign in...');
      }
      setTimeout(() => {
        router.replace('/');
      }, 600);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to verify this link right now. Please try entering the code instead.'
      );
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#081226] text-slate-100 flex flex-col justify-between p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] overflow-y-auto">
      <div className="absolute top-0 right-1/4 w-96 h-96 bg-[#F0A71B]/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />

      <header className="relative z-10 flex items-center justify-between max-w-5xl mx-auto w-full pb-4">
        <div className="flex items-center gap-3">
          <div className="bg-white px-3 py-1.5 rounded-2xl border-2 border-[#F0A71B] shadow-[0_0_14px_rgba(240,167,27,0.25)] flex items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/unikl-logo-clean.png"
              alt="UniKL Logo"
              className="h-8 sm:h-9 w-auto object-contain"
            />
          </div>
          <div>
            <span className="text-[10px] sm:text-xs font-black uppercase tracking-wider text-[#F0A71B]">
              Official Portal
            </span>
            <p className="text-xs sm:text-sm font-bold text-white">Student Academic Hub</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0E1D38] border border-[#1B325C] text-xs text-slate-300">
          <ShieldCheck size={14} className="text-emerald-400" />
          <span className="hidden sm:inline">Safe-Link Protected</span>
        </div>
      </header>

      <main className="relative z-10 max-w-md w-full mx-auto my-auto">
        <div className="rounded-3xl bg-[#0E1D38] border border-[#1B325C] p-6 sm:p-8 shadow-2xl space-y-5 text-center">
          {!parsed ? (
            <>
              <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-300 flex items-center justify-center mx-auto">
                <AlertCircle size={24} />
              </div>
              <h1 className="text-xl font-black text-white">Invalid Confirmation Link</h1>
              <p className="text-xs text-slate-300 leading-relaxed">
                This verification link is missing required details. Request a new email from UniKL Hub or enter the verification code directly on the sign-in screen.
              </p>
              <Link
                href="/"
                className="w-full py-3 rounded-xl bg-[#F0A71B] hover:bg-[#d89415] text-[#081226] font-black text-sm flex items-center justify-center gap-2 transition-colors"
              >
                Return to UniKL Hub
                <ArrowRight size={16} />
              </Link>
            </>
          ) : doneMsg ? (
            <>
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 flex items-center justify-center mx-auto">
                <MailCheck size={24} />
              </div>
              <h1 className="text-xl font-black text-white">Confirmed!</h1>
              <p className="text-xs text-emerald-300 font-semibold leading-relaxed">{doneMsg}</p>
            </>
          ) : (
            <>
              <div className="w-12 h-12 rounded-2xl bg-[#F0A71B]/20 border border-[#F0A71B]/30 text-[#F0A71B] flex items-center justify-center mx-auto">
                {isRecovery ? <KeyRound size={24} /> : <MailCheck size={24} />}
              </div>
              <div className="space-y-1.5">
                <h1 className="text-2xl font-black text-white">
                  {isRecovery ? 'Confirm Password Reset' : 'Confirm Your UniKL Email'}
                </h1>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {isRecovery
                    ? 'Tap the button below to verify your request and choose a new password.'
                    : 'Tap the button below to activate your UniKL Hub student account.'}
                </p>
              </div>

              {errorMsg && (
                <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-medium leading-relaxed text-left">
                  {errorMsg}
                </div>
              )}

              <button
                type="button"
                onClick={handleConfirm}
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-[#F0A71B] hover:bg-[#d89415] text-[#081226] font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#F0A71B]/20 transition-all disabled:opacity-60 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <RefreshCw size={16} className="animate-spin" />
                    Verifying...
                  </>
                ) : (
                  <>
                    {isRecovery ? 'Continue to Reset Password' : 'Verify My UniKL Email'}
                    <ArrowRight size={16} />
                  </>
                )}
              </button>

              <p className="text-[11px] text-slate-400 leading-relaxed">
                This extra tap protects your link from being used up early by Microsoft Outlook Safe Links security scanners.
              </p>

              <div className="pt-2 border-t border-[#1B325C]/80">
                <Link
                  href="/"
                  className="text-xs font-semibold text-slate-300 hover:text-white transition-colors"
                >
                  Back to Sign In
                </Link>
              </div>
            </>
          )}
        </div>
      </main>

      <footer className="relative z-10 text-center text-[11px] text-slate-400 pt-4">
        Universiti Kuala Lumpur (UniKL) • Student Academic Dashboard &amp; Timetable Hub
      </footer>
    </div>
  );
}

export default function AuthConfirmPage() {
  return (
    <Suspense
      fallback={
        <div className="fixed inset-0 z-50 bg-[#081226] flex items-center justify-center">
          <div className="w-8 h-8 border-[3px] border-[#F0A71B] border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <AuthConfirmContent />
    </Suspense>
  );
}

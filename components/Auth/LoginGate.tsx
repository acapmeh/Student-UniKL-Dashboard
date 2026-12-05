'use client';

import React, { useState } from 'react';
import { useAuth } from './AuthProvider';
import {
  Lock,
  User,
  GraduationCap,
  ArrowRight,
  Sparkles,
  ShieldCheck,
  ChevronDown,
  KeyRound,
  MailCheck,
  Eye,
  EyeOff,
  ArrowLeft,
  HelpCircle,
} from 'lucide-react';
import {
  UNIKL_EMAIL_DOMAIN,
  cleanUniKlUsername,
  buildUniKlEmail,
  validateNewPassword,
  validateEmailLookupInput,
} from '@/lib/authRecoveryHelper';

const PROGRAMS = [
  'Bachelor of Business Administration (Hons) in Management and Entrepreneurship',
  'Bachelor in Accounting (Hons)',
  'Bachelor of Business Administration (Hons) International Business',
  'Bachelor in Tourism Planning and Development (Honours)',
  'Bachelor in Islamic Finance with Honours',
  'Bachelor of Business Administration in Marketing (Honours)',
  'Bachelor of Science (Honours) in Analytical Economics',
  'Bachelor in Financial Technology with Honours',
];

export function LoginGate({ children }: { children: React.ReactNode }) {
  const {
    user,
    loading,
    isPasswordRecovery,
    signIn,
    signUp,
    requestPasswordReset,
    updatePassword,
    lookupMaskedEmail,
  } = useAuth();
  const [tab, setTab] = useState<'signin' | 'register'>('signin');
  const [view, setView] = useState<'auth' | 'forgot-password' | 'forgot-username'>('auth');

  // Form states — store only the username portion (before @)
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [name, setName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [program, setProgram] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resetSentEmail, setResetSentEmail] = useState<string | null>(null);
  const [lookupResultEmail, setLookupResultEmail] = useState<string | null>(null);
  const [lookupAttempted, setLookupAttempted] = useState(false);
  const [recoveryDone, setRecoveryDone] = useState(false);

  // If loading, show elegant UniKL splash
  if (loading) {
    return (
      <div className="min-h-screen bg-[#081226] flex flex-col items-center justify-center p-6 text-center">
        <div className="bg-white p-4 rounded-3xl border-2 border-[#F0A71B] shadow-[0_0_25px_rgba(240,167,27,0.3)] mb-6 animate-pulse">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/unikl-sidebar-logo.jpg"
            alt="Universiti Kuala Lumpur"
            className="h-14 w-auto object-contain"
          />
        </div>
        <div className="w-8 h-8 border-3 border-[#F0A71B] border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-sm font-bold text-slate-300">Connecting to UniKL Student Portal...</p>
      </div>
    );
  }

  // If password recovery flow is active, render Set New Password screen before dashboard
  if (isPasswordRecovery) {
    const handleCompleteRecovery = async (e: React.FormEvent) => {
      e.preventDefault();
      setErrorMessage(null);
      const check = validateNewPassword(newPassword, confirmNewPassword);
      if (!check.ok) {
        setErrorMessage(check.error);
        return;
      }
      setIsSubmitting(true);
      const res = await updatePassword(newPassword);
      if (res.error) {
        setErrorMessage(res.error);
      } else {
        setRecoveryDone(true);
        setNewPassword('');
        setConfirmNewPassword('');
      }
      setIsSubmitting(false);
    };

    return (
      <div className="min-h-screen bg-[#081226] text-slate-100 flex flex-col justify-center p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="max-w-md w-full mx-auto rounded-3xl bg-[#0E1D38] border border-[#1B325C] p-6 sm:p-8 shadow-2xl space-y-5">
          <div className="text-center">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#F0A71B]/20 text-[#F0A71B] border border-[#F0A71B]/30 mb-2">
              <KeyRound size={12} /> Account Recovery
            </span>
            <h1 className="text-2xl font-black text-white">Set New Password</h1>
            <p className="text-xs text-slate-300 mt-1">
              Enter a new password (minimum 6 characters) for your UniKL Student Hub account.
            </p>
          </div>

          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-medium">
              {errorMessage}
            </div>
          )}

          {recoveryDone ? (
            <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold text-center">
              Password updated successfully! Opening your dashboard...
            </div>
          ) : (
            <form onSubmit={handleCompleteRecovery} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">New Password</label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#081226] border border-[#1B325C] text-sm text-white placeholder-slate-500 focus:outline-hidden focus:border-[#F0A71B]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  >
                    {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">Confirm New Password</label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#081226] border border-[#1B325C] text-sm text-white placeholder-slate-500 focus:outline-hidden focus:border-[#F0A71B]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 rounded-xl bg-[#F0A71B] hover:bg-[#d89415] text-[#081226] font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#F0A71B]/20 transition-all disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? 'Updating Password...' : 'Update Password'}
                <ArrowRight size={16} />
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // If authenticated, render children (the full dashboard)
  if (user) {
    return <>{children}</>;
  }

  const switchView = (nextView: 'auth' | 'forgot-password' | 'forgot-username') => {
    setView(nextView);
    setErrorMessage(null);
    setResetSentEmail(null);
    setLookupResultEmail(null);
    setLookupAttempted(false);
  };

  // Handle Sign In submission — sanitize and concatenate username + domain
  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    const fullEmail = buildUniKlEmail(username);
    if (!fullEmail) {
      setErrorMessage('Please enter your UniKL username.');
      return;
    }
    setIsSubmitting(true);
    const res = await signIn(fullEmail, password);
    if (res.error) {
      setErrorMessage(res.error);
    }
    setIsSubmitting(false);
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setResetSentEmail(null);
    const fullEmail = buildUniKlEmail(username);
    if (!fullEmail) {
      setErrorMessage('Please enter your UniKL Outlook username.');
      return;
    }
    setIsSubmitting(true);
    const res = await requestPasswordReset(fullEmail);
    if (res.error) {
      setErrorMessage(res.error);
    } else {
      setResetSentEmail(fullEmail);
    }
    setIsSubmitting(false);
  };

  const handleForgotUsernameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setLookupResultEmail(null);
    setLookupAttempted(false);

    const check = validateEmailLookupInput(studentId, name);
    if (!check.ok) {
      setErrorMessage(check.error);
      return;
    }

    setIsSubmitting(true);
    const res = await lookupMaskedEmail(studentId, name);
    if (res.error) {
      setErrorMessage(res.error);
    } else {
      setLookupResultEmail(res.maskedEmail);
      setLookupAttempted(true);
    }
    setIsSubmitting(false);
  };

  // Handle Register submission — sanitize and concatenate username + domain
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!name.trim()) {
      setErrorMessage('Please enter your full name.');
      setIsSubmitting(false);
      return;
    }
    const sanitizedUser = cleanUniKlUsername(username.trim());
    if (!sanitizedUser) {
      setErrorMessage('Please enter your UniKL username.');
      setIsSubmitting(false);
      return;
    }
    if (!program) {
      setErrorMessage('Please select your program.');
      setIsSubmitting(false);
      return;
    }

    setIsSubmitting(true);
    const fullEmail = `${sanitizedUser}${UNIKL_EMAIL_DOMAIN}`;
    const res = await signUp({
      email: fullEmail,
      password,
      name,
      studentId: studentId.trim() || '52213123456',
      program,
    });

    if (res.error) {
      setErrorMessage(res.error);
    }
    setIsSubmitting(false);
  };

  // Quick Demo Login Handler
  const handleDemoLogin = async () => {
    setErrorMessage(null);
    setIsSubmitting(true);
    // Demo user was created with @siswa.unikl.edu.my — sign in directly
    const res = await signIn('asyraf.test@siswa.unikl.edu.my', 'Password123!');
    if (res.error) {
      setErrorMessage(res.error);
    }
    setIsSubmitting(false);
  };

  return (
    <div className="min-h-screen bg-[#081226] text-slate-100 flex flex-col justify-between p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6 lg:p-10 relative overflow-hidden">
      {/* Decorative background glows */}
      <div className="absolute top-0 right-1/4 w-96 h-96 bg-[#F0A71B]/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />

      {/* Top Header */}
      <header className="relative z-10 flex items-center justify-between max-w-5xl mx-auto w-full pb-6">
        <div className="flex items-center gap-3">
          <div className="bg-white px-3 py-1.5 rounded-2xl border-2 border-[#F0A71B] shadow-[0_0_14px_rgba(240,167,27,0.25)] flex items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/unikl-sidebar-logo.jpg"
              alt="UniKL Logo"
              className="h-8 sm:h-9 w-auto object-contain"
            />
          </div>
          <div>
            <span className="text-[10px] sm:text-xs font-black uppercase tracking-wider text-[#F0A71B]">Official Portal</span>
            <p className="text-xs sm:text-sm font-bold text-white">Student Academic Hub</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0E1D38] border border-[#1B325C] text-xs text-slate-300">
          <ShieldCheck size={14} className="text-emerald-400" />
          <span className="hidden sm:inline">Supabase Cloud Secured</span>
        </div>
      </header>

      {/* Main Content Box */}
      <main className="relative z-10 max-w-md w-full mx-auto my-auto">
        <div className="rounded-3xl bg-[#0E1D38] border border-[#1B325C] p-6 sm:p-8 shadow-2xl relative overflow-hidden">
          {/* Badge & Welcome Header */}
          <div className="text-center mb-6">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#F0A71B]/20 text-[#F0A71B] border border-[#F0A71B]/30 mb-2">
              <Sparkles size={12} />{' '}
              {view === 'auth' ? 'Student Access Required' : 'Account Recovery'}
            </span>
            <h1 className="text-2xl font-black text-white">
              {view === 'forgot-password'
                ? 'Reset Password'
                : view === 'forgot-username'
                ? 'Find Your Username'
                : tab === 'signin'
                ? 'Welcome Back!'
                : 'Create Student Account'}
            </h1>
            <p className="text-xs text-slate-300 mt-1">
              {view === 'forgot-password'
                ? 'Enter your UniKL Outlook username to receive a reset link.'
                : view === 'forgot-username'
                ? 'Verify your Student ID and Full Name to reveal a masked email hint.'
                : tab === 'signin'
                ? 'Sign in with your UniKL Outlook username to access your timetable, results, and achievements.'
                : 'Register your student profile to synchronize your academic records.'}
            </p>
          </div>

          {view === 'auth' && (
            /* Tab Selector */
            <div className="grid grid-cols-2 p-1.5 rounded-2xl bg-[#081226] border border-[#1B325C] mb-6">
              <button
                type="button"
                onClick={() => { setTab('signin'); setErrorMessage(null); }}
                className={`py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                  tab === 'signin'
                    ? 'bg-[#F0A71B] text-[#081226] shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Student Sign In
              </button>
              <button
                type="button"
                onClick={() => { setTab('register'); setErrorMessage(null); }}
                className={`py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                  tab === 'register'
                    ? 'bg-[#F0A71B] text-[#081226] shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                New Registration
              </button>
            </div>
          )}

          {/* Error Message Alert */}
          {errorMessage && (
            <div className="mb-4 p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-medium leading-relaxed">
              {errorMessage}
            </div>
          )}

          {view === 'forgot-password' ? (
            <form onSubmit={handleForgotPasswordSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5 uppercase tracking-wide">
                  UniKL Student Outlook Email (Username Only)
                </label>
                <div className="flex rounded-xl overflow-hidden border border-[#1B325C] focus-within:border-[#F0A71B] transition-colors bg-[#081226]">
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(cleanUniKlUsername(e.target.value))}
                    onKeyDown={(e) => {
                      if (e.key === '@') e.preventDefault();
                    }}
                    onPaste={(e) => {
                      e.preventDefault();
                      setUsername(cleanUniKlUsername(e.clipboardData.getData('text')));
                    }}
                    placeholder="e.g. asyraf.zulkifli03"
                    autoComplete="username"
                    className="flex-1 min-w-0 pl-4 pr-2 py-2.5 bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
                  />
                  <span className="flex-shrink-0 flex items-center px-3 bg-[#1B325C] text-[#F0A71B] text-sm font-bold border-l border-[#1B325C] select-none whitespace-nowrap">
                    {UNIKL_EMAIL_DOMAIN}
                  </span>
                </div>
              </div>

              {resetSentEmail && (
                <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs leading-relaxed flex items-start gap-2">
                  <MailCheck size={16} className="shrink-0 mt-0.5" />
                  <span>
                    If an account exists for <strong>{resetSentEmail}</strong>, a password reset link has been sent to your UniKL Outlook inbox.
                  </span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 rounded-xl bg-[#F0A71B] hover:bg-[#d89415] text-[#081226] font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#F0A71B]/20 transition-all disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? 'Sending Reset Link...' : 'Send Reset Link'}
                <ArrowRight size={16} />
              </button>

              <div className="p-3.5 rounded-xl bg-[#081226]/90 border border-[#1B325C] text-[11px] text-slate-300 space-y-1.5 leading-relaxed">
                <p className="font-bold text-[#F0A71B] flex items-center gap-1.5">
                  <HelpCircle size={13} /> Need help finding the reset email?
                </p>
                <p>
                  Check your UniKL Outlook <strong>Junk / Spam</strong> folder, wait 1 to 2 minutes if multiple requests were sent, and confirm your username matches your UniKL Outlook or VLE login.
                </p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#1B325C]/80 text-xs">
                <button
                  type="button"
                  onClick={() => switchView('auth')}
                  className="text-slate-300 hover:text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft size={13} /> Back to Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchView('forgot-username')}
                  className="text-[#F0A71B] hover:underline font-bold cursor-pointer"
                >
                  Forgot username?
                </button>
              </div>
            </form>
          ) : view === 'forgot-username' ? (
            <form onSubmit={handleForgotUsernameSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">Student ID</label>
                <input
                  type="text"
                  required
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  placeholder="e.g. 52213123456"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#081226] border border-[#1B325C] text-sm text-white placeholder-slate-500 focus:outline-hidden focus:border-[#F0A71B]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">Full Name (as registered)</label>
                <div className="relative">
                  <User size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Muhammad Asyraf"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#081226] border border-[#1B325C] text-sm text-white placeholder-slate-500 focus:outline-hidden focus:border-[#F0A71B]"
                  />
                </div>
              </div>

              {lookupAttempted && (
                lookupResultEmail ? (
                  <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs space-y-2">
                    <p className="text-emerald-300 font-bold">Registered Email Hint Found:</p>
                    <p className="font-mono text-sm font-black text-white bg-[#081226] px-3 py-2 rounded-lg border border-[#1B325C]">
                      {lookupResultEmail}
                    </p>
                    <p className="text-slate-300">
                      This matches your UniKL Outlook username before <code className="text-[#F0A71B]">{UNIKL_EMAIL_DOMAIN}</code>.
                    </p>
                    <div className="flex items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => switchView('auth')}
                        className="text-[#F0A71B] hover:underline font-bold cursor-pointer"
                      >
                        Back to Sign In →
                      </button>
                      <button
                        type="button"
                        onClick={() => switchView('forgot-password')}
                        className="text-slate-200 hover:text-white underline font-semibold cursor-pointer"
                      >
                        Reset Password
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-200 text-xs leading-relaxed">
                    No matching record was found for that Student ID and Full Name. Remember that your dashboard username is the same as your UniKL Outlook email prefix (e.g. <span className="font-mono">firstname.lastname</span>).
                  </div>
                )
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 rounded-xl bg-[#F0A71B] hover:bg-[#d89415] text-[#081226] font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#F0A71B]/20 transition-all disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? 'Searching...' : 'Find My Username'}
                <ArrowRight size={16} />
              </button>

              <div className="flex items-center justify-between pt-2 border-t border-[#1B325C]/80 text-xs">
                <button
                  type="button"
                  onClick={() => switchView('auth')}
                  className="text-slate-300 hover:text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft size={13} /> Back to Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchView('forgot-password')}
                  className="text-[#F0A71B] hover:underline font-bold cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
            </form>
          ) : tab === 'signin' ? (
            <form onSubmit={handleSignIn} className="space-y-4">

              {/* Frozen-suffix email input */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5 uppercase tracking-wide">
                  UniKL Student Outlook Email (Username Only)
                </label>
                <div className="flex rounded-xl overflow-hidden border border-[#1B325C] focus-within:border-[#F0A71B] transition-colors bg-[#081226]">
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(cleanUniKlUsername(e.target.value))}
                    onKeyDown={(e) => {
                      if (e.key === '@') {
                        e.preventDefault();
                      }
                    }}
                    onPaste={(e) => {
                      e.preventDefault();
                      const pasted = e.clipboardData.getData('text');
                      setUsername(cleanUniKlUsername(pasted));
                    }}
                    placeholder="e.g. asyraf.zulkifli03"
                    autoComplete="username"
                    className="flex-1 min-w-0 pl-4 pr-2 py-2.5 bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
                  />
                  <span className="flex-shrink-0 flex items-center px-3 bg-[#1B325C] text-[#F0A71B] text-sm font-bold border-l border-[#1B325C] select-none whitespace-nowrap">
                    {UNIKL_EMAIL_DOMAIN}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">Password</label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#081226] border border-[#1B325C] text-sm text-white placeholder-slate-500 focus:outline-hidden focus:border-[#F0A71B] transition-colors"
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => switchView('forgot-username')}
                    className="text-slate-300 hover:text-[#F0A71B] font-semibold transition-colors cursor-pointer"
                  >
                    Forgot username?
                  </button>
                  <button
                    type="button"
                    onClick={() => switchView('forgot-password')}
                    className="text-[#F0A71B] hover:underline font-bold cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 rounded-xl bg-[#F0A71B] hover:bg-[#d89415] text-[#081226] font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#F0A71B]/20 transition-all disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? 'Signing In...' : 'Sign In to Dashboard'}
                <ArrowRight size={16} />
              </button>

              {/* 1-Click Demo Login Helper */}
              <div className="pt-3 border-t border-[#1B325C]/80 text-center">
                <button
                  type="button"
                  onClick={handleDemoLogin}
                  disabled={isSubmitting}
                  className="text-xs font-bold text-[#F0A71B] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  ⚡ Quick Demo Login (Asyraf Zulkifli)
                </button>
              </div>
            </form>
          ) : (
            /* ══════════ REGISTRATION FORM ══════════ */
            <form onSubmit={handleRegister} className="space-y-3.5">

              {/* Full Name */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Full Name</label>
                <div className="relative">
                  <User size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Asyraf Zulkifli"
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#081226] border border-[#1B325C] text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-[#F0A71B]"
                  />
                </div>
              </div>

              {/* Student ID — full width */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Student ID</label>
                <input
                  type="text"
                  required
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  placeholder="52213123456"
                  className="w-full px-3 py-2 rounded-xl bg-[#081226] border border-[#1B325C] text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-[#F0A71B]"
                />
              </div>

              {/* Program Dropdown — full width so text doesn't get cut off */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Program</label>
                <div className="relative">
                  <GraduationCap size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none z-10" />
                  <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none z-10" />
                  <select
                    required
                    value={program}
                    onChange={(e) => setProgram(e.target.value)}
                    className="w-full pl-9 pr-8 py-2 rounded-xl bg-[#081226] border border-[#1B325C] text-xs text-white focus:outline-none focus:border-[#F0A71B] transition-colors appearance-none cursor-pointer"
                    style={{ whiteSpace: 'normal' }}
                  >
                    <option value="" disabled className="text-slate-500">Select your program...</option>
                    {PROGRAMS.map((p) => (
                      <option key={p} value={p} className="bg-[#0E1D38] text-white py-1 whitespace-normal">
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Frozen-suffix email input */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1 uppercase tracking-wide">
                  UniKL Student Outlook Email (Username Only)
                </label>
                <div className="flex rounded-xl overflow-hidden border border-[#1B325C] focus-within:border-[#F0A71B] transition-colors bg-[#081226]">
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(cleanUniKlUsername(e.target.value))}
                    onKeyDown={(e) => {
                      if (e.key === '@') {
                        e.preventDefault();
                      }
                    }}
                    onPaste={(e) => {
                      e.preventDefault();
                      const pasted = e.clipboardData.getData('text');
                      setUsername(cleanUniKlUsername(pasted));
                    }}
                    placeholder="e.g. asyraf.zulkifli03"
                    autoComplete="username"
                    className="flex-1 min-w-0 pl-3 pr-2 py-2 bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none"
                  />
                  <span className="flex-shrink-0 flex items-center px-2 sm:px-3 bg-[#1B325C] text-[#F0A71B] text-[10px] sm:text-xs font-bold border-l border-[#243A5C] select-none whitespace-nowrap">
                    {UNIKL_EMAIL_DOMAIN}
                  </span>
                </div>
              </div>

              {/* Password */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Create Password</label>
                <div className="relative">
                  <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#081226] border border-[#1B325C] text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-[#F0A71B]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 rounded-xl bg-[#F0A71B] hover:bg-[#d89415] text-[#081226] font-black text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-[#F0A71B]/20 transition-all disabled:opacity-50 mt-2 cursor-pointer"
              >
                {isSubmitting ? 'Registering...' : 'Register & Enter Portal'}
                <ArrowRight size={15} />
              </button>
            </form>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 text-center text-[11px] text-slate-400 pt-6">
        Universiti Kuala Lumpur (UniKL) • Student Academic Dashboard & Timetable Hub
      </footer>
    </div>
  );
}

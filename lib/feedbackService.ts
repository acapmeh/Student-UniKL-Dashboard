'use client';

import { supabase } from './supabaseClient';
import type { FeedbackInput } from './types';
import { buildFeedbackRecord, validateFeedback } from './feedbackHelper';

async function resolveAppBuild(): Promise<string | undefined> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return undefined;
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), 1500) : null;

  try {
    const res = await fetch('/version.json', {
      cache: 'no-store',
      signal: controller?.signal,
    });
    if (!res.ok) return undefined;
    const data = (await res.json()) as { buildId?: unknown };
    if (typeof data?.buildId === 'string' && data.buildId.trim()) {
      return data.buildId.trim();
    }
    return undefined;
  } catch {
    return undefined;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

export async function submitFeedback(
  input: FeedbackInput,
  profile: { name: string; studentId: string },
  userId?: string | null
): Promise<{ ok: true } | { ok: false; error: string }> {
  const validation = validateFeedback(input);
  if (!validation.ok) {
    const firstError =
      validation.errors.rating ||
      validation.errors.category ||
      validation.errors.message ||
      'Please check your feedback details.';
    return { ok: false, error: firstError };
  }

  if (!userId) {
    return { ok: false, error: 'Please sign in to send feedback.' };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, error: "You're offline. Please try again when connected." };
  }

  try {
    const appBuild = input.appBuild || (await resolveAppBuild());
    const record = buildFeedbackRecord(input, profile, appBuild);

    const { error } = await supabase.from('feedback').insert({
      user_id: userId,
      ...record,
    });

    if (error) {
      console.warn('Feedback submission error:', error.message);
      return {
        ok: false,
        error: 'Could not send feedback right now. Please try again in a moment.',
      };
    }

    return { ok: true };
  } catch (err) {
    console.warn('Unexpected feedback submission error:', err);
    return {
      ok: false,
      error: 'Something went wrong while sending feedback. Please try again.',
    };
  }
}

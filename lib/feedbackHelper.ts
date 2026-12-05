import type { FeedbackCategory, FeedbackInput } from './types';

export const FEEDBACK_MESSAGE_MAX = 1000;

export interface FeedbackValidationErrors {
  rating?: string;
  category?: string;
  message?: string;
}

export interface FeedbackValidationResult {
  ok: boolean;
  errors: FeedbackValidationErrors;
}

export interface FeedbackRecord {
  rating: number;
  category: FeedbackCategory;
  message: string;
  student_name: string | null;
  student_id: string | null;
  page: string | null;
  app_build: string | null;
}

export function validateFeedback(input: FeedbackInput): FeedbackValidationResult {
  const errors: FeedbackValidationErrors = {};

  if (
    typeof input.rating !== 'number' ||
    !Number.isInteger(input.rating) ||
    input.rating < 1 ||
    input.rating > 5
  ) {
    errors.rating = 'Please select a rating from 1 to 5.';
  }

  if (input.category !== 'Suggestion' && input.category !== 'Compliment') {
    errors.category = 'Please select Suggestion or Compliment.';
  }

  const trimmedMessage = typeof input.message === 'string' ? input.message.trim() : '';
  if (trimmedMessage.length === 0) {
    errors.message = 'Please enter your feedback message.';
  } else if (trimmedMessage.length > FEEDBACK_MESSAGE_MAX) {
    errors.message = `Message must be ${FEEDBACK_MESSAGE_MAX} characters or fewer.`;
  }

  return {
    ok: Object.keys(errors).length === 0,
    errors,
  };
}

export function buildFeedbackRecord(
  input: FeedbackInput,
  profile: { name: string; studentId: string },
  appBuild?: string
): FeedbackRecord {
  const studentName = (profile?.name || '').trim() || null;
  const studentId = (profile?.studentId || '').trim() || null;
  const page = (input.page || '').trim() || null;
  const resolvedBuild = (appBuild ?? input.appBuild ?? '').trim() || null;

  return {
    rating: input.rating,
    category: input.category,
    message: typeof input.message === 'string' ? input.message.trim() : '',
    student_name: studentName,
    student_id: studentId,
    page,
    app_build: resolvedBuild,
  };
}

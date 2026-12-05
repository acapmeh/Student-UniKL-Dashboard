import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FEEDBACK_MESSAGE_MAX,
  validateFeedback,
  buildFeedbackRecord,
} from '../.tmp-test/lib/feedbackHelper.js';

test('FEEDBACK_MESSAGE_MAX is 1000', () => {
  assert.equal(FEEDBACK_MESSAGE_MAX, 1000);
});

test('validateFeedback rejects ratings outside integer 1..5', () => {
  for (const rating of [0, 6, 2.5, -1, Number.NaN]) {
    const res = validateFeedback({
      rating,
      category: 'Suggestion',
      message: 'Add dark mode toggle shortcut.',
    });
    assert.equal(res.ok, false, `expected rating ${rating} to be rejected`);
    assert.ok(res.errors.rating, `expected rating error for ${rating}`);
  }
});

test('validateFeedback rejects empty or whitespace-only messages', () => {
  for (const message of ['', '   ', '\n\t  ']) {
    const res = validateFeedback({
      rating: 5,
      category: 'Compliment',
      message,
    });
    assert.equal(res.ok, false);
    assert.ok(res.errors.message);
  }
});

test('validateFeedback rejects messages longer than 1000 characters after trimming', () => {
  const tooLong = 'a'.repeat(1001);
  const res = validateFeedback({
    rating: 4,
    category: 'Suggestion',
    message: tooLong,
  });
  assert.equal(res.ok, false);
  assert.ok(res.errors.message);

  const exactMaxWithPadding = `  ${'a'.repeat(1000)}  `;
  const okRes = validateFeedback({
    rating: 4,
    category: 'Suggestion',
    message: exactMaxWithPadding,
  });
  assert.equal(okRes.ok, true);
  assert.deepEqual(okRes.errors, {});
});

test('validateFeedback rejects invalid category', () => {
  const res = validateFeedback({
    rating: 3,
    category: /** @type {any} */ ('Bug Report'),
    message: 'Something broke',
  });
  assert.equal(res.ok, false);
  assert.ok(res.errors.category);
});

test('validateFeedback accepts valid Suggestion and Compliment inputs for ratings 1..5', () => {
  for (const rating of [1, 2, 3, 4, 5]) {
    for (const category of ['Suggestion', 'Compliment']) {
      const res = validateFeedback({
        rating,
        category,
        message: 'Very helpful timetable view!',
      });
      assert.equal(res.ok, true);
      assert.deepEqual(res.errors, {});
    }
  }
});

test('buildFeedbackRecord trims message and maps snake_case fields cleanly', () => {
  const record = buildFeedbackRecord(
    {
      rating: 5,
      category: 'Compliment',
      message: '   Love the UniKL Hub dashboard!   ',
      page: '/calendar',
    },
    {
      name: 'Asyraf Zulkifli',
      studentId: '52213123456',
    },
    'build-2026-12-05'
  );

  assert.deepEqual(record, {
    rating: 5,
    category: 'Compliment',
    message: 'Love the UniKL Hub dashboard!',
    student_name: 'Asyraf Zulkifli',
    student_id: '52213123456',
    page: '/calendar',
    app_build: 'build-2026-12-05',
  });

  const sparse = buildFeedbackRecord(
    {
      rating: 2,
      category: 'Suggestion',
      message: '  Need export option  ',
    },
    {
      name: '',
      studentId: '',
    }
  );

  assert.deepEqual(sparse, {
    rating: 2,
    category: 'Suggestion',
    message: 'Need export option',
    student_name: null,
    student_id: null,
    page: null,
    app_build: null,
  });
});

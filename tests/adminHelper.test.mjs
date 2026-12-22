import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MIN_ADMIN_PASSCODE_LENGTH,
  computeFeedbackStats,
  filterFeedbackItems,
  validateAdminPasscodePair,
} from '../.tmp-test/lib/adminHelper.js';

test('validateAdminPasscodePair enforces min length and matching confirmation', () => {
  assert.equal(MIN_ADMIN_PASSCODE_LENGTH, 6);
  assert.equal(validateAdminPasscodePair('12345', '12345'), 'Admin password must be at least 6 characters.');
  assert.equal(validateAdminPasscodePair('      ', '      '), 'Admin password must be at least 6 characters.');
  assert.equal(validateAdminPasscodePair('unikl2027', 'unikl2028'), 'Admin passwords do not match.');
  assert.equal(validateAdminPasscodePair('unikl2027', 'unikl2027'), null);
});

test('filterFeedbackItems and computeFeedbackStats summarize and slice inbox accurately', () => {
  const items = [
    {
      id: '1',
      userId: 'u1',
      studentName: 'A',
      studentId: '1',
      rating: 5,
      category: 'Compliment',
      message: 'Love it',
      reviewed: false,
      createdAt: '2026-12-20T00:00:00Z',
    },
    {
      id: '2',
      userId: 'u2',
      studentName: 'B',
      studentId: '2',
      rating: 4,
      category: 'Suggestion',
      message: 'Add dark mode tweak',
      reviewed: true,
      createdAt: '2026-12-21T00:00:00Z',
    },
    {
      id: '3',
      userId: 'u3',
      studentName: 'C',
      studentId: '3',
      rating: 3,
      category: 'Suggestion',
      message: 'More reminders',
      reviewed: false,
      createdAt: '2026-12-22T00:00:00Z',
    },
  ];

  assert.equal(filterFeedbackItems(items, 'all').length, 3);
  assert.deepEqual(
    filterFeedbackItems(items, 'unreviewed').map((i) => i.id),
    ['1', '3']
  );
  assert.deepEqual(
    filterFeedbackItems(items, 'reviewed').map((i) => i.id),
    ['2']
  );
  assert.deepEqual(
    filterFeedbackItems(items, 'Suggestion').map((i) => i.id),
    ['2', '3']
  );
  assert.deepEqual(
    filterFeedbackItems(items, 'Compliment').map((i) => i.id),
    ['1']
  );

  assert.deepEqual(computeFeedbackStats(items), {
    total: 3,
    unreviewed: 2,
    avgRating: 4,
  });
  assert.deepEqual(computeFeedbackStats([]), {
    total: 0,
    unreviewed: 0,
    avgRating: 0,
  });
});

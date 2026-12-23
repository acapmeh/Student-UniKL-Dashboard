import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_NEWS_PHOTOS,
  NEWS_CATEGORIES,
  buildNewsImagePath,
  buildNewsProgrammeCalendarEvent,
  computeNewsBatchSignature,
  countUnreadNews,
  getActivePopupNews,
  hasUnseenPopupNews,
  sanitizeNewsActionUrl,
  sortNewsItems,
  validateNewsDraft,
} from '../.tmp-test/lib/newsHelper.js';

const sampleNews = [
  {
    id: 'n-old',
    title: 'Old Update',
    summary: 'Older update summary',
    content: 'Full older content',
    category: 'Campus Update',
    imageUrls: [],
    showInPopup: true,
    isPublished: true,
    isPinned: false,
    publishedAt: '2026-12-01T08:00:00.000Z',
  },
  {
    id: 'n-pin',
    title: 'Pinned Notice',
    summary: 'Important notice',
    content: 'Pinned full content',
    category: 'Leadership & Admin',
    imageUrls: [],
    showInPopup: true,
    isPublished: true,
    isPinned: true,
    publishedAt: '2026-12-05T08:00:00.000Z',
  },
  {
    id: 'n-new',
    title: 'Upcoming Hackathon',
    summary: 'Register now',
    content: 'Hackathon details',
    category: 'Upcoming Programme',
    imageUrls: ['https://example.com/1.jpg'],
    eventDate: '2027-01-12',
    actionLabel: 'Register',
    actionUrl: 'https://unikl.edu.my/hackathon',
    showInPopup: true,
    isPublished: true,
    isPinned: false,
    expiresAt: '2027-01-15',
    publishedAt: '2026-12-20T08:00:00.000Z',
  },
  {
    id: 'n-expired',
    title: 'Expired News',
    summary: 'Past item',
    content: 'Expired content',
    category: 'General',
    imageUrls: [],
    showInPopup: true,
    isPublished: true,
    isPinned: false,
    expiresAt: '2026-12-10',
    publishedAt: '2026-12-09T08:00:00.000Z',
  },
  {
    id: 'n-draft',
    title: 'Draft News',
    summary: 'Unpublished',
    content: 'Draft content',
    category: 'General',
    imageUrls: [],
    showInPopup: true,
    isPublished: false,
    isPinned: true,
    publishedAt: '2026-12-22T08:00:00.000Z',
  },
];

test('sortNewsItems puts pinned first and newest descending', () => {
  assert.equal(NEWS_CATEGORIES.length, 5);
  assert.equal(MAX_NEWS_PHOTOS, 5);
  const sorted = sortNewsItems(sampleNews.filter((n) => n.isPublished));
  assert.deepEqual(
    sorted.map((n) => n.id),
    ['n-pin', 'n-new', 'n-expired', 'n-old']
  );
});

test('popup signature, unseen detection, and unread counts exclude drafts and expired items', () => {
  const active = getActivePopupNews(sampleNews, '2026-12-23');
  assert.deepEqual(
    active.map((n) => n.id),
    ['n-pin', 'n-new', 'n-old']
  );

  const sig = computeNewsBatchSignature(active);
  assert.ok(sig.length > 0);
  assert.equal(hasUnseenPopupNews(sampleNews, '', '2026-12-23'), true);
  assert.equal(hasUnseenPopupNews(sampleNews, sig, '2026-12-23'), false);

  const updated = sampleNews.map((n) =>
    n.id === 'n-new' ? { ...n, updatedAt: '2026-12-23T05:00:00.000Z' } : n
  );
  assert.equal(hasUnseenPopupNews(updated, sig, '2026-12-23'), true);

  assert.equal(countUnreadNews(sampleNews, [], '2026-12-23'), 3);
  assert.equal(countUnreadNews(sampleNews, ['n-pin'], '2026-12-23'), 2);
});

test('sanitizeNewsActionUrl allows only http/https and rejects javascript/data', () => {
  assert.equal(sanitizeNewsActionUrl('https://unikl.edu.my/news'), 'https://unikl.edu.my/news');
  assert.equal(sanitizeNewsActionUrl('http://example.com/a'), 'http://example.com/a');
  assert.equal(sanitizeNewsActionUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeNewsActionUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeNewsActionUrl('not-a-url'), null);
  assert.equal(sanitizeNewsActionUrl(''), null);
});

test('validateNewsDraft, buildNewsImagePath, and buildNewsProgrammeCalendarEvent work properly', () => {
  assert.ok(validateNewsDraft({}).length >= 4);
  assert.ok(
    validateNewsDraft({
      title: 'Test',
      summary: 'Sum',
      content: 'Body',
      category: 'Campus Update',
      imageUrls: ['1', '2', '3', '4', '5', '6'],
      actionUrl: 'javascript:void(0)',
    }).length === 2
  );
  assert.deepEqual(
    validateNewsDraft({
      title: 'Convocation',
      summary: 'Summary',
      content: 'Details',
      category: 'Upcoming Programme',
      imageUrls: ['https://example.com/a.jpg'],
      eventDate: '2027-02-10',
      expiresAt: '2027-02-12',
      actionUrl: 'https://unikl.edu.my',
    }),
    []
  );

  assert.equal(buildNewsImagePath('News Item #1', 2, 1700000000), 'news/news-item-1/1700000000-2.jpg');

  const evt = buildNewsProgrammeCalendarEvent(sampleNews[2], '2026-12-23T00:00:00.000Z');
  assert.equal(evt?.id, 'news-evt-n-new');
  assert.equal(evt?.title, '[UniKL] Upcoming Hackathon');
  assert.equal(evt?.type, 'Programme');
  assert.equal(evt?.date, '2027-01-12');
  assert.equal(buildNewsProgrammeCalendarEvent(sampleNews[0]), null);
});

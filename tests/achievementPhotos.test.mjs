import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_ACHIEVEMENT_PHOTOS,
  getAchievementPhotos,
  canAddMorePhotos,
  computeScaledDimensions,
  buildAchievementPhotoPath,
} from '../.tmp-test/lib/achievementPhotos.js';

test('MAX_ACHIEVEMENT_PHOTOS is 5', () => {
  assert.equal(MAX_ACHIEVEMENT_PHOTOS, 5);
});

test('getAchievementPhotos collects photoUrls, legacy photoUrl, and imageBase64 in order with deduplication and cap of 5', () => {
  const photos = getAchievementPhotos({
    photoUrls: [
      '  https://cdn.example.com/1.jpg ',
      '',
      '   ',
      'https://cdn.example.com/2.jpg',
      'https://cdn.example.com/1.jpg',
    ],
    photoUrl: 'https://cdn.example.com/2.jpg',
    imageBase64: 'data:image/jpeg;base64,abc123',
  });

  assert.deepEqual(photos, [
    'https://cdn.example.com/1.jpg',
    'https://cdn.example.com/2.jpg',
    'data:image/jpeg;base64,abc123',
  ]);

  const capped = getAchievementPhotos({
    photoUrls: [
      'https://cdn.example.com/1.jpg',
      'https://cdn.example.com/2.jpg',
      'https://cdn.example.com/3.jpg',
      'https://cdn.example.com/4.jpg',
      'https://cdn.example.com/5.jpg',
      'https://cdn.example.com/6.jpg',
    ],
    photoUrl: 'https://cdn.example.com/7.jpg',
    imageBase64: 'data:image/jpeg;base64,extra',
  });

  assert.equal(capped.length, 5);
  assert.deepEqual(capped, [
    'https://cdn.example.com/1.jpg',
    'https://cdn.example.com/2.jpg',
    'https://cdn.example.com/3.jpg',
    'https://cdn.example.com/4.jpg',
    'https://cdn.example.com/5.jpg',
  ]);
});

test('getAchievementPhotos handles legacy-only and empty achievement shapes', () => {
  assert.deepEqual(
    getAchievementPhotos({
      photoUrls: undefined,
      photoUrl: 'https://cdn.example.com/legacy.jpg',
      imageBase64: null,
    }),
    ['https://cdn.example.com/legacy.jpg']
  );

  assert.deepEqual(
    getAchievementPhotos({
      photoUrls: [],
      photoUrl: null,
      imageBase64: 'data:image/png;base64,xyz',
    }),
    ['data:image/png;base64,xyz']
  );

  assert.deepEqual(
    getAchievementPhotos({
      photoUrls: undefined,
      photoUrl: null,
      imageBase64: null,
    }),
    []
  );
});

test('canAddMorePhotos enforces MAX_ACHIEVEMENT_PHOTOS limit', () => {
  assert.equal(canAddMorePhotos([]), true);
  assert.equal(canAddMorePhotos(['a', 'b', 'c', 'd']), true);
  assert.equal(canAddMorePhotos(['a', 'b', 'c', 'd', 'e']), false);
  assert.equal(canAddMorePhotos(['a', 'b', 'c', 'd', 'e', 'f']), false);
});

test('computeScaledDimensions preserves aspect ratio, never upscales, and handles edge cases safely', () => {
  // Never upscale smaller images
  assert.deepEqual(computeScaledDimensions(800, 600), { width: 800, height: 600 });
  assert.deepEqual(computeScaledDimensions(1280, 720), { width: 1280, height: 720 });

  // Landscape downscale
  assert.deepEqual(computeScaledDimensions(2560, 1440), { width: 1280, height: 720 });
  // Portrait downscale
  assert.deepEqual(computeScaledDimensions(1000, 2000), { width: 640, height: 1280 });
  // Custom maxEdge + rounding + minimum 1px
  assert.deepEqual(computeScaledDimensions(10000, 1, 1280), { width: 1280, height: 1 });
  assert.deepEqual(computeScaledDimensions(1920.4, 1080.2, 960), { width: 960, height: 540 });

  // Non-positive / invalid inputs return positive rounded integers safely
  for (const invalid of [
    [0, 100],
    [100, 0],
    [-400, 300],
    [Number.NaN, 500],
    [Infinity, 500],
  ]) {
    const res = computeScaledDimensions(invalid[0], invalid[1]);
    assert.ok(Number.isInteger(res.width) && res.width >= 1);
    assert.ok(Number.isInteger(res.height) && res.height >= 1);
  }
});

test('buildAchievementPhotoPath uses single userId/ prefix matching Supabase RLS', () => {
  const path = buildAchievementPhotoPath('user-abc-123', 'ach-999', 2, 1700000000123);
  assert.equal(path, 'user-abc-123/ach-999-1700000000123-2.jpg');
  assert.equal(path.split('/').length, 2);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ANDROID_LOCAL_GALLERY_ACCEPT,
  DEFAULT_ACHIEVEMENT_IMAGE_ACCEPT,
  DEFAULT_QR_IMAGE_ACCEPT,
  getLocalPhotoInputAccept,
  isAndroidUserAgent,
  isSupportedImageFile,
} from '../.tmp-test/lib/imagePickerHelper.js';

const ANDROID_CHROME_UA =
  'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const SAMSUNG_INTERNET_UA =
  'Mozilla/5.0 (Linux; Android 15; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36';
const IPHONE_SAFARI_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const IPAD_SAFARI_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const WINDOWS_CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

test('isAndroidUserAgent detects Android browsers without matching iOS or desktop', () => {
  assert.equal(isAndroidUserAgent(ANDROID_CHROME_UA), true);
  assert.equal(isAndroidUserAgent(SAMSUNG_INTERNET_UA), true);
  assert.equal(isAndroidUserAgent('android'), true);

  assert.equal(isAndroidUserAgent(IPHONE_SAFARI_UA), false);
  assert.equal(isAndroidUserAgent(IPAD_SAFARI_UA), false);
  assert.equal(isAndroidUserAgent(WINDOWS_CHROME_UA), false);
  assert.equal(isAndroidUserAgent(''), false);
  assert.equal(isAndroidUserAgent(null), false);
  assert.equal(isAndroidUserAgent(undefined), false);
});

test('getLocalPhotoInputAccept bypasses Android photo picker while preserving iOS and desktop filters', () => {
  assert.equal(getLocalPhotoInputAccept(ANDROID_CHROME_UA, 'achievement'), ANDROID_LOCAL_GALLERY_ACCEPT);
  assert.equal(getLocalPhotoInputAccept(SAMSUNG_INTERNET_UA, 'achievement'), ANDROID_LOCAL_GALLERY_ACCEPT);
  assert.equal(getLocalPhotoInputAccept(ANDROID_CHROME_UA, 'qr'), ANDROID_LOCAL_GALLERY_ACCEPT);

  assert.equal(getLocalPhotoInputAccept(IPHONE_SAFARI_UA, 'achievement'), DEFAULT_ACHIEVEMENT_IMAGE_ACCEPT);
  assert.equal(getLocalPhotoInputAccept(WINDOWS_CHROME_UA, 'achievement'), DEFAULT_ACHIEVEMENT_IMAGE_ACCEPT);
  assert.equal(getLocalPhotoInputAccept('', 'achievement'), DEFAULT_ACHIEVEMENT_IMAGE_ACCEPT);

  assert.equal(getLocalPhotoInputAccept(IPHONE_SAFARI_UA, 'qr'), DEFAULT_QR_IMAGE_ACCEPT);
  assert.equal(getLocalPhotoInputAccept(WINDOWS_CHROME_UA, 'qr'), DEFAULT_QR_IMAGE_ACCEPT);
  assert.equal(getLocalPhotoInputAccept(null, 'qr'), DEFAULT_QR_IMAGE_ACCEPT);
});

test('isSupportedImageFile accepts image MIME types and Android My Files extension fallbacks', () => {
  assert.equal(isSupportedImageFile({ name: 'photo.jpg', type: 'image/jpeg' }), true);
  assert.equal(isSupportedImageFile({ name: 'shot.png', type: 'image/png' }), true);
  assert.equal(isSupportedImageFile({ name: 'pic.webp', type: 'image/webp' }), true);
  assert.equal(isSupportedImageFile({ name: 'img.heic', type: 'image/heic' }), true);
  assert.equal(isSupportedImageFile({ name: 'camera_upload', type: 'image/jpeg' }), true);

  // Android My Files sometimes returns empty type or octet-stream
  assert.equal(isSupportedImageFile({ name: 'IMG_20261220.jpg', type: '' }), true);
  assert.equal(isSupportedImageFile({ name: 'SCAN.PNG', type: '' }), true);
  assert.equal(isSupportedImageFile({ name: 'event.heic', type: '' }), true);
  assert.equal(isSupportedImageFile({ name: 'photo.jpeg', type: 'application/octet-stream' }), true);
  assert.equal(isSupportedImageFile({ name: 'photo.avif', type: '   ' }), true);
});

test('isSupportedImageFile rejects non-image MIME types and unsupported extensions', () => {
  assert.equal(isSupportedImageFile({ name: 'fake.jpg', type: 'application/pdf' }), false);
  assert.equal(isSupportedImageFile({ name: 'clip.mp4', type: 'video/mp4' }), false);
  assert.equal(isSupportedImageFile({ name: 'notes.txt', type: 'text/plain' }), false);
  assert.equal(isSupportedImageFile({ name: 'report.pdf', type: '' }), false);
  assert.equal(isSupportedImageFile({ name: 'doc.docx', type: '' }), false);
  assert.equal(isSupportedImageFile({ name: 'archive.zip', type: 'application/octet-stream' }), false);
  assert.equal(isSupportedImageFile({ name: '', type: '' }), false);
  assert.equal(isSupportedImageFile(null), false);
  assert.equal(isSupportedImageFile(undefined), false);
});

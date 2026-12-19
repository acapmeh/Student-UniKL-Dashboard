import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ANDROID_LOCAL_GALLERY_ACCEPT,
  DEFAULT_ACHIEVEMENT_IMAGE_ACCEPT,
  DEFAULT_QR_IMAGE_ACCEPT,
  detectImageMimeFromBytes,
  getLocalPhotoInputAccept,
  isAndroidUserAgent,
  isHeicImage,
  isSupportedImageFile,
  resolveImageMime,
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

function asciiBytes(str) {
  return Uint8Array.from([...str].map((ch) => ch.charCodeAt(0)));
}

function makeFtyp(majorBrand, compatibleBrands = []) {
  const bytes = [0x00, 0x00, 0x00, 0x18, ...asciiBytes('ftyp'), ...asciiBytes(majorBrand), 0, 0, 0, 0];
  for (const brand of compatibleBrands) {
    bytes.push(...asciiBytes(brand));
  }
  return Uint8Array.from(bytes);
}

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

test('detectImageMimeFromBytes identifies JPEG, PNG, GIF, WEBP, BMP, HEIC, and AVIF signatures accurately', () => {
  assert.equal(detectImageMimeFromBytes(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])), 'image/jpeg');
  assert.equal(
    detectImageMimeFromBytes(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])),
    'image/png'
  );
  assert.equal(detectImageMimeFromBytes(asciiBytes('GIF89a......')), 'image/gif');
  assert.equal(detectImageMimeFromBytes(asciiBytes('RIFF\x12\x34\x56\x78WEBP')), 'image/webp');
  assert.equal(detectImageMimeFromBytes(Uint8Array.from([0x42, 0x4d, 0x00, 0x00])), 'image/bmp');

  assert.equal(detectImageMimeFromBytes(makeFtyp('heic')), 'image/heic');
  assert.equal(detectImageMimeFromBytes(makeFtyp('heix')), 'image/heic');
  assert.equal(detectImageMimeFromBytes(makeFtyp('mif1')), 'image/heic');
  assert.equal(detectImageMimeFromBytes(makeFtyp('isom', ['mif1', 'heic'])), 'image/heic');
  assert.equal(detectImageMimeFromBytes(makeFtyp('avif')), 'image/avif');
  assert.equal(detectImageMimeFromBytes(makeFtyp('isom', ['avis'])), 'image/avif');

  assert.equal(detectImageMimeFromBytes(asciiBytes('%PDF-1.7\n')), null);
  assert.equal(detectImageMimeFromBytes(makeFtyp('mp42')), null);
  assert.equal(detectImageMimeFromBytes(Uint8Array.from([0x00])), null);
  assert.equal(detectImageMimeFromBytes(null), null);
  assert.equal(detectImageMimeFromBytes(undefined), null);
});

test('isHeicImage catches Samsung .heic, typeless HEIC bytes, and HEIC bytes misnamed .jpg', () => {
  assert.equal(isHeicImage({ name: '20261218_221045.heic', type: '' }, null), true);
  assert.equal(isHeicImage({ name: 'photo.HEIF', type: '' }, null), true);
  assert.equal(isHeicImage({ name: '1000048291', type: 'image/heic' }, null), true);
  assert.equal(isHeicImage({ name: '1000048291', type: '' }, makeFtyp('heic')), true);
  assert.equal(isHeicImage({ name: 'misnamed.jpg', type: 'image/jpeg' }, makeFtyp('mif1', ['heic'])), true);

  assert.equal(
    isHeicImage({ name: 'real.jpg', type: 'image/jpeg' }, Uint8Array.from([0xff, 0xd8, 0xff, 0xe0])),
    false
  );
  assert.equal(isHeicImage({ name: 'notes.pdf', type: 'application/pdf' }, asciiBytes('%PDF-1.7')), false);
});

test('resolveImageMime prioritizes binary magic bytes over missing or incorrect Android Gallery metadata', () => {
  const heicBytes = makeFtyp('heic');
  const jpegBytes = Uint8Array.from([0xff, 0xd8, 0xff, 0xe1]);

  assert.equal(resolveImageMime({ name: '1000048291', type: '' }, heicBytes), 'image/heic');
  assert.equal(resolveImageMime({ name: 'fake.jpg', type: 'image/jpeg' }, heicBytes), 'image/heic');
  assert.equal(resolveImageMime({ name: '1000048291', type: 'application/octet-stream' }, jpegBytes), 'image/jpeg');
  assert.equal(resolveImageMime({ name: 'photo.webp', type: '' }, null), 'image/webp');
  assert.equal(resolveImageMime({ name: 'cam', type: 'image/png' }, null), 'image/png');
  assert.equal(resolveImageMime({ name: 'doc.pdf', type: 'application/pdf' }, asciiBytes('%PDF-1.7')), null);
});

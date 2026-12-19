export const DEFAULT_ACHIEVEMENT_IMAGE_ACCEPT =
  'image/png,image/jpeg,image/webp,image/heic,image/heif';
export const DEFAULT_QR_IMAGE_ACCEPT = 'image/*';
export const ANDROID_LOCAL_GALLERY_ACCEPT = '*/*';

export const SUPPORTED_IMAGE_EXTENSIONS = [
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.heic',
  '.heif',
  '.gif',
  '.avif',
  '.bmp',
] as const;

export function isAndroidUserAgent(userAgent?: string | null): boolean {
  return Boolean(userAgent && /android/i.test(userAgent));
}

export function getLocalPhotoInputAccept(
  userAgent?: string | null,
  mode: 'achievement' | 'qr' = 'achievement'
): string {
  if (isAndroidUserAgent(userAgent)) {
    return ANDROID_LOCAL_GALLERY_ACCEPT;
  }
  return mode === 'qr' ? DEFAULT_QR_IMAGE_ACCEPT : DEFAULT_ACHIEVEMENT_IMAGE_ACCEPT;
}

export function isSupportedImageFile(
  file: { name?: string | null; type?: string | null } | null | undefined
): boolean {
  if (!file) return false;

  const mime = (file.type || '').trim().toLowerCase();
  if (mime.startsWith('image/')) {
    return true;
  }

  if (mime && mime !== 'application/octet-stream') {
    return false;
  }

  const name = (file.name || '').trim().toLowerCase();
  return SUPPORTED_IMAGE_EXTENSIONS.some((ext) => name.endsWith(ext));
}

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

const EXTENSION_TO_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
};

const HEIC_BRANDS = new Set([
  'heic',
  'heix',
  'hevc',
  'hevx',
  'mif1',
  'msf1',
  'heim',
  'heis',
  'hevm',
  'hevs',
]);

const AVIF_BRANDS = new Set(['avif', 'avis']);

const HEIC_MIMES = new Set([
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence',
]);

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  if (start + length > bytes.length) return '';
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += String.fromCharCode(bytes[start + i]);
  }
  return out;
}

function toUint8Array(bytes: Uint8Array | ArrayBuffer | null | undefined): Uint8Array | null {
  if (!bytes) return null;
  return bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
}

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

export function detectImageMimeFromBytes(
  bytes: Uint8Array | ArrayBuffer | null | undefined
): string | null {
  const buf = toUint8Array(bytes);
  if (!buf || buf.length < 2) return null;

  // JPEG: FF D8 FF
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }

  // GIF: GIF87a / GIF89a
  if (buf.length >= 6) {
    const sig = readAscii(buf, 0, 6);
    if (sig === 'GIF87a' || sig === 'GIF89a') {
      return 'image/gif';
    }
  }

  // WEBP: RIFF....WEBP
  if (
    buf.length >= 12 &&
    readAscii(buf, 0, 4) === 'RIFF' &&
    readAscii(buf, 8, 4) === 'WEBP'
  ) {
    return 'image/webp';
  }

  // BMP: BM
  if (buf[0] === 0x42 && buf[1] === 0x4d) {
    return 'image/bmp';
  }

  // ISO BMFF (HEIC / HEIF / AVIF): ....ftyp<major_brand><minor_version><compatible_brands...>
  if (buf.length >= 12 && readAscii(buf, 4, 4) === 'ftyp') {
    const major = readAscii(buf, 8, 4).toLowerCase();
    if (AVIF_BRANDS.has(major)) return 'image/avif';
    if (HEIC_BRANDS.has(major)) return 'image/heic';

    const scanLimit = Math.min(buf.length, 64);
    for (let offset = 16; offset + 4 <= scanLimit; offset += 4) {
      const brand = readAscii(buf, offset, 4).toLowerCase();
      if (AVIF_BRANDS.has(brand)) return 'image/avif';
      if (HEIC_BRANDS.has(brand)) return 'image/heic';
    }
  }

  return null;
}

export function isHeicImage(
  file?: { name?: string | null; type?: string | null } | null,
  bytes?: Uint8Array | ArrayBuffer | null
): boolean {
  if (detectImageMimeFromBytes(bytes) === 'image/heic') {
    return true;
  }

  const mime = (file?.type || '').trim().toLowerCase();
  if (HEIC_MIMES.has(mime)) {
    return true;
  }

  const name = (file?.name || '').trim().toLowerCase();
  return name.endsWith('.heic') || name.endsWith('.heif');
}

export function resolveImageMime(
  file?: { name?: string | null; type?: string | null } | null,
  bytes?: Uint8Array | ArrayBuffer | null
): string | null {
  const sniffed = detectImageMimeFromBytes(bytes);
  if (sniffed) {
    return sniffed;
  }

  const mime = (file?.type || '').trim().toLowerCase();
  if (mime.startsWith('image/')) {
    return mime;
  }

  const name = (file?.name || '').trim().toLowerCase();
  for (const ext of SUPPORTED_IMAGE_EXTENSIONS) {
    if (name.endsWith(ext)) {
      return EXTENSION_TO_MIME[ext];
    }
  }

  return null;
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

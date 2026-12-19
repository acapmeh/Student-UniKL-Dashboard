import { computeScaledDimensions } from './achievementPhotos.js';
import {
  isHeicImage,
  isSupportedImageFile,
  resolveImageMime,
} from './imagePickerHelper.js';

export const MAX_IMAGE_FILE_BYTES = 25 * 1024 * 1024;

export interface CompressedImageResult {
  blob: Blob;
  dataUrl: string;
}

const UNSUPPORTED_FORMAT_ERROR =
  'Please select a photo image (PNG, JPG, WEBP, or HEIC) from your gallery.';
const DECODE_FAILURE_ERROR =
  'Could not decode this photo format. Try selecting a JPG, PNG, WEBP, or HEIC photo from your gallery.';

async function convertHeicBlobToJpeg(blob: Blob, quality = 0.85): Promise<Blob> {
  const { heicTo } = await import('heic-to/csp');
  return heicTo({
    blob,
    type: 'image/jpeg',
    quality,
  });
}

function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(DECODE_FAILURE_ERROR));
    };

    img.src = objectUrl;
  });
}

function drawSourceToCanvas(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  maxEdge: number
): HTMLCanvasElement {
  const { width, height } = computeScaledDimensions(sourceWidth, sourceHeight, maxEdge);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);

  return canvas;
}

async function decodeBlobNativelyToCanvas(
  blob: Blob,
  maxEdge: number
): Promise<HTMLCanvasElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      try {
        return drawSourceToCanvas(bitmap, bitmap.width, bitmap.height, maxEdge);
      } finally {
        bitmap.close();
      }
    } catch {
      // Fall through to <img> element decoder
    }
  }

  const img = await loadImageFromBlob(blob);
  return drawSourceToCanvas(
    img,
    img.naturalWidth || img.width,
    img.naturalHeight || img.height,
    maxEdge
  );
}

async function prepareImageInput(
  file: File,
  quality: number
): Promise<{ typedBlob: Blob; heicDetected: boolean; decodableBlob: Blob }> {
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    throw new Error('File is too large (> 25 MB). Please pick a smaller image.');
  }

  let buffer: ArrayBuffer;
  try {
    buffer = await file.arrayBuffer();
  } catch {
    throw new Error('Could not read the selected photo from your device. Please try again.');
  }

  const head = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 64));
  const detectedMime = resolveImageMime(file, head);
  if (!detectedMime && !isSupportedImageFile(file)) {
    throw new Error(UNSUPPORTED_FORMAT_ERROR);
  }

  const typedBlob = new Blob([buffer], {
    type: detectedMime || file.type || 'image/jpeg',
  });
  const heicDetected = isHeicImage(file, head);

  if (heicDetected) {
    try {
      const jpegBlob = await convertHeicBlobToJpeg(typedBlob, quality);
      return { typedBlob, heicDetected: true, decodableBlob: jpegBlob };
    } catch {
      // Fall back to trying native decode (some browsers like iOS Safari decode HEIC natively)
      return { typedBlob, heicDetected: true, decodableBlob: typedBlob };
    }
  }

  return { typedBlob, heicDetected: false, decodableBlob: typedBlob };
}

async function decodeFileToCanvasWithFallback(
  file: File,
  maxEdge: number,
  quality: number
): Promise<HTMLCanvasElement> {
  const { typedBlob, heicDetected, decodableBlob } = await prepareImageInput(file, quality);

  try {
    return await decodeBlobNativelyToCanvas(decodableBlob, maxEdge);
  } catch {
    if (!heicDetected) {
      try {
        const jpegBlob = await convertHeicBlobToJpeg(typedBlob, quality);
        return await decodeBlobNativelyToCanvas(jpegBlob, maxEdge);
      } catch {
        throw new Error(DECODE_FAILURE_ERROR);
      }
    }
    throw new Error(DECODE_FAILURE_ERROR);
  }
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to export compressed image.'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      quality
    );
  });
}

/**
 * Decodes an image file (including Android/Samsung HEIC or typeless gallery blobs) into a scaled canvas.
 */
export async function decodeImageFileToCanvas(
  file: File,
  maxEdge = 1200
): Promise<HTMLCanvasElement> {
  return decodeFileToCanvasWithFallback(file, maxEdge, 0.9);
}

/**
 * Compresses an image file (including Android/Samsung HEIC or typeless gallery blobs) to JPEG.
 */
export async function compressImageFile(
  file: File,
  maxEdge = 1280,
  quality = 0.78
): Promise<CompressedImageResult> {
  const safeQuality = Number.isFinite(quality)
    ? Math.min(1, Math.max(0.1, quality))
    : 0.78;

  const canvas = await decodeFileToCanvasWithFallback(file, maxEdge, safeQuality);
  const dataUrl = canvas.toDataURL('image/jpeg', safeQuality);
  const blob = await canvasToJpegBlob(canvas, safeQuality);

  return { blob, dataUrl };
}

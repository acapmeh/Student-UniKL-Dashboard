import { computeScaledDimensions } from './achievementPhotos.js';
import { isSupportedImageFile } from './imagePickerHelper.js';

export const MAX_IMAGE_FILE_BYTES = 8 * 1024 * 1024;

export interface CompressedImageResult {
  blob: Blob;
  dataUrl: string;
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode the selected image file.'));
    };

    img.src = objectUrl;
  });
}

function canvasToJpegBlob(
  canvas: HTMLCanvasElement,
  quality: number
): Promise<Blob> {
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
 * Compresses an image file on an offscreen canvas to JPEG, rejecting files over 8 MB.
 */
export async function compressImageFile(
  file: File,
  maxEdge = 1280,
  quality = 0.78
): Promise<CompressedImageResult> {
  if (!isSupportedImageFile(file)) {
    throw new Error('Please select a photo image (PNG, JPG, WEBP, or HEIC) from your gallery.');
  }

  if (file.size > MAX_IMAGE_FILE_BYTES) {
    throw new Error('File is too large (> 8 MB). Please pick a smaller image.');
  }

  const safeQuality = Number.isFinite(quality)
    ? Math.min(1, Math.max(0.1, quality))
    : 0.78;

  const img = await loadImageFromFile(file);
  const { width, height } = computeScaledDimensions(
    img.naturalWidth || img.width,
    img.naturalHeight || img.height,
    maxEdge
  );

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const dataUrl = canvas.toDataURL('image/jpeg', safeQuality);
  const blob = await canvasToJpegBlob(canvas, safeQuality);

  return { blob, dataUrl };
}

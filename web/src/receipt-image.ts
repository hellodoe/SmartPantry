/**
 * Shrinks a receipt photo in the browser before upload (review finding R-01, FR3.1).
 *
 * FR3.1 accepts JPEG, PNG or WebP photos up to 10 MB, but the synchronous `api` function
 * takes bodies of only about 6 MB and the AI accepts images of at most 5 MB. The photo is
 * therefore scaled to at most `RECEIPT_UPLOAD_MAX_EDGE_PX` on its longest side and
 * re-encoded as JPEG until it is at most `RECEIPT_UPLOAD_MAX_BYTES` (3.5 MB). It still goes
 * through our own `/api` (NFR6), and a smaller image also costs fewer tokens.
 *
 * Review R-12 (FR3.3, NFR8): the photo is decoded upright from its EXIF orientation and is
 * always re-encoded through a canvas, even when it is already small. Canvas output carries
 * no metadata, so no EXIF data such as GPS location reaches the server or the AI.
 */
import {
  RECEIPT_MAX_BYTES,
  RECEIPT_MIME_TYPES,
  RECEIPT_UPLOAD_MAX_BYTES,
  RECEIPT_UPLOAD_MAX_EDGE_PX,
} from '../../shared/domain.ts';
import { t } from './i18n.ts';

/** JPEG qualities tried in order until the result fits `RECEIPT_UPLOAD_MAX_BYTES`. */
const JPEG_QUALITIES = [0.85, 0.7, 0.55] as const;

/** A receipt photo that cannot be uploaded; `message` is the Romanian text to show. */
export class ReceiptImageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReceiptImageError';
  }
}

const badFormat = (): ReceiptImageError => new ReceiptImageError(t('receipt.badFormat'));
const unreadable = (): ReceiptImageError => new ReceiptImageError(t('receipt.imageUnreadable'));

function isAcceptedType(type: string): boolean {
  return (RECEIPT_MIME_TYPES as readonly string[]).includes(type);
}

/** `bon.png` becomes `bon.jpg`; a name without an extension gets `.jpg`. */
function jpegName(name: string): string {
  const base = name.replace(/\.[^./\\]+$/, '');
  return `${base || 'bon'}.jpg`;
}

/** Draws the bitmap at the given size on a white background and encodes it as JPEG. */
async function encodeJpeg(bitmap: ImageBitmap, width: number, height: number, quality: number): Promise<Blob> {
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    if (!context) throw unreadable();
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    return canvas.convertToBlob({ type: 'image/jpeg', quality });
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw unreadable();
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
  if (!blob) throw unreadable();
  return blob;
}

/**
 * Returns the file to upload for a chosen receipt photo:
 * - not JPEG, PNG or WebP, or over 10 MB: rejected with the FR3.1 formats message;
 * - not decodable: rejected with the "could not read the image" message;
 * - otherwise, always: a JPEG decoded upright, scaled to at most 2048 px (never upscaled)
 *   and re-encoded with no metadata to at most 3.5 MB (`RECEIPT_UPLOAD_MAX_BYTES`), or the
 *   formats message when no tried quality gets it under 3.5 MB.
 */
export async function prepareReceiptImage(file: File): Promise<File> {
  if (!isAcceptedType(file.type) || file.size > RECEIPT_MAX_BYTES) throw badFormat();

  let bitmap: ImageBitmap;
  try {
    // R-12: apply the EXIF rotation explicitly; older engines defaulted to ignoring it.
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw unreadable();
  }

  try {
    const longestEdge = Math.max(bitmap.width, bitmap.height);
    if (longestEdge <= 0) throw unreadable();

    const scale = Math.min(1, RECEIPT_UPLOAD_MAX_EDGE_PX / longestEdge);
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    for (const quality of JPEG_QUALITIES) {
      let blob: Blob;
      try {
        blob = await encodeJpeg(bitmap, width, height, quality);
      } catch (error) {
        if (error instanceof ReceiptImageError) throw error;
        throw unreadable();
      }
      if (blob.size <= RECEIPT_UPLOAD_MAX_BYTES) {
        return new File([blob], jpegName(file.name), { type: 'image/jpeg', lastModified: file.lastModified });
      }
    }
    throw badFormat();
  } finally {
    bitmap.close();
  }
}

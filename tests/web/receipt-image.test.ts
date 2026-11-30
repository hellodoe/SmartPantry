/**
 * Review R-01 (FR3.1): receipt photos are shrunk in the browser to at most 3.5 MB
 * (`RECEIPT_UPLOAD_MAX_BYTES`) and 2048 px before upload. Review R-12 (FR3.3, NFR8): they are
 * decoded upright and always re-encoded, so no EXIF metadata is sent. `createImageBitmap`
 * and `OffscreenCanvas` (or the `<canvas>` element's `getContext`/`toBlob`, for the fallback
 * path) are stubbed, since jsdom decodes and draws no images.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RECEIPT_MAX_BYTES, RECEIPT_UPLOAD_MAX_BYTES, RECEIPT_UPLOAD_MAX_EDGE_PX } from '../../shared/domain.ts';
import { t } from '../../shared/i18n/ro.ts';
import { prepareReceiptImage, ReceiptImageError } from '../../web/src/receipt-image.ts';

const MB = 1024 * 1024;

function fileOf(bytes: number, type: string, name = 'bon.jpg'): File {
  return new File([new Uint8Array(bytes)], name, { type });
}

/** Stubs decoding: every image decodes to `width` x `height`, or decoding throws. */
function stubBitmap(width: number, height: number, fail = false) {
  const close = vi.fn();
  const decode = vi.fn(async () => {
    if (fail) throw new DOMException('The source image could not be decoded.', 'InvalidStateError');
    return { width, height, close } as unknown as ImageBitmap;
  });
  vi.stubGlobal('createImageBitmap', decode);
  return { decode, close };
}

/** Stubs encoding: the JPEG size depends on the quality, as `sizeForQuality` says. */
function stubCanvas(sizeForQuality: (quality: number) => number) {
  const encodes: { width: number; height: number; type: string; quality: number }[] = [];
  /** Drawing calls in order, with the fill colour in effect at each `fillRect`. */
  const draws: string[] = [];
  class FakeOffscreenCanvas {
    constructor(
      readonly width: number,
      readonly height: number,
    ) {}
    getContext() {
      const context = {
        fillStyle: '',
        fillRect: vi.fn((x: number, y: number, w: number, h: number) => draws.push(`fillRect ${context.fillStyle} ${x},${y},${w},${h}`)),
        drawImage: vi.fn(() => draws.push('drawImage')),
      };
      return context;
    }
    async convertToBlob(options: { type: string; quality: number }) {
      encodes.push({ width: this.width, height: this.height, ...options });
      return new Blob([new Uint8Array(sizeForQuality(options.quality))], { type: options.type });
    }
  }
  vi.stubGlobal('OffscreenCanvas', FakeOffscreenCanvas);
  return Object.assign(encodes, { draws });
}

/**
 * Removes `OffscreenCanvas` and stubs the `<canvas>` element's `getContext` and `toBlob`,
 * since jsdom has no canvas backend. The JPEG size depends on the quality.
 */
function stubCanvasElement(sizeForQuality: (quality: number) => number) {
  vi.stubGlobal('OffscreenCanvas', undefined);
  const encodes: { width: number; height: number; type: string; quality: number }[] = [];
  const draws: string[] = [];
  const createElement = vi.spyOn(document, 'createElement');
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function getContext() {
    const context = {
      fillStyle: '',
      fillRect: vi.fn((x: number, y: number, w: number, h: number) => draws.push(`fillRect ${context.fillStyle} ${x},${y},${w},${h}`)),
      drawImage: vi.fn(() => draws.push('drawImage')),
    };
    return context as never;
  });
  const toBlob = vi
    .spyOn(HTMLCanvasElement.prototype, 'toBlob')
    .mockImplementation(function toBlob(this: HTMLCanvasElement, callback: BlobCallback, type?: string, quality?: number) {
      encodes.push({ width: this.width, height: this.height, type: type ?? '', quality: quality ?? -1 });
      callback(new Blob([new Uint8Array(sizeForQuality(quality ?? -1))], { type: type ?? 'image/png' }));
    });
  return Object.assign(encodes, { draws, createElement, toBlob });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('prepareReceiptImage (R-01, FR3.1)', () => {
  it('shrinks a 9 MB JPEG to at most 3.5 MB and 2048 px, lowering the quality until it fits', async () => {
    const bitmap = stubBitmap(4000, 3000);
    const encodes = stubCanvas((quality) => (quality > 0.7 ? 5 * MB : 3 * MB));

    const result = await prepareReceiptImage(fileOf(9 * MB, 'image/jpeg', 'bon.jpeg'));

    expect(result.size).toBeLessThanOrEqual(RECEIPT_UPLOAD_MAX_BYTES);
    expect(result.type).toBe('image/jpeg');
    expect(result.name).toBe('bon.jpg');
    expect(encodes.map((e) => e.quality)).toEqual([0.85, 0.7]);
    expect(encodes.at(-1)).toMatchObject({ width: RECEIPT_UPLOAD_MAX_EDGE_PX, height: 1536, type: 'image/jpeg' });
    expect(Math.max(encodes.at(-1)!.width, encodes.at(-1)!.height)).toBeLessThanOrEqual(RECEIPT_UPLOAD_MAX_EDGE_PX);
    expect(bitmap.close).toHaveBeenCalled();
  });

  it('decodes the photo upright from its EXIF orientation (R-12)', async () => {
    const bitmap = stubBitmap(1200, 1600);
    stubCanvas(() => MB);
    const original = fileOf(2 * MB, 'image/jpeg');

    await prepareReceiptImage(original);

    expect(bitmap.decode).toHaveBeenCalledTimes(1);
    expect(bitmap.decode).toHaveBeenCalledWith(original, { imageOrientation: 'from-image' });
  });

  it('re-encodes a small 1200x1600 photo to JPEG at the same size instead of passing it through (R-12, NFR8)', async () => {
    stubBitmap(1200, 1600);
    const encodes = stubCanvas(() => MB);
    const original = fileOf(2 * MB, 'image/jpeg', 'bon.jpg');

    const result = await prepareReceiptImage(original);

    expect(result).not.toBe(original);
    expect(result.type).toBe('image/jpeg');
    expect(result.size).toBe(MB);
    expect([...encodes]).toEqual([{ width: 1200, height: 1600, type: 'image/jpeg', quality: 0.85 }]);
  });

  it('rejects a photo that is still over 3.5 MB at quality 0.55 with the formats message (R-13)', async () => {
    const bitmap = stubBitmap(2048, 1536);
    const encodes = stubCanvas(() => RECEIPT_UPLOAD_MAX_BYTES + 1);

    await expect(prepareReceiptImage(fileOf(8 * MB, 'image/jpeg'))).rejects.toThrow(t('receipt.badFormat'));

    expect(encodes.map((e) => e.quality)).toEqual([0.85, 0.7, 0.55]);
    expect(bitmap.close).toHaveBeenCalled();
  });

  it('fills a transparent PNG with white before drawing it (R-13)', async () => {
    stubBitmap(800, 600);
    const encodes = stubCanvas(() => MB);

    const result = await prepareReceiptImage(fileOf(MB, 'image/png', 'bon.png'));

    expect(encodes.draws).toEqual(['fillRect #ffffff 0,0,800,600', 'drawImage']);
    expect(result.type).toBe('image/jpeg');
    expect(result.name).toBe('bon.jpg');
  });

  it('rejects a GIF, or a file over 10 MB, with the accepted-formats message before decoding', async () => {
    const bitmap = stubBitmap(1000, 1000);
    stubCanvas(() => MB);

    await expect(prepareReceiptImage(fileOf(MB, 'image/gif', 'bon.gif'))).rejects.toThrow(t('receipt.badFormat'));
    await expect(prepareReceiptImage(fileOf(RECEIPT_MAX_BYTES + 1, 'image/jpeg'))).rejects.toThrow(t('receipt.badFormat'));
    expect(bitmap.decode).not.toHaveBeenCalled();
  });

  it('falls back to a <canvas> element encoded with toBlob when OffscreenCanvas is undefined (R-13)', async () => {
    const bitmap = stubBitmap(4000, 3000);
    const encodes = stubCanvasElement((quality) => (quality > 0.7 ? 5 * MB : 3 * MB));

    const result = await prepareReceiptImage(fileOf(9 * MB, 'image/png', 'bon.png'));

    expect(typeof OffscreenCanvas).toBe('undefined');
    expect(encodes.createElement).toHaveBeenCalledWith('canvas');
    expect([...encodes]).toEqual([
      { width: RECEIPT_UPLOAD_MAX_EDGE_PX, height: 1536, type: 'image/jpeg', quality: 0.85 },
      { width: RECEIPT_UPLOAD_MAX_EDGE_PX, height: 1536, type: 'image/jpeg', quality: 0.7 },
    ]);
    expect(encodes.draws.slice(0, 2)).toEqual([`fillRect #ffffff 0,0,${RECEIPT_UPLOAD_MAX_EDGE_PX},1536`, 'drawImage']);
    expect(result).toBeInstanceOf(File);
    expect(result.type).toBe('image/jpeg');
    expect(result.name).toBe('bon.jpg');
    expect(result.size).toBe(3 * MB);
    expect(result.size).toBeLessThanOrEqual(RECEIPT_UPLOAD_MAX_BYTES);
    expect(bitmap.close).toHaveBeenCalled();
  });

  it('gives the "could not read the image" error when the photo cannot be decoded', async () => {
    stubBitmap(0, 0, true);
    stubCanvas(() => MB);

    const failure = prepareReceiptImage(fileOf(6 * MB, 'image/webp', 'bon.webp'));

    await expect(failure).rejects.toBeInstanceOf(ReceiptImageError);
    await expect(failure).rejects.toThrow(t('receipt.imageUnreadable'));
  });
});

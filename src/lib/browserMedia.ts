import { PDFDocument } from 'pdf-lib';
import type { SupportedFormat } from './types';

export interface InspectedPdf {
  rawBytes: Uint8Array;
  pageCount: number;
  pageWidthPt: number;
  pageHeightPt: number;
}

export interface InspectedImage {
  rawBytes: Uint8Array;
  widthPx: number;
  heightPx: number;
  previewUrl: string;
}

export async function inspectPdfFile(file: File): Promise<InspectedPdf> {
  const buffer = await file.arrayBuffer();
  const rawBytes = new Uint8Array(buffer);
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(rawBytes, { ignoreEncryption: false });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message.toLowerCase().includes('encrypt')) {
      throw new Error('Password-protected PDFs cannot be combined until unlocked.');
    }
    throw new Error('Could not read PDF structure. The file may be corrupted.');
  }

  const pageCount = doc.getPageCount();
  if (pageCount === 0) {
    throw new Error('PDF contains zero pages.');
  }
  const firstPage = doc.getPage(0);
  const { width, height } = firstPage.getSize();

  return {
    rawBytes,
    pageCount,
    pageWidthPt: Math.round(width),
    pageHeightPt: Math.round(height),
  };
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = src;
  });
}

export async function inspectImageFile(file: File): Promise<InspectedImage> {
  const buffer = await file.arrayBuffer();
  const rawBytes = new Uint8Array(buffer);
  const previewUrl = URL.createObjectURL(file);

  try {
    const img = await loadImageElement(previewUrl);
    const widthPx = img.naturalWidth || 800;
    const heightPx = img.naturalHeight || 600;
    return {
      rawBytes,
      widthPx,
      heightPx,
      previewUrl,
    };
  } catch (err) {
    URL.revokeObjectURL(previewUrl);
    throw err;
  }
}

/**
 * Prepares image bytes for Stage 1 (pdf-lib embedding).
 * PNG and JPEG bytes are passed directly when valid; WebP, GIF, BMP, SVG, and AVIF
 * are rasterized onto a clean white-backed HTML5 Canvas and exported as lossless PNG bytes.
 */
export async function prepareImageBytesForPdf(
  rawBytes: Uint8Array,
  format: SupportedFormat,
  mimeType: string
): Promise<{ bytes: Uint8Array; embedFormat: 'PNG' | 'JPEG' }> {
  if (format === 'PNG') {
    return { bytes: rawBytes, embedFormat: 'PNG' };
  }
  if (format === 'JPEG') {
    return { bytes: rawBytes, embedFormat: 'JPEG' };
  }

  const safeMime =
    mimeType ||
    (format === 'SVG'
      ? 'image/svg+xml'
      : format === 'WEBP'
        ? 'image/webp'
        : format === 'GIF'
          ? 'image/gif'
          : format === 'BMP'
            ? 'image/bmp'
            : 'image/avif');

  const blob = new Blob([new Uint8Array(rawBytes)], { type: safeMime });
  const objectUrl = URL.createObjectURL(blob);

  try {
    const img = await loadImageElement(objectUrl);
    const targetWidth = Math.max(1, img.naturalWidth || 1200);
    const targetHeight = Math.max(1, img.naturalHeight || 900);

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas context unavailable for image rasterization.');
    }

    // Fill crisp white background for formats with transparency (SVG, WebP, GIF)
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error(`Failed to convert ${format} image to PNG.`));
        },
        'image/png',
        1
      );
    });

    const pngBuffer = await pngBlob.arrayBuffer();
    return {
      bytes: new Uint8Array(pngBuffer),
      embedFormat: 'PNG',
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

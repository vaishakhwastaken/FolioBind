import {
  buildCompressedFilename,
  clampQuality,
  computeSavings,
  computeScaledDimensions,
  optimizePdfDocument,
} from './compression';
import {
  compressCanvasToIndexedPng,
  encodeIndexedPng,
  hasTransparentPixels,
  qualityToPaletteSize,
} from './pngCompressor';
import type {
  CombinerCompressionSettings,
  CompressedFileResult,
  CompressionSettings,
  MaxDimensionOption,
  SupportedFormat,
} from './types';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image for compression.'));
    img.src = src;
  });
}

async function encodeCanvas(
  canvas: HTMLCanvasElement,
  mimeType: 'image/jpeg' | 'image/webp' | 'image/png',
  quality: number
): Promise<Uint8Array | null> {
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((res) => resolve(res), mimeType, mimeType === 'image/png' ? undefined : quality);
  });
  if (!blob) return null;
  // Some browsers fall back to PNG if WebP encoding isn't supported
  if (mimeType === 'image/webp' && blob.type !== 'image/webp') {
    return null;
  }
  const buffer = await blob.arrayBuffer();
  return new Uint8Array(buffer);
}

function renderToCanvas(
  img: HTMLImageElement,
  maxDimension: MaxDimensionOption,
  fillWhiteBackground: boolean
): { canvas: HTMLCanvasElement; width: number; height: number } {
  const natW = Math.max(1, img.naturalWidth || 1200);
  const natH = Math.max(1, img.naturalHeight || 900);
  const { width, height } = computeScaledDimensions(natW, natH, maxDimension);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas unavailable.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (fillWhiteBackground) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(img, 0, 0, width, height);
  return { canvas, width, height };
}

async function encodeBestPng(
  canvas: HTMLCanvasElement,
  quality: number,
  originalBytes?: number
): Promise<Uint8Array | null> {
  const candidates: Uint8Array[] = [];

  try {
    const indexed = await compressCanvasToIndexedPng(canvas, quality);
    if (indexed) candidates.push(indexed);

    // If an already-optimized PNG didn't shrink at the initial palette size, try a tighter palette
    if (
      originalBytes !== undefined &&
      indexed &&
      indexed.byteLength >= originalBytes
    ) {
      const ctx = canvas.getContext('2d');
      const tighterColors = Math.max(32, Math.floor(qualityToPaletteSize(quality) / 2));
      if (ctx && tighterColors < qualityToPaletteSize(quality)) {
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const tighter = await encodeIndexedPng(
          imageData.data,
          canvas.width,
          canvas.height,
          tighterColors
        );
        candidates.push(tighter);
      }
    }
  } catch {
    // Fall back to browser PNG encoder if CompressionStream is unavailable
  }

  const nativePng = await encodeCanvas(canvas, 'image/png', 1);
  if (nativePng) candidates.push(nativePng);

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.byteLength - b.byteLength);
  return candidates[0];
}

/**
 * Compresses an image file in the browser using HTML5 Canvas scaling + quality encoding.
 * Supports Auto (smallest of WebP, JPEG, and Indexed PNG-8), JPEG, WebP, and PNG outputs
 * with a strict never-inflate guard.
 */
export async function compressImageInBrowser(
  rawBytes: Uint8Array,
  originalName: string,
  sourceFormat: SupportedFormat,
  mimeType: string,
  settings: CompressionSettings
): Promise<CompressedFileResult> {
  const safeMime =
    mimeType ||
    (sourceFormat === 'PNG'
      ? 'image/png'
      : sourceFormat === 'JPEG'
        ? 'image/jpeg'
        : sourceFormat === 'WEBP'
          ? 'image/webp'
          : sourceFormat === 'SVG'
            ? 'image/svg+xml'
            : 'image/png');

  const sourceUrl = URL.createObjectURL(new Blob([new Uint8Array(rawBytes)], { type: safeMime }));
  const clampedQuality = clampQuality(settings.quality);
  const qualityRatio = clampedQuality / 100;

  try {
    const img = await loadImage(sourceUrl);
    let bestBytes: Uint8Array | null = null;
    let bestFormat: SupportedFormat = sourceFormat;
    let bestMime = safeMime;

    if (settings.imageOutputFormat === 'png') {
      const { canvas } = renderToCanvas(img, settings.maxDimension, false);
      bestBytes = await encodeBestPng(
        canvas,
        clampedQuality,
        sourceFormat === 'PNG' ? rawBytes.byteLength : undefined
      );
      bestFormat = 'PNG';
      bestMime = 'image/png';
    } else if (settings.imageOutputFormat === 'jpeg') {
      const { canvas } = renderToCanvas(img, settings.maxDimension, true);
      bestBytes = await encodeCanvas(canvas, 'image/jpeg', qualityRatio);
      bestFormat = 'JPEG';
      bestMime = 'image/jpeg';
    } else if (settings.imageOutputFormat === 'webp') {
      const { canvas } = renderToCanvas(img, settings.maxDimension, false);
      const webpBytes = await encodeCanvas(canvas, 'image/webp', qualityRatio);
      if (webpBytes) {
        bestBytes = webpBytes;
        bestFormat = 'WEBP';
        bestMime = 'image/webp';
      } else {
        const { canvas: jpgCanvas } = renderToCanvas(img, settings.maxDimension, true);
        bestBytes = await encodeCanvas(jpgCanvas, 'image/jpeg', qualityRatio);
        bestFormat = 'JPEG';
        bestMime = 'image/jpeg';
      }
    } else {
      // 'auto': compare WebP, Indexed PNG-8, and JPEG (when opaque) and pick the smallest output
      const { canvas: alphaCanvas } = renderToCanvas(img, settings.maxDimension, false);
      const alphaCtx = alphaCanvas.getContext('2d');
      const isTransparent = alphaCtx
        ? hasTransparentPixels(
            alphaCtx.getImageData(0, 0, alphaCanvas.width, alphaCanvas.height).data
          )
        : false;

      const candidates: { bytes: Uint8Array; format: SupportedFormat; mime: string }[] = [];

      const webpBytes = await encodeCanvas(alphaCanvas, 'image/webp', qualityRatio);
      if (webpBytes) {
        candidates.push({ bytes: webpBytes, format: 'WEBP', mime: 'image/webp' });
      }

      if (!isTransparent) {
        const { canvas: jpgCanvas } = renderToCanvas(img, settings.maxDimension, true);
        const jpegBytes = await encodeCanvas(jpgCanvas, 'image/jpeg', qualityRatio);
        if (jpegBytes) {
          candidates.push({ bytes: jpegBytes, format: 'JPEG', mime: 'image/jpeg' });
        }
      }

      if (sourceFormat === 'PNG' || isTransparent) {
        const pngBytes = await encodeBestPng(
          alphaCanvas,
          clampedQuality,
          sourceFormat === 'PNG' ? rawBytes.byteLength : undefined
        );
        if (pngBytes) {
          candidates.push({ bytes: pngBytes, format: 'PNG', mime: 'image/png' });
        }
      }

      candidates.sort((a, b) => a.bytes.byteLength - b.bytes.byteLength);
      if (candidates.length > 0) {
        bestBytes = candidates[0].bytes;
        bestFormat = candidates[0].format;
        bestMime = candidates[0].mime;
      }
    }

    if (!bestBytes) {
      throw new Error('Failed to encode compressed image.');
    }

    const savings = computeSavings(rawBytes.byteLength, bestBytes.byteLength);
    // Keep original bytes if candidate did not reduce size (only when format matches or in auto mode)
    const shouldKeepOriginal =
      savings.wasAlreadyOptimal &&
      (settings.imageOutputFormat === 'auto' ||
        settings.imageOutputFormat.toUpperCase() === sourceFormat);

    const finalBytes = shouldKeepOriginal ? rawBytes : bestBytes;
    const finalFormat = shouldKeepOriginal ? sourceFormat : bestFormat;
    const finalMime = shouldKeepOriginal ? safeMime : bestMime;
    const finalFilename = buildCompressedFilename(originalName, finalFormat);
    const blobUrl = URL.createObjectURL(
      new Blob([new Uint8Array(finalBytes)], { type: finalMime })
    );

    return {
      bytes: finalBytes,
      blobUrl,
      sizeBytes: finalBytes.byteLength,
      outputFilename: finalFilename,
      outputFormat: finalFormat,
      savedBytes: shouldKeepOriginal ? 0 : Math.max(0, rawBytes.byteLength - finalBytes.byteLength),
      savedPercent: shouldKeepOriginal ? 0 : savings.savedPercent,
      wasAlreadyOptimal: shouldKeepOriginal,
    };
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}

/**
 * Re-encodes an embedded JPEG stream extracted from a PDF using HTML5 Canvas.
 */
async function reencodeEmbeddedJpegInBrowser(
  jpegBytes: Uint8Array,
  _origWidth: number,
  _origHeight: number,
  quality: number,
  maxDimension: MaxDimensionOption
): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  const url = URL.createObjectURL(new Blob([new Uint8Array(jpegBytes)], { type: 'image/jpeg' }));
  try {
    const img = await loadImage(url);
    const { canvas, width, height } = renderToCanvas(img, maxDimension, true);
    const encoded = await encodeCanvas(canvas, 'image/jpeg', clampQuality(quality) / 100);
    if (!encoded) return null;
    return { bytes: encoded, width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Compresses a PDF in the browser using object stream packing, metadata cleanup,
 * and embedded JPEG stream re-compression while preserving vector text.
 */
export async function compressPdfInBrowser(
  rawBytes: Uint8Array,
  originalName: string,
  settings: Pick<CompressionSettings, 'quality' | 'maxDimension' | 'stripMetadata'>
): Promise<CompressedFileResult> {
  const optimized = await optimizePdfDocument(rawBytes, {
    stripMetadata: settings.stripMetadata,
    reencodeEmbeddedJpeg: (jpegBytes, w, h) =>
      reencodeEmbeddedJpegInBrowser(jpegBytes, w, h, settings.quality, settings.maxDimension),
  });

  const outputFilename = buildCompressedFilename(originalName, 'PDF');
  const blobUrl = URL.createObjectURL(
    new Blob([new Uint8Array(optimized.bytes)], { type: 'application/pdf' })
  );

  return {
    bytes: optimized.bytes,
    blobUrl,
    sizeBytes: optimized.bytes.byteLength,
    outputFilename,
    outputFormat: 'PDF',
    savedBytes: optimized.savedBytes,
    savedPercent: optimized.savedPercent,
    wasAlreadyOptimal: optimized.wasAlreadyOptimal,
    embeddedImagesOptimized: optimized.embeddedImagesOptimized,
  };
}

/**
 * Compresses an image to JPEG bytes for Combiner Stage 1 when built-in compression is active.
 */
export async function prepareCompressedImageBytesForPdf(
  rawBytes: Uint8Array,
  format: SupportedFormat,
  mimeType: string,
  settings: CombinerCompressionSettings
): Promise<{ bytes: Uint8Array; embedFormat: 'PNG' | 'JPEG' }> {
  const safeMime =
    mimeType ||
    (format === 'PNG'
      ? 'image/png'
      : format === 'JPEG'
        ? 'image/jpeg'
        : format === 'WEBP'
          ? 'image/webp'
          : format === 'SVG'
            ? 'image/svg+xml'
            : 'image/png');

  const url = URL.createObjectURL(new Blob([new Uint8Array(rawBytes)], { type: safeMime }));
  const clampedQuality = clampQuality(settings.quality);
  try {
    const img = await loadImage(url);
    const { canvas: jpgCanvas } = renderToCanvas(img, settings.maxDimension, true);
    const jpegBytes = await encodeCanvas(jpgCanvas, 'image/jpeg', clampedQuality / 100);

    if (format === 'PNG') {
      const { canvas: pngCanvas } = renderToCanvas(img, settings.maxDimension, false);
      const pngBytes = await encodeBestPng(pngCanvas, clampedQuality, rawBytes.byteLength);
      const bestPng =
        pngBytes && pngBytes.byteLength < rawBytes.byteLength ? pngBytes : rawBytes;

      if (jpegBytes && jpegBytes.byteLength < bestPng.byteLength) {
        return { bytes: jpegBytes, embedFormat: 'JPEG' };
      }
      return { bytes: bestPng, embedFormat: 'PNG' };
    }

    if (!jpegBytes) {
      throw new Error('Could not compress image for PDF embedding.');
    }
    if (format === 'JPEG' && jpegBytes.byteLength >= rawBytes.byteLength) {
      return { bytes: rawBytes, embedFormat: 'JPEG' };
    }
    return { bytes: jpegBytes, embedFormat: 'JPEG' };
  } finally {
    URL.revokeObjectURL(url);
  }
}

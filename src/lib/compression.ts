import { PDFDocument, PDFName, PDFNumber, PDFRawStream } from 'pdf-lib';
import type {
  CompressionPreset,
  MaxDimensionOption,
  SupportedFormat,
} from './types';

export interface PresetConfig {
  label: string;
  description: string;
  quality: number;
  maxDimension: MaxDimensionOption;
}

export const COMPRESSION_PRESETS: Record<Exclude<CompressionPreset, 'custom'>, PresetConfig> = {
  light: {
    label: 'Light',
    description: 'High fidelity with gentle file reduction',
    quality: 85,
    maxDimension: 2400,
  },
  balanced: {
    label: 'Balanced',
    description: 'Strong reduction while keeping crisp readability',
    quality: 70,
    maxDimension: 1800,
  },
  maximum: {
    label: 'Maximum',
    description: 'Smallest file size for email and upload limits',
    quality: 48,
    maxDimension: 1280,
  },
};

export function getPresetConfig(preset: Exclude<CompressionPreset, 'custom'>): PresetConfig {
  return COMPRESSION_PRESETS[preset];
}

export function clampQuality(quality: number): number {
  if (!Number.isFinite(quality)) return 70;
  return Math.min(95, Math.max(20, Math.round(quality)));
}

export function computeScaledDimensions(
  width: number,
  height: number,
  maxDimension: MaxDimensionOption
): { width: number; height: number; wasScaled: boolean } {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));

  if (!maxDimension || maxDimension <= 0) {
    return { width: safeW, height: safeH, wasScaled: false };
  }

  const longest = Math.max(safeW, safeH);
  if (longest <= maxDimension) {
    return { width: safeW, height: safeH, wasScaled: false };
  }

  const scale = maxDimension / longest;
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
    wasScaled: true,
  };
}

export interface SavingsSummary {
  originalBytes: number;
  compressedBytes: number;
  savedBytes: number;
  savedPercent: number;
  wasAlreadyOptimal: boolean;
}

export function computeSavings(originalBytes: number, candidateBytes: number): SavingsSummary {
  const orig = Math.max(0, Math.round(originalBytes));
  const cand = Math.max(0, Math.round(candidateBytes));

  if (orig === 0 || cand >= orig) {
    return {
      originalBytes: orig,
      compressedBytes: orig,
      savedBytes: 0,
      savedPercent: 0,
      wasAlreadyOptimal: true,
    };
  }

  const savedBytes = orig - cand;
  const savedPercent = Math.round((savedBytes / orig) * 100);
  return {
    originalBytes: orig,
    compressedBytes: cand,
    savedBytes,
    savedPercent,
    wasAlreadyOptimal: false,
  };
}

const FORMAT_TO_EXTENSION: Partial<Record<SupportedFormat, string>> = {
  PDF: 'pdf',
  PNG: 'png',
  JPEG: 'jpg',
  WEBP: 'webp',
  GIF: 'gif',
  BMP: 'bmp',
  SVG: 'svg',
  AVIF: 'avif',
};

export function buildCompressedFilename(
  originalName: string,
  outputFormat: SupportedFormat
): string {
  const trimmed = originalName.trim() || 'file';
  const lastDot = trimmed.lastIndexOf('.');
  const stem = lastDot > 0 ? trimmed.slice(0, lastDot) : trimmed;
  const cleanStem = stem.replace(/-compressed$/i, '');
  const ext = FORMAT_TO_EXTENSION[outputFormat] || 'bin';
  return `${cleanStem}-compressed.${ext}`;
}

export type EmbeddedJpegReencoder = (
  jpegBytes: Uint8Array,
  originalWidth: number,
  originalHeight: number
) => Promise<{ bytes: Uint8Array; width: number; height: number } | null>;

export interface OptimizePdfOptions {
  stripMetadata?: boolean;
  reencodeEmbeddedJpeg?: EmbeddedJpegReencoder;
}

export interface OptimizePdfResult {
  bytes: Uint8Array;
  originalBytes: number;
  compressedBytes: number;
  savedBytes: number;
  savedPercent: number;
  wasAlreadyOptimal: boolean;
  embeddedImagesOptimized: number;
}

/**
 * Optimizes a PDF document by:
 * 1. Copying pages into a clean PDFDocument (dropping unreferenced objects & stale cross-refs).
 * 2. Optionally re-compressing embedded JPEG XObject image streams (/DCTDecode) while preserving vector text.
 * 3. Saving with compressed PDF object streams (useObjectStreams: true) and optional metadata removal.
 * 4. Applying a strict never-inflate guard: if the output is not smaller, original bytes are returned untouched.
 */
export async function optimizePdfDocument(
  pdfBytes: Uint8Array,
  options: OptimizePdfOptions = {}
): Promise<OptimizePdfResult> {
  const sourceDoc = await PDFDocument.load(pdfBytes);
  const rebuiltDoc = await PDFDocument.create();

  const pageIndices = sourceDoc.getPageIndices();
  if (pageIndices.length > 0) {
    const copiedPages = await rebuiltDoc.copyPages(sourceDoc, pageIndices);
    for (const page of copiedPages) {
      rebuiltDoc.addPage(page);
    }
  }

  if (options.stripMetadata) {
    rebuiltDoc.setTitle('');
    rebuiltDoc.setAuthor('');
    rebuiltDoc.setSubject('');
    rebuiltDoc.setKeywords([]);
    rebuiltDoc.setCreator('');
    rebuiltDoc.setProducer('');
  } else {
    const existingTitle = sourceDoc.getTitle();
    if (existingTitle) {
      rebuiltDoc.setTitle(existingTitle);
    }
  }

  let embeddedImagesOptimized = 0;

  if (options.reencodeEmbeddedJpeg) {
    const indirectObjects = rebuiltDoc.context.enumerateIndirectObjects();
    for (const [ref, obj] of indirectObjects) {
      if (!(obj instanceof PDFRawStream)) continue;

      const subtype = obj.dict.lookup(PDFName.of('Subtype'));
      if (subtype !== PDFName.of('Image')) continue;

      const filter = obj.dict.lookup(PDFName.of('Filter'));
      // Only safely re-encode standalone JPEG streams without soft alpha masks or CMYK color spaces
      if (filter !== PDFName.of('DCTDecode')) continue;
      if (obj.dict.has(PDFName.of('SMask')) || obj.dict.has(PDFName.of('Mask'))) continue;

      const colorSpace = obj.dict.lookup(PDFName.of('ColorSpace'));
      if (colorSpace === PDFName.of('DeviceCMYK')) continue;

      const widthObj = obj.dict.lookup(PDFName.of('Width'));
      const heightObj = obj.dict.lookup(PDFName.of('Height'));
      const origW = widthObj instanceof PDFNumber ? widthObj.asNumber() : 0;
      const origH = heightObj instanceof PDFNumber ? heightObj.asNumber() : 0;
      const originalStreamBytes = obj.contents;

      if (originalStreamBytes.byteLength < 2048 || origW <= 0 || origH <= 0) {
        continue;
      }

      try {
        const reencoded = await options.reencodeEmbeddedJpeg(
          originalStreamBytes,
          origW,
          origH
        );
        if (reencoded && reencoded.bytes.byteLength < originalStreamBytes.byteLength) {
          const newDict = obj.dict.clone(rebuiltDoc.context);
          newDict.set(PDFName.of('Width'), PDFNumber.of(reencoded.width));
          newDict.set(PDFName.of('Height'), PDFNumber.of(reencoded.height));
          newDict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'));
          newDict.set(PDFName.of('BitsPerComponent'), PDFNumber.of(8));
          newDict.set(PDFName.of('Filter'), PDFName.of('DCTDecode'));
          newDict.set(PDFName.of('Length'), PDFNumber.of(reencoded.bytes.byteLength));
          const replacement = PDFRawStream.of(newDict, reencoded.bytes);
          rebuiltDoc.context.assign(ref, replacement);
          embeddedImagesOptimized += 1;
        }
      } catch {
        // Keep original image stream untouched if decoding fails
      }
    }
  }

  const candidateBytes = await rebuiltDoc.save({
    useObjectStreams: true,
    addDefaultPage: false,
  });

  const savings = computeSavings(pdfBytes.byteLength, candidateBytes.byteLength);
  if (savings.wasAlreadyOptimal) {
    return {
      bytes: pdfBytes,
      ...savings,
      embeddedImagesOptimized: 0,
    };
  }

  return {
    bytes: candidateBytes,
    ...savings,
    embeddedImagesOptimized,
  };
}

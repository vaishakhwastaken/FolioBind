import { PDFDocument, degrees } from 'pdf-lib';
import type {
  DocumentKind,
  ImagePdfSettings,
  MarginPreset,
  MergedPageDetail,
  PageManifestEntry,
  PageSizePreset,
  RotationDegrees,
  SupportedFormat,
} from './types';

export interface FileClassification {
  supported: boolean;
  kind?: DocumentKind;
  format?: SupportedFormat;
  reason?: string;
}

export interface ImagePlacement {
  pageWidth: number;
  pageHeight: number;
  drawX: number;
  drawY: number;
  drawWidth: number;
  drawHeight: number;
}

export interface MergeSourceEntry {
  id: string;
  name: string;
  format: SupportedFormat;
  wasImageConverted: boolean;
  pdfBytes: Uint8Array;
  rotation: RotationDegrees;
  previewUrl?: string;
}

export interface MergeResult {
  mergedBytes: Uint8Array;
  totalPages: number;
  manifest: PageManifestEntry[];
  pages: MergedPageDetail[];
}

const PAGE_DIMENSIONS_PT: Record<Exclude<PageSizePreset, 'original'>, { width: number; height: number }> = {
  a4: { width: 595.28, height: 841.89 },
  letter: { width: 612, height: 792 },
};

const MARGIN_PT: Record<MarginPreset, number> = {
  none: 0,
  compact: 24,
  standard: 48,
};

const MIME_TO_CLASSIFICATION: Record<string, { kind: DocumentKind; format: SupportedFormat }> = {
  'application/pdf': { kind: 'pdf', format: 'PDF' },
  'image/png': { kind: 'image', format: 'PNG' },
  'image/jpeg': { kind: 'image', format: 'JPEG' },
  'image/jpg': { kind: 'image', format: 'JPEG' },
  'image/webp': { kind: 'image', format: 'WEBP' },
  'image/gif': { kind: 'image', format: 'GIF' },
  'image/bmp': { kind: 'image', format: 'BMP' },
  'image/x-ms-bmp': { kind: 'image', format: 'BMP' },
  'image/svg+xml': { kind: 'image', format: 'SVG' },
  'image/avif': { kind: 'image', format: 'AVIF' },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    kind: 'document',
    format: 'DOCX',
  },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
    kind: 'document',
    format: 'XLSX',
  },
  'application/vnd.ms-excel': { kind: 'document', format: 'XLS' },
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': {
    kind: 'document',
    format: 'PPTX',
  },
  'text/csv': { kind: 'document', format: 'CSV' },
  'text/tab-separated-values': { kind: 'document', format: 'TSV' },
  'application/vnd.oasis.opendocument.text': { kind: 'document', format: 'ODT' },
  'application/vnd.oasis.opendocument.spreadsheet': { kind: 'document', format: 'ODS' },
  'application/vnd.oasis.opendocument.presentation': { kind: 'document', format: 'ODP' },
  'text/markdown': { kind: 'document', format: 'MD' },
  'text/x-markdown': { kind: 'document', format: 'MD' },
  'text/html': { kind: 'document', format: 'HTML' },
  'application/rtf': { kind: 'document', format: 'RTF' },
  'text/rtf': { kind: 'document', format: 'RTF' },
  'text/plain': { kind: 'document', format: 'TXT' },
};

const EXT_TO_CLASSIFICATION: Record<string, { kind: DocumentKind; format: SupportedFormat }> = {
  pdf: { kind: 'pdf', format: 'PDF' },
  png: { kind: 'image', format: 'PNG' },
  jpg: { kind: 'image', format: 'JPEG' },
  jpeg: { kind: 'image', format: 'JPEG' },
  webp: { kind: 'image', format: 'WEBP' },
  gif: { kind: 'image', format: 'GIF' },
  bmp: { kind: 'image', format: 'BMP' },
  svg: { kind: 'image', format: 'SVG' },
  avif: { kind: 'image', format: 'AVIF' },
  docx: { kind: 'document', format: 'DOCX' },
  xlsx: { kind: 'document', format: 'XLSX' },
  xls: { kind: 'document', format: 'XLS' },
  pptx: { kind: 'document', format: 'PPTX' },
  csv: { kind: 'document', format: 'CSV' },
  tsv: { kind: 'document', format: 'TSV' },
  odt: { kind: 'document', format: 'ODT' },
  ods: { kind: 'document', format: 'ODS' },
  odp: { kind: 'document', format: 'ODP' },
  md: { kind: 'document', format: 'MD' },
  markdown: { kind: 'document', format: 'MD' },
  html: { kind: 'document', format: 'HTML' },
  htm: { kind: 'document', format: 'HTML' },
  rtf: { kind: 'document', format: 'RTF' },
  txt: { kind: 'document', format: 'TXT' },
};

const FORMAT_CATEGORY_LABELS: Record<SupportedFormat, string> = {
  PDF: 'PDF document',
  PNG: 'PNG image',
  JPEG: 'JPEG image',
  WEBP: 'WebP image',
  GIF: 'GIF image',
  BMP: 'BMP image',
  SVG: 'SVG graphic',
  AVIF: 'AVIF image',
  DOCX: 'Word document',
  XLSX: 'Excel workbook',
  XLS: 'Excel spreadsheet',
  PPTX: 'PowerPoint deck',
  CSV: 'CSV spreadsheet',
  TSV: 'TSV spreadsheet',
  ODT: 'LibreOffice Writer',
  ODS: 'LibreOffice Calc',
  ODP: 'LibreOffice Impress',
  MD: 'Markdown document',
  HTML: 'HTML web document',
  RTF: 'Rich Text document',
  TXT: 'Plain text file',
};

export function getDocumentCategoryLabel(format: SupportedFormat): string {
  return FORMAT_CATEGORY_LABELS[format] || format;
}

export function buildConvertedPdfFilename(originalName: string): string {
  const trimmed = originalName.trim() || 'document';
  const lastDot = trimmed.lastIndexOf('.');
  const stem = lastDot > 0 ? trimmed.slice(0, lastDot) : trimmed;
  return `${stem}.pdf`;
}

export function classifyFile(filename: string, mimeType = ''): FileClassification {
  const parts = filename.trim().toLowerCase().split('.');
  const ext = parts.length > 1 ? parts[parts.length - 1] : '';
  if (ext && EXT_TO_CLASSIFICATION[ext]) {
    const match = EXT_TO_CLASSIFICATION[ext];
    return { supported: true, kind: match.kind, format: match.format };
  }

  const normalizedMime = mimeType.trim().toLowerCase();
  if (normalizedMime && MIME_TO_CLASSIFICATION[normalizedMime]) {
    const match = MIME_TO_CLASSIFICATION[normalizedMime];
    return { supported: true, kind: match.kind, format: match.format };
  }

  return {
    supported: false,
    reason:
      'Unsupported format. Accepted: PDF, images (PNG, JPEG, WebP, GIF, BMP, SVG, AVIF), Office (DOCX, XLSX, XLS, PPTX, CSV), LibreOffice (ODT, ODS, ODP), and Text/Markdown/HTML/RTF.',
  };
}

export function sanitizeOutputFilename(rawName: string): string {
  const trimmed = rawName.trim();
  const base = trimmed.length > 0 ? trimmed : 'combined-document';
  const cleaned = base
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  const safeBase = cleaned.length > 0 ? cleaned : 'combined-document';
  return safeBase.toLowerCase().endsWith('.pdf') ? safeBase : `${safeBase}.pdf`;
}

export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  if (bytes < 1024) {
    return `${Math.round(bytes)} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function rotateDegrees(current: RotationDegrees): RotationDegrees {
  const next = (current + 90) % 360;
  return next as RotationDegrees;
}

export function reorderItems<T>(items: readonly T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return [...items];
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function computeImagePlacement(
  imgWidth: number,
  imgHeight: number,
  settings: ImagePdfSettings
): ImagePlacement {
  const safeW = Math.max(1, imgWidth);
  const safeH = Math.max(1, imgHeight);
  const margin = MARGIN_PT[settings.margin] ?? 0;

  if (settings.pageSize === 'original') {
    // Convert pixel dimensions to PDF points (72pt = 96px -> 0.75 scale) so standard web images match print scale cleanly.
    const baseW = safeW * 0.75;
    const baseH = safeH * 0.75;
    const pageWidth = baseW + margin * 2;
    const pageHeight = baseH + margin * 2;
    return {
      pageWidth,
      pageHeight,
      drawX: margin,
      drawY: margin,
      drawWidth: baseW,
      drawHeight: baseH,
    };
  }

  const preset = PAGE_DIMENSIONS_PT[settings.pageSize];
  const isImageLandscape = safeW > safeH;
  const useLandscape =
    settings.orientation === 'landscape' ||
    (settings.orientation === 'auto' && isImageLandscape);

  const pageWidth = useLandscape ? preset.height : preset.width;
  const pageHeight = useLandscape ? preset.width : preset.height;

  const availWidth = Math.max(1, pageWidth - margin * 2);
  const availHeight = Math.max(1, pageHeight - margin * 2);

  const scale = Math.min(availWidth / safeW, availHeight / safeH);
  const drawWidth = safeW * scale;
  const drawHeight = safeH * scale;
  const drawX = (pageWidth - drawWidth) / 2;
  const drawY = (pageHeight - drawHeight) / 2;

  return {
    pageWidth,
    pageHeight,
    drawX,
    drawY,
    drawWidth,
    drawHeight,
  };
}

/**
 * Stage 1: Converts PNG or JPEG image bytes into a standalone single-page PDF document.
 * Non-PNG/JPEG formats (WebP, GIF, BMP, SVG, AVIF) should be rasterized to PNG bytes
 * via canvas before calling this function.
 */
export async function convertImageBytesToPdf(
  imageBytes: Uint8Array,
  embedFormat: 'PNG' | 'JPEG',
  settings: ImagePdfSettings,
  title?: string
): Promise<{ pdfBytes: Uint8Array; pageWidth: number; pageHeight: number }> {
  const pdfDoc = await PDFDocument.create();
  if (title) {
    pdfDoc.setTitle(title);
  }
  pdfDoc.setCreator('FolioBind');
  pdfDoc.setProducer('FolioBind Image-to-PDF Converter');

  const embeddedImage =
    embedFormat === 'JPEG'
      ? await pdfDoc.embedJpg(imageBytes)
      : await pdfDoc.embedPng(imageBytes);

  const placement = computeImagePlacement(embeddedImage.width, embeddedImage.height, settings);
  const page = pdfDoc.addPage([placement.pageWidth, placement.pageHeight]);
  page.drawImage(embeddedImage, {
    x: placement.drawX,
    y: placement.drawY,
    width: placement.drawWidth,
    height: placement.drawHeight,
  });

  const pdfBytes = await pdfDoc.save();
  return {
    pdfBytes,
    pageWidth: placement.pageWidth,
    pageHeight: placement.pageHeight,
  };
}

/**
 * Stage 2: Merges an ordered list of PDF documents (original PDFs + image-converted PDFs)
 * into a single unified PDF document, applying optional per-document rotation.
 */
export async function mergePdfDocuments(
  entries: readonly MergeSourceEntry[],
  options: { title?: string } = {}
): Promise<MergeResult> {
  if (entries.length === 0) {
    throw new Error('At least one PDF document is required to combine.');
  }

  const mergedPdf = await PDFDocument.create();
  mergedPdf.setTitle(options.title || 'Combined Document');
  mergedPdf.setCreator('FolioBind');
  mergedPdf.setProducer('FolioBind PDF Combiner');

  const manifest: PageManifestEntry[] = [];
  const pages: MergedPageDetail[] = [];
  let currentPageNumber = 1;

  for (const entry of entries) {
    const sourcePdf = await PDFDocument.load(entry.pdfBytes);
    const pageIndices = sourcePdf.getPageIndices();
    if (pageIndices.length === 0) {
      continue;
    }

    const copiedPages = await mergedPdf.copyPages(sourcePdf, pageIndices);
    const startPage = currentPageNumber;

    copiedPages.forEach((page, idx) => {
      const existingAngle = page.getRotation().angle;
      const finalAngle = ((existingAngle + entry.rotation) % 360) as RotationDegrees;
      if (entry.rotation !== 0) {
        page.setRotation(degrees(finalAngle));
      }
      mergedPdf.addPage(page);

      const { width, height } = page.getSize();
      const swapped = finalAngle === 90 || finalAngle === 270;
      pages.push({
        pageNumber: currentPageNumber,
        sourceId: entry.id,
        sourceName: entry.name,
        sourceFormat: entry.format,
        wasImageConverted: entry.wasImageConverted,
        sourcePageIndex: idx + 1,
        sourcePageTotal: copiedPages.length,
        widthPt: Math.round(swapped ? height : width),
        heightPt: Math.round(swapped ? width : height),
        rotation: entry.rotation,
        previewUrl: entry.previewUrl,
      });
      currentPageNumber += 1;
    });

    const endPage = currentPageNumber - 1;

    manifest.push({
      sourceId: entry.id,
      sourceName: entry.name,
      sourceFormat: entry.format,
      wasImageConverted: entry.wasImageConverted,
      startPage,
      endPage,
      pageCount: copiedPages.length,
      rotation: entry.rotation,
    });
  }

  const mergedBytes = await mergedPdf.save();
  return {
    mergedBytes,
    totalPages: currentPageNumber - 1,
    manifest,
    pages,
  };
}

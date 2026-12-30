import type {
  DocumentKind,
  RotationDegrees,
  SupportedFormat,
} from './types';

export interface FileClassification {
  supported: boolean;
  kind?: DocumentKind;
  format?: SupportedFormat;
  reason?: string;
}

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
  'application/epub+zip': { kind: 'document', format: 'EPUB' },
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
  epub: { kind: 'document', format: 'EPUB' },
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
  EPUB: 'EPUB e-book',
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
      'Unsupported format. Accepted: PDF, images (PNG, JPEG, WebP, GIF, BMP, SVG, AVIF), Office (DOCX, XLSX, XLS, PPTX, CSV), LibreOffice (ODT, ODS, ODP), EPUB, and Text/Markdown/HTML/RTF.',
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

export type DocumentKind = 'pdf' | 'image';

export type SupportedFormat =
  | 'PDF'
  | 'PNG'
  | 'JPEG'
  | 'WEBP'
  | 'GIF'
  | 'BMP'
  | 'SVG'
  | 'AVIF';

export type RotationDegrees = 0 | 90 | 180 | 270;

export type ConversionStatus = 'ready' | 'pending' | 'converting' | 'converted' | 'error';

export type PageSizePreset = 'a4' | 'letter' | 'original';

export type PageOrientation = 'auto' | 'portrait' | 'landscape';

export type MarginPreset = 'none' | 'compact' | 'standard';

export type QueueFilter = 'all' | 'pdf' | 'image';

export type AppView = 'combiner' | 'preview' | 'formats';

export interface ImagePdfSettings {
  pageSize: PageSizePreset;
  orientation: PageOrientation;
  margin: MarginPreset;
}

export interface QueuedItem {
  id: string;
  name: string;
  kind: DocumentKind;
  format: SupportedFormat;
  mimeType: string;
  sizeBytes: number;
  pageCount: number;
  widthPx?: number;
  heightPx?: number;
  pageWidthPt?: number;
  pageHeightPt?: number;
  previewUrl?: string;
  rawBytes: Uint8Array;
  rotation: RotationDegrees;
  conversionStatus: ConversionStatus;
  convertedPdfBytes?: Uint8Array;
  conversionError?: string;
}

export interface PageManifestEntry {
  sourceId: string;
  sourceName: string;
  sourceFormat: SupportedFormat;
  wasImageConverted: boolean;
  startPage: number;
  endPage: number;
  pageCount: number;
  rotation: RotationDegrees;
}

export interface MergedPageDetail {
  pageNumber: number;
  sourceId: string;
  sourceName: string;
  sourceFormat: SupportedFormat;
  wasImageConverted: boolean;
  sourcePageIndex: number;
  sourcePageTotal: number;
  widthPt: number;
  heightPt: number;
  rotation: RotationDegrees;
  previewUrl?: string;
}

export interface MergedOutput {
  filename: string;
  bytes: Uint8Array;
  blobUrl: string;
  sizeBytes: number;
  totalPages: number;
  sourceCount: number;
  convertedImageCount: number;
  createdAt: string;
  manifest: PageManifestEntry[];
  pages: MergedPageDetail[];
}

export interface PipelineProgress {
  active: boolean;
  stage: 'converting' | 'merging' | 'idle';
  label: string;
  current: number;
  total: number;
}

export interface IntakeError {
  id: string;
  filename: string;
  reason: string;
}

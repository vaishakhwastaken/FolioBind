export type DocumentKind = 'pdf' | 'image' | 'document';

export type SupportedFormat =
  | 'PDF'
  | 'PNG'
  | 'JPEG'
  | 'WEBP'
  | 'GIF'
  | 'BMP'
  | 'SVG'
  | 'AVIF'
  | 'DOCX'
  | 'XLSX'
  | 'XLS'
  | 'PPTX'
  | 'CSV'
  | 'TSV'
  | 'ODT'
  | 'ODS'
  | 'ODP'
  | 'EPUB'
  | 'MD'
  | 'HTML'
  | 'RTF'
  | 'TXT';

export type RotationDegrees = 0 | 90 | 180 | 270;

export type ConversionStatus = 'ready' | 'pending' | 'converting' | 'converted' | 'error';

export type PageSizePreset = 'a4' | 'letter' | 'original';

export type DocumentPageSizePreset = 'a4' | 'letter' | 'legal';

export type PageOrientation = 'auto' | 'portrait' | 'landscape';

export type MarginPreset = 'none' | 'compact' | 'standard';

export type SpreadsheetFitMode = 'fit-width' | 'natural';

export type QueueFilter = 'all' | 'pdf' | 'document' | 'image';

export type AppView = 'combiner' | 'converter' | 'compressor' | 'preview' | 'formats';

export type CompressionPreset = 'light' | 'balanced' | 'maximum' | 'custom';

export type CombinerCompressionPreset = 'off' | CompressionPreset;

export type ImageOutputFormat = 'auto' | 'jpeg' | 'webp' | 'png';

export type MaxDimensionOption = null | 2400 | 1800 | 1280 | 960;

export interface CompressionSettings {
  preset: CompressionPreset;
  quality: number; // 20..95
  maxDimension: MaxDimensionOption;
  imageOutputFormat: ImageOutputFormat;
  stripMetadata: boolean;
}

export interface CombinerCompressionSettings {
  preset: CombinerCompressionPreset;
  quality: number; // 20..95
  maxDimension: MaxDimensionOption;
  stripMetadata: boolean;
}

export interface ImagePdfSettings {
  pageSize: PageSizePreset;
  orientation: PageOrientation;
  margin: MarginPreset;
}

export interface DocumentPdfSettings {
  pageSize: DocumentPageSizePreset;
  orientation: PageOrientation;
  margin: MarginPreset;
  spreadsheetFit: SpreadsheetFitMode;
  showGridlines: boolean;
}

export interface QueuedItem {
  id: string;
  name: string;
  kind: DocumentKind;
  format: SupportedFormat;
  mimeType: string;
  sizeBytes: number;
  pageCount: number;
  structureSummary?: string;
  widthPx?: number;
  heightPx?: number;
  pageWidthPt?: number;
  pageHeightPt?: number;
  previewUrl?: string;
  pagePreviewUrls?: string[];
  rawBytes: Uint8Array;
  rotation: RotationDegrees;
  conversionStatus: ConversionStatus;
  convertedPdfBytes?: Uint8Array;
  conversionError?: string;
}

export interface ConvertedPdfResult {
  pdfBytes: Uint8Array;
  blobUrl: string;
  sizeBytes: number;
  pageCount: number;
  outputFilename: string;
}

export interface ConverterItem {
  id: string;
  name: string;
  format: SupportedFormat;
  categoryLabel: string;
  mimeType: string;
  sizeBytes: number;
  structureSummary?: string;
  rawBytes: Uint8Array;
  status: 'idle' | 'converting' | 'done' | 'error';
  result?: ConvertedPdfResult;
  error?: string;
}

export interface CompressedFileResult {
  bytes: Uint8Array;
  blobUrl: string;
  sizeBytes: number;
  outputFilename: string;
  outputFormat: SupportedFormat;
  savedBytes: number;
  savedPercent: number;
  wasAlreadyOptimal: boolean;
  embeddedImagesOptimized?: number;
}

export interface CompressorItem {
  id: string;
  name: string;
  kind: DocumentKind;
  format: SupportedFormat;
  mimeType: string;
  sizeBytes: number;
  pageCount?: number;
  widthPx?: number;
  heightPx?: number;
  previewUrl?: string;
  pagePreviewUrls?: string[];
  rawBytes: Uint8Array;
  status: 'idle' | 'compressing' | 'done' | 'error';
  result?: CompressedFileResult;
  error?: string;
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
  convertedDocumentCount: number;
  createdAt: string;
  manifest: PageManifestEntry[];
  pages: MergedPageDetail[];
  compressionApplied: boolean;
  compressionLabel?: string;
  inputTotalBytes: number;
  savedPercentAgainstInput: number;
}

export interface PipelineProgress {
  active: boolean;
  stage: 'converting' | 'merging' | 'compressing' | 'idle';
  label: string;
  current: number;
  total: number;
}

export interface IntakeError {
  id: string;
  filename: string;
  reason: string;
}

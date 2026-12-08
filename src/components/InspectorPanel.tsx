import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  Loader2,
} from 'lucide-react';
import { COMPRESSION_PRESETS, getPresetConfig } from '../lib/compressionPresets';
import { formatByteSize, sanitizeOutputFilename } from '../lib/fileHelpers';
import type {
  CombinerCompressionPreset,
  CombinerCompressionSettings,
  DocumentPageSizePreset,
  DocumentPdfSettings,
  ImagePdfSettings,
  MarginPreset,
  MaxDimensionOption,
  MergedOutput,
  PageOrientation,
  PageSizePreset,
  PipelineProgress,
  QueuedItem,
  SpreadsheetFitMode,
} from '../lib/types';

interface InspectorPanelProps {
  items: QueuedItem[];
  outputFilename: string;
  onOutputFilenameChange: (value: string) => void;
  imageSettings: ImagePdfSettings;
  onImageSettingsChange: (next: ImagePdfSettings) => void;
  documentSettings: DocumentPdfSettings;
  onDocumentSettingsChange: (next: DocumentPdfSettings) => void;
  compressionSettings: CombinerCompressionSettings;
  onCompressionSettingsChange: (next: CombinerCompressionSettings) => void;
  progress: PipelineProgress;
  combineError: string | null;
  mergedOutput: MergedOutput | null;
  isOutputStale: boolean;
  onCombine: () => void;
  onDownload: () => void;
  onOpenPreview: () => void;
}

export function InspectorPanel({
  items,
  outputFilename,
  onOutputFilenameChange,
  imageSettings,
  onImageSettingsChange,
  documentSettings,
  onDocumentSettingsChange,
  compressionSettings,
  onCompressionSettingsChange,
  progress,
  combineError,
  mergedOutput,
  isOutputStale,
  onCombine,
  onDownload,
  onOpenPreview,
}: InspectorPanelProps) {
  const pdfItems = items.filter((item) => item.kind === 'pdf');
  const documentItems = items.filter((item) => item.kind === 'document');
  const imageItems = items.filter((item) => item.kind === 'image');
  const pendingDocumentCount = documentItems.filter(
    (item) => item.conversionStatus !== 'converted'
  ).length;
  const pendingImageCount = imageItems.filter(
    (item) => item.conversionStatus !== 'converted'
  ).length;
  const totalEstimatedPages = items.reduce((sum, item) => sum + item.pageCount, 0);
  const totalInputBytes = items.reduce((sum, item) => sum + item.sizeBytes, 0);
  const sanitizedName = sanitizeOutputFilename(outputFilename);
  const isOriginalSize = imageSettings.pageSize === 'original';

  const canCombine = items.length > 0 && !progress.active;
  const progressPercent =
    progress.total > 0 ? Math.min(100, Math.round((progress.current / progress.total) * 100)) : 0;

  return (
    <aside
      aria-label="Export settings and output"
      className="rounded-xl border border-slate-200 bg-white lg:sticky lg:top-24"
    >
      {/* Section 1: Output Filename */}
      <div className="p-5">
        <h2 className="font-display text-sm font-semibold text-slate-900">Output settings</h2>
        <div className="mt-3.5">
          <label
            htmlFor="output-filename"
            className="block text-xs font-medium text-slate-700"
          >
            Output filename
          </label>
          <input
            id="output-filename"
            type="text"
            value={outputFilename}
            onChange={(e) => onOutputFilenameChange(e.target.value)}
            disabled={progress.active}
            placeholder="combined-document.pdf"
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15 disabled:bg-slate-50"
          />
          <p className="mt-1.5 font-mono text-[11px] text-slate-500 truncate">
            Saves as {sanitizedName}
          </p>
        </div>
      </div>

      {/* Section 2: Image-to-PDF Formatting */}
      <div className="border-t border-slate-100 p-5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-display text-xs font-semibold text-slate-900">
            Image-to-PDF conversion
          </h3>
          <span className="text-[11px] text-slate-500 tabular-nums">
            {imageItems.length === 0
              ? 'No images queued'
              : `${imageItems.length} ${imageItems.length === 1 ? 'image' : 'images'}`}
          </span>
        </div>

        <div className="mt-3.5 space-y-3.5">
          <div>
            <label
              htmlFor="page-size-select"
              className="block text-xs font-medium text-slate-700"
            >
              Page size
            </label>
            <select
              id="page-size-select"
              value={imageSettings.pageSize}
              onChange={(e) =>
                onImageSettingsChange({
                  ...imageSettings,
                  pageSize: e.target.value as PageSizePreset,
                })
              }
              disabled={progress.active}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15 disabled:bg-slate-50"
            >
              <option value="a4">A4 (210 × 297 mm)</option>
              <option value="letter">US Letter (8.5 × 11 in)</option>
              <option value="original">Match image dimensions</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="orientation-select"
                className="block text-xs font-medium text-slate-700"
              >
                Orientation
              </label>
              <select
                id="orientation-select"
                value={imageSettings.orientation}
                onChange={(e) =>
                  onImageSettingsChange({
                    ...imageSettings,
                    orientation: e.target.value as PageOrientation,
                  })
                }
                disabled={progress.active || isOriginalSize}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15 disabled:bg-slate-50 disabled:text-slate-400"
              >
                <option value="auto">Auto</option>
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="margin-select"
                className="block text-xs font-medium text-slate-700"
              >
                Margins
              </label>
              <select
                id="margin-select"
                value={imageSettings.margin}
                onChange={(e) =>
                  onImageSettingsChange({
                    ...imageSettings,
                    margin: e.target.value as MarginPreset,
                  })
                }
                disabled={progress.active}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15 disabled:bg-slate-50"
              >
                <option value="none">None (0 pt)</option>
                <option value="compact">Compact (24 pt)</option>
                <option value="standard">Standard (48 pt)</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Section 2A: Document-to-PDF Layout (visible when Office/ODF/Text files are queued) */}
      {documentItems.length > 0 && (
        <div className="border-t border-slate-100 p-5">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-display text-xs font-semibold text-slate-900">
              Document-to-PDF layout
            </h3>
            <span className="text-[11px] text-slate-500 tabular-nums">
              {documentItems.length} {documentItems.length === 1 ? 'doc' : 'docs'}
            </span>
          </div>

          <div className="mt-3.5 space-y-3">
            <div>
              <label
                htmlFor="combiner-doc-page-size"
                className="block text-xs font-medium text-slate-700"
              >
                Document page size
              </label>
              <select
                id="combiner-doc-page-size"
                value={documentSettings.pageSize}
                onChange={(e) =>
                  onDocumentSettingsChange({
                    ...documentSettings,
                    pageSize: e.target.value as DocumentPageSizePreset,
                  })
                }
                disabled={progress.active}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15 disabled:bg-slate-50"
              >
                <option value="a4">A4 (210 × 297 mm)</option>
                <option value="letter">US Letter (8.5 × 11 in)</option>
                <option value="legal">US Legal (8.5 × 14 in)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="combiner-doc-orientation"
                  className="block text-xs font-medium text-slate-700"
                >
                  Orientation
                </label>
                <select
                  id="combiner-doc-orientation"
                  value={documentSettings.orientation}
                  onChange={(e) =>
                    onDocumentSettingsChange({
                      ...documentSettings,
                      orientation: e.target.value as PageOrientation,
                    })
                  }
                  disabled={progress.active}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15 disabled:bg-slate-50"
                >
                  <option value="auto">Auto</option>
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="combiner-doc-margin"
                  className="block text-xs font-medium text-slate-700"
                >
                  Margins
                </label>
                <select
                  id="combiner-doc-margin"
                  value={documentSettings.margin}
                  onChange={(e) =>
                    onDocumentSettingsChange({
                      ...documentSettings,
                      margin: e.target.value as MarginPreset,
                    })
                  }
                  disabled={progress.active}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15 disabled:bg-slate-50"
                >
                  <option value="none">Minimal (18 pt)</option>
                  <option value="compact">Compact (36 pt)</option>
                  <option value="standard">Standard (54 pt)</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="combiner-doc-sheet-fit"
                className="block text-xs font-medium text-slate-700"
              >
                Spreadsheet fit
              </label>
              <select
                id="combiner-doc-sheet-fit"
                value={documentSettings.spreadsheetFit}
                onChange={(e) =>
                  onDocumentSettingsChange({
                    ...documentSettings,
                    spreadsheetFit: e.target.value as SpreadsheetFitMode,
                  })
                }
                disabled={progress.active}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15 disabled:bg-slate-50"
              >
                <option value="fit-width">Fit columns to page width</option>
                <option value="natural">Natural column width</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Section 2B: Built-in Output Compression */}
      <div className="border-t border-slate-100 p-5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-display text-xs font-semibold text-slate-900">
            Output compression
          </h3>
          <span className="font-mono text-[11px] text-slate-500">
            {compressionSettings.preset === 'off'
              ? 'Off'
              : compressionSettings.preset === 'custom'
                ? `Custom · ${compressionSettings.quality}%`
                : `${COMPRESSION_PRESETS[compressionSettings.preset].label} · ${compressionSettings.quality}%`}
          </span>
        </div>

        <div
          role="group"
          aria-label="Combiner output compression preset"
          className="mt-2.5 grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1"
        >
          {(['off', 'light', 'balanced', 'maximum'] as const).map((presetKey) => {
            const active = compressionSettings.preset === presetKey;
            const label =
              presetKey === 'off'
                ? 'Off'
                : presetKey === 'maximum'
                  ? 'Max'
                  : COMPRESSION_PRESETS[presetKey].label;
            return (
              <button
                key={presetKey}
                type="button"
                disabled={progress.active}
                aria-pressed={active}
                onClick={() => {
                  if (presetKey === 'off') {
                    onCompressionSettingsChange({
                      ...compressionSettings,
                      preset: 'off',
                    });
                  } else {
                    const cfg = getPresetConfig(presetKey);
                    onCompressionSettingsChange({
                      ...compressionSettings,
                      preset: presetKey as CombinerCompressionPreset,
                      quality: cfg.quality,
                      maxDimension: cfg.maxDimension,
                    });
                  }
                }}
                className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-700 ${
                  active
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {compressionSettings.preset !== 'off' && (
          <div className="mt-3.5 space-y-3">
            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="combiner-compression-quality"
                  className="text-xs font-medium text-slate-700"
                >
                  Quality
                </label>
                <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                  {compressionSettings.quality}%
                </span>
              </div>
              <input
                id="combiner-compression-quality"
                type="range"
                min={20}
                max={95}
                step={1}
                value={compressionSettings.quality}
                disabled={progress.active}
                onChange={(e) =>
                  onCompressionSettingsChange({
                    ...compressionSettings,
                    preset: 'custom',
                    quality: Number(e.target.value),
                  })
                }
                className="mt-1.5 w-full accent-blue-700 cursor-pointer disabled:opacity-50"
              />
            </div>

            <div>
              <label
                htmlFor="combiner-max-dim"
                className="block text-xs font-medium text-slate-700"
              >
                Max image dimension
              </label>
              <select
                id="combiner-max-dim"
                value={
                  compressionSettings.maxDimension === null
                    ? 'original'
                    : String(compressionSettings.maxDimension)
                }
                disabled={progress.active}
                onChange={(e) => {
                  const val = e.target.value;
                  onCompressionSettingsChange({
                    ...compressionSettings,
                    preset: 'custom',
                    maxDimension:
                      val === 'original' ? null : (Number(val) as MaxDimensionOption),
                  });
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15 disabled:bg-slate-50"
              >
                <option value="original">Keep original resolution</option>
                <option value="2400">2400 px</option>
                <option value="1800">1800 px</option>
                <option value="1280">1280 px</option>
                <option value="960">960 px</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Section 3: Pipeline Summary & Primary Action */}
      <div className="border-t border-slate-100 p-5">
        <dl className="space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <dt className="text-slate-500">PDF documents</dt>
            <dd className="font-mono font-medium text-slate-900 tabular-nums">
              {pdfItems.length}
            </dd>
          </div>
          {documentItems.length > 0 && (
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Office &amp; text docs</dt>
              <dd className="font-mono font-medium text-slate-900 tabular-nums">
                {documentItems.length}
                {pendingDocumentCount === 0 && (
                  <span className="ml-1.5 font-sans font-normal text-emerald-700">· converted</span>
                )}
              </dd>
            </div>
          )}
          <div className="flex items-center justify-between">
            <dt className="text-slate-500">Images (converted first)</dt>
            <dd className="font-mono font-medium text-slate-900 tabular-nums">
              {imageItems.length}
              {imageItems.length > 0 && pendingImageCount === 0 && (
                <span className="ml-1.5 font-sans font-normal text-emerald-700">· converted</span>
              )}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-slate-500">Estimated output pages</dt>
            <dd className="font-mono font-medium text-slate-900 tabular-nums">
              {totalEstimatedPages}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-slate-500">Total input size</dt>
            <dd className="font-mono font-medium text-slate-900 tabular-nums">
              {formatByteSize(totalInputBytes)}
            </dd>
          </div>
        </dl>

        {progress.active && (
          <div className="mt-4 space-y-1.5" role="status" aria-live="polite">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-blue-700 truncate">{progress.label}</span>
              <span className="font-mono text-slate-500 tabular-nums">{progressPercent}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full bg-blue-700 transition-all duration-150"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}

        {combineError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 text-red-600 shrink-0" aria-hidden="true" />
            <span>{combineError}</span>
          </div>
        )}

        <button
          type="button"
          onClick={onCombine}
          disabled={!canCombine}
          className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          {progress.active ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Processing PDF…
            </>
          ) : (
            <>
              <FileCheck2 className="h-4 w-4" aria-hidden="true" />
              Combine into one PDF
            </>
          )}
        </button>

        {items.length === 0 && (
          <p className="mt-2 text-center text-xs text-slate-500">
            Add at least one PDF, Office doc, or image to enable combining.
          </p>
        )}
      </div>

      {/* Section 4: Combined Result */}
      {mergedOutput && (
        <div
          data-testid="merged-result-panel"
          className="border-t border-slate-200 bg-slate-50/70 p-5 rounded-b-xl"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2
                className="h-4 w-4 text-emerald-700 shrink-0"
                aria-hidden="true"
              />
              <h3 className="font-display text-sm font-semibold text-slate-900 truncate">
                Combined PDF ready
              </h3>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
              {formatByteSize(mergedOutput.sizeBytes)}
            </span>
          </div>

          <p
            className="mt-1.5 truncate font-mono text-xs text-slate-700"
            title={mergedOutput.filename}
          >
            {mergedOutput.filename}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {mergedOutput.totalPages} {mergedOutput.totalPages === 1 ? 'page' : 'pages'} ·{' '}
            {mergedOutput.sourceCount} {mergedOutput.sourceCount === 1 ? 'file' : 'files'}
            {mergedOutput.convertedDocumentCount > 0 &&
              ` · ${mergedOutput.convertedDocumentCount} ${
                mergedOutput.convertedDocumentCount === 1 ? 'doc' : 'docs'
              } converted`}
            {mergedOutput.convertedImageCount > 0 &&
              ` · ${mergedOutput.convertedImageCount} ${
                mergedOutput.convertedImageCount === 1 ? 'image' : 'images'
              } converted`}
          </p>

          {mergedOutput.compressionApplied && (
            <p className="mt-1 text-xs font-medium text-emerald-700 tabular-nums">
              {mergedOutput.compressionLabel}
              {mergedOutput.savedPercentAgainstInput > 0
                ? ` · −${mergedOutput.savedPercentAgainstInput}% smaller than input`
                : ' · Optimized locally'}
            </p>
          )}

          {isOutputStale && (
            <p className="mt-2 text-xs font-medium text-amber-700">
              Queue or settings changed since last merge. Combine again to refresh this file.
            </p>
          )}

          <div className="mt-4 flex items-center gap-2.5">
            <button
              type="button"
              onClick={onDownload}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={onOpenPreview}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              Preview
            </button>
          </div>

          {/* Compact page manifest */}
          <div className="mt-4 border-t border-slate-200/80 pt-3">
            <p className="text-[11px] font-semibold text-slate-600">Page sequence</p>
            <ul className="mt-2 space-y-1.5 text-xs">
              {mergedOutput.manifest.map((entry) => {
                const rangeLabel =
                  entry.startPage === entry.endPage
                    ? `p. ${entry.startPage}`
                    : `p. ${entry.startPage}–${entry.endPage}`;
                return (
                  <li
                    key={`${entry.sourceId}-${entry.startPage}`}
                    className="flex items-baseline justify-between gap-3"
                  >
                    <span className="truncate text-slate-700" title={entry.sourceName}>
                      {entry.sourceName}
                      {(entry.wasImageConverted || entry.sourceFormat !== 'PDF') && (
                        <span className="ml-1 text-[11px] text-slate-400">
                          (from {entry.sourceFormat})
                        </span>
                      )}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                      {rangeLabel}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </aside>
  );
}

import { useState, type DragEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  Layers,
  Loader2,
  Presentation,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { formatByteSize } from '../lib/pdfPipeline';
import type {
  ConverterItem,
  DocumentPageSizePreset,
  DocumentPdfSettings,
  IntakeError,
  MarginPreset,
  PageOrientation,
  PipelineProgress,
  SpreadsheetFitMode,
  SupportedFormat,
} from '../lib/types';

interface ConverterViewProps {
  items: ConverterItem[];
  settings: DocumentPdfSettings;
  onSettingsChange: (next: DocumentPdfSettings) => void;
  progress: PipelineProgress;
  errors: IntakeError[];
  onDismissErrors: () => void;
  isIngesting: boolean;
  isLoadingSamples: boolean;
  onFilesDropped: (files: FileList | File[]) => void;
  onSelectFilesClick: () => void;
  onLoadSampleFiles: () => void;
  onConvertAll: () => void;
  onRemoveItem: (id: string) => void;
  onClearAll: () => void;
  onDownloadItem: (item: ConverterItem) => void;
  onDownloadAll: () => void;
  onSendToCombiner: () => void;
  onSendToCompressor: () => void;
  isStale: boolean;
}

function DocumentFormatThumbnail({ format }: { format: SupportedFormat }) {
  const isSpreadsheet =
    format === 'XLSX' ||
    format === 'XLS' ||
    format === 'ODS' ||
    format === 'CSV' ||
    format === 'TSV';
  const isSlides = format === 'PPTX' || format === 'ODP';

  return (
    <div className="relative flex h-12 w-10 flex-col items-center justify-center rounded border border-slate-200 bg-slate-50 shrink-0">
      {isSpreadsheet ? (
        <FileSpreadsheet className="h-4 w-4 text-emerald-700" aria-hidden="true" />
      ) : isSlides ? (
        <Presentation className="h-4 w-4 text-amber-700" aria-hidden="true" />
      ) : (
        <FileText className="h-4 w-4 text-blue-700" aria-hidden="true" />
      )}
      <span className="mt-0.5 font-mono text-[9px] font-semibold text-slate-600">{format}</span>
    </div>
  );
}

export function ConverterView({
  items,
  settings,
  onSettingsChange,
  progress,
  errors,
  onDismissErrors,
  isIngesting,
  isLoadingSamples,
  onFilesDropped,
  onSelectFilesClick,
  onLoadSampleFiles,
  onConvertAll,
  onRemoveItem,
  onClearAll,
  onDownloadItem,
  onDownloadAll,
  onSendToCombiner,
  onSendToCompressor,
  isStale,
}: ConverterViewProps) {
  const [isDragActive, setIsDragActive] = useState(false);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragActive) setIsDragActive(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDragActive(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesDropped(e.dataTransfer.files);
    }
  };

  const doneItems = items.filter((item) => item.status === 'done' && item.result);
  const totalInputBytes = items.reduce((sum, item) => sum + item.sizeBytes, 0);
  const totalConvertedPages = doneItems.reduce(
    (sum, item) => sum + (item.result?.pageCount ?? 0),
    0
  );
  const totalConvertedBytes = doneItems.reduce(
    (sum, item) => sum + (item.result?.sizeBytes ?? 0),
    0
  );

  const progressPercent =
    progress.total > 0 ? Math.min(100, Math.round((progress.current / progress.total) * 100)) : 0;

  return (
    <div className="space-y-6">
      {/* Compact Header & Inline Unboxed Summary */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
            Convert documents, sheets, and slides to PDF
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Turn Office, LibreOffice, Google exports, and text files into selectable PDFs locally.
          </p>
        </div>

        {items.length > 0 && (
          <div
            data-testid="converter-summary"
            className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 tabular-nums shrink-0"
          >
            <span className="font-medium text-slate-900">
              {items.length} {items.length === 1 ? 'file' : 'files'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatByteSize(totalInputBytes)} input</span>
            {doneItems.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-emerald-700">
                  {doneItems.length} converted ({totalConvertedPages}{' '}
                  {totalConvertedPages === 1 ? 'page' : 'pages'})
                </span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Main 2-column workspace */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Left Column: Multi-Format Dropzone & Conversion Queue */}
        <div className="lg:col-span-8 min-w-0 space-y-5">
          {/* Dropzone */}
          <div className="space-y-3">
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              data-testid="converter-dropzone"
              className={`rounded-xl border border-dashed transition-colors duration-150 ${
                isDragActive
                  ? 'border-blue-600 bg-blue-50/70'
                  : 'border-slate-300 bg-white hover:border-slate-400'
              } ${items.length > 0 ? 'px-5 py-5' : 'px-6 py-12 sm:px-10 sm:py-14'}`}
            >
              <div
                className={`flex flex-col ${
                  items.length > 0
                    ? 'sm:flex-row sm:items-center sm:justify-between gap-4'
                    : 'items-center text-center'
                }`}
              >
                <div
                  className={
                    items.length > 0
                      ? 'flex items-start sm:items-center gap-3.5 min-w-0 flex-1'
                      : 'flex flex-col items-center'
                  }
                >
                  <div
                    className={`flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 shrink-0 ${
                      items.length > 0 ? 'h-10 w-10' : 'mb-4 h-12 w-12'
                    }`}
                  >
                    <FolderPlus
                      className={items.length > 0 ? 'h-5 w-5' : 'h-6 w-6'}
                      aria-hidden="true"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="font-display text-sm sm:text-base font-semibold text-slate-900">
                      {isDragActive
                        ? 'Release documents to add to the converter'
                        : items.length > 0
                          ? 'Add more Office, LibreOffice, or text files'
                          : 'Drop Office, LibreOffice, or text files to convert'}
                    </p>
                    <p className="mt-1 text-xs sm:text-sm text-slate-500">
                      Word, Excel, PowerPoint, LibreOffice, Markdown, HTML, RTF, and TXT
                    </p>
                  </div>
                </div>

                <div
                  className={`flex flex-wrap items-center gap-2.5 shrink-0 ${
                    items.length > 0 ? 'w-full sm:w-auto' : 'mt-6 justify-center'
                  }`}
                >
                  <button
                    type="button"
                    onClick={onSelectFilesClick}
                    disabled={isIngesting || progress.active}
                    className="inline-flex flex-1 sm:flex-initial items-center justify-center rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                  >
                    {isIngesting ? 'Inspecting files…' : 'Select Documents'}
                  </button>
                  <button
                    type="button"
                    onClick={onLoadSampleFiles}
                    disabled={isLoadingSamples || isIngesting || progress.active}
                    className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950 disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                  >
                    <Layers className="h-4 w-4 text-slate-500" aria-hidden="true" />
                    {isLoadingSamples ? 'Preparing samples…' : 'Load sample office files'}
                  </button>
                </div>
              </div>
            </div>

            {errors.length > 0 && (
              <div
                role="alert"
                className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <AlertCircle className="mt-0.5 h-4 w-4 text-red-600 shrink-0" aria-hidden="true" />
                  <div className="space-y-1 min-w-0">
                    <p className="font-medium text-red-900">
                      {errors.length === 1
                        ? '1 file could not be added'
                        : `${errors.length} files could not be added`}
                    </p>
                    <ul className="space-y-0.5 text-xs text-red-800">
                      {errors.map((err) => (
                        <li key={err.id} className="break-words">
                          <span className="font-medium">{err.filename}</span> — {err.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onDismissErrors}
                  aria-label="Dismiss converter file errors"
                  className="rounded p-1 text-red-700 hover:bg-red-100 shrink-0 focus-visible:outline-2 focus-visible:outline-red-700"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          {/* Empty State Explainer vs Conversion Queue */}
          {items.length === 0 ? (
            <section
              aria-label="How universal PDF conversion works"
              className="rounded-xl border border-slate-200 bg-white px-6 py-7"
            >
              <h2 className="font-display text-sm font-semibold text-slate-900">
                How FolioBind converts office &amp; text files
              </h2>
              <ol className="mt-4 grid gap-6 sm:grid-cols-3">
                <li className="space-y-1.5">
                  <p className="font-mono text-xs font-medium text-blue-700 tabular-nums">01</p>
                  <p className="text-sm font-semibold text-slate-900">Universal Format Intake</p>
                  <p className="text-xs leading-relaxed text-slate-600">
                    Parses Office, LibreOffice, Google exports, and text files locally in your
                    browser.
                  </p>
                </li>
                <li className="space-y-1.5">
                  <p className="font-mono text-xs font-medium text-blue-700 tabular-nums">02</p>
                  <p className="text-sm font-semibold text-slate-900">Smart Layout &amp; Fitting</p>
                  <p className="text-xs leading-relaxed text-slate-600">
                    Auto-selects Landscape for slides and wide sheets, Portrait for documents.
                  </p>
                </li>
                <li className="space-y-1.5">
                  <p className="font-mono text-xs font-medium text-blue-700 tabular-nums">03</p>
                  <p className="text-sm font-semibold text-slate-900">Selectable Vector PDFs</p>
                  <p className="text-xs leading-relaxed text-slate-600">
                    Outputs crisp, searchable PDFs ready to download, merge, or compress.
                  </p>
                </li>
              </ol>
            </section>
          ) : (
            <section
              aria-label="Document conversion queue"
              className="rounded-xl border border-slate-200 bg-white"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
                <h2 className="font-display text-sm font-semibold text-slate-900 tabular-nums">
                  Documents queued ({items.length})
                </h2>
                <button
                  type="button"
                  onClick={onClearAll}
                  disabled={progress.active}
                  className="text-xs font-medium text-slate-600 transition-colors hover:text-red-700 disabled:opacity-40 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 rounded"
                >
                  Clear queue
                </button>
              </div>

              <ul data-testid="converter-queue" className="divide-y divide-slate-100">
                {items.map((item) => (
                  <li
                    key={item.id}
                    data-testid="converter-item"
                    className="flex flex-wrap sm:flex-nowrap items-center gap-x-3.5 gap-y-2.5 px-4 py-3.5 sm:px-5 hover:bg-slate-50/70 transition-colors"
                  >
                    <DocumentFormatThumbnail format={item.format} />

                    {/* Filename & unboxed metadata */}
                    <div className="min-w-0 flex-1">
                      <p
                        className="truncate text-sm font-medium text-slate-900"
                        title={item.name}
                      >
                        {item.name}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 tabular-nums">
                        <span className="font-mono font-medium text-slate-700">{item.format}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.categoryLabel}</span>
                        {item.structureSummary && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{item.structureSummary}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{formatByteSize(item.sizeBytes)}</span>
                        <span aria-hidden="true">·</span>

                        {item.status === 'done' && item.result ? (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            PDF ready · {item.result.pageCount}{' '}
                            {item.result.pageCount === 1 ? 'page' : 'pages'} ·{' '}
                            {formatByteSize(item.result.sizeBytes)}
                          </span>
                        ) : item.status === 'converting' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-blue-700">
                            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                            Converting to PDF…
                          </span>
                        ) : item.status === 'error' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-red-700">
                            <AlertCircle className="h-3 w-3" aria-hidden="true" />
                            {item.error || 'Conversion failed'}
                          </span>
                        ) : (
                          <span>Ready to convert</span>
                        )}
                      </div>
                    </div>

                    {/* Row Actions */}
                    <div className="flex w-full sm:w-auto items-center justify-end gap-1.5 border-t border-slate-100 pt-2 sm:border-t-0 sm:pt-0 shrink-0">
                      {item.status === 'done' && item.result && (
                        <button
                          type="button"
                          onClick={() => onDownloadItem(item)}
                          aria-label={`Download PDF for ${item.name}`}
                          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-700"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          Download PDF
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.id)}
                        disabled={progress.active}
                        aria-label={`Remove ${item.name}`}
                        title="Remove file"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700 disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-blue-700"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {/* Right Column: Sticky PDF Layout & Export Inspector */}
        <div className="lg:col-span-4 min-w-0">
          <aside
            aria-label="PDF layout and export settings"
            className="rounded-xl border border-slate-200 bg-white lg:sticky lg:top-24"
          >
            {/* Page Layout Settings */}
            <div className="p-5">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                PDF layout settings
              </h2>

              <div className="mt-3.5 space-y-3.5">
                <div>
                  <label
                    htmlFor="converter-page-size"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Page size
                  </label>
                  <select
                    id="converter-page-size"
                    value={settings.pageSize}
                    disabled={progress.active}
                    onChange={(e) =>
                      onSettingsChange({
                        ...settings,
                        pageSize: e.target.value as DocumentPageSizePreset,
                      })
                    }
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
                      htmlFor="converter-orientation"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Orientation
                    </label>
                    <select
                      id="converter-orientation"
                      value={settings.orientation}
                      disabled={progress.active}
                      onChange={(e) =>
                        onSettingsChange({
                          ...settings,
                          orientation: e.target.value as PageOrientation,
                        })
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15 disabled:bg-slate-50"
                    >
                      <option value="auto">Auto (Smart)</option>
                      <option value="portrait">Portrait</option>
                      <option value="landscape">Landscape</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="converter-margin"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Margins
                    </label>
                    <select
                      id="converter-margin"
                      value={settings.margin}
                      disabled={progress.active}
                      onChange={(e) =>
                        onSettingsChange({
                          ...settings,
                          margin: e.target.value as MarginPreset,
                        })
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15 disabled:bg-slate-50"
                    >
                      <option value="none">Minimal (18 pt)</option>
                      <option value="compact">Compact (36 pt)</option>
                      <option value="standard">Standard (54 pt)</option>
                    </select>
                  </div>
                </div>

                <p className="text-[11px] leading-relaxed text-slate-500">
                  Auto orientation uses Landscape for slide decks and wide spreadsheets (6+
                  columns) and Portrait for text documents.
                </p>
              </div>
            </div>

            {/* Spreadsheet & Table Fitting */}
            <div className="border-t border-slate-100 p-5 space-y-3.5">
              <h3 className="font-display text-xs font-semibold text-slate-900">
                Spreadsheet &amp; table fit
              </h3>

              <div>
                <div
                  role="group"
                  aria-label="Spreadsheet column fit mode"
                  className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1"
                >
                  {(
                    [
                      { id: 'fit-width', label: 'Fit to page width' },
                      { id: 'natural', label: 'Natural width' },
                    ] as { id: SpreadsheetFitMode; label: string }[]
                  ).map((opt) => {
                    const active = settings.spreadsheetFit === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={progress.active}
                        aria-pressed={active}
                        onClick={() =>
                          onSettingsChange({
                            ...settings,
                            spreadsheetFit: opt.id,
                          })
                        }
                        className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-700 ${
                          active
                            ? 'bg-white text-slate-950 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center gap-2.5 pt-0.5 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={settings.showGridlines}
                  disabled={progress.active}
                  onChange={(e) =>
                    onSettingsChange({
                      ...settings,
                      showGridlines: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded border-slate-300 accent-blue-700"
                />
                <span>Show table &amp; spreadsheet gridlines</span>
              </label>
            </div>

            {/* Summary & Convert CTA */}
            <div className="border-t border-slate-100 p-5">
              <dl className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <dt className="text-slate-500">Queued documents</dt>
                  <dd className="font-mono font-medium text-slate-900 tabular-nums">
                    {items.length}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-500">Total input size</dt>
                  <dd className="font-mono font-medium text-slate-900 tabular-nums">
                    {formatByteSize(totalInputBytes)}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-500">Converted PDFs</dt>
                  <dd className="font-mono font-medium text-slate-900 tabular-nums">
                    {doneItems.length > 0
                      ? `${doneItems.length} (${totalConvertedPages}p · ${formatByteSize(totalConvertedBytes)})`
                      : '—'}
                  </dd>
                </div>
              </dl>

              {progress.active && (
                <div className="mt-4 space-y-1.5" role="status" aria-live="polite">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-blue-700 truncate">{progress.label}</span>
                    <span className="font-mono text-slate-500 tabular-nums">
                      {progressPercent}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full bg-blue-700 transition-all duration-150"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={onConvertAll}
                disabled={items.length === 0 || progress.active}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                {progress.active ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Converting to PDF…
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    Convert to PDF
                  </>
                )}
              </button>

              {items.length === 0 && (
                <p className="mt-2 text-center text-xs text-slate-500">
                  Add Office, LibreOffice, or text files to begin converting.
                </p>
              )}
            </div>

            {/* Completed Batch Handoff Panel */}
            {!progress.active && doneItems.length > 0 && (
              <div
                data-testid="converter-results-panel"
                className="border-t border-slate-200 bg-slate-50/70 p-5 rounded-b-xl space-y-3"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2
                    className="h-4 w-4 text-emerald-700 shrink-0"
                    aria-hidden="true"
                  />
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    {doneItems.length} {doneItems.length === 1 ? 'PDF ready' : 'PDFs ready'}
                  </h3>
                </div>

                {isStale && (
                  <p className="text-xs font-medium text-amber-700">
                    Layout settings changed since last conversion. Convert again to apply updates.
                  </p>
                )}

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={onDownloadAll}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download all PDFs ({doneItems.length})
                  </button>
                  <button
                    type="button"
                    onClick={onSendToCombiner}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                  >
                    Send all PDFs to Combiner
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={onSendToCompressor}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                  >
                    Send to Compressor
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}

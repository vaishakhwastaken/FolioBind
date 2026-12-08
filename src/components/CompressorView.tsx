import { useState, type DragEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileText,
  FolderPlus,
  Layers,
  Loader2,
  Minimize2,
  Trash2,
  X,
} from 'lucide-react';
import { COMPRESSION_PRESETS, getPresetConfig } from '../lib/compressionPresets';
import { formatByteSize } from '../lib/fileHelpers';
import type {
  CompressionPreset,
  CompressionSettings,
  CompressorItem,
  ImageOutputFormat,
  IntakeError,
  MaxDimensionOption,
  PipelineProgress,
} from '../lib/types';

interface CompressorViewProps {
  items: CompressorItem[];
  settings: CompressionSettings;
  onSettingsChange: (next: CompressionSettings) => void;
  progress: PipelineProgress;
  errors: IntakeError[];
  onDismissErrors: () => void;
  isIngesting: boolean;
  isLoadingSamples: boolean;
  onFilesDropped: (files: FileList | File[]) => void;
  onSelectFilesClick: () => void;
  onLoadSampleFiles: () => void;
  onCompressAll: () => void;
  onRemoveItem: (id: string) => void;
  onClearAll: () => void;
  onDownloadItem: (item: CompressorItem) => void;
  onDownloadAll: () => void;
  onSendToCombiner: () => void;
  isStale: boolean;
}

export function CompressorView({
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
  onCompressAll,
  onRemoveItem,
  onClearAll,
  onDownloadItem,
  onDownloadAll,
  onSendToCombiner,
  isStale,
}: CompressorViewProps) {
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

  const handlePresetClick = (preset: Exclude<CompressionPreset, 'custom'>) => {
    const config = getPresetConfig(preset);
    onSettingsChange({
      ...settings,
      preset,
      quality: config.quality,
      maxDimension: config.maxDimension,
    });
  };

  const doneItems = items.filter((item) => item.status === 'done' && item.result);
  const totalOriginalBytes = items.reduce((sum, item) => sum + item.sizeBytes, 0);
  const completedOriginalBytes = doneItems.reduce((sum, item) => sum + item.sizeBytes, 0);
  const completedCompressedBytes = doneItems.reduce(
    (sum, item) => sum + (item.result ? item.result.sizeBytes : item.sizeBytes),
    0
  );
  const totalSavedBytes = Math.max(0, completedOriginalBytes - completedCompressedBytes);
  const totalSavedPercent =
    completedOriginalBytes > 0
      ? Math.round((totalSavedBytes / completedOriginalBytes) * 100)
      : 0;

  const progressPercent =
    progress.total > 0 ? Math.min(100, Math.round((progress.current / progress.total) * 100)) : 0;

  return (
    <div className="space-y-6">
      {/* Compact Header & Live Aggregate Savings */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
            Compress PDFs and images locally
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Shrink PDFs and images locally with presets or a custom quality slider.
          </p>
        </div>

        {items.length > 0 && (
          <div
            data-testid="compressor-summary"
            className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 tabular-nums shrink-0"
          >
            <span className="font-medium text-slate-900">
              {items.length} {items.length === 1 ? 'file' : 'files'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatByteSize(totalOriginalBytes)} input</span>
            {doneItems.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-emerald-700">
                  {totalSavedPercent > 0
                    ? `−${totalSavedPercent}% (${formatByteSize(totalSavedBytes)} saved)`
                    : 'Already optimal'}
                </span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Main 2-column workspace */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Left Column: Dropzone & Compression Queue */}
        <div className="lg:col-span-8 min-w-0 space-y-5">
          {/* Dropzone */}
          <div className="space-y-3">
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              data-testid="compressor-dropzone"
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
                        ? 'Release files to add to the compressor'
                        : items.length > 0
                          ? 'Add more PDFs or images to compress'
                          : 'Drop PDFs and images here to compress'}
                    </p>
                    <p className="mt-1 text-xs sm:text-sm text-slate-500">
                      PDF, PNG, JPEG, WebP, GIF, BMP, SVG, and AVIF · Processed locally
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
                    {isIngesting ? 'Inspecting files…' : 'Select Files'}
                  </button>
                  <button
                    type="button"
                    onClick={onLoadSampleFiles}
                    disabled={isLoadingSamples || isIngesting || progress.active}
                    className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950 disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                  >
                    <Layers className="h-4 w-4 text-slate-500" aria-hidden="true" />
                    {isLoadingSamples ? 'Preparing samples…' : 'Load sample files'}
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
                  aria-label="Dismiss compressor file errors"
                  className="rounded p-1 text-red-700 hover:bg-red-100 shrink-0 focus-visible:outline-2 focus-visible:outline-red-700"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          {/* Empty Explainer vs Populated Queue */}
          {items.length === 0 ? (
            <section
              aria-label="How local compression works"
              className="rounded-xl border border-slate-200 bg-white px-6 py-7"
            >
              <h2 className="font-display text-sm font-semibold text-slate-900">
                How FolioBind reduces file size
              </h2>
              <ol className="mt-4 grid gap-6 sm:grid-cols-3">
                <li className="space-y-1.5">
                  <p className="font-mono text-xs font-medium text-blue-700 tabular-nums">01</p>
                  <p className="text-sm font-semibold text-slate-900">PDF Stream Optimization</p>
                  <p className="text-xs leading-relaxed text-slate-600">
                    Re-encodes embedded JPEG images inside PDF pages and packs object streams while
                    keeping selectable vector text sharp.
                  </p>
                </li>
                <li className="space-y-1.5">
                  <p className="font-mono text-xs font-medium text-blue-700 tabular-nums">02</p>
                  <p className="text-sm font-semibold text-slate-900">Adaptive Image Encoding</p>
                  <p className="text-xs leading-relaxed text-slate-600">
                    Applies your chosen quality and max resolution across JPEG, WebP, or PNG—or
                    automatically picks the smallest output format.
                  </p>
                </li>
                <li className="space-y-1.5">
                  <p className="font-mono text-xs font-medium text-blue-700 tabular-nums">03</p>
                  <p className="text-sm font-semibold text-slate-900">Never-Inflate Guarantee</p>
                  <p className="text-xs leading-relaxed text-slate-600">
                    If a file is already tightly compressed, FolioBind keeps the smaller original
                    bytes and flags it clearly.
                  </p>
                </li>
              </ol>
            </section>
          ) : (
            <section
              aria-label="Compression queue"
              className="rounded-xl border border-slate-200 bg-white"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
                <h2 className="font-display text-sm font-semibold text-slate-900 tabular-nums">
                  Files queued ({items.length})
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

              <ul data-testid="compressor-queue" className="divide-y divide-slate-100">
                {items.map((item) => (
                  <li
                    key={item.id}
                    data-testid="compressor-item"
                    className="flex flex-wrap sm:flex-nowrap items-center gap-x-3.5 gap-y-2.5 px-4 py-3.5 sm:px-5 hover:bg-slate-50/70 transition-colors"
                  >
                    {/* Thumbnail */}
                    <div className="relative flex h-12 w-10 items-center justify-center overflow-hidden rounded border border-slate-200 bg-slate-50 shrink-0">
                      {item.kind === 'image' && item.previewUrl ? (
                        <img
                          src={item.previewUrl}
                          alt={`Thumbnail of ${item.name}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center text-slate-500">
                          <FileText className="h-4 w-4 text-blue-700" aria-hidden="true" />
                          <span className="mt-0.5 font-mono text-[10px] font-semibold text-slate-600 tabular-nums">
                            {item.pageCount || 1}p
                          </span>
                        </div>
                      )}
                    </div>

                    {/* File info & savings */}
                    <div className="min-w-0 flex-1">
                      <p
                        className="truncate text-sm font-medium text-slate-900"
                        title={item.name}
                      >
                        {item.name}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 tabular-nums">
                        <span className="font-mono font-medium text-slate-700">
                          {item.format}
                          {item.result && item.result.outputFormat !== item.format
                            ? ` → ${item.result.outputFormat}`
                            : ''}
                        </span>
                        <span aria-hidden="true">·</span>
                        {item.status === 'done' && item.result ? (
                          <>
                            <span className="font-mono text-slate-500">
                              {formatByteSize(item.sizeBytes)} →{' '}
                              <span className="font-semibold text-slate-900">
                                {formatByteSize(item.result.sizeBytes)}
                              </span>
                            </span>
                            <span aria-hidden="true">·</span>
                            {item.result.wasAlreadyOptimal ? (
                              <span className="text-slate-600">Already optimal (0%)</span>
                            ) : (
                              <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />−
                                {item.result.savedPercent}% saved
                              </span>
                            )}
                          </>
                        ) : item.status === 'compressing' ? (
                          <>
                            <span className="font-mono">{formatByteSize(item.sizeBytes)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-medium text-blue-700">
                              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                              Compressing…
                            </span>
                          </>
                        ) : item.status === 'error' ? (
                          <>
                            <span className="font-mono">{formatByteSize(item.sizeBytes)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-medium text-red-700">
                              <AlertCircle className="h-3 w-3" aria-hidden="true" />
                              {item.error || 'Compression failed'}
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="font-mono">{formatByteSize(item.sizeBytes)}</span>
                            {item.widthPx && item.heightPx && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {item.widthPx}×{item.heightPx} px
                                </span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>Ready to compress</span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Row Actions */}
                    <div className="flex w-full sm:w-auto items-center justify-end gap-1.5 border-t border-slate-100 pt-2 sm:border-t-0 sm:pt-0 shrink-0">
                      {item.status === 'done' && item.result && (
                        <button
                          type="button"
                          onClick={() => onDownloadItem(item)}
                          aria-label={`Download compressed ${item.name}`}
                          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-700"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          Download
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

        {/* Right Column: Sticky Compression Settings Inspector */}
        <div className="lg:col-span-4 min-w-0">
          <aside
            aria-label="Compression settings and batch savings"
            className="rounded-xl border border-slate-200 bg-white lg:sticky lg:top-24"
          >
            {/* Presets & Custom Quality Slider */}
            <div className="p-5">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Compression strength
                </h2>
                <span className="font-mono text-xs text-slate-500">
                  {settings.preset === 'custom'
                    ? 'Custom'
                    : COMPRESSION_PRESETS[settings.preset].label}
                </span>
              </div>

              <div
                role="group"
                aria-label="Compression preset"
                className="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1"
              >
                {(['light', 'balanced', 'maximum'] as const).map((presetKey) => {
                  const active = settings.preset === presetKey;
                  return (
                    <button
                      key={presetKey}
                      type="button"
                      onClick={() => handlePresetClick(presetKey)}
                      disabled={progress.active}
                      aria-pressed={active}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-700 ${
                        active
                          ? 'bg-white text-slate-950 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {COMPRESSION_PRESETS[presetKey].label}
                    </button>
                  );
                })}
              </div>

              <p className="mt-2 text-xs text-slate-500">
                {settings.preset === 'custom'
                  ? 'Custom quality and resolution target active.'
                  : COMPRESSION_PRESETS[settings.preset].description}
              </p>

              {/* Custom Quality Slider */}
              <div className="mt-4">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="compressor-quality-slider"
                    className="text-xs font-medium text-slate-700"
                  >
                    Quality
                  </label>
                  <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                    {settings.quality}%
                  </span>
                </div>
                <input
                  id="compressor-quality-slider"
                  type="range"
                  min={20}
                  max={95}
                  step={1}
                  value={settings.quality}
                  disabled={progress.active}
                  onChange={(e) =>
                    onSettingsChange({
                      ...settings,
                      preset: 'custom',
                      quality: Number(e.target.value),
                    })
                  }
                  className="mt-2 w-full accent-blue-700 cursor-pointer disabled:opacity-50"
                />
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                  <span>Smaller size</span>
                  <span>Higher detail</span>
                </div>
              </div>
            </div>

            {/* Resolution, Format & Metadata Controls */}
            <div className="border-t border-slate-100 p-5 space-y-3.5">
              <div>
                <label
                  htmlFor="compressor-max-dim"
                  className="block text-xs font-medium text-slate-700"
                >
                  Max image dimension
                </label>
                <select
                  id="compressor-max-dim"
                  value={settings.maxDimension === null ? 'original' : String(settings.maxDimension)}
                  disabled={progress.active}
                  onChange={(e) => {
                    const val = e.target.value;
                    const parsed: MaxDimensionOption =
                      val === 'original' ? null : (Number(val) as MaxDimensionOption);
                    onSettingsChange({
                      ...settings,
                      preset: 'custom',
                      maxDimension: parsed,
                    });
                  }}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15 disabled:bg-slate-50"
                >
                  <option value="original">Keep original resolution</option>
                  <option value="2400">2400 px (High print detail)</option>
                  <option value="1800">1800 px (Balanced document)</option>
                  <option value="1280">1280 px (Web &amp; email)</option>
                  <option value="960">960 px (Compact sharing)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="compressor-image-format"
                  className="block text-xs font-medium text-slate-700"
                >
                  Image output format
                </label>
                <select
                  id="compressor-image-format"
                  value={settings.imageOutputFormat}
                  disabled={progress.active}
                  onChange={(e) =>
                    onSettingsChange({
                      ...settings,
                      imageOutputFormat: e.target.value as ImageOutputFormat,
                    })
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15 disabled:bg-slate-50"
                >
                  <option value="auto">Auto (smallest of WebP / JPEG)</option>
                  <option value="jpeg">JPEG (.jpg)</option>
                  <option value="webp">WebP (.webp)</option>
                  <option value="png">PNG (.png lossless)</option>
                </select>
              </div>

              <label className="flex items-center gap-2.5 pt-1 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={settings.stripMetadata}
                  disabled={progress.active}
                  onChange={(e) =>
                    onSettingsChange({
                      ...settings,
                      stripMetadata: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded border-slate-300 accent-blue-700"
                />
                <span>Strip PDF document metadata</span>
              </label>
            </div>

            {/* Batch Summary & Action CTA */}
            <div className="border-t border-slate-100 p-5">
              <dl className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <dt className="text-slate-500">Original total</dt>
                  <dd className="font-mono font-medium text-slate-900 tabular-nums">
                    {formatByteSize(totalOriginalBytes)}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-500">Compressed total</dt>
                  <dd className="font-mono font-medium text-slate-900 tabular-nums">
                    {doneItems.length > 0 ? formatByteSize(completedCompressedBytes) : '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-500">Total saved</dt>
                  <dd
                    className={`font-mono font-medium tabular-nums ${
                      totalSavedBytes > 0 ? 'text-emerald-700' : 'text-slate-900'
                    }`}
                  >
                    {doneItems.length > 0
                      ? totalSavedBytes > 0
                        ? `−${formatByteSize(totalSavedBytes)} (${totalSavedPercent}%)`
                        : '0 B (optimal)'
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
                onClick={onCompressAll}
                disabled={items.length === 0 || progress.active}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                {progress.active ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Compressing…
                  </>
                ) : (
                  <>
                    <Minimize2 className="h-4 w-4" aria-hidden="true" />
                    Compress files
                  </>
                )}
              </button>

              {items.length === 0 && (
                <p className="mt-2 text-center text-xs text-slate-500">
                  Add PDFs or images to begin compressing.
                </p>
              )}
            </div>

            {/* Batch Completed Handoff Section */}
            {!progress.active && doneItems.length > 0 && (
              <div
                data-testid="compressor-results-panel"
                className="border-t border-slate-200 bg-slate-50/70 p-5 rounded-b-xl space-y-3"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2
                    className="h-4 w-4 text-emerald-700 shrink-0"
                    aria-hidden="true"
                  />
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    {doneItems.length}{' '}
                    {doneItems.length === 1 ? 'file compressed' : 'files compressed'}
                  </h3>
                </div>

                {isStale && (
                  <p className="text-xs font-medium text-amber-700">
                    Compression settings changed. Run Compress files again to apply updates.
                  </p>
                )}

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={onDownloadAll}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download all ({doneItems.length})
                  </button>
                  <button
                    type="button"
                    onClick={onSendToCombiner}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                  >
                    Send to Combiner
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

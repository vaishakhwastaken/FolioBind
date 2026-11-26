import { useState, type DragEvent } from 'react';
import { AlertCircle, FolderPlus, Layers, X } from 'lucide-react';
import type { IntakeError } from '../lib/types';

interface DropZoneProps {
  onFilesDropped: (files: FileList | File[]) => void;
  onSelectFilesClick: () => void;
  onLoadSampleBundle: () => void;
  isLoadingSamples: boolean;
  isIngesting: boolean;
  hasItems: boolean;
  errors: IntakeError[];
  onDismissErrors: () => void;
}

export function DropZone({
  onFilesDropped,
  onSelectFilesClick,
  onLoadSampleBundle,
  isLoadingSamples,
  isIngesting,
  hasItems,
  errors,
  onDismissErrors,
}: DropZoneProps) {
  const [isDragActive, setIsDragActive] = useState(false);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragActive) {
      setIsDragActive(true);
    }
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) {
      return;
    }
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

  return (
    <div className="space-y-3">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        data-testid="file-dropzone"
        className={`rounded-xl border border-dashed transition-colors duration-150 ${
          isDragActive
            ? 'border-blue-600 bg-blue-50/70'
            : 'border-slate-300 bg-white hover:border-slate-400'
        } ${hasItems ? 'px-5 py-5' : 'px-6 py-12 sm:px-10 sm:py-14'}`}
      >
        <div
          className={`flex flex-col ${
            hasItems
              ? 'sm:flex-row sm:items-center sm:justify-between gap-4'
              : 'items-center text-center'
          }`}
        >
          <div
            className={
              hasItems
                ? 'flex items-start sm:items-center gap-3.5 min-w-0 flex-1'
                : 'flex flex-col items-center'
            }
          >
            <div
              className={`flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 shrink-0 ${
                hasItems ? 'h-10 w-10' : 'mb-4 h-12 w-12'
              }`}
            >
              <FolderPlus className={hasItems ? 'h-5 w-5' : 'h-6 w-6'} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm sm:text-base font-semibold text-slate-900">
                {isDragActive
                  ? 'Release files to add to the queue'
                  : hasItems
                    ? 'Add more PDFs or images'
                    : 'Drop PDFs and images here to combine'}
              </p>
              <p className="mt-1 text-xs sm:text-sm text-slate-500">
                Accepts PDF, PNG, JPEG, WebP, GIF, BMP, SVG, and AVIF. Images are automatically
                converted to PDF first.
              </p>
            </div>
          </div>

          <div
            className={`flex flex-wrap items-center gap-2.5 shrink-0 ${
              hasItems ? 'w-full sm:w-auto' : 'mt-6 justify-center'
            }`}
          >
            <button
              type="button"
              onClick={onSelectFilesClick}
              disabled={isIngesting}
              className="inline-flex flex-1 sm:flex-initial items-center justify-center rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              {isIngesting ? 'Inspecting files…' : 'Select PDFs & Images'}
            </button>
            <button
              type="button"
              onClick={onLoadSampleBundle}
              disabled={isLoadingSamples || isIngesting}
              className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950 disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              <Layers className="h-4 w-4 text-slate-500" aria-hidden="true" />
              {isLoadingSamples ? 'Preparing samples…' : 'Load sample bundle'}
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
            aria-label="Dismiss file errors"
            className="rounded p-1 text-red-700 hover:bg-red-100 shrink-0 focus-visible:outline-2 focus-visible:outline-red-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

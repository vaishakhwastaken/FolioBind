import { useState, type DragEvent } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  GripVertical,
  Loader2,
  Presentation,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { formatByteSize } from '../lib/pdfPipeline';
import type { QueueFilter, QueuedItem } from '../lib/types';

interface QueueListProps {
  items: QueuedItem[];
  filter: QueueFilter;
  onFilterChange: (filter: QueueFilter) => void;
  onMoveItem: (fromIndex: number, toIndex: number) => void;
  onRotateItem: (id: string) => void;
  onRemoveItem: (id: string) => void;
  onClearAll: () => void;
  disabled: boolean;
}

export function QueueList({
  items,
  filter,
  onFilterChange,
  onMoveItem,
  onRotateItem,
  onRemoveItem,
  onClearAll,
  disabled,
}: QueueListProps) {
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dropTargetIndex, setDropTargetIndex] = useState<number | null>(null);

  const pdfCount = items.filter((i) => i.kind === 'pdf').length;
  const documentCount = items.filter((i) => i.kind === 'document').length;
  const imageCount = items.filter((i) => i.kind === 'image').length;

  const indexedItems = items
    .map((item, globalIndex) => ({ item, globalIndex }))
    .filter(({ item }) => {
      if (filter === 'pdf') return item.kind === 'pdf';
      if (filter === 'document') return item.kind === 'document';
      if (filter === 'image') return item.kind === 'image';
      return true;
    });

  const handleDragStart = (e: DragEvent<HTMLLIElement>, globalIndex: number) => {
    if (disabled) return;
    setDraggedIndex(globalIndex);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(globalIndex));
  };

  const handleDragOver = (e: DragEvent<HTMLLIElement>, globalIndex: number) => {
    if (disabled || draggedIndex === null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropTargetIndex !== globalIndex) {
      setDropTargetIndex(globalIndex);
    }
  };

  const handleDrop = (e: DragEvent<HTMLLIElement>, targetGlobalIndex: number) => {
    e.preventDefault();
    if (disabled || draggedIndex === null) return;
    if (draggedIndex !== targetGlobalIndex) {
      onMoveItem(draggedIndex, targetGlobalIndex);
    }
    setDraggedIndex(null);
    setDropTargetIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDropTargetIndex(null);
  };

  if (items.length === 0) {
    return (
      <section
        aria-label="Two-stage processing workflow"
        className="rounded-xl border border-slate-200 bg-white px-6 py-7"
      >
        <h2 className="font-display text-sm font-semibold text-slate-900">
          How your files are combined
        </h2>
        <ol className="mt-4 grid gap-6 sm:grid-cols-3">
          <li className="space-y-1.5">
            <p className="font-mono text-xs font-medium text-blue-700 tabular-nums">01</p>
            <p className="text-sm font-semibold text-slate-900">Intake &amp; Arrange</p>
            <p className="text-xs leading-relaxed text-slate-600">
              Add PDFs, Office docs, or images, then drag to reorder and rotate items in 90° steps.
            </p>
          </li>
          <li className="space-y-1.5">
            <p className="font-mono text-xs font-medium text-blue-700 tabular-nums">02</p>
            <p className="text-sm font-semibold text-slate-900">Auto-Convert to PDF</p>
            <p className="text-xs leading-relaxed text-slate-600">
              Office docs, text files, and images convert into standalone PDFs using your layout
              settings.
            </p>
          </li>
          <li className="space-y-1.5">
            <p className="font-mono text-xs font-medium text-blue-700 tabular-nums">03</p>
            <p className="text-sm font-semibold text-slate-900">Merge into One PDF</p>
            <p className="text-xs leading-relaxed text-slate-600">
              All PDFs merge cleanly in order—ready to preview, compress, or download locally.
            </p>
          </li>
        </ol>
      </section>
    );
  }

  return (
    <section
      aria-label="Document queue"
      className="rounded-xl border border-slate-200 bg-white"
    >
      {/* Queue Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
        <div
          role="group"
          aria-label="Filter queue by file type"
          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
        >
          {(
            [
              { id: 'all', label: `All (${items.length})` },
              { id: 'pdf', label: `PDFs (${pdfCount})` },
              { id: 'document', label: `Documents (${documentCount})` },
              { id: 'image', label: `Images (${imageCount})` },
            ] as { id: QueueFilter; label: string }[]
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onFilterChange(tab.id)}
                aria-pressed={active}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums focus-visible:outline-2 focus-visible:outline-blue-700 ${
                  active
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-4">
          <span className="hidden sm:inline text-xs text-slate-500">
            Drag rows or use arrows to set output order
          </span>
          <button
            type="button"
            onClick={onClearAll}
            disabled={disabled}
            className="text-xs font-medium text-slate-600 transition-colors hover:text-red-700 disabled:opacity-40 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 rounded"
          >
            Clear queue
          </button>
        </div>
      </div>

      {/* Queue Items */}
      {indexedItems.length === 0 ? (
        <div className="px-6 py-10 text-center text-sm text-slate-500">
          No{' '}
          {filter === 'pdf'
            ? 'PDF documents'
            : filter === 'document'
              ? 'Office or text documents'
              : 'image files'}{' '}
          in the current queue.
        </div>
      ) : (
        <ul data-testid="document-queue" className="divide-y divide-slate-100">
          {indexedItems.map(({ item, globalIndex }) => {
            const orderLabel = String(globalIndex + 1).padStart(2, '0');
            const isDragging = draggedIndex === globalIndex;
            const isDropTarget =
              dropTargetIndex === globalIndex && draggedIndex !== null && draggedIndex !== globalIndex;

            return (
              <li
                key={item.id}
                draggable={!disabled}
                onDragStart={(e) => handleDragStart(e, globalIndex)}
                onDragOver={(e) => handleDragOver(e, globalIndex)}
                onDrop={(e) => handleDrop(e, globalIndex)}
                onDragEnd={handleDragEnd}
                data-testid="queue-item"
                className={`group flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2.5 px-4 py-3.5 sm:px-5 transition-colors ${
                  isDragging
                    ? 'opacity-45 bg-slate-50'
                    : isDropTarget
                      ? 'bg-blue-50/60 ring-1 ring-inset ring-blue-300'
                      : 'hover:bg-slate-50/80'
                }`}
              >
                {/* Drag grip + sequence index */}
                <div className="flex items-center gap-2 shrink-0">
                  <GripVertical
                    className="hidden sm:block h-4 w-4 text-slate-300 group-hover:text-slate-500 cursor-grab"
                    aria-hidden="true"
                  />
                  <span className="w-6 font-mono text-xs font-medium text-slate-400 tabular-nums">
                    {orderLabel}
                  </span>
                </div>

                {/* Thumbnail Preview */}
                <div className="relative flex h-12 w-10 items-center justify-center overflow-hidden rounded border border-slate-200 bg-slate-50 shrink-0">
                  {item.kind === 'image' && item.previewUrl ? (
                    <img
                      src={item.previewUrl}
                      alt={`Thumbnail of ${item.name}`}
                      referrerPolicy="no-referrer"
                      style={{ transform: `rotate(${item.rotation}deg)` }}
                      className="h-full w-full object-cover transition-transform duration-150"
                    />
                  ) : item.kind === 'document' ? (
                    <div
                      style={{ transform: `rotate(${item.rotation}deg)` }}
                      className="flex flex-col items-center justify-center transition-transform duration-150"
                    >
                      {item.format === 'XLSX' ||
                      item.format === 'XLS' ||
                      item.format === 'ODS' ||
                      item.format === 'CSV' ||
                      item.format === 'TSV' ? (
                        <FileSpreadsheet className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                      ) : item.format === 'PPTX' || item.format === 'ODP' ? (
                        <Presentation className="h-4 w-4 text-amber-700" aria-hidden="true" />
                      ) : (
                        <FileText className="h-4 w-4 text-blue-700" aria-hidden="true" />
                      )}
                      <span className="mt-0.5 font-mono text-[9px] font-semibold text-slate-600">
                        {item.format}
                      </span>
                    </div>
                  ) : (
                    <div
                      style={{ transform: `rotate(${item.rotation}deg)` }}
                      className="flex flex-col items-center justify-center text-slate-500 transition-transform duration-150"
                    >
                      <FileText className="h-4 w-4 text-blue-700" aria-hidden="true" />
                      <span className="mt-0.5 font-mono text-[10px] font-semibold text-slate-600 tabular-nums">
                        {item.pageCount}p
                      </span>
                    </div>
                  )}
                </div>

                {/* Primary filename & clean unboxed metadata */}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900" title={item.name}>
                    {item.name}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 tabular-nums">
                    <span className="font-mono font-medium text-slate-700">{item.format}</span>
                    <span aria-hidden="true">·</span>
                    {item.kind === 'pdf' ? (
                      <span>
                        {item.pageCount} {item.pageCount === 1 ? 'page' : 'pages'}
                      </span>
                    ) : item.kind === 'document' ? (
                      <span>
                        {item.conversionStatus === 'converted'
                          ? `${item.pageCount} ${item.pageCount === 1 ? 'page' : 'pages'}`
                          : item.structureSummary ||
                            `~${item.pageCount} ${item.pageCount === 1 ? 'page' : 'pages'}`}
                      </span>
                    ) : (
                      <span>
                        {item.widthPx && item.heightPx
                          ? `${item.widthPx}×${item.heightPx} px`
                          : '1 page'}
                      </span>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{formatByteSize(item.sizeBytes)}</span>
                    {item.rotation !== 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-blue-700">
                          Rotated {item.rotation}°
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <ConversionStatusText item={item} />
                  </div>
                </div>

                {/* Row Actions */}
                <div className="flex w-full sm:w-auto items-center justify-end gap-1 border-t border-slate-100 pt-2 sm:border-t-0 sm:pt-0 shrink-0">
                  <button
                    type="button"
                    onClick={() => onMoveItem(globalIndex, globalIndex - 1)}
                    disabled={disabled || globalIndex === 0}
                    aria-label={`Move ${item.name} up`}
                    title="Move up"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-30 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-blue-700"
                  >
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onMoveItem(globalIndex, globalIndex + 1)}
                    disabled={disabled || globalIndex === items.length - 1}
                    aria-label={`Move ${item.name} down`}
                    title="Move down"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-30 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-blue-700"
                  >
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRotateItem(item.id)}
                    disabled={disabled}
                    aria-label={`Rotate ${item.name} 90 degrees`}
                    title="Rotate 90° clockwise"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-blue-700"
                  >
                    <RotateCw className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.id)}
                    disabled={disabled}
                    aria-label={`Remove ${item.name}`}
                    title="Remove file"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700 disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-blue-700"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function ConversionStatusText({ item }: { item: QueuedItem }) {
  if (item.kind === 'pdf') {
    return <span className="text-slate-600">PDF ready</span>;
  }

  switch (item.conversionStatus) {
    case 'pending':
      return <span className="text-amber-700 font-medium">Converts to PDF first</span>;
    case 'converting':
      return (
        <span className="inline-flex items-center gap-1 text-blue-700 font-medium">
          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
          Converting to PDF…
        </span>
      );
    case 'converted':
      return (
        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
          Converted to PDF
        </span>
      );
    case 'error':
      return (
        <span className="inline-flex items-center gap-1 text-red-700 font-medium">
          <AlertCircle className="h-3 w-3" aria-hidden="true" />
          {item.conversionError || 'Conversion failed'}
        </span>
      );
    default:
      return <span className="text-slate-600">Ready</span>;
  }
}

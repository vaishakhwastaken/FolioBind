import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { TopBar } from './components/TopBar';
import { DropZone } from './components/DropZone';
import { QueueList } from './components/QueueList';
import { InspectorPanel } from './components/InspectorPanel';
import { OutputPreviewView } from './components/OutputPreviewView';
import { FormatsView } from './components/FormatsView';
import {
  classifyFile,
  convertImageBytesToPdf,
  mergePdfDocuments,
  reorderItems,
  rotateDegrees,
  sanitizeOutputFilename,
  type MergeSourceEntry,
} from './lib/pdfPipeline';
import {
  createSampleBundleFiles,
  inspectImageFile,
  inspectPdfFile,
  prepareImageBytesForPdf,
} from './lib/browserMedia';
import type {
  AppView,
  ImagePdfSettings,
  IntakeError,
  MergedOutput,
  PipelineProgress,
  QueueFilter,
  QueuedItem,
} from './lib/types';

const ACCEPTED_FILE_TYPES =
  '.pdf,application/pdf,image/png,image/jpeg,image/webp,image/gif,image/bmp,image/svg+xml,image/avif';

let uidCounter = 0;
function createId(prefix: string): string {
  uidCounter += 1;
  return `${prefix}-${Date.now()}-${uidCounter}`;
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('combiner');
  const [items, setItems] = useState<QueuedItem[]>([]);
  const [filter, setFilter] = useState<QueueFilter>('all');
  const [outputFilename, setOutputFilename] = useState('combined-document.pdf');
  const [imageSettings, setImageSettings] = useState<ImagePdfSettings>({
    pageSize: 'a4',
    orientation: 'auto',
    margin: 'compact',
  });
  const [intakeErrors, setIntakeErrors] = useState<IntakeError[]>([]);
  const [combineError, setCombineError] = useState<string | null>(null);
  const [isIngesting, setIsIngesting] = useState(false);
  const [isLoadingSamples, setIsLoadingSamples] = useState(false);
  const [progress, setProgress] = useState<PipelineProgress>({
    active: false,
    stage: 'idle',
    label: '',
    current: 0,
    total: 0,
  });
  const [mergedOutput, setMergedOutput] = useState<MergedOutput | null>(null);
  const [isOutputStale, setIsOutputStale] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const itemsRef = useRef<QueuedItem[]>([]);
  const mergedOutputRef = useRef<MergedOutput | null>(null);

  itemsRef.current = items;
  mergedOutputRef.current = mergedOutput;

  // Revoke all object URLs on unmount to keep memory clean
  useEffect(() => {
    return () => {
      for (const item of itemsRef.current) {
        if (item.previewUrl) {
          URL.revokeObjectURL(item.previewUrl);
        }
      }
      if (mergedOutputRef.current) {
        URL.revokeObjectURL(mergedOutputRef.current.blobUrl);
      }
    };
  }, []);

  const triggerFilePicker = () => {
    setActiveView('combiner');
    fileInputRef.current?.click();
  };

  const ingestFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setIsIngesting(true);
    setCombineError(null);

    const newItems: QueuedItem[] = [];
    const newErrors: IntakeError[] = [];

    for (const file of files) {
      const classification = classifyFile(file.name, file.type);
      if (!classification.supported || !classification.kind || !classification.format) {
        newErrors.push({
          id: createId('err'),
          filename: file.name,
          reason: classification.reason || 'Unsupported file type.',
        });
        continue;
      }

      try {
        if (classification.kind === 'pdf') {
          const inspected = await inspectPdfFile(file);
          newItems.push({
            id: createId('pdf'),
            name: file.name,
            kind: 'pdf',
            format: 'PDF',
            mimeType: file.type || 'application/pdf',
            sizeBytes: file.size,
            pageCount: inspected.pageCount,
            pageWidthPt: inspected.pageWidthPt,
            pageHeightPt: inspected.pageHeightPt,
            rawBytes: inspected.rawBytes,
            rotation: 0,
            conversionStatus: 'ready',
          });
        } else {
          const inspected = await inspectImageFile(file);
          newItems.push({
            id: createId('img'),
            name: file.name,
            kind: 'image',
            format: classification.format,
            mimeType: file.type || '',
            sizeBytes: file.size,
            pageCount: 1,
            widthPx: inspected.widthPx,
            heightPx: inspected.heightPx,
            previewUrl: inspected.previewUrl,
            rawBytes: inspected.rawBytes,
            rotation: 0,
            conversionStatus: 'pending',
          });
        }
      } catch (err) {
        newErrors.push({
          id: createId('err'),
          filename: file.name,
          reason: err instanceof Error ? err.message : 'Unable to read file.',
        });
      }
    }

    if (newItems.length > 0) {
      setItems((prev) => [...prev, ...newItems]);
      if (mergedOutputRef.current) {
        setIsOutputStale(true);
      }
    }
    if (newErrors.length > 0) {
      setIntakeErrors((prev) => [...newErrors, ...prev]);
    }
    setIsIngesting(false);
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void ingestFiles(e.target.files);
    }
    e.target.value = '';
  };

  const handleLoadSampleBundle = async () => {
    setIsLoadingSamples(true);
    setIntakeErrors([]);
    setCombineError(null);
    try {
      const sampleFiles = await createSampleBundleFiles();
      await ingestFiles(sampleFiles);
    } catch (err) {
      setCombineError(
        err instanceof Error ? err.message : 'Could not create sample files.'
      );
    } finally {
      setIsLoadingSamples(false);
    }
  };

  const handleMoveItem = (fromIndex: number, toIndex: number) => {
    setItems((prev) => reorderItems(prev, fromIndex, toIndex));
    if (mergedOutputRef.current) {
      setIsOutputStale(true);
    }
  };

  const handleRotateItem = (id: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, rotation: rotateDegrees(item.rotation) } : item
      )
    );
    if (mergedOutputRef.current) {
      setIsOutputStale(true);
    }
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
    if (mergedOutputRef.current) {
      setIsOutputStale(true);
    }
  };

  const handleClearAll = () => {
    for (const item of itemsRef.current) {
      if (item.previewUrl) {
        URL.revokeObjectURL(item.previewUrl);
      }
    }
    if (mergedOutputRef.current) {
      URL.revokeObjectURL(mergedOutputRef.current.blobUrl);
    }
    setItems([]);
    setMergedOutput(null);
    setIsOutputStale(false);
    setIntakeErrors([]);
    setCombineError(null);
    setFilter('all');
  };

  const handleImageSettingsChange = (nextSettings: ImagePdfSettings) => {
    setImageSettings(nextSettings);
    // Invalidate cached image-converted PDFs so Stage 1 re-runs with the updated layout settings
    setItems((prev) =>
      prev.map((item) =>
        item.kind === 'image'
          ? {
              ...item,
              conversionStatus: 'pending',
              convertedPdfBytes: undefined,
              conversionError: undefined,
            }
          : item
      )
    );
    if (mergedOutputRef.current) {
      setIsOutputStale(true);
    }
  };

  const handleCombine = async () => {
    const currentQueue = itemsRef.current;
    if (currentQueue.length === 0) return;

    setCombineError(null);
    const pendingImages = currentQueue.filter(
      (item) => item.kind === 'image' && !item.convertedPdfBytes
    );
    const totalSteps = pendingImages.length + 1;
    let completedSteps = 0;

    // Map of item id -> standalone PDF bytes ready for Stage 2 merging
    const resolvedPdfMap = new Map<string, Uint8Array>();
    for (const item of currentQueue) {
      if (item.kind === 'pdf') {
        resolvedPdfMap.set(item.id, item.rawBytes);
      } else if (item.convertedPdfBytes) {
        resolvedPdfMap.set(item.id, item.convertedPdfBytes);
      }
    }

    try {
      // Stage 1: Convert every pending image to a standalone PDF document first
      let imageIndex = 0;
      for (const item of pendingImages) {
        imageIndex += 1;
        setProgress({
          active: true,
          stage: 'converting',
          label: `Stage 1: Converting image ${imageIndex} of ${pendingImages.length} to PDF…`,
          current: completedSteps,
          total: totalSteps,
        });

        setItems((prev) =>
          prev.map((row) =>
            row.id === item.id
              ? { ...row, conversionStatus: 'converting', conversionError: undefined }
              : row
          )
        );

        try {
          const prepared = await prepareImageBytesForPdf(
            item.rawBytes,
            item.format,
            item.mimeType
          );
          const converted = await convertImageBytesToPdf(
            prepared.bytes,
            prepared.embedFormat,
            imageSettings,
            item.name
          );
          resolvedPdfMap.set(item.id, converted.pdfBytes);
          completedSteps += 1;

          setItems((prev) =>
            prev.map((row) =>
              row.id === item.id
                ? {
                    ...row,
                    conversionStatus: 'converted',
                    convertedPdfBytes: converted.pdfBytes,
                    pageWidthPt: Math.round(converted.pageWidth),
                    pageHeightPt: Math.round(converted.pageHeight),
                  }
                : row
            )
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Image conversion failed.';
          setItems((prev) =>
            prev.map((row) =>
              row.id === item.id
                ? { ...row, conversionStatus: 'error', conversionError: msg }
                : row
            )
          );
          throw new Error(`Could not convert "${item.name}" to PDF: ${msg}`);
        }
      }

      // Stage 2: Combine all original PDFs + newly converted image-PDFs in exact queue order
      setProgress({
        active: true,
        stage: 'merging',
        label: `Stage 2: Combining ${currentQueue.length} PDF ${
          currentQueue.length === 1 ? 'document' : 'documents'
        }…`,
        current: completedSteps,
        total: totalSteps,
      });

      const mergeEntries: MergeSourceEntry[] = currentQueue.map((item) => {
        const pdfBytes = resolvedPdfMap.get(item.id);
        if (!pdfBytes) {
          throw new Error(`Missing PDF data for "${item.name}".`);
        }
        return {
          id: item.id,
          name: item.name,
          format: item.format,
          wasImageConverted: item.kind === 'image',
          pdfBytes,
          rotation: item.rotation,
          previewUrl: item.previewUrl,
        };
      });

      const finalFilename = sanitizeOutputFilename(outputFilename);
      const mergeResult = await mergePdfDocuments(mergeEntries, {
        title: finalFilename.replace(/\.pdf$/i, ''),
      });

      const blob = new Blob([new Uint8Array(mergeResult.mergedBytes)], {
        type: 'application/pdf',
      });
      const blobUrl = URL.createObjectURL(blob);

      if (mergedOutputRef.current) {
        URL.revokeObjectURL(mergedOutputRef.current.blobUrl);
      }

      const convertedImageCount = currentQueue.filter((i) => i.kind === 'image').length;

      setMergedOutput({
        filename: finalFilename,
        bytes: mergeResult.mergedBytes,
        blobUrl,
        sizeBytes: mergeResult.mergedBytes.byteLength,
        totalPages: mergeResult.totalPages,
        sourceCount: currentQueue.length,
        convertedImageCount,
        createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        manifest: mergeResult.manifest,
        pages: mergeResult.pages,
      });
      setIsOutputStale(false);
    } catch (err) {
      setCombineError(
        err instanceof Error ? err.message : 'Failed to combine PDF documents.'
      );
    } finally {
      setProgress({
        active: false,
        stage: 'idle',
        label: '',
        current: 0,
        total: 0,
      });
    }
  };

  const handleDownloadMerged = () => {
    if (!mergedOutput) return;
    const link = document.createElement('a');
    link.href = mergedOutput.blobUrl;
    link.download = mergedOutput.filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const pdfCount = items.filter((i) => i.kind === 'pdf').length;
  const imageCount = items.filter((i) => i.kind === 'image').length;
  const totalPages = items.reduce((acc, i) => acc + i.pageCount, 0);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Global multi-file hidden input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={ACCEPTED_FILE_TYPES}
        onChange={handleFileInputChange}
        aria-label="Upload PDF and image files"
        className="sr-only"
      />

      <TopBar
        activeView={activeView}
        onSelectView={setActiveView}
        onAddFiles={triggerFilePicker}
        hasMergedOutput={Boolean(mergedOutput)}
      />

      <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {activeView === 'combiner' && (
          <div className="space-y-6">
            {/* Compact Workspace Title & Inline Unboxed Summary */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                  Combine PDFs and images into one document
                </h1>
                <p className="mt-1.5 text-sm text-slate-600">
                  Add multiple PDF files and images of any supported format. Images convert to
                  standalone PDF pages first, then merge in your exact order.
                </p>
              </div>

              {items.length > 0 && (
                <div
                  data-testid="queue-summary"
                  className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 tabular-nums shrink-0"
                >
                  <span className="font-medium text-slate-900">
                    {items.length} {items.length === 1 ? 'file' : 'files'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {pdfCount} {pdfCount === 1 ? 'PDF' : 'PDFs'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {imageCount} {imageCount === 1 ? 'image' : 'images'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {totalPages} {totalPages === 1 ? 'page' : 'pages'} total
                  </span>
                </div>
              )}
            </div>

            {/* Main 2-column workspace */}
            <div className="grid gap-6 lg:grid-cols-12 items-start">
              <div className="lg:col-span-8 min-w-0 space-y-5">
                <DropZone
                  onFilesDropped={ingestFiles}
                  onSelectFilesClick={triggerFilePicker}
                  onLoadSampleBundle={handleLoadSampleBundle}
                  isLoadingSamples={isLoadingSamples}
                  isIngesting={isIngesting}
                  hasItems={items.length > 0}
                  errors={intakeErrors}
                  onDismissErrors={() => setIntakeErrors([])}
                />

                <QueueList
                  items={items}
                  filter={filter}
                  onFilterChange={setFilter}
                  onMoveItem={handleMoveItem}
                  onRotateItem={handleRotateItem}
                  onRemoveItem={handleRemoveItem}
                  onClearAll={handleClearAll}
                  disabled={progress.active}
                />
              </div>

              <div className="lg:col-span-4 min-w-0">
                <InspectorPanel
                  items={items}
                  outputFilename={outputFilename}
                  onOutputFilenameChange={setOutputFilename}
                  imageSettings={imageSettings}
                  onImageSettingsChange={handleImageSettingsChange}
                  progress={progress}
                  combineError={combineError}
                  mergedOutput={mergedOutput}
                  isOutputStale={isOutputStale}
                  onCombine={handleCombine}
                  onDownload={handleDownloadMerged}
                  onOpenPreview={() => setActiveView('preview')}
                />
              </div>
            </div>
          </div>
        )}

        {activeView === 'preview' && (
          <OutputPreviewView
            mergedOutput={mergedOutput}
            imageSettings={imageSettings}
            isOutputStale={isOutputStale}
            onBackToCombiner={() => setActiveView('combiner')}
            onDownload={handleDownloadMerged}
          />
        )}

        {activeView === 'formats' && (
          <FormatsView onBackToCombiner={() => setActiveView('combiner')} />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-4 px-4 py-4 text-xs text-slate-500 sm:px-6 lg:px-8">
          <span>FolioBind · Local client-side PDF &amp; image bindery</span>
          <span>Files stay in your browser — nothing is uploaded</span>
        </div>
      </footer>
    </div>
  );
}

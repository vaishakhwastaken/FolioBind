import { Suspense, lazy, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { TopBar } from './components/TopBar';
import { DropZone } from './components/DropZone';
import { QueueList } from './components/QueueList';
import { InspectorPanel } from './components/InspectorPanel';
import {
  buildConvertedPdfFilename,
  classifyFile,
  getDocumentCategoryLabel,
  reorderItems,
  rotateDegrees,
  sanitizeOutputFilename,
} from './lib/fileHelpers';
import { COMPRESSION_PRESETS } from './lib/compressionPresets';
import { SITE_URL, buildFaqSchema, routeForView, viewFromPath } from './lib/seoRoutes';
import type { MergeSourceEntry } from './lib/pdfPipeline';

const ConverterView = lazy(() =>
  import('./components/ConverterView').then((m) => ({ default: m.ConverterView })),
);
const CompressorView = lazy(() =>
  import('./components/CompressorView').then((m) => ({ default: m.CompressorView })),
);
const OutputPreviewView = lazy(() =>
  import('./components/OutputPreviewView').then((m) => ({ default: m.OutputPreviewView })),
);
const FormatsView = lazy(() =>
  import('./components/FormatsView').then((m) => ({ default: m.FormatsView })),
);
import type {
  AppView,
  CombinerCompressionSettings,
  CompressionSettings,
  CompressorItem,
  ConverterItem,
  DocumentPdfSettings,
  ImagePdfSettings,
  IntakeError,
  MergedOutput,
  PipelineProgress,
  QueueFilter,
  QueuedItem,
  SupportedFormat,
} from './lib/types';

const ACCEPTED_COMPRESSOR_TYPES =
  '.pdf,application/pdf,image/png,image/jpeg,image/webp,image/gif,image/bmp,image/svg+xml,image/avif';

const ACCEPTED_CONVERTER_TYPES =
  '.docx,.xlsx,.xls,.pptx,.csv,.tsv,.odt,.ods,.odp,.md,.markdown,.html,.htm,.rtf,.txt,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.oasis.opendocument.text,application/vnd.oasis.opendocument.spreadsheet,application/vnd.oasis.opendocument.presentation,text/csv,text/tab-separated-values,text/markdown,text/html,application/rtf,text/rtf,text/plain';

const ACCEPTED_COMBINER_TYPES = `${ACCEPTED_COMPRESSOR_TYPES},${ACCEPTED_CONVERTER_TYPES}`;

let uidCounter = 0;
function createId(prefix: string): string {
  uidCounter += 1;
  return `${prefix}-${Date.now()}-${uidCounter}`;
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>(() =>
    typeof window !== 'undefined' ? viewFromPath(window.location.pathname) : 'combiner',
  );

  // Keep URL, document title, canonical, and Open Graph tags synced with activeView
  useEffect(() => {
    const route = routeForView(activeView);
    if (!route) return;

    const currentPath = window.location.pathname.endsWith('/')
      ? window.location.pathname
      : `${window.location.pathname}/`;
    if (currentPath !== route.path) {
      window.history.pushState({ view: activeView }, '', route.path);
    }

    const fullUrl = `${SITE_URL}${route.path}`;
    document.title = route.title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', route.description);
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', fullUrl);
    document.querySelector('meta[property="og:url"]')?.setAttribute('content', fullUrl);
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', route.title);
    document
      .querySelector('meta[property="og:description"]')
      ?.setAttribute('content', route.description);
    document.querySelector('meta[name="twitter:url"]')?.setAttribute('content', fullUrl);
    document.querySelector('meta[name="twitter:title"]')?.setAttribute('content', route.title);
    document
      .querySelector('meta[name="twitter:description"]')
      ?.setAttribute('content', route.description);

    const faqSchemaEl = document.getElementById('schema-faq');
    if (faqSchemaEl) {
      faqSchemaEl.textContent = JSON.stringify(buildFaqSchema(route.faqs, fullUrl));
    }
  }, [activeView]);

  // Support browser back/forward navigation
  useEffect(() => {
    const handlePopState = () => {
      setActiveView(viewFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);
  const [items, setItems] = useState<QueuedItem[]>([]);
  const [filter, setFilter] = useState<QueueFilter>('all');
  const [outputFilename, setOutputFilename] = useState('combined-document.pdf');
  const [imageSettings, setImageSettings] = useState<ImagePdfSettings>({
    pageSize: 'a4',
    orientation: 'auto',
    margin: 'compact',
  });
  const [documentSettings, setDocumentSettings] = useState<DocumentPdfSettings>({
    pageSize: 'a4',
    orientation: 'auto',
    margin: 'compact',
    spreadsheetFit: 'fit-width',
    showGridlines: true,
  });
  const [combinerCompression, setCombinerCompression] = useState<CombinerCompressionSettings>({
    preset: 'off',
    quality: 70,
    maxDimension: 1800,
    stripMetadata: true,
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

  // Standalone Universal Converter state
  const [converterItems, setConverterItems] = useState<ConverterItem[]>([]);
  const [converterErrors, setConverterErrors] = useState<IntakeError[]>([]);
  const [isConverterIngesting, setIsConverterIngesting] = useState(false);
  const [isLoadingConverterSamples, setIsLoadingConverterSamples] = useState(false);
  const [isConverterStale, setIsConverterStale] = useState(false);
  const [converterProgress, setConverterProgress] = useState<PipelineProgress>({
    active: false,
    stage: 'idle',
    label: '',
    current: 0,
    total: 0,
  });

  // Standalone Compressor state
  const [compressorItems, setCompressorItems] = useState<CompressorItem[]>([]);
  const [compressorSettings, setCompressorSettings] = useState<CompressionSettings>({
    preset: 'balanced',
    quality: 70,
    maxDimension: 1800,
    imageOutputFormat: 'auto',
    stripMetadata: true,
  });
  const [compressorErrors, setCompressorErrors] = useState<IntakeError[]>([]);
  const [isCompressorIngesting, setIsCompressorIngesting] = useState(false);
  const [isLoadingCompressorSamples, setIsLoadingCompressorSamples] = useState(false);
  const [isCompressorStale, setIsCompressorStale] = useState(false);
  const [compressorProgress, setCompressorProgress] = useState<PipelineProgress>({
    active: false,
    stage: 'idle',
    label: '',
    current: 0,
    total: 0,
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const converterInputRef = useRef<HTMLInputElement | null>(null);
  const compressorInputRef = useRef<HTMLInputElement | null>(null);
  const itemsRef = useRef<QueuedItem[]>([]);
  const mergedOutputRef = useRef<MergedOutput | null>(null);
  const converterItemsRef = useRef<ConverterItem[]>([]);
  const compressorItemsRef = useRef<CompressorItem[]>([]);

  itemsRef.current = items;
  mergedOutputRef.current = mergedOutput;
  converterItemsRef.current = converterItems;
  compressorItemsRef.current = compressorItems;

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
      for (const item of converterItemsRef.current) {
        if (item.result?.blobUrl) {
          URL.revokeObjectURL(item.result.blobUrl);
        }
      }
      for (const item of compressorItemsRef.current) {
        if (item.previewUrl) {
          URL.revokeObjectURL(item.previewUrl);
        }
        if (item.result?.blobUrl) {
          URL.revokeObjectURL(item.result.blobUrl);
        }
      }
    };
  }, []);

  const triggerFilePicker = () => {
    setActiveView('combiner');
    fileInputRef.current?.click();
  };

  const triggerConverterPicker = () => {
    setActiveView('converter');
    converterInputRef.current?.click();
  };

  const triggerCompressorPicker = () => {
    setActiveView('compressor');
    compressorInputRef.current?.click();
  };

  const handleHeaderAddFiles = () => {
    if (activeView === 'converter') {
      converterInputRef.current?.click();
    } else if (activeView === 'compressor') {
      compressorInputRef.current?.click();
    } else {
      triggerFilePicker();
    }
  };

  // --- Combiner Intake & Pipeline Handlers ---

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
          const { inspectPdfFile } = await import('./lib/browserMedia');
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
        } else if (classification.kind === 'document') {
          const buffer = await file.arrayBuffer();
          const rawBytes = new Uint8Array(buffer);
          const { inspectDocumentBytes } = await import('./lib/documentConverter');
          const inspected = await inspectDocumentBytes(rawBytes, classification.format, file.name);
          newItems.push({
            id: createId('doc'),
            name: file.name,
            kind: 'document',
            format: classification.format,
            mimeType: file.type || '',
            sizeBytes: file.size,
            pageCount: inspected.estimatedPages,
            structureSummary: inspected.structureSummary,
            rawBytes,
            rotation: 0,
            conversionStatus: 'pending',
          });
        } else {
          const { inspectImageFile } = await import('./lib/browserMedia');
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
      const { createSampleBundleFiles } = await import('./lib/browserMedia');
      const sampleFiles = await createSampleBundleFiles();
      await ingestFiles(sampleFiles);
    } catch (err) {
      setCombineError(err instanceof Error ? err.message : 'Could not create sample files.');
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
    setItems((prev) =>
      prev.map((item) =>
        item.kind === 'image'
          ? {
              ...item,
              conversionStatus: 'pending',
              convertedPdfBytes: undefined,
              pagePreviewUrls: undefined,
              conversionError: undefined,
            }
          : item
      )
    );
    if (mergedOutputRef.current) {
      setIsOutputStale(true);
    }
  };

  const handleDocumentSettingsChange = (nextSettings: DocumentPdfSettings) => {
    setDocumentSettings(nextSettings);
    setItems((prev) =>
      prev.map((item) =>
        item.kind === 'document'
          ? {
              ...item,
              conversionStatus: 'pending',
              convertedPdfBytes: undefined,
              pagePreviewUrls: undefined,
              conversionError: undefined,
            }
          : item
      )
    );
    if (mergedOutputRef.current) {
      setIsOutputStale(true);
    }
    if (converterItemsRef.current.some((item) => item.status === 'done')) {
      setIsConverterStale(true);
    }
  };

  const handleCombinerCompressionChange = (nextCompression: CombinerCompressionSettings) => {
    setCombinerCompression(nextCompression);
    setItems((prev) =>
      prev.map((item) =>
        item.kind === 'image'
          ? {
              ...item,
              conversionStatus: 'pending',
              convertedPdfBytes: undefined,
              pagePreviewUrls: undefined,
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
    const isCompressionOn = combinerCompression.preset !== 'off';
    const pendingConversions = currentQueue.filter(
      (item) => (item.kind === 'image' || item.kind === 'document') && !item.convertedPdfBytes
    );
    const totalSteps = pendingConversions.length + (isCompressionOn ? 2 : 1);
    let completedSteps = 0;

    // Map of item id -> standalone PDF bytes ready for Stage 2 merging
    const resolvedPdfMap = new Map<string, Uint8Array>();
    const resolvedPagePreviewsMap = new Map<string, string[]>();
    for (const item of currentQueue) {
      if (item.kind === 'pdf') {
        resolvedPdfMap.set(item.id, item.rawBytes);
      } else if (item.convertedPdfBytes) {
        resolvedPdfMap.set(item.id, item.convertedPdfBytes);
        if (item.pagePreviewUrls) {
          resolvedPagePreviewsMap.set(item.id, item.pagePreviewUrls);
        }
      }
    }

    try {
      // Stage 1: Convert every pending Office/text document and image into a standalone PDF first
      let convertIndex = 0;
      for (const item of pendingConversions) {
        convertIndex += 1;
        setProgress({
          active: true,
          stage: 'converting',
          label:
            item.kind === 'document'
              ? `Stage 1: Converting ${item.format} (${convertIndex} of ${pendingConversions.length}) to PDF…`
              : isCompressionOn
                ? `Stage 1: Compressing & converting image (${convertIndex} of ${pendingConversions.length})…`
                : `Stage 1: Converting image (${convertIndex} of ${pendingConversions.length}) to PDF…`,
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
          if (item.kind === 'document') {
            const { convertDocumentBytesToPdf } = await import('./lib/documentConverter');
            const converted = await convertDocumentBytesToPdf(
              item.rawBytes,
              item.format,
              item.name,
              documentSettings
            );
            resolvedPdfMap.set(item.id, converted.pdfBytes);
            if (converted.pagePreviewUrls) {
              resolvedPagePreviewsMap.set(item.id, converted.pagePreviewUrls);
            }
            completedSteps += 1;

            setItems((prev) =>
              prev.map((row) =>
                row.id === item.id
                  ? {
                      ...row,
                      conversionStatus: 'converted',
                      convertedPdfBytes: converted.pdfBytes,
                      pagePreviewUrls: converted.pagePreviewUrls,
                      pageCount: converted.pageCount,
                      structureSummary: converted.structureSummary,
                    }
                  : row
              )
            );
          } else {
            let prepared;
            if (isCompressionOn) {
              const { prepareCompressedImageBytesForPdf } = await import('./lib/browserCompression');
              prepared = await prepareCompressedImageBytesForPdf(
                item.rawBytes,
                item.format,
                item.mimeType,
                combinerCompression
              );
            } else {
              const { prepareImageBytesForPdf } = await import('./lib/browserMedia');
              prepared = await prepareImageBytesForPdf(item.rawBytes, item.format, item.mimeType);
            }

            const { convertImageBytesToPdf } = await import('./lib/pdfPipeline');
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
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Conversion failed.';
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

      // Stage 2: Combine all original PDFs + newly converted PDFs in exact queue order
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
          pagePreviewUrls: resolvedPagePreviewsMap.get(item.id) ?? item.pagePreviewUrls,
        };
      });

      const finalFilename = sanitizeOutputFilename(outputFilename);
      const { mergePdfDocuments } = await import('./lib/pdfPipeline');
      const mergeResult = await mergePdfDocuments(mergeEntries, {
        title: finalFilename.replace(/\.pdf$/i, ''),
      });
      completedSteps += 1;

      let finalBytes = mergeResult.mergedBytes;
      let compressionLabel: string | undefined;

      if (isCompressionOn) {
        setProgress({
          active: true,
          stage: 'compressing',
          label: 'Optimizing merged PDF streams…',
          current: completedSteps,
          total: totalSteps,
        });
        const { compressPdfInBrowser } = await import('./lib/browserCompression');
        const optimized = await compressPdfInBrowser(finalBytes, finalFilename, {
          quality: combinerCompression.quality,
          maxDimension: combinerCompression.maxDimension,
          stripMetadata: combinerCompression.stripMetadata,
        });
        URL.revokeObjectURL(optimized.blobUrl);
        finalBytes = optimized.bytes;
        compressionLabel =
          combinerCompression.preset !== 'off' && combinerCompression.preset !== 'custom'
            ? `Compressed (${COMPRESSION_PRESETS[combinerCompression.preset].label} · ${combinerCompression.quality}%)`
            : `Compressed (Custom · ${combinerCompression.quality}%)`;
      }

      const blob = new Blob([new Uint8Array(finalBytes)], {
        type: 'application/pdf',
      });
      const blobUrl = URL.createObjectURL(blob);

      if (mergedOutputRef.current) {
        URL.revokeObjectURL(mergedOutputRef.current.blobUrl);
      }

      const convertedImageCount = currentQueue.filter((i) => i.kind === 'image').length;
      const convertedDocumentCount = currentQueue.filter((i) => i.kind === 'document').length;
      const inputTotalBytes = currentQueue.reduce((sum, i) => sum + i.sizeBytes, 0);
      const savedPercentAgainstInput =
        inputTotalBytes > 0 && finalBytes.byteLength < inputTotalBytes
          ? Math.round(((inputTotalBytes - finalBytes.byteLength) / inputTotalBytes) * 100)
          : 0;

      setMergedOutput({
        filename: finalFilename,
        bytes: finalBytes,
        blobUrl,
        sizeBytes: finalBytes.byteLength,
        totalPages: mergeResult.totalPages,
        sourceCount: currentQueue.length,
        convertedImageCount,
        convertedDocumentCount,
        createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        manifest: mergeResult.manifest,
        pages: mergeResult.pages,
        compressionApplied: isCompressionOn,
        compressionLabel,
        inputTotalBytes,
        savedPercentAgainstInput,
      });
      setIsOutputStale(false);
    } catch (err) {
      setCombineError(err instanceof Error ? err.message : 'Failed to combine PDF documents.');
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

  // --- Standalone Universal Converter Handlers ---

  const ingestConverterFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setIsConverterIngesting(true);
    const newItems: ConverterItem[] = [];
    const newErrors: IntakeError[] = [];

    for (const file of files) {
      const classification = classifyFile(file.name, file.type);
      if (!classification.supported || !classification.kind || !classification.format) {
        newErrors.push({
          id: createId('verr'),
          filename: file.name,
          reason: classification.reason || 'Unsupported file type.',
        });
        continue;
      }

      if (classification.kind === 'pdf') {
        newErrors.push({
          id: createId('verr'),
          filename: file.name,
          reason: 'This file is already a PDF. Use the Combiner or Compressor tab instead.',
        });
        continue;
      }

      if (classification.kind === 'image') {
        newErrors.push({
          id: createId('verr'),
          filename: file.name,
          reason: 'Images convert to PDF directly in the Combiner tab.',
        });
        continue;
      }

      try {
        const buffer = await file.arrayBuffer();
        const rawBytes = new Uint8Array(buffer);
        const { inspectDocumentBytes } = await import('./lib/documentConverter');
        const inspected = await inspectDocumentBytes(rawBytes, classification.format, file.name);
        newItems.push({
          id: createId('conv'),
          name: file.name,
          format: classification.format,
          categoryLabel: getDocumentCategoryLabel(classification.format),
          mimeType: file.type || '',
          sizeBytes: file.size,
          structureSummary: inspected.structureSummary,
          rawBytes,
          status: 'idle',
        });
      } catch (err) {
        newErrors.push({
          id: createId('verr'),
          filename: file.name,
          reason: err instanceof Error ? err.message : 'Unable to parse document file.',
        });
      }
    }

    if (newItems.length > 0) {
      setConverterItems((prev) => [...prev, ...newItems]);
    }
    if (newErrors.length > 0) {
      setConverterErrors((prev) => [...newErrors, ...prev]);
    }
    setIsConverterIngesting(false);
  };

  const handleConverterFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void ingestConverterFiles(e.target.files);
    }
    e.target.value = '';
  };

  const handleLoadConverterSamples = async () => {
    setIsLoadingConverterSamples(true);
    setConverterErrors([]);
    try {
      const { createSampleOfficeFiles } = await import('./lib/documentConverter');
      const sampleFiles = await createSampleOfficeFiles();
      await ingestConverterFiles(sampleFiles);
    } catch (err) {
      setConverterErrors([
        {
          id: createId('verr'),
          filename: 'Sample office files',
          reason: err instanceof Error ? err.message : 'Could not create sample documents.',
        },
      ]);
    } finally {
      setIsLoadingConverterSamples(false);
    }
  };

  const handleConvertAll = async () => {
    const queue = converterItemsRef.current;
    if (queue.length === 0) return;

    const total = queue.length;
    setConverterProgress({
      active: true,
      stage: 'converting',
      label: `Converting document 1 of ${total}…`,
      current: 0,
      total,
    });

    for (let i = 0; i < queue.length; i += 1) {
      const item = queue[i];
      setConverterProgress({
        active: true,
        stage: 'converting',
        label: `Converting ${item.name} (${i + 1} of ${total})…`,
        current: i,
        total,
      });

      setConverterItems((prev) =>
        prev.map((row) =>
          row.id === item.id ? { ...row, status: 'converting', error: undefined } : row
        )
      );

      try {
        const { convertDocumentBytesToPdf } = await import('./lib/documentConverter');
        const output = await convertDocumentBytesToPdf(
          item.rawBytes,
          item.format,
          item.name,
          documentSettings
        );
        const blob = new Blob([new Uint8Array(output.pdfBytes)], { type: 'application/pdf' });
        const blobUrl = URL.createObjectURL(blob);
        const outputFilename = buildConvertedPdfFilename(item.name);

        setConverterItems((prev) =>
          prev.map((row) => {
            if (row.id !== item.id) return row;
            if (row.result?.blobUrl) {
              URL.revokeObjectURL(row.result.blobUrl);
            }
            return {
              ...row,
              structureSummary: output.structureSummary,
              status: 'done',
              error: undefined,
              result: {
                pdfBytes: output.pdfBytes,
                blobUrl,
                sizeBytes: output.pdfBytes.byteLength,
                pageCount: output.pageCount,
                outputFilename,
              },
            };
          })
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Conversion failed.';
        setConverterItems((prev) =>
          prev.map((row) =>
            row.id === item.id ? { ...row, status: 'error', error: message } : row
          )
        );
      }
    }

    setIsConverterStale(false);
    setConverterProgress({
      active: false,
      stage: 'idle',
      label: '',
      current: 0,
      total: 0,
    });
  };

  const handleRemoveConverterItem = (id: string) => {
    setConverterItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.result?.blobUrl) URL.revokeObjectURL(target.result.blobUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleClearConverter = () => {
    for (const item of converterItemsRef.current) {
      if (item.result?.blobUrl) URL.revokeObjectURL(item.result.blobUrl);
    }
    setConverterItems([]);
    setConverterErrors([]);
    setIsConverterStale(false);
  };

  const handleDownloadConvertedItem = (item: ConverterItem) => {
    if (!item.result) return;
    const link = document.createElement('a');
    link.href = item.result.blobUrl;
    link.download = item.result.outputFilename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadAllConverted = () => {
    const completed = converterItemsRef.current.filter((i) => i.status === 'done' && i.result);
    completed.forEach((item, idx) => {
      window.setTimeout(() => handleDownloadConvertedItem(item), idx * 140);
    });
  };

  const handleSendConvertedToCombiner = async () => {
    const completed = converterItemsRef.current.filter((i) => i.status === 'done' && i.result);
    if (completed.length === 0) return;

    const handoffFiles = completed.map((item) => {
      const res = item.result!;
      return new File([new Uint8Array(res.pdfBytes)], res.outputFilename, {
        type: 'application/pdf',
      });
    });

    await ingestFiles(handoffFiles);
    setActiveView('combiner');
  };

  const handleSendConvertedToCompressor = async () => {
    const completed = converterItemsRef.current.filter((i) => i.status === 'done' && i.result);
    if (completed.length === 0) return;

    const handoffFiles = completed.map((item) => {
      const res = item.result!;
      return new File([new Uint8Array(res.pdfBytes)], res.outputFilename, {
        type: 'application/pdf',
      });
    });

    await ingestCompressorFiles(handoffFiles);
    setActiveView('compressor');
  };

  // --- Standalone Compressor Handlers ---

  const ingestCompressorFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setIsCompressorIngesting(true);
    const newItems: CompressorItem[] = [];
    const newErrors: IntakeError[] = [];

    for (const file of files) {
      const classification = classifyFile(file.name, file.type);
      if (!classification.supported || !classification.kind || !classification.format) {
        newErrors.push({
          id: createId('cerr'),
          filename: file.name,
          reason: classification.reason || 'Unsupported file type.',
        });
        continue;
      }

      if (classification.kind === 'document') {
        newErrors.push({
          id: createId('cerr'),
          filename: file.name,
          reason:
            'Convert Office or text files to PDF in the Converter tab first, then send them to the Compressor.',
        });
        continue;
      }

      try {
        if (classification.kind === 'pdf') {
          const { inspectPdfFile } = await import('./lib/browserMedia');
          const inspected = await inspectPdfFile(file);
          newItems.push({
            id: createId('cpdf'),
            name: file.name,
            kind: 'pdf',
            format: 'PDF',
            mimeType: file.type || 'application/pdf',
            sizeBytes: file.size,
            pageCount: inspected.pageCount,
            rawBytes: inspected.rawBytes,
            status: 'idle',
          });
        } else {
          const { inspectImageFile } = await import('./lib/browserMedia');
          const inspected = await inspectImageFile(file);
          newItems.push({
            id: createId('cimg'),
            name: file.name,
            kind: 'image',
            format: classification.format,
            mimeType: file.type || '',
            sizeBytes: file.size,
            widthPx: inspected.widthPx,
            heightPx: inspected.heightPx,
            previewUrl: inspected.previewUrl,
            rawBytes: inspected.rawBytes,
            status: 'idle',
          });
        }
      } catch (err) {
        newErrors.push({
          id: createId('cerr'),
          filename: file.name,
          reason: err instanceof Error ? err.message : 'Unable to read file.',
        });
      }
    }

    if (newItems.length > 0) {
      setCompressorItems((prev) => [...prev, ...newItems]);
    }
    if (newErrors.length > 0) {
      setCompressorErrors((prev) => [...newErrors, ...prev]);
    }
    setIsCompressorIngesting(false);
  };

  const handleCompressorFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void ingestCompressorFiles(e.target.files);
    }
    e.target.value = '';
  };

  const handleLoadCompressorSamples = async () => {
    setIsLoadingCompressorSamples(true);
    setCompressorErrors([]);
    try {
      const { createCompressorSampleFiles } = await import('./lib/browserCompression');
      const sampleFiles = await createCompressorSampleFiles();
      await ingestCompressorFiles(sampleFiles);
    } catch (err) {
      setCompressorErrors([
        {
          id: createId('cerr'),
          filename: 'Sample bundle',
          reason: err instanceof Error ? err.message : 'Could not create sample files.',
        },
      ]);
    } finally {
      setIsLoadingCompressorSamples(false);
    }
  };

  const handleCompressorSettingsChange = (next: CompressionSettings) => {
    setCompressorSettings(next);
    if (compressorItemsRef.current.some((item) => item.status === 'done')) {
      setIsCompressorStale(true);
    }
  };

  const handleCompressAll = async () => {
    const queue = compressorItemsRef.current;
    if (queue.length === 0) return;

    const total = queue.length;
    setCompressorProgress({
      active: true,
      stage: 'compressing',
      label: `Compressing file 1 of ${total}…`,
      current: 0,
      total,
    });

    for (let i = 0; i < queue.length; i += 1) {
      const item = queue[i];
      setCompressorProgress({
        active: true,
        stage: 'compressing',
        label: `Compressing ${item.name} (${i + 1} of ${total})…`,
        current: i,
        total,
      });

      setCompressorItems((prev) =>
        prev.map((row) =>
          row.id === item.id ? { ...row, status: 'compressing', error: undefined } : row
        )
      );

      try {
        const { compressPdfInBrowser, compressImageInBrowser } = await import(
          './lib/browserCompression'
        );
        const result =
          item.kind === 'pdf'
            ? await compressPdfInBrowser(item.rawBytes, item.name, compressorSettings)
            : await compressImageInBrowser(
                item.rawBytes,
                item.name,
                item.format,
                item.mimeType,
                compressorSettings
              );

        setCompressorItems((prev) =>
          prev.map((row) => {
            if (row.id !== item.id) return row;
            if (row.result?.blobUrl) {
              URL.revokeObjectURL(row.result.blobUrl);
            }
            return { ...row, status: 'done', result, error: undefined };
          })
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Compression failed.';
        setCompressorItems((prev) =>
          prev.map((row) =>
            row.id === item.id ? { ...row, status: 'error', error: message } : row
          )
        );
      }
    }

    setIsCompressorStale(false);
    setCompressorProgress({
      active: false,
      stage: 'idle',
      label: '',
      current: 0,
      total: 0,
    });
  };

  const handleRemoveCompressorItem = (id: string) => {
    setCompressorItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      if (target?.result?.blobUrl) URL.revokeObjectURL(target.result.blobUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleClearCompressor = () => {
    for (const item of compressorItemsRef.current) {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      if (item.result?.blobUrl) URL.revokeObjectURL(item.result.blobUrl);
    }
    setCompressorItems([]);
    setCompressorErrors([]);
    setIsCompressorStale(false);
  };

  const handleDownloadCompressedItem = (item: CompressorItem) => {
    if (!item.result) return;
    const link = document.createElement('a');
    link.href = item.result.blobUrl;
    link.download = item.result.outputFilename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadAllCompressed = () => {
    const completed = compressorItemsRef.current.filter((i) => i.status === 'done' && i.result);
    completed.forEach((item, idx) => {
      window.setTimeout(() => handleDownloadCompressedItem(item), idx * 140);
    });
  };

  const formatToMime = (format: SupportedFormat): string => {
    switch (format) {
      case 'PDF':
        return 'application/pdf';
      case 'JPEG':
        return 'image/jpeg';
      case 'WEBP':
        return 'image/webp';
      case 'PNG':
        return 'image/png';
      case 'GIF':
        return 'image/gif';
      case 'BMP':
        return 'image/bmp';
      case 'SVG':
        return 'image/svg+xml';
      case 'AVIF':
        return 'image/avif';
      default:
        return 'application/octet-stream';
    }
  };

  const handleSendCompressedToCombiner = async () => {
    const completed = compressorItemsRef.current.filter((i) => i.status === 'done' && i.result);
    if (completed.length === 0) return;

    const handoffFiles = completed.map((item) => {
      const res = item.result!;
      return new File([new Uint8Array(res.bytes)], res.outputFilename, {
        type: formatToMime(res.outputFormat),
      });
    });

    await ingestFiles(handoffFiles);
    setActiveView('combiner');
  };

  const pdfCount = items.filter((i) => i.kind === 'pdf').length;
  const documentCount = items.filter((i) => i.kind === 'document').length;
  const imageCount = items.filter((i) => i.kind === 'image').length;
  const totalPages = items.reduce((acc, i) => acc + i.pageCount, 0);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Global multi-file hidden inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={ACCEPTED_COMBINER_TYPES}
        onChange={handleFileInputChange}
        aria-label="Upload PDF, Office, LibreOffice, text, and image files"
        className="sr-only"
      />
      <input
        ref={converterInputRef}
        type="file"
        multiple
        accept={ACCEPTED_CONVERTER_TYPES}
        onChange={handleConverterFileInputChange}
        aria-label="Upload Office, LibreOffice, or text files to convert to PDF"
        className="sr-only"
      />
      <input
        ref={compressorInputRef}
        type="file"
        multiple
        accept={ACCEPTED_COMPRESSOR_TYPES}
        onChange={handleCompressorFileInputChange}
        aria-label="Upload PDF and image files to compress"
        className="sr-only"
      />

      <TopBar
        activeView={activeView}
        onSelectView={setActiveView}
        onAddFiles={handleHeaderAddFiles}
        hasMergedOutput={Boolean(mergedOutput)}
      />

      <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {activeView === 'combiner' && (
          <div className="space-y-6">
            {/* Compact Workspace Title & Inline Unboxed Summary */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                  Combine PDFs, Office docs, and images into one PDF
                </h1>
                <p className="mt-1.5 text-sm text-slate-600">
                  Drop PDFs, Office files, or images—everything converts to PDF and merges in order.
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
                  {documentCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        {documentCount} {documentCount === 1 ? 'doc' : 'docs'}
                      </span>
                    </>
                  )}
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
                  documentSettings={documentSettings}
                  onDocumentSettingsChange={handleDocumentSettingsChange}
                  compressionSettings={combinerCompression}
                  onCompressionSettingsChange={handleCombinerCompressionChange}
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

        <Suspense
          fallback={
            <div className="py-12 text-center text-sm text-slate-500">Loading workspace…</div>
          }
        >
          {activeView === 'converter' && (
            <ConverterView
              items={converterItems}
              settings={documentSettings}
              onSettingsChange={handleDocumentSettingsChange}
              progress={converterProgress}
              errors={converterErrors}
              onDismissErrors={() => setConverterErrors([])}
              isIngesting={isConverterIngesting}
              isLoadingSamples={isLoadingConverterSamples}
              onFilesDropped={ingestConverterFiles}
              onSelectFilesClick={triggerConverterPicker}
              onLoadSampleFiles={handleLoadConverterSamples}
              onConvertAll={handleConvertAll}
              onRemoveItem={handleRemoveConverterItem}
              onClearAll={handleClearConverter}
              onDownloadItem={handleDownloadConvertedItem}
              onDownloadAll={handleDownloadAllConverted}
              onSendToCombiner={handleSendConvertedToCombiner}
              onSendToCompressor={handleSendConvertedToCompressor}
              isStale={isConverterStale}
            />
          )}

          {activeView === 'compressor' && (
            <CompressorView
              items={compressorItems}
              settings={compressorSettings}
              onSettingsChange={handleCompressorSettingsChange}
              progress={compressorProgress}
              errors={compressorErrors}
              onDismissErrors={() => setCompressorErrors([])}
              isIngesting={isCompressorIngesting}
              isLoadingSamples={isLoadingCompressorSamples}
              onFilesDropped={ingestCompressorFiles}
              onSelectFilesClick={triggerCompressorPicker}
              onLoadSampleFiles={handleLoadCompressorSamples}
              onCompressAll={handleCompressAll}
              onRemoveItem={handleRemoveCompressorItem}
              onClearAll={handleClearCompressor}
              onDownloadItem={handleDownloadCompressedItem}
              onDownloadAll={handleDownloadAllCompressed}
              onSendToCombiner={handleSendCompressedToCombiner}
              isStale={isCompressorStale}
            />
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
            <FormatsView
              onBackToCombiner={() => setActiveView('combiner')}
              onSelectView={setActiveView}
            />
          )}
        </Suspense>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-center gap-x-2.5 gap-y-2 px-4 py-5 text-xs text-slate-500 sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-2">
            <img
              src="/foliobind.svg"
              alt=""
              aria-hidden="true"
              width={20}
              height={20}
              className="h-5 w-5 rounded shrink-0"
            />
            <span>
              Made with 💗 by{' '}
              <a
                href="https://github.com/vaishakhwastaken"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-slate-700 underline decoration-slate-300 underline-offset-2 transition-colors hover:text-blue-700 hover:decoration-blue-700"
              >
                vaishakhwastaken
              </a>
            </span>
          </span>
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rounded-full bg-slate-950 shrink-0"
          />
          <a
            href="https://buymeacoffee.com/vaishakhwastaken"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 font-medium text-amber-900 transition-colors hover:border-amber-300 hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <span aria-hidden="true">☕</span>
            <span>Buy me a coffee</span>
          </a>
        </div>
      </footer>
    </div>
  );
}

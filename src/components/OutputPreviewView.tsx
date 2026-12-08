import { useEffect, useState } from 'react';
import { ArrowLeft, Download, ExternalLink, FileText } from 'lucide-react';
import { formatByteSize } from '../lib/fileHelpers';
import type { ImagePdfSettings, MergedOutput, MergedPageDetail } from '../lib/types';

interface OutputPreviewViewProps {
  mergedOutput: MergedOutput | null;
  imageSettings: ImagePdfSettings;
  isOutputStale: boolean;
  onBackToCombiner: () => void;
  onDownload: () => void;
}

type PreviewMode = 'sheets' | 'native';

function describePageSize(widthPt: number, heightPt: number): string {
  const minDim = Math.min(widthPt, heightPt);
  const maxDim = Math.max(widthPt, heightPt);
  const orient = widthPt > heightPt ? 'Landscape' : 'Portrait';
  if (Math.abs(minDim - 595) <= 4 && Math.abs(maxDim - 842) <= 4) {
    return `A4 ${orient}`;
  }
  if (Math.abs(minDim - 612) <= 4 && Math.abs(maxDim - 792) <= 4) {
    return `US Letter ${orient}`;
  }
  if (Math.abs(minDim - 612) <= 4 && Math.abs(maxDim - 1008) <= 4) {
    return `US Legal ${orient}`;
  }
  return `${widthPt}×${heightPt} pt`;
}

export function OutputPreviewView({
  mergedOutput,
  imageSettings,
  isOutputStale,
  onBackToCombiner,
  onDownload,
}: OutputPreviewViewProps) {
  const [previewMode, setPreviewMode] = useState<PreviewMode>('sheets');
  const [viewerPage, setViewerPage] = useState<number>(1);
  const [pdfPageBlobUrls, setPdfPageBlobUrls] = useState<Record<number, string>>({});

  // Build single-page PDF blob URLs for raw PDF pages so every page sheet renders actual PDF content
  useEffect(() => {
    if (!mergedOutput) {
      setPdfPageBlobUrls({});
      return;
    }

    const pagesNeedingPdfPreview = mergedOutput.pages.filter((p) => !p.previewUrl);
    if (pagesNeedingPdfPreview.length === 0) {
      setPdfPageBlobUrls({});
      return;
    }

    let cancelled = false;
    const createdUrls: string[] = [];

    (async () => {
      try {
        const { PDFDocument } = await import('pdf-lib');
        const mergedDoc = await PDFDocument.load(mergedOutput.bytes);
        const nextMap: Record<number, string> = {};

        for (const page of pagesNeedingPdfPreview) {
          if (cancelled) break;
          const pageIndex = page.pageNumber - 1;
          if (pageIndex < 0 || pageIndex >= mergedDoc.getPageCount()) continue;

          const singleDoc = await PDFDocument.create();
          const [copied] = await singleDoc.copyPages(mergedDoc, [pageIndex]);
          singleDoc.addPage(copied);
          const singleBytes = await singleDoc.save();
          const blob = new Blob([new Uint8Array(singleBytes)], { type: 'application/pdf' });
          const url = URL.createObjectURL(blob);
          createdUrls.push(url);
          nextMap[page.pageNumber] = url;
        }

        if (!cancelled) {
          setPdfPageBlobUrls(nextMap);
        }
      } catch {
        // Fall back to metadata card if single-page extraction fails
      }
    })();

    return () => {
      cancelled = true;
      createdUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [mergedOutput]);

  const handleOpenPageInViewer = (pageNumber: number) => {
    setViewerPage(pageNumber);
    setPreviewMode('native');
  };

  if (!mergedOutput) {
    return (
      <section className="mx-auto max-w-2xl rounded-xl border border-slate-200 bg-white px-8 py-14 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500">
          <FileText className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="font-display text-lg font-semibold text-slate-900">
          No combined PDF generated yet
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Combine files in the Combiner tab to inspect the final PDF and page order here.
        </p>
        <button
          type="button"
          onClick={onBackToCombiner}
          className="mt-6 inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Go to Combiner
        </button>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Combined PDF output
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-slate-600 tabular-nums">
            <span className="font-mono text-slate-800 break-all">{mergedOutput.filename}</span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span>
              {mergedOutput.totalPages} {mergedOutput.totalPages === 1 ? 'page' : 'pages'}
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span>{formatByteSize(mergedOutput.sizeBytes)}</span>
            {mergedOutput.convertedDocumentCount > 0 && (
              <>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span>
                  {mergedOutput.convertedDocumentCount}{' '}
                  {mergedOutput.convertedDocumentCount === 1 ? 'document' : 'documents'} converted
                  to PDF
                </span>
              </>
            )}
            {mergedOutput.convertedImageCount > 0 && (
              <>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span>
                  {mergedOutput.convertedImageCount}{' '}
                  {mergedOutput.convertedImageCount === 1 ? 'image' : 'images'} converted to PDF
                  first
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onBackToCombiner}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Edit Queue
          </button>
          <button
            type="button"
            onClick={onDownload}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Download PDF
          </button>
        </div>
      </div>

      {isOutputStale && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Your queue or page settings were modified after this PDF was created. Return to the
          Combiner and click Combine into one PDF to generate an updated document.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Left: Source Page Manifest */}
        <div className="lg:col-span-4 min-w-0 rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="font-display text-sm font-semibold text-slate-900">Page manifest</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Exact page order inside the merged document
            </p>
          </div>
          <ol className="divide-y divide-slate-100">
            {mergedOutput.manifest.map((entry, idx) => {
              const rangeLabel =
                entry.startPage === entry.endPage
                  ? `Page ${entry.startPage}`
                  : `Pages ${entry.startPage}–${entry.endPage}`;
              return (
                <li
                  key={`${entry.sourceId}-${idx}`}
                  className="flex items-start justify-between gap-3 px-5 py-3.5"
                >
                  <div className="min-w-0">
                    <p
                      className="truncate text-sm font-medium text-slate-900"
                      title={entry.sourceName}
                    >
                      {entry.sourceName}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {entry.wasImageConverted || entry.sourceFormat !== 'PDF'
                        ? `${entry.sourceFormat} converted to PDF first`
                        : 'Original PDF'}
                      {entry.rotation !== 0 ? ` · Rotated ${entry.rotation}°` : ''}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-medium text-slate-700 tabular-nums shrink-0">
                    {rangeLabel}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        {/* Right: Visual Page Sheets & Optional Native PDF Viewer */}
        <div className="lg:col-span-8 min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
            <div
              role="group"
              aria-label="Preview display mode"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
            >
              <button
                type="button"
                onClick={() => setPreviewMode('sheets')}
                aria-pressed={previewMode === 'sheets'}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  previewMode === 'sheets'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Page Sheets ({mergedOutput.totalPages})
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('native')}
                aria-pressed={previewMode === 'native'}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  previewMode === 'native'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Browser PDF Viewer
              </button>
            </div>

            <div className="flex items-center gap-3 min-w-0">
              <span className="font-mono text-xs text-slate-500 tabular-nums truncate">
                {mergedOutput.filename}
              </span>
              <a
                href={mergedOutput.blobUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950 whitespace-nowrap shrink-0"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                Open PDF
              </a>
            </div>
          </div>

          {previewMode === 'sheets' ? (
            <div
              data-testid="visual-page-sheets"
              className="grid gap-6 bg-slate-100/80 p-5 sm:grid-cols-2 sm:p-6"
            >
              {mergedOutput.pages.map((page) => (
                <PageSheetCard
                  key={page.pageNumber}
                  page={page}
                  totalPages={mergedOutput.totalPages}
                  marginPreset={imageSettings.margin}
                  pdfPageUrl={pdfPageBlobUrls[page.pageNumber]}
                  onOpenInViewer={() => handleOpenPageInViewer(page.pageNumber)}
                />
              ))}
            </div>
          ) : (
            <iframe
              key={`${mergedOutput.blobUrl}-${viewerPage}`}
              src={`${mergedOutput.blobUrl}#page=${viewerPage}`}
              title="Combined PDF Preview"
              className="h-[640px] w-full bg-slate-100"
            />
          )}
        </div>
      </div>
    </section>
  );
}

function PageSheetCard({
  page,
  totalPages,
  marginPreset,
  pdfPageUrl,
  onOpenInViewer,
}: {
  page: MergedPageDetail;
  totalPages: number;
  marginPreset: ImagePdfSettings['margin'];
  pdfPageUrl?: string;
  onOpenInViewer: () => void;
}) {
  const aspectRatio = `${page.widthPt} / ${page.heightPt}`;
  const isLandscape = page.widthPt > page.heightPt;
  const marginClass =
    marginPreset === 'none' ? 'p-0' : marginPreset === 'compact' ? 'p-3' : 'p-5';

  return (
    <figure className="flex flex-col items-center">
      <button
        type="button"
        onClick={onOpenInViewer}
        aria-label={`Inspect page ${page.pageNumber} (${page.sourceName}) in PDF viewer`}
        className="group flex h-64 w-full items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 rounded"
      >
        <div
          style={{ aspectRatio }}
          className={`relative flex max-h-full max-w-full items-center justify-center overflow-hidden rounded border border-slate-300/90 bg-white shadow-sm transition-shadow group-hover:border-blue-400 group-hover:shadow-md ${
            isLandscape ? 'w-full' : 'h-full'
          }`}
        >
          {page.wasImageConverted && page.previewUrl ? (
            <div className={`flex h-full w-full items-center justify-center ${marginClass}`}>
              <img
                src={page.previewUrl}
                alt={`Page ${page.pageNumber}: ${page.sourceName}`}
                referrerPolicy="no-referrer"
                style={{ transform: `rotate(${page.rotation}deg)` }}
                className="max-h-full max-w-full object-contain"
              />
            </div>
          ) : page.previewUrl ? (
            <div className="flex h-full w-full items-center justify-center bg-white">
              <img
                src={page.previewUrl}
                alt={`Page ${page.pageNumber}: ${page.sourceName}`}
                style={{ transform: `rotate(${page.rotation}deg)` }}
                className="h-full w-full object-contain"
              />
            </div>
          ) : pdfPageUrl ? (
            <iframe
              src={`${pdfPageUrl}#toolbar=0&navpanes=0&scrollbar=0&view=Fit`}
              title={`Page ${page.pageNumber}: ${page.sourceName}`}
              tabIndex={-1}
              className="pointer-events-none h-full w-full border-0 bg-white"
            />
          ) : (
            <div className="flex h-full w-full flex-col justify-between p-4 text-left">
              <div className="space-y-1.5">
                <div className="h-2 w-12 rounded-xs bg-blue-700/80" />
                <p className="truncate font-display text-xs font-semibold text-slate-900">
                  {page.sourceName}
                </p>
                <p className="font-mono text-[10px] text-slate-500 tabular-nums">
                  Source page {page.sourcePageIndex} of {page.sourcePageTotal}
                </p>
              </div>
              <div className="space-y-1.5 py-2" aria-hidden="true">
                <div className="h-1.5 w-full rounded-xs bg-slate-100" />
                <div className="h-1.5 w-11/12 rounded-xs bg-slate-100" />
                <div className="h-1.5 w-4/5 rounded-xs bg-slate-100" />
                <div className="h-1.5 w-9/12 rounded-xs bg-slate-100" />
              </div>
              <div className="flex items-center justify-between border-t border-slate-100 pt-2 font-mono text-[10px] text-slate-400 tabular-nums">
                <span>{page.sourceFormat === 'PDF' ? 'PDF' : `${page.sourceFormat} → PDF`}</span>
                <span>
                  {page.widthPt}×{page.heightPt} pt
                </span>
              </div>
            </div>
          )}
        </div>
      </button>

      <figcaption className="mt-2.5 w-full text-center">
        <p className="truncate text-xs font-medium text-slate-900" title={page.sourceName}>
          Page {page.pageNumber} of {totalPages} · {page.sourceName}
        </p>
        <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
          {describePageSize(page.widthPt, page.heightPt)}
          {page.wasImageConverted || page.sourceFormat !== 'PDF'
            ? ` · from ${page.sourceFormat}`
            : ' · PDF'}
          {page.rotation !== 0 ? ` · ${page.rotation}°` : ''}
        </p>
      </figcaption>
    </figure>
  );
}

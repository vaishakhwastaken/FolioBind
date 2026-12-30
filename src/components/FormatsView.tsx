import { ArrowLeft } from 'lucide-react';
import { CompressionPresetsTable, FaqSection, GuideOverview } from './SeoContent';
import { routeForView } from '../lib/seoRoutes';
import type { AppView } from '../lib/types';

interface FormatsViewProps {
  onBackToCombiner: () => void;
  onSelectView: (view: AppView) => void;
}

const FORMAT_GROUPS = [
  {
    title: 'Microsoft Office & Google Workspace Exports',
    subtitle:
      'Files created in Microsoft Word, Excel, PowerPoint, or exported from Google Docs, Sheets, and Slides.',
    rows: [
      {
        format: 'DOCX',
        extensions: '.docx',
        stage1: 'Parsed into structured headings, paragraphs, lists & tables → selectable vector PDF',
        stage2: 'Merged in queue order with configurable page size, orientation, and rotation',
      },
      {
        format: 'XLSX / XLS',
        extensions: '.xlsx, .xls',
        stage1: 'Multi-sheet table layout with auto-landscape for wide sheets & repeating headers',
        stage2: 'Merged seamlessly alongside PDFs, docs, and images',
      },
      {
        format: 'PPTX',
        extensions: '.pptx',
        stage1: 'Slide-by-slide vector presentation deck rendered in Landscape with slide headers',
        stage2: 'Merged in queue order preserving every slide as its own PDF page',
      },
      {
        format: 'CSV / TSV',
        extensions: '.csv, .tsv',
        stage1: 'Structured data table grid with optional gridlines and fit-to-width column scaling',
        stage2: 'Merged cleanly with repeating table headers across page breaks',
      },
    ],
  },
  {
    title: 'LibreOffice & OpenDocument Suite',
    subtitle: 'Native OpenDocument archives from LibreOffice, OpenOffice, and Collabora.',
    rows: [
      {
        format: 'ODT',
        extensions: '.odt',
        stage1: 'Writer XML headings, paragraphs, lists, and tables → selectable vector PDF',
        stage2: 'Merged in queue order with configurable margins and page size',
      },
      {
        format: 'ODS',
        extensions: '.ods',
        stage1: 'Calc multi-sheet workbook parsed into clean paginated PDF tables',
        stage2: 'Merged in queue order with fit-width or natural column bands',
      },
      {
        format: 'ODP',
        extensions: '.odp',
        stage1: 'Impress slide pages extracted and rendered into crisp Landscape slide PDFs',
        stage2: 'Merged in queue order with slide indices and rotation support',
      },
    ],
  },
  {
    title: 'Text, Web Markup, PDF & Images',
    subtitle: 'Direct PDFs, rich markup files, and raster or vector graphics.',
    rows: [
      {
        format: 'EPUB',
        extensions: '.epub',
        stage1: 'Reads OPF spine chapters in order with book title & author → selectable vector PDF',
        stage2: 'Merged seamlessly alongside PDFs, Office docs, and images in queue order',
      },
      {
        format: 'MD / HTML / RTF / TXT',
        extensions: '.md, .html, .htm, .rtf, .txt',
        stage1: 'Parsed into typographic headings, code blocks, quotes, tables & body paragraphs',
        stage2: 'Merged as crisp searchable vector PDF pages',
      },
      {
        format: 'PDF',
        extensions: '.pdf',
        stage1: 'Validated directly (no conversion needed)',
        stage2: 'Copied page-by-page preserving vector text and layout',
      },
      {
        format: 'PNG / JPEG',
        extensions: '.png, .jpg, .jpeg',
        stage1: 'Embedded natively into a standalone PDF page (optional compression)',
        stage2: 'Merged in queue order with configured page size, margins, and rotation',
      },
      {
        format: 'WebP / GIF / BMP / SVG / AVIF',
        extensions: '.webp, .gif, .bmp, .svg, .avif',
        stage1: 'Rasterized locally via white-backed HTML5 Canvas, then converted to PDF',
        stage2: 'Merged in queue order with configured page size, margins, and rotation',
      },
    ],
  },
];

export function FormatsView({ onBackToCombiner, onSelectView }: FormatsViewProps) {
  return (
    <section
      draggable={false}
      onDragStart={(e) => e.preventDefault()}
      className="guide-no-drag mx-auto max-w-4xl space-y-8 overflow-x-hidden"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Guide &amp; supported formats
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
            All conversion, compression, and merging runs locally in your browser. Nothing is
            uploaded.
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToCombiner}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Combiner
        </button>
      </div>

      {/* 1. How it works, privacy & tools */}
      <GuideOverview onSelectView={onSelectView} />

      {/* 2. Supported formats */}
      <div className="space-y-4">
        <h2 className="font-display text-lg font-bold tracking-tight text-slate-900">
          Supported formats &amp; local processing
        </h2>
        <div className="space-y-6">
          {FORMAT_GROUPS.map((group) => (
            <div key={group.title} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-5 py-4">
                <h3 className="font-display text-sm font-semibold text-slate-900">{group.title}</h3>
                <p className="mt-0.5 text-xs text-slate-500">{group.subtitle}</p>
              </div>
              {/* Mobile stacked cards (no horizontal scrolling/dragging) */}
              <div className="divide-y divide-slate-100 sm:hidden">
                {group.rows.map((row) => (
                  <div key={row.format} className="space-y-2 px-4 py-3.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900">
                        {row.format}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {row.extensions}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-700">{row.stage1}</p>
                    <p className="text-xs leading-relaxed text-slate-500">{row.stage2}</p>
                  </div>
                ))}
              </div>

              {/* Desktop table */}
              <div className="hidden sm:block">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="px-5 py-3">Format</th>
                      <th className="px-5 py-3">Extensions</th>
                      <th className="px-5 py-3">Stage 1: Conversion</th>
                      <th className="px-5 py-3">Stage 2: Combining</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {group.rows.map((row) => (
                      <tr key={row.format} className="hover:bg-slate-50/60">
                        <td className="px-5 py-3.5 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                          {row.format}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs text-slate-500 whitespace-nowrap">
                          {row.extensions}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-700">{row.stage1}</td>
                        <td className="px-5 py-3.5 text-xs text-slate-600">{row.stage2}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-6 sm:grid-cols-3 rounded-xl border border-slate-200 bg-white p-6">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Selectable vector PDFs
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Office documents, LibreOffice archives, spreadsheets, presentations, and markup files
            render directly to crisp vector PDF text rather than blurry raster screenshots.
          </p>
        </div>
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Smart local compression
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Re-encodes images and embedded PDF JPEG streams at your chosen quality and max
            resolution while preserving selectable vector text and guarding against file inflation.
          </p>
        </div>
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Private client-side execution
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            All OOXML/ODF parsing, PDF pagination, canvas rasterization, and binary assembly happen
            locally in your browser tab. Temporary preview URLs are revoked automatically.
          </p>
        </div>
      </div>

      <CompressionPresetsTable />

      {/* 3. Frequently asked questions */}
      <FaqSection faqs={routeForView('formats')?.faqs} />
    </section>
  );
}

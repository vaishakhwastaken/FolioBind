import { ArrowLeft } from 'lucide-react';

interface FormatsViewProps {
  onBackToCombiner: () => void;
}

const FORMAT_ROWS = [
  {
    format: 'PDF',
    extensions: '.pdf',
    stage1: 'Validated directly (no conversion needed)',
    stage2: 'Copied page-by-page preserving vector text and layout',
  },
  {
    format: 'PNG',
    extensions: '.png',
    stage1: 'Embedded natively into a standalone PDF page',
    stage2: 'Merged in queue order with configured margins and rotation',
  },
  {
    format: 'JPEG',
    extensions: '.jpg, .jpeg',
    stage1: 'Embedded natively into a standalone PDF page',
    stage2: 'Merged in queue order with configured margins and rotation',
  },
  {
    format: 'WebP',
    extensions: '.webp',
    stage1: 'Rasterized locally via Canvas to PNG, then converted to PDF',
    stage2: 'Merged in queue order with configured margins and rotation',
  },
  {
    format: 'GIF',
    extensions: '.gif',
    stage1: 'First frame rasterized locally via Canvas, then converted to PDF',
    stage2: 'Merged in queue order with configured margins and rotation',
  },
  {
    format: 'BMP',
    extensions: '.bmp',
    stage1: 'Rasterized locally via Canvas to PNG, then converted to PDF',
    stage2: 'Merged in queue order with configured margins and rotation',
  },
  {
    format: 'SVG',
    extensions: '.svg',
    stage1: 'Rendered onto a white-backed Canvas, then converted to PDF',
    stage2: 'Merged in queue order with configured margins and rotation',
  },
  {
    format: 'AVIF',
    extensions: '.avif',
    stage1: 'Decoded by browser Canvas to PNG, then converted to PDF',
    stage2: 'Merged in queue order with configured margins and rotation',
  },
];

export function FormatsView({ onBackToCombiner }: FormatsViewProps) {
  return (
    <section className="mx-auto max-w-4xl space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Supported formats &amp; local processing
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
            Every conversion and merge runs strictly inside your browser memory. Files are never
            uploaded to external servers.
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

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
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
            {FORMAT_ROWS.map((row) => (
              <tr key={row.format} className="hover:bg-slate-50/60">
                <td className="px-5 py-3.5 font-mono text-xs font-semibold text-slate-900">
                  {row.format}
                </td>
                <td className="px-5 py-3.5 font-mono text-xs text-slate-500">{row.extensions}</td>
                <td className="px-5 py-3.5 text-xs text-slate-700">{row.stage1}</td>
                <td className="px-5 py-3.5 text-xs text-slate-600">{row.stage2}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 rounded-xl border border-slate-200 bg-white p-6">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Two-stage image handling
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Images are never dumped blindly into an output stream. Each image is first converted
            into a real single-page PDF using your chosen page size (A4, US Letter, or original
            image dimensions), orientation, and margins, and then merged sequentially with your PDF
            documents.
          </p>
        </div>
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Private client-side architecture
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            All PDF parsing, canvas rasterization, and binary PDF assembly happen locally via
            JavaScript in your browser tab. Temporary preview URLs are revoked automatically when
            items are removed or replaced.
          </p>
        </div>
      </div>
    </section>
  );
}

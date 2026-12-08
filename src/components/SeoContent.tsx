import type { MouseEvent } from 'react';
import {
  COMPRESSION_PRESETS_TABLE,
  SUPPORTED_FORMATS_TABLE,
  routeForView,
  type SeoFaqItem,
} from '../lib/seoRoutes';
import type { AppView } from '../lib/types';

interface GuideOverviewProps {
  onSelectView: (view: AppView) => void;
}

const WORKFLOW_STEPS = [
  {
    title: 'Drop your files into the queue',
    detail:
      'Add any mix of PDFs, Word (DOCX), Excel (XLSX/XLS), PowerPoint (PPTX), LibreOffice files, Markdown, HTML, CSV, or images (JPG, PNG, WebP, SVG, AVIF).',
  },
  {
    title: 'Reorder, rotate, or tune settings',
    detail:
      'Arrange documents in the exact order you need, rotate individual pages, pick A4 or Letter layout, or adjust compression quality presets.',
  },
  {
    title: 'Process and download locally',
    detail:
      'Merge, convert, or compress everything right inside your browser tab—with selectable vector text and zero server uploads.',
  },
];

const TOOL_LINKS: { view: AppView; label: string; description: string }[] = [
  {
    view: 'combiner',
    label: 'Merge PDFs & images',
    description: 'Combine PDFs, Office docs, and images into a single ordered PDF.',
  },
  {
    view: 'converter',
    label: 'Convert Word, Excel & PPT to PDF',
    description: 'Turn Office, LibreOffice, Markdown, HTML, and CSV files into selectable PDFs.',
  },
  {
    view: 'compressor',
    label: 'Compress PDF & images',
    description: 'Shrink PDF and image file sizes for email attachments with adjustable presets.',
  },
];

export function GuideOverview({ onSelectView }: GuideOverviewProps) {
  const handleNavClick = (event: MouseEvent<HTMLAnchorElement>, targetView: AppView) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    onSelectView(targetView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div aria-labelledby="seo-how-heading" className="space-y-6 text-slate-700">
      {/* How it works */}
      <div className="space-y-4">
        <h2
          id="seo-how-heading"
          className="font-display text-lg font-bold tracking-tight text-slate-900"
        >
          How to merge, convert, and compress PDFs with FolioBind
        </h2>
        <ol className="grid gap-4 sm:grid-cols-3">
          {WORKFLOW_STEPS.map((step, index) => (
            <li
              key={step.title}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-1.5"
            >
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-700 tabular-nums">
                {index + 1}
              </span>
              <h3 className="font-display text-sm font-semibold text-slate-900">{step.title}</h3>
              <p className="text-xs leading-relaxed text-slate-600">{step.detail}</p>
            </li>
          ))}
        </ol>
      </div>

      {/* Privacy & Tools */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-2.5">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Process PDFs without uploading a single file
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            Unlike cloud PDF tools that upload your contracts, invoices, or scans to remote servers,
            FolioBind (foliobind.tech) runs 100% client-side in your browser tab and works offline
            as an installable PWA. Every image conversion, Office document render, compression pass,
            and PDF merge happens locally on your device.
          </p>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Private PDF tools in FolioBind
          </h2>
          <ul className="grid gap-3 sm:grid-cols-3">
            {TOOL_LINKS.map((link) => {
              const href = routeForView(link.view)?.path ?? '/';
              return (
                <li key={link.view}>
                  <a
                    href={href}
                    draggable={false}
                    onClick={(e) => handleNavClick(e, link.view)}
                    className="block h-full rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 transition-colors hover:border-blue-300 hover:bg-blue-50/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                  >
                    <span className="block text-xs font-semibold text-blue-700">{link.label}</span>
                    <span className="mt-1 block text-xs leading-relaxed text-slate-600">
                      {link.description}
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}

export function CompressionPresetsTable() {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-5 py-3.5">
        <h2 className="font-display text-sm font-semibold text-slate-900">
          Compression presets &amp; quality guarantees
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Every preset supports metadata stripping, keeps vector PDF text sharp, and includes a
          no-inflation guarantee so files never grow larger than the original.
        </p>
      </div>
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
            <th className="px-4 py-2.5 sm:px-5">Preset</th>
            <th className="px-4 py-2.5 sm:px-5">Quality</th>
            <th className="px-4 py-2.5 sm:px-5">Max size</th>
            <th className="px-4 py-2.5 sm:px-5">What it does</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {COMPRESSION_PRESETS_TABLE.map((row) => (
            <tr key={row.preset}>
              <td className="px-4 py-3 sm:px-5 font-semibold text-slate-900 align-top">
                {row.preset}
              </td>
              <td className="px-4 py-3 sm:px-5 font-mono text-slate-700 tabular-nums align-top">
                {row.quality}
              </td>
              <td className="px-4 py-3 sm:px-5 font-mono text-slate-700 tabular-nums align-top">
                {row.maxDimension}
              </td>
              <td className="px-4 py-3 sm:px-5 text-slate-600 leading-relaxed align-top">
                {row.bestFor}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function FaqSection({ faqs }: { faqs?: SeoFaqItem[] }) {
  const items = faqs ?? routeForView('formats')?.faqs ?? [];
  return (
    <section aria-labelledby="faq-heading" className="space-y-3">
      <h2 id="faq-heading" className="font-display text-lg font-bold tracking-tight text-slate-900">
        Frequently asked questions
      </h2>
      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
        {items.map((faq) => (
          <details key={faq.question} className="group p-4 sm:px-5">
            <summary className="cursor-pointer list-none font-medium text-sm text-slate-900 flex items-center justify-between gap-4">
              <span>{faq.question}</span>
              <span
                aria-hidden="true"
                className="text-slate-400 transition-transform group-open:rotate-45 text-lg leading-none"
              >
                +
              </span>
            </summary>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{faq.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function RouteSeoSection({
  view,
}: {
  view: Extract<AppView, 'combiner' | 'converter' | 'compressor'>;
}) {
  const route = routeForView(view);
  if (!route) return null;

  return (
    <section
      aria-labelledby="route-seo-summary-heading"
      className="mt-14 border-t border-slate-200 pt-10 space-y-8 text-slate-700"
    >
      {/* 1. Direct 2-sentence summary */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-2">
        <h2
          id="route-seo-summary-heading"
          className="font-display text-base font-semibold text-slate-900"
        >
          {route.summaryHeading}
        </h2>
        <p className="text-sm leading-relaxed text-slate-600">{route.summary}</p>
      </div>

      {/* 2. Compression presets table (on /compress-pdf/) */}
      {route.showCompressionPresets && <CompressionPresetsTable />}

      {/* 3. Supported formats table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Supported file formats
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            All document parsing, image conversion, and PDF assembly run locally in your browser.
          </p>
        </div>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
              <th className="px-4 py-2.5 sm:px-5">Category</th>
              <th className="px-4 py-2.5 sm:px-5">Extensions</th>
              <th className="hidden px-5 py-2.5 sm:table-cell">Local browser processing</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {SUPPORTED_FORMATS_TABLE.map((row) => (
              <tr key={row.category}>
                <td className="px-4 py-3 sm:px-5 font-semibold text-slate-900 align-top">
                  {row.category}
                </td>
                <td className="px-4 py-3 sm:px-5 font-mono text-slate-600 break-words align-top">
                  {row.extensions}
                </td>
                <td className="hidden px-5 py-3 text-slate-600 leading-relaxed sm:table-cell align-top">
                  {row.details}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 4. Visible FAQs matching FAQPage JSON-LD word-for-word */}
      <FaqSection faqs={route.faqs} />
    </section>
  );
}

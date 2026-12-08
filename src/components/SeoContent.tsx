import type { MouseEvent } from 'react';
import { routeForView } from '../lib/seoRoutes';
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

const FAQS = [
  {
    question: 'Is FolioBind free to use?',
    answer:
      'Yes. FolioBind is completely free with no account, no sign-up, and no watermarks on your PDFs.',
  },
  {
    question: 'Are my files uploaded to a server?',
    answer:
      'No. All parsing, conversion, compression, and PDF merging run 100% client-side inside your browser tab. Nothing is uploaded or stored on any server.',
  },
  {
    question: 'Can I combine JPG images and Word documents with existing PDFs?',
    answer:
      'Yes. Drop PDFs, images (JPG, PNG, WebP, GIF, BMP, SVG, AVIF), and Office documents (DOCX, XLSX, PPTX, ODT, CSV, Markdown, HTML, RTF, TXT) into the Combiner—FolioBind converts each file to PDF automatically and merges them in order.',
  },
  {
    question: 'Can I convert Excel spreadsheets without cutting off wide columns?',
    answer:
      'Yes. Choose the fit-width spreadsheet layout and auto orientation so wide XLSX, XLS, ODS, or CSV tables automatically rotate to landscape and fit neatly onto PDF pages with repeating headers.',
  },
  {
    question: 'How does PDF compression keep text sharp?',
    answer:
      'FolioBind targets embedded raster images and strips optional metadata while leaving vector text intact, and guards against inflation so a file is never saved larger than the original.',
  },
  {
    question: 'Does FolioBind work on mobile or offline?',
    answer:
      'Yes. FolioBind works in modern desktop and mobile browsers. Once loaded, merging, converting, and compressing require no internet connection.',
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
            FolioBind runs 100% client-side in your browser tab. Every image conversion, Office
            document render, compression pass, and PDF merge happens locally on your device.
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

export function FaqSection() {
  return (
    <div className="space-y-3">
      <h2 className="font-display text-lg font-bold tracking-tight text-slate-900">
        Frequently asked questions
      </h2>
      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
        {FAQS.map((faq) => (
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
    </div>
  );
}

import type { AppView } from './types';

function resolveSiteUrl(): string {
  const fromVite =
    typeof import.meta !== 'undefined' &&
    typeof (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_SITE_URL ===
      'string'
      ? (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_SITE_URL
      : undefined;
  const fromNode =
    typeof process !== 'undefined' && typeof process.env?.SITE_URL === 'string'
      ? process.env.SITE_URL
      : undefined;

  return (fromVite || fromNode || 'https://www.foliobind.tech').replace(/\/+$/, '');
}

export const SITE_URL = resolveSiteUrl();

export interface SeoRoute {
  view: AppView;
  path: string; // always starts and ends with '/'
  title: string;
  description: string;
}

export const SEO_ROUTES: SeoRoute[] = [
  {
    view: 'combiner',
    path: '/',
    title: 'FolioBind – Merge PDFs & Images into One PDF, Free & Private',
    description:
      'Combine PDFs, Word, Excel, PowerPoint and images into a single PDF right in your browser. Free, no sign-up, and your files are never uploaded.',
  },
  {
    view: 'converter',
    path: '/convert-to-pdf/',
    title: 'Convert Word, Excel & PowerPoint to PDF Online | FolioBind',
    description:
      'Convert DOCX, XLSX, PPTX, ODT, CSV, Markdown, HTML and RTF files to PDF instantly in your browser. Free, private and nothing is uploaded to a server.',
  },
  {
    view: 'compressor',
    path: '/compress-pdf/',
    title: 'Compress PDF & Images – Reduce File Size Privately | FolioBind',
    description:
      'Shrink PDF, JPG, PNG and WebP file sizes with adjustable quality presets. Compression runs entirely in your browser, so your files never leave your device.',
  },
  {
    view: 'formats',
    path: '/supported-formats/',
    title: 'Supported File Formats, Guide & FAQ | FolioBind',
    description:
      'See every format FolioBind can merge, convert and compress—PDF, JPG, PNG, WebP, SVG, AVIF, DOCX, XLSX, PPTX, ODT, CSV, Markdown, HTML, RTF—plus how-to steps and FAQs.',
  },
];

function normalizePath(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  const clean = pathname.split(/[?#]/)[0];
  return clean.endsWith('/') ? clean : `${clean}/`;
}

export function viewFromPath(pathname: string): AppView {
  const normalized = normalizePath(pathname);
  return SEO_ROUTES.find((r) => r.path === normalized)?.view ?? 'combiner';
}

export function routeForView(view: AppView): SeoRoute | undefined {
  return SEO_ROUTES.find((r) => r.view === view);
}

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

  return (fromVite || fromNode || 'https://foliobind.tech').replace(/\/+$/, '');
}

export const SITE_URL = resolveSiteUrl();

export interface SeoFaqItem {
  question: string;
  answer: string;
}

export interface FormatTableRow {
  category: string;
  extensions: string;
  details: string;
}

export interface CompressionPresetRow {
  preset: string;
  quality: string;
  maxDimension: string;
  bestFor: string;
}

export interface SeoRoute {
  view: AppView;
  path: string; // always starts and ends with '/'
  title: string;
  description: string;
  h1: string;
  summaryHeading: string;
  summary: string;
  faqs: SeoFaqItem[];
  showCompressionPresets?: boolean;
}

export const SUPPORTED_FORMATS_TABLE: FormatTableRow[] = [
  {
    category: 'PDF',
    extensions: '.pdf',
    details: 'Validated directly, merged page-by-page with rotation, or compressed locally.',
  },
  {
    category: 'Images',
    extensions: '.jpg, .jpeg, .png, .webp, .gif, .bmp, .svg, .avif',
    details: 'Converted to PDF pages with configurable size/margins or compressed locally.',
  },
  {
    category: 'Microsoft Office',
    extensions: '.docx, .xlsx, .xls, .pptx',
    details: 'Parsed in-browser and rendered into clean, selectable vector PDF documents.',
  },
  {
    category: 'LibreOffice',
    extensions: '.odt, .ods, .odp',
    details: 'Native OpenDocument Writer, Calc, and Impress conversion to vector PDFs.',
  },
  {
    category: 'Spreadsheets',
    extensions: '.csv, .tsv',
    details: 'Paginated data tables with fit-to-width column scaling and repeating headers.',
  },
  {
    category: 'Markup & Text',
    extensions: '.md, .html, .rtf, .txt',
    details: 'Rendered with headings, lists, code blocks, quotes, and searchable PDF text.',
  },
];

export const COMPRESSION_PRESETS_TABLE: CompressionPresetRow[] = [
  {
    preset: 'Light',
    quality: '85%',
    maxDimension: '2400 px',
    bestFor:
      'High-fidelity archiving with gentle reduction, optional metadata stripping, sharp vector text, and no-inflation guarantee.',
  },
  {
    preset: 'Balanced',
    quality: '70%',
    maxDimension: '1800 px',
    bestFor:
      'Everyday sharing and web uploads—strong size savings while preserving crisp readability, vector text, and no inflation.',
  },
  {
    preset: 'Maximum',
    quality: '48%',
    maxDimension: '1280 px',
    bestFor:
      'Tight email attachment limits—smallest possible file size with metadata stripped and automatic protection against file inflation.',
  },
];

const CORE_FAQS: SeoFaqItem[] = [
  {
    question: 'Does FolioBind upload my files to a server?',
    answer:
      'No. FolioBind runs 100% client-side inside your web browser—every PDF merge, Office conversion, and compression pass happens locally on your device with zero server uploads.',
  },
  {
    question: 'Can I merge Word, Excel, PowerPoint, and images into one PDF offline?',
    answer:
      'Yes. Once loaded or installed as an offline PWA, FolioBind converts DOCX, XLSX, XLS, PPTX, ODT, ODS, ODP, CSV, TSV, Markdown, HTML, RTF, TXT, and images (JPG, PNG, WebP, GIF, BMP, SVG, AVIF) and combines them with existing PDFs completely offline.',
  },
  {
    question: 'Does FolioBind compress PDFs without blurring text or increasing file size?',
    answer:
      'Yes. FolioBind targets embedded raster images and strips optional metadata while keeping vector text sharp and selectable, and its built-in no-inflation guarantee ensures a file is never saved larger than the original.',
  },
  {
    question: 'How does FolioBind compare to server-based tools like iLovePDF or Smallpdf?',
    answer:
      'Server-based tools like iLovePDF and Smallpdf upload your documents to remote cloud servers and often limit free tasks or require accounts. FolioBind (foliobind.tech) is completely free, requires no sign-up, processes everything locally in your browser with zero uploads, and works offline as a PWA.',
  },
  {
    question: 'Is FolioBind (foliobind.tech) an EPUB reader?',
    answer:
      'No. FolioBind at foliobind.tech is a free, browser-based PDF toolkit for merging, converting, and compressing documents and images, and is unrelated to any EPUB reader app.',
  },
];

const CONVERTER_EXTRA_FAQ: SeoFaqItem = {
  question: 'Can FolioBind convert wide Excel spreadsheets without cutting off columns?',
  answer:
    'Yes. FolioBind includes fit-to-width spreadsheet scaling, auto-landscape orientation, optional gridlines, and repeating table headers so wide XLSX, XLS, ODS, CSV, and TSV sheets render cleanly to selectable vector PDFs.',
};

const COMPRESSOR_EXTRA_FAQ: SeoFaqItem = {
  question: 'What is the difference between Light, Balanced, and Maximum compression presets?',
  answer:
    'Light (85% quality, 2400 px max) prioritizes maximum visual fidelity, Balanced (70%, 1800 px) delivers strong savings for daily sharing, and Maximum (48%, 1280 px) targets strict email attachment limits—all with optional metadata stripping, sharp vector text, and a no-inflation guarantee.',
};

export const SEO_ROUTES: SeoRoute[] = [
  {
    view: 'combiner',
    path: '/',
    title: 'FolioBind (foliobind.tech) — Free, Private Browser-Based PDF Toolkit',
    description:
      'Merge PDFs, images, Word, Excel, PowerPoint, and text files into one PDF directly in your browser. 100% private, zero server uploads, and works offline as a PWA.',
    h1: 'Combine PDFs, Office docs, and images into one PDF',
    summaryHeading: 'About FolioBind PDF Combiner',
    summary:
      'FolioBind (foliobind.tech) is a free, private, 100% browser-based PDF toolkit that merges PDFs, images, and Office or text documents into one unified PDF with live Output Preview and zero server uploads. All conversion, page ordering, rotation, and optional compression run locally on your device, and FolioBind works offline as an installable PWA.',
    faqs: CORE_FAQS,
  },
  {
    view: 'converter',
    path: '/convert-to-pdf/',
    title: 'Convert Documents to PDF Locally — FolioBind (foliobind.tech)',
    description:
      'Batch-convert Word, Excel, PowerPoint, LibreOffice, CSV, Markdown, HTML, RTF, and TXT into clean, selectable vector PDFs right in your browser with zero uploads.',
    h1: 'Convert documents, sheets, and slides to PDF',
    summaryHeading: 'About FolioBind Document-to-PDF Converter',
    summary:
      'FolioBind (foliobind.tech) batch-converts Microsoft Office, LibreOffice, spreadsheet, and markup or text files into clean, selectable vector PDFs directly inside your web browser with zero server uploads. Everything runs 100% locally on your device and continues working offline once installed as a Progressive Web App (PWA).',
    faqs: [CONVERTER_EXTRA_FAQ, ...CORE_FAQS],
  },
  {
    view: 'compressor',
    path: '/compress-pdf/',
    title: 'Compress PDFs & Images Offline in Browser — FolioBind (foliobind.tech)',
    description:
      'Shrink PDF and image file sizes privately in your browser using Light, Balanced, or Maximum presets. Strips metadata, keeps text sharp, and never inflates files.',
    h1: 'Compress PDFs and images locally',
    summaryHeading: 'About FolioBind PDF & Image Compressor',
    summary:
      'FolioBind (foliobind.tech) shrinks PDF and image file sizes right in your browser using Light, Balanced, Maximum, or custom presets while stripping optional metadata, preserving sharp vector text, and guaranteeing files are never inflated. All compression runs 100% client-side with zero server uploads and works offline as an installable PWA.',
    faqs: [COMPRESSOR_EXTRA_FAQ, ...CORE_FAQS],
    showCompressionPresets: true,
  },
  {
    view: 'formats',
    path: '/supported-formats/',
    title: 'Guide, Supported Formats & FAQ — FolioBind (foliobind.tech)',
    description:
      'Full guide to FolioBind (foliobind.tech), the free browser-based PDF toolkit & offline PWA. View supported PDF, Office, LibreOffice, markup, and image formats plus FAQs.',
    h1: 'Guide & supported formats',
    summaryHeading: 'About FolioBind (foliobind.tech)',
    summary:
      'FolioBind (foliobind.tech) is a free, private, 100% browser-based PDF toolkit for merging, converting, and compressing PDFs, Office documents, and images locally with zero server uploads. It runs entirely inside your browser tab and works offline as an installable Progressive Web App (PWA).',
    faqs: CORE_FAQS,
    showCompressionPresets: true,
  },
];

export function buildWebApplicationSchema(siteUrl: string = SITE_URL): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    '@id': `${siteUrl}/#app`,
    name: 'FolioBind',
    alternateName: 'FolioBind PDF Toolkit',
    url: siteUrl,
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Any (Web Browser, Offline PWA)',
    browserRequirements: 'Requires modern web browser with JavaScript enabled',
    isAccessibleForFree: true,
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
    },
    description:
      'FolioBind (foliobind.tech) is a free, private, 100% browser-based PDF toolkit that merges, converts, and compresses documents and images without uploading files to any server. Works offline as an installable PWA.',
    disambiguatingDescription:
      'Free browser-based PDF toolkit (PDF merger, Office/image-to-PDF converter, and PDF/image compressor) at foliobind.tech, unrelated to any EPUB reader app.',
    featureList: [
      'Combine PDFs, images (JPG, PNG, WebP, GIF, BMP, SVG, AVIF), and Office/text documents into a single PDF',
      'Batch-convert Office (.docx, .xlsx, .xls, .pptx), LibreOffice (.odt, .ods, .odp), CSV, Markdown, HTML, RTF, and TXT to selectable vector PDFs',
      'Compress PDFs and images with Light, Balanced, and Maximum presets or custom sliders, stripping metadata without inflating file size',
      'Live visual Output Preview with page sheets, full PDF viewer, and page manifest',
      '100% client-side processing with zero server uploads and offline PWA support',
    ],
    sameAs: ['https://github.com/vaishakhwastaken/FolioBind'],
  };
}

export function buildFaqSchema(faqs: SeoFaqItem[], pageUrl: string): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    '@id': `${pageUrl}#faq`,
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  };
}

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

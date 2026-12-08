<div align="center">
  <img src="public/foliobind.svg" alt="FolioBind logo" width="72" height="72" />
  <h1>FolioBind</h1>
  <p>
    <strong>Merge, convert, and compress PDFs, Office documents, and images — 100% privately in your browser.</strong>
  </p>
  <p>
    <a href="https://foliobind.tech"><strong>Live App (foliobind.tech)</strong></a> ·
    <a href="https://foliobind.tech/convert-to-pdf/">Convert to PDF</a> ·
    <a href="https://foliobind.tech/compress-pdf/">Compress PDF</a> ·
    <a href="https://foliobind.tech/supported-formats/">Guide &amp; Formats</a>
  </p>
</div>

---

## Why FolioBind?

Most online PDF tools upload your contracts, invoices, IDs, and spreadsheets to remote servers. **FolioBind runs 100% client-side inside your browser tab.** Every parser, converter, compressor, and PDF merger executes locally on your device — **your files never leave your computer or phone.**

- **Zero uploads:** No backend storage, no cloud file processing, no account or sign-up.
- **Selectable vector PDFs:** Word, Excel, PowerPoint, LibreOffice, Markdown, HTML, RTF, and CSV files render to crisp vector PDF text rather than blurry screenshots.
- **Smart compression:** Re-encodes images and embedded PDF JPEG streams with an inflation guard so files are never saved larger than the original.
- **Installable PWA:** Works on desktop and mobile and can run offline once loaded.

---

## Features & Tools

| Tool | Route | What it does |
|---|---|---|
| **Combiner** | `/` | Drop any mix of PDFs, Office docs, and images; reorder, rotate, configure page size/margins/orientation, optionally compress, and merge into one PDF. |
| **Converter** | `/convert-to-pdf/` | Batch-convert Office, LibreOffice, Google Workspace exports, and markup/text files into selectable PDFs, with one-click handoff to Combiner or Compressor. |
| **Compressor** | `/compress-pdf/` | Shrink PDFs and images using **Light**, **Balanced**, **Maximum**, or **Custom** quality, max pixel dimension, output format, and metadata stripping controls. |
| **Output Preview** | *(in-app)* | Inspect the merged PDF via **Page Sheets** (live previews for images, converted docs, and PDF pages), **Page Manifest**, **Browser PDF Viewer**, or **Open PDF** in a new tab. |
| **Guide** | `/supported-formats/` | Step-by-step usage guide, full supported formats reference, local processing details, and FAQs. |

---

## Supported Formats

| Category | Formats | Extensions |
|---|---|---|
| **PDF** | PDF | `.pdf` |
| **Microsoft Office & Google Exports** | Word, Excel, PowerPoint, CSV, TSV | `.docx`, `.xlsx`, `.xls`, `.pptx`, `.csv`, `.tsv` |
| **LibreOffice / OpenDocument** | Writer, Calc, Impress | `.odt`, `.ods`, `.odp` |
| **Markup & Text** | Markdown, HTML, Rich Text, Plain Text | `.md`, `.markdown`, `.html`, `.htm`, `.rtf`, `.txt` |
| **Images** | PNG, JPEG, WebP, GIF, BMP, SVG, AVIF | `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.bmp`, `.svg`, `.avif` |

---

## How It Works

FolioBind uses a two-stage local browser pipeline:

```
Dropped Files (PDF / Office / Markup / Images)
        │
        ▼
┌──────────────────────────────────────────────────────────┐
│ Stage 1: Format Inspection & Conversion (In-Browser)     │
│ • PDF      → validated directly via pdf-lib              │
│ • Office   → parsed to IR (mammoth, xlsx, jszip)         │
│              → paginated to vector PDF via pdf-lib       │
│ • Images   → white-backed HTML5 Canvas rasterization     │
│              (when needed) + optional compression        │
│              → embedded into standalone PDF page         │
└──────────────────────────────────────────────────────────┘
        │
        ▼
┌──────────────────────────────────────────────────────────┐
│ Stage 2: Merge, Optimize & Preview (In-Browser)          │
│ • Copies pages in exact queue order with rotation        │
│ • Optional PDF stream optimization & metadata stripping  │
│ • Generates Page Manifest + live Page Sheet previews     │
│ • Creates temporary Blob URLs (revoked automatically)    │
└──────────────────────────────────────────────────────────┘
        │
        ▼
  Instant Local Download (.pdf / compressed image)
```

### Key Architectural Details

- **Code-splitting & lazy loading:** Heavy libraries (`pdf-lib`, `xlsx`, `mammoth`, `jszip`) and secondary views (`ConverterView`, `CompressorView`, `OutputPreviewView`, `FormatsView`) are dynamically imported on demand so the initial page load stays fast.
- **Per-route SEO prerendering:** A custom Vite build plugin (`seo-prerender-heads` in `vite.config.ts`) outputs dedicated HTML entry points (`dist/convert-to-pdf/index.html`, `dist/compress-pdf/index.html`, `dist/supported-formats/index.html`) with route-specific `<title>`, `<meta name="description">`, `<link rel="canonical">`, Open Graph, and Twitter Card tags, plus an up-to-date `dist/sitemap.xml`.
- **PWA & mobile optimization:** Includes a service worker (`public/sw.js`) for offline caching, a web app manifest (`public/site.webmanifest`) with app shortcuts, locked mobile viewport gestures, and non-draggable stacked mobile layouts on the Guide page.

---

## Tech Stack

- **UI & Build:** React 19, TypeScript, Vite 8, Tailwind CSS 4, Lucide Icons
- **Document & PDF Processing:** `pdf-lib`, `mammoth` (DOCX), `xlsx` (Excel/ODS/CSV), `jszip` (OOXML/ODF archives), HTML5 Canvas API

---

## Project Structure

```text
FolioBind/
├── index.html                        # Entry HTML with SEO, Open Graph, Twitter Card & JSON-LD
├── vite.config.ts                    # Vite config + per-route SEO prerender & sitemap plugin
├── public/
│   ├── foliobind.svg                 # Transparent SVG brand logo & favicon
│   ├── favicon.ico / icon-*.png      # Raster favicons & PWA icons
│   ├── og-image.png                  # 1200×630 social link preview card
│   ├── site.webmanifest              # PWA manifest & shortcuts
│   ├── sw.js                         # Offline caching service worker
│   ├── robots.txt                    # Crawler rules
│   ├── sitemap.xml                   # XML sitemap
│   └── llms.txt                      # Plain-text summary for AI search
└── src/
    ├── main.tsx                      # App bootstrap, PWA SW registration & gesture lock
    ├── App.tsx                       # Main state, URL sync, lazy views & merge/convert/compress orchestration
    ├── index.css                     # Tailwind theme & mobile PWA touch rules
    ├── components/
    │   ├── TopBar.tsx                # Navigation bar with crawlable route links
    │   ├── DropZone.tsx              # Drag-and-drop / file picker intake
    │   ├── QueueList.tsx             # Reorderable, rotatable file queue
    │   ├── InspectorPanel.tsx        # Output filename, layout & compression controls
    │   ├── ConverterView.tsx         # Standalone batch document-to-PDF converter
    │   ├── CompressorView.tsx        # Standalone PDF & image compressor
    │   ├── OutputPreviewView.tsx     # Page Manifest, live Page Sheets & Browser PDF Viewer
    │   ├── FormatsView.tsx           # Guide & Supported Formats page
    │   └── SeoContent.tsx            # How-to steps, privacy overview, tool links & FAQs
    └── lib/
        ├── types.ts                  # Shared TypeScript interfaces
        ├── seoRoutes.ts              # Route definitions, titles, descriptions & SITE_URL
        ├── fileHelpers.ts            # Lightweight file classification & formatting helpers
        ├── compressionPresets.ts     # Light / Balanced / Maximum preset configs
        ├── pdfPipeline.ts            # Image-to-PDF conversion & PDF merging
        ├── documentConverter.ts      # Office/ODF/markup parsing, vector PDF rendering & previews
        ├── compression.ts            # PDF JPEG stream re-encoding & savings calculation
        ├── browserMedia.ts           # Browser image/PDF inspection & sample bundle generator
        └── browserCompression.ts     # Browser-side canvas & PDF compression pipeline
```

---

## Getting Started

### Prerequisites

- Node.js 20+ (or Bun)

### Local Development

```bash
# 1. Install dependencies
npm install

# 2. Start the dev server (http://localhost:3000)
npm run dev
```

### Typecheck & Production Build

```bash
# Typecheck
npm run lint

# Build for production (generates dist/ with prerendered route heads & sitemap.xml)
npm run build

# Preview production build locally
npm run preview
```

### Custom Domain Configuration

By default, canonical URLs and sitemap entries use `https://foliobind.tech`. To build for a different domain, set `SITE_URL` and `VITE_SITE_URL`:

```bash
SITE_URL=https://yourdomain.com VITE_SITE_URL=https://yourdomain.com npm run build
```

---

## Author

Made with 💗 by [vaishakhwastaken](https://github.com/vaishakhwastaken).

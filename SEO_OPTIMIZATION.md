# FolioBind — SEO Optimization Plan

A practical, implementation-ready guide to get FolioBind indexed, ranking #1 for its brand name, and competing for high-intent queries like "merge PDF", "compress PDF", and "convert Word to PDF".

> **Replace every `https://YOUR-DOMAIN.com` below with your real production domain** (pick one canonical form — e.g. `https://foliobind.com` without `www` — and 301-redirect the other).

---

## 0. Reality check: what "appears first" means

| Search query type | Example | Realistic goal | Timeframe |
|---|---|---|---|
| **Branded** | `foliobind`, `folio bind pdf` | **#1 — very achievable** | 1–4 weeks after indexing |
| **Long-tail / niche** | `merge pdf without uploading`, `combine jpg and docx into one pdf` | Top 10, often top 3 | 2–6 months |
| **Head terms** | `merge pdf`, `compress pdf` | Very hard (iLovePDF, Smallpdf, Adobe dominate) | 12+ months, needs strong backlinks |

Nobody can *guarantee* #1 on Google. But this plan covers everything Google measures that you control. Your biggest advantage is **privacy**: everything runs in the browser and **files are never uploaded**. Most competitors can't say that, so build your keyword strategy around it.

---

## 1. Audit of the current site (what's holding you back)

| # | Issue | Where | Impact |
|---|---|---|---|
| 1 | **All tools share one URL.** Combiner / Converter / Compressor / Formats are React state (`activeView`), not real pages, so Google sees only **one** page and can't rank "compress PDF" separately from "merge PDF". | [App.tsx](file:///e:/FolioBind/src/App.tsx), [TopBar.tsx](file:///e:/FolioBind/src/components/TopBar.tsx) | 🔴 Critical |
| 2 | No `robots.txt`, no `sitemap.xml` (there's no `public/` folder at all) | project root | 🔴 High |
| 3 | No `<link rel="canonical">`, `og:url`, `og:image`, or favicon/app icons | [index.html](file:///e:/FolioBind/index.html) | 🟠 High |
| 4 | No structured data (JSON-LD) for brand/app recognition | [index.html](file:///e:/FolioBind/index.html) | 🟠 High |
| 5 | Client-side rendering only. Raw HTML has an empty `<div id="root">` and the same `<head>` for every view | [index.html](file:///e:/FolioBind/index.html) | 🟠 Medium |
| 6 | Heavy libraries (`pdf-lib`, `xlsx`, `mammoth`, `jszip`) are **statically imported**, which inflates the initial JS bundle and hurts Core Web Vitals | `src/lib/*.ts` | 🟠 Medium |
| 7 | 3 Google Font families loaded render-blocking | [index.html](file:///e:/FolioBind/index.html#L18-L23) | 🟡 Medium |
| 8 | Very little crawlable text content (no "how it works", FAQ, or privacy explanation) | views | 🟡 Medium |
| 9 | Twitter card is `summary_large_image` but there is no image | [index.html](file:///e:/FolioBind/index.html#L16) | 🟡 Low |

**What's already good:** `lang="en"`, viewport meta, a descriptive title/description, one `<h1>` per view, semantic `<header>/<main>/<nav>/<footer>`, and a strong privacy message in the footer.

---

## 2. Phase 1: Technical foundations (Day 1, about 2 hours)

### 2.1 Create the `public/` folder

Vite copies everything in `public/` to the root of `dist/` unchanged.

```
public/
├── robots.txt
├── sitemap.xml            ← or auto-generate it (see Phase 2)
├── favicon.svg
├── favicon.ico            (48×48 fallback)
├── apple-touch-icon.png   (180×180)
├── icon-192.png
├── icon-512.png
├── og-image.png           (1200×630, logo + "Merge PDFs privately, in your browser")
├── site.webmanifest
└── 404.html               (optional, but nice for static hosts)
```

### 2.2 `public/robots.txt`

```txt
User-agent: *
Allow: /

Sitemap: https://YOUR-DOMAIN.com/sitemap.xml
```

### 2.3 `public/sitemap.xml`

(Skip this if you use the auto-generator in Phase 2.)

```xml
<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://YOUR-DOMAIN.com/</loc><lastmod>2026-12-08</lastmod></url>
  <url><loc>https://YOUR-DOMAIN.com/convert-to-pdf/</loc><lastmod>2026-12-08</lastmod></url>
  <url><loc>https://YOUR-DOMAIN.com/compress-pdf/</loc><lastmod>2026-12-08</lastmod></url>
  <url><loc>https://YOUR-DOMAIN.com/supported-formats/</loc><lastmod>2026-12-08</lastmod></url>
</urlset>
```

> [!NOTE]
> Leave the **Output Preview** view out of the sitemap. It's a temporary app state with no content until a user merges files, so it shouldn't be indexed.

### 2.4 `public/site.webmanifest`

```json
{
  "name": "FolioBind",
  "short_name": "FolioBind",
  "description": "Merge, convert and compress PDFs privately in your browser.",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#f8fafc",
  "theme_color": "#1d4ed8",
  "icons": [
    { "src": "/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icon-512.png", "sizes": "512x512", "type": "image/png" }
  ]
}
```

### 2.5 Replace the `<head>` in `index.html`

Keep the `<!--seo:start-->` / `<!--seo:end-->` markers. Phase 2 uses them to generate a unique head for each page.

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />

    <!--seo:start-->
    <title>FolioBind – Merge PDFs & Images into One PDF, Free & Private</title>
    <meta name="description" content="Combine PDFs, Word, Excel, PowerPoint and images into a single PDF right in your browser. Free, no sign-up, and your files are never uploaded." />
    <link rel="canonical" href="https://YOUR-DOMAIN.com/" />
    <meta property="og:title" content="FolioBind – Merge PDFs & Images into One PDF, Free & Private" />
    <meta property="og:description" content="Combine PDFs, Word, Excel, PowerPoint and images into a single PDF right in your browser. Free, no sign-up, and your files are never uploaded." />
    <meta property="og:url" content="https://YOUR-DOMAIN.com/" />
    <!--seo:end-->

    <meta name="robots" content="index, follow, max-image-preview:large" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="FolioBind" />
    <meta property="og:image" content="https://YOUR-DOMAIN.com/og-image.png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="FolioBind – merge PDFs privately in your browser" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:image" content="https://YOUR-DOMAIN.com/og-image.png" />
    <meta name="theme-color" content="#1d4ed8" />

    <link rel="icon" href="/favicon.ico" sizes="48x48" />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <link rel="manifest" href="/site.webmanifest" />

    <!-- Google Search Console verification (paste your token from Phase 5) -->
    <!-- <meta name="google-site-verification" content="XXXXXXXXXXXX" /> -->

    <!-- Structured data: helps Google recognise the brand and the app -->
    <script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebSite",
          "@id": "https://YOUR-DOMAIN.com/#website",
          "name": "FolioBind",
          "alternateName": ["Folio Bind", "FolioBind PDF"],
          "url": "https://YOUR-DOMAIN.com/"
        },
        {
          "@type": "Organization",
          "@id": "https://YOUR-DOMAIN.com/#org",
          "name": "FolioBind",
          "url": "https://YOUR-DOMAIN.com/",
          "logo": "https://YOUR-DOMAIN.com/icon-512.png",
          "sameAs": [
            "https://github.com/vaishakhwastaken/FolioBind"
          ]
        },
        {
          "@type": "WebApplication",
          "name": "FolioBind",
          "url": "https://YOUR-DOMAIN.com/",
          "applicationCategory": "UtilitiesApplication",
          "operatingSystem": "Any (runs in your web browser)",
          "browserRequirements": "Requires JavaScript and a modern browser",
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
          "featureList": [
            "Merge multiple PDFs into one",
            "Convert images (JPG, PNG, WebP, GIF, BMP, SVG, AVIF) to PDF",
            "Convert Word, Excel, PowerPoint, ODF, Markdown, HTML, RTF and CSV to PDF",
            "Compress PDFs and images",
            "100% client-side: files are never uploaded"
          ],
          "publisher": { "@id": "https://YOUR-DOMAIN.com/#org" }
        }
      ]
    }
    </script>

    <!-- Fonts (see Phase 4 for how to make these lighter) -->
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,600&family=Plus+Jakarta+Sans:wght@700&display=swap" rel="stylesheet" />
  </head>
  <body class="bg-slate-50 text-slate-900 antialiased selection:bg-blue-100 selection:text-blue-900">
    <div id="root"></div>
    <noscript>
      <h1>FolioBind – Merge PDFs, Office documents and images into one PDF</h1>
      <p>FolioBind is a free, private, in-browser PDF tool. Please enable JavaScript to use it.</p>
    </noscript>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

> [!WARNING]
> **Don't add `aggregateRating` or `review` to the schema unless you have real, visible user reviews.** Fake ratings break Google's guidelines and can get you a manual penalty.

> [!TIP]
> Keep `featureList` in step with the formats [App.tsx](file:///e:/FolioBind/src/App.tsx#L56-L59) actually accepts whenever you add or remove one.

---

## 3. Phase 2: Give every tool its own URL (biggest ranking win)

Google ranks **pages**, not app states. Right now "compress PDF" content can never rank because it has no URL. Target structure:

| View (`AppView`) | URL | Primary keyword |
|---|---|---|
| `combiner` | `/` | merge PDF / combine PDF and images |
| `converter` | `/convert-to-pdf/` | convert Word / Excel / PPT to PDF |
| `compressor` | `/compress-pdf/` | compress PDF / reduce PDF size |
| `formats` | `/supported-formats/` | supported file formats |
| `preview` | *(no URL, stays on current page)* | not indexed |

### 3.1 New file: `src/lib/seoRoutes.ts`

```ts
import type { AppView } from './types';

export const SITE_URL = 'https://YOUR-DOMAIN.com';

export interface SeoRoute {
  view: AppView;
  path: string;        // always with trailing slash
  title: string;       // ≤ 60 chars
  description: string; // 140–160 chars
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
    title: 'Supported File Formats for PDF Conversion | FolioBind',
    description:
      'See every format FolioBind can merge, convert and compress: PDF, JPG, PNG, WebP, SVG, AVIF, DOCX, XLSX, PPTX, ODT, CSV, Markdown, HTML, RTF and more.',
  },
];

const normalize = (p: string) => (p.endsWith('/') ? p : `${p}/`);

export function viewFromPath(pathname: string): AppView {
  return SEO_ROUTES.find((r) => r.path === normalize(pathname))?.view ?? 'combiner';
}

export function routeForView(view: AppView): SeoRoute | undefined {
  return SEO_ROUTES.find((r) => r.view === view);
}
```

### 3.2 Sync `activeView` with the URL in `src/App.tsx`

```ts
import { SITE_URL, routeForView, viewFromPath } from './lib/seoRoutes';

// replace: const [activeView, setActiveView] = useState<AppView>('combiner');
const [activeView, setActiveView] = useState<AppView>(() =>
  viewFromPath(window.location.pathname),
);

// Update URL + head whenever the view changes
useEffect(() => {
  const route = routeForView(activeView);
  if (!route) return; // 'preview' keeps the current URL

  const current = window.location.pathname.endsWith('/')
    ? window.location.pathname
    : `${window.location.pathname}/`;
  if (current !== route.path) {
    window.history.pushState({ view: activeView }, '', route.path);
  }

  document.title = route.title;
  document.querySelector('meta[name="description"]')?.setAttribute('content', route.description);
  document.querySelector('link[rel="canonical"]')?.setAttribute('href', SITE_URL + route.path);
  document.querySelector('meta[property="og:url"]')?.setAttribute('content', SITE_URL + route.path);
  document.querySelector('meta[property="og:title"]')?.setAttribute('content', route.title);
  document.querySelector('meta[property="og:description"]')?.setAttribute('content', route.description);
}, [activeView]);

// Browser back/forward buttons
useEffect(() => {
  const onPop = () => setActiveView(viewFromPath(window.location.pathname));
  window.addEventListener('popstate', onPop);
  return () => window.removeEventListener('popstate', onPop);
}, []);
```

### 3.3 Make nav items real links in `src/components/TopBar.tsx`

Google discovers pages by following `<a href>` links. **It doesn't click `<button>`s.** Change the nav buttons (desktop **and** the mobile strip) to anchors that keep SPA behaviour:

```tsx
import { routeForView } from '../lib/seoRoutes';

// inside navItems.map(...)
const href = routeForView(item.id)?.path;
return href ? (
  <a
    key={item.id}
    href={href}
    onClick={(e) => {
      e.preventDefault();
      onSelectView(item.id);
    }}
    aria-current={isActive ? 'page' : undefined}
    className={/* same classes as before */ ''}
  >
    {item.label}
  </a>
) : (
  /* keep <button> for 'preview' (no URL) */
);
```

Do the same for the "FolioBind" wordmark (`<a href="/">`).

### 3.4 Pre-render a unique `<head>` per page at build time (`vite.config.ts`)

Google does run JavaScript, but social previews (WhatsApp, LinkedIn, X, Slack), Bing, and Google's first crawl pass read the **raw HTML**. This plugin writes `dist/compress-pdf/index.html` and the other pages with the correct title, description, and canonical baked in. It also generates `sitemap.xml` automatically.

Add this to the `plugins` array in [vite.config.ts](file:///e:/FolioBind/vite.config.ts), next to the existing `copy-unbundled-src-assets` plugin (keep that one):

```ts
import { SEO_ROUTES, SITE_URL } from './src/lib/seoRoutes';

// ...inside plugins: [ ... ]
{
  name: 'seo-prerender-heads',
  apply: 'build',
  closeBundle(error?: Error): void {
    if (error) return;
    const distDir = path.resolve(__dirname, 'dist');
    const template = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

    for (const route of SEO_ROUTES) {
      const url = SITE_URL + route.path;
      const head = [
        `<title>${esc(route.title)}</title>`,
        `<meta name="description" content="${esc(route.description)}" />`,
        `<link rel="canonical" href="${url}" />`,
        `<meta property="og:title" content="${esc(route.title)}" />`,
        `<meta property="og:description" content="${esc(route.description)}" />`,
        `<meta property="og:url" content="${url}" />`,
      ].join('\n    ');

      const html = template.replace(/<!--seo:start-->[\s\S]*?<!--seo:end-->/, head);
      const outDir = path.join(distDir, route.path);
      fs.mkdirSync(outDir, { recursive: true });
      fs.writeFileSync(path.join(outDir, 'index.html'), html);
    }

    const today = new Date().toISOString().slice(0, 10);
    const sitemap =
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      SEO_ROUTES.map((r) => `  <url><loc>${SITE_URL}${r.path}</loc><lastmod>${today}</lastmod></url>`).join('\n') +
      `\n</urlset>\n`;
    fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemap);
  },
},
```

> [!IMPORTANT]
> **Hosting:** Netlify, Vercel, Cloudflare Pages, and GitHub Pages serve `dist/compress-pdf/index.html` automatically at `/compress-pdf/`. Make sure your host **does not** rewrite *every* unknown path to `/index.html` with a 200 status. Unknown URLs should return a real **404**, otherwise Google sees "soft 404" duplicate pages.

After `npm run build`, check:
```powershell
Get-Content dist\compress-pdf\index.html | Select-String "<title>|canonical"
Get-Content dist\sitemap.xml
```

---

## 4. Phase 3: On-page content (Week 1)

Google needs **text** to understand what a page is about. Each tool page currently shows a heading, one sentence, and a drop zone. Add an SEO content section **below the tool** on each page (300–600 words). It shouldn't push the tool down.

### 4.1 Suggested structure for each tool page

```
<section aria-labelledby="how-it-works">
  <h2>How to merge PDFs and images with FolioBind</h2>
  <ol> 1. Drop your files  2. Reorder & rotate  3. Click Combine  4. Download </ol>

  <h2>Why FolioBind is private by design</h2>
  <p>Everything runs in your browser using WebAssembly/JS. Files are never uploaded…</p>

  <h2>Supported formats</h2>
  <p>PDF, JPG, PNG, WebP, GIF, BMP, SVG, AVIF, DOCX, XLSX, PPTX… <a href="/supported-formats/">See all formats</a></p>

  <h2>Frequently asked questions</h2>
  <details><summary>Is FolioBind free?</summary><p>Yes…</p></details>
  <details><summary>Are my files uploaded to a server?</summary><p>No…</p></details>
  <details><summary>Is there a file size or page limit?</summary><p>…</p></details>
  <details><summary>Does it work on mobile / offline?</summary><p>…</p></details>
</section>
```

Create a reusable `src/components/SeoContent.tsx` that takes the current view and renders the right copy.

### 4.2 Keyword map: put these words in H1, H2s, and body copy naturally

| Page | Primary | Secondary / long-tail |
|---|---|---|
| `/` | merge PDF, combine PDF | combine PDF and images, merge JPG into PDF, merge PDF without uploading, merge PDF offline, combine Word and PDF into one |
| `/convert-to-pdf/` | convert to PDF | Word to PDF, DOCX to PDF, Excel to PDF, XLSX to PDF, PowerPoint to PDF, Markdown to PDF, CSV to PDF, convert to PDF without uploading |
| `/compress-pdf/` | compress PDF | reduce PDF size, compress PDF for email, compress JPG/PNG, compress PDF privately, shrink PDF without losing quality |
| `/supported-formats/` | PDF converter formats | which files can be converted to PDF |

### 4.3 Heading hygiene

- Keep **exactly one `<h1>` per page**. The current views already follow this. Make each H1 include the primary keyword, e.g. Compressor: *"Compress PDF & images, privately in your browser"*.
- Use `<h2>` for sections and never skip levels.
- Add descriptive `alt` text to any meaningful images. Keep `aria-hidden` on decorative icons (already done).

### 4.4 Internal linking

- Link between tools in the content: "Need to shrink the result? → [Compress PDF](/compress-pdf/)".
- Add footer links to all 4 pages in [App.tsx footer](file:///e:/FolioBind/src/App.tsx#L1364-L1369), plus Privacy and About pages.

### 4.5 Trust pages (E-E-A-T)

Add simple static pages: **About**, **Privacy Policy** (explain the "no uploads" architecture), and **Contact**. Google weighs trust signals, especially for tools that handle documents.

---

## 5. Phase 4: Performance & Core Web Vitals (Week 1–2)

Page experience is a ranking factor. Targets for mobile (check in [PageSpeed Insights](https://pagespeed.web.dev/)):

| Metric | Target |
|---|---|
| LCP (Largest Contentful Paint) | < 2.5 s |
| INP (Interaction to Next Paint) | < 200 ms |
| CLS (Cumulative Layout Shift) | < 0.1 |
| Lighthouse SEO score | 100 |

### 5.1 Lazy-load heavy libraries (big win)

`documentConverter.ts` statically imports `mammoth`, `xlsx`, `jszip`, and `pdf-lib`, so every visitor downloads them before seeing the page. Load them only when needed:

```ts
// Before (top of App.tsx)
import { convertDocumentBytesToPdf } from './lib/documentConverter';

// After: load on demand, inside the handler that processes an Office file
const { convertDocumentBytesToPdf } = await import('./lib/documentConverter');
```

Do the same for `browserCompression`, `pdfPipeline`, and `browserMedia` where practical. You can also lazy-load whole views:

```tsx
const CompressorView = lazy(() =>
  import('./components/CompressorView').then((m) => ({ default: m.CompressorView })),
);
// wrap usage in <Suspense fallback={null}>…</Suspense>
```

Check the result with `npm run build`. The main `index-*.js` chunk should get much smaller.

### 5.2 Fonts

- You load **3 families with up to 9 weights**. Cut down to only the weights you actually use (the `<head>` above already trims them). Drop `IBM Plex Mono` if it's only used for small labels, and use the system monospace stack instead.
- Better still, self-host with `@fontsource/dm-sans` and `@fontsource/plus-jakarta-sans`. That removes 2 third-party connections and helps both LCP and privacy (which also backs up your "nothing leaves your browser" message).

### 5.3 Other

- Serve over **HTTPS** with HTTP/2 or HTTP/3, and enable Brotli/gzip (most hosts do this by default).
- Set long cache headers for hashed assets in `/assets/*` (`Cache-Control: public, max-age=31536000, immutable`).
- Reserve space for the drop zone and panels so nothing jumps around (CLS).

---

## 6. Phase 5: Get indexed (the day you deploy)

1. **Google Search Console:** https://search.google.com/search-console
   - Add a **Domain property** (DNS TXT verification, which covers http/https/www), or a URL-prefix property using the `google-site-verification` meta tag in the `<head>` above.
   - **Sitemaps** → submit `https://YOUR-DOMAIN.com/sitemap.xml`.
   - **URL Inspection** → test each of the 4 URLs → **Request indexing**.
   - Check **Page indexing** and **Core Web Vitals** reports weekly.
2. **Bing Webmaster Tools:** https://www.bing.com/webmasters. You can import directly from Search Console. Bing also powers DuckDuckGo, Yahoo, Ecosia, and ChatGPT/Copilot web search.
3. **IndexNow** (optional): instant re-crawl pings for Bing and Yandex on every deploy.
4. Check the brand query `site:YOUR-DOMAIN.com` after a few days to confirm the pages are indexed.

---

## 7. Phase 6: Authority & backlinks (ongoing, which is what actually moves rankings)

Google ranks sites other sites link to. For a new domain, this is the slowest and most important part.

### 7.1 Brand signals (to own the `foliobind` search result)

- Use the exact same name, **"FolioBind"**, everywhere: title, logo, social handles, GitHub.
- Put the live site URL in the GitHub repo's **About → Website** field and at the top of the README.
- Create profiles (even if lightly used) on X/Twitter, LinkedIn, and Product Hunt, then add them to the `sameAs` array in the Organization schema.
- Search `"foliobind"` and `"folio bind"` on Google now to check for name collisions. If another brand owns the term, lean harder on "FolioBind PDF".

### 7.2 Launch & directory listings (each one is a backlink plus referral traffic)

| Platform | Notes |
|---|---|
| **Product Hunt** | Launch on a Tuesday–Thursday. Lead with "PDF tools that never upload your files" |
| **Hacker News (Show HN)** | The privacy and client-side angle resonates strongly there |
| **AlternativeTo** | List as an alternative to iLovePDF, Smallpdf, PDF24, Adobe Acrobat online |
| **SaaSHub, Slant, ToolFinder, Uneed, BetaList, Peerlist** | Free listings |
| **Reddit** | r/SideProject, r/webdev, r/privacy, r/opensource. Share genuinely and don't spam |
| **GitHub "awesome" lists** | e.g. awesome-privacy, awesome-selfhosted (if you add self-hosting docs) |
| **Dev.to / Hashnode / Medium** | Write "How I built a 100% client-side PDF merger with pdf-lib and React" and link back |

### 7.3 Content marketing (long-tail traffic)

Add a `/guides/` section with one focused article per query (each one is a pre-rendered page). Ideas:

- How to merge PDF files without uploading them anywhere
- How to combine JPG photos into one PDF on iPhone/Android (in the browser)
- How to convert an Excel spreadsheet to PDF without cutting off columns *(uses your `spreadsheetFit: 'fit-width'` feature)*
- How to compress a PDF for email attachments (under 10 MB / 25 MB)
- iLovePDF vs Smallpdf vs FolioBind: privacy compared

Each guide should embed or link to the relevant tool page with a clear CTA.

---

## 8. Optional: AI search visibility

Google AI Overviews, ChatGPT search, and Perplexity pick up clear, factual, well-structured pages. Your FAQ sections and the JSON-LD above already help. Optionally, add a `public/llms.txt` with a short plain-text summary of what FolioBind does and links to each tool page.

---

## 9. Implementation checklist

### Day 1: Foundations
- [ ] Choose final domain; set up HTTPS and a 301 redirect for `www` ↔ non-`www`
- [ ] Create `public/` with `robots.txt`, icons, `og-image.png`, `site.webmanifest`
- [ ] Replace `<head>` in `index.html` (canonical, OG, icons, JSON-LD, `<noscript>`)
- [ ] Replace all `YOUR-DOMAIN.com` placeholders

### Week 1: Pages & content
- [ ] Add `src/lib/seoRoutes.ts`
- [ ] Sync `activeView` ↔ URL in `App.tsx` (pushState + popstate)
- [ ] Convert nav buttons to `<a href>` in `TopBar.tsx` (desktop + mobile)
- [ ] Add `seo-prerender-heads` plugin to `vite.config.ts`; verify `dist/*/index.html` + `sitemap.xml`
- [ ] Confirm the host returns real 404s for unknown URLs
- [ ] Add `SeoContent` section (How it works, Privacy, Formats, FAQ) to each tool page
- [ ] Footer links to all pages + About / Privacy / Contact pages

### Week 2: Performance
- [ ] Lazy-load `documentConverter`, compression, and heavy views
- [ ] Trim or self-host fonts
- [ ] PageSpeed Insights mobile: LCP < 2.5 s, CLS < 0.1, SEO = 100

### Launch day
- [ ] Verify in Google Search Console, submit sitemap, request indexing for all 4 URLs
- [ ] Verify in Bing Webmaster Tools
- [ ] Add website link to GitHub repo About + README

### Ongoing (monthly)
- [ ] Product Hunt / Show HN / AlternativeTo / directory listings
- [ ] Publish 2–4 guides per month targeting long-tail queries
- [ ] Review Search Console → Performance: find queries ranking in positions 5–20 and improve those pages
- [ ] Keep `lastmod` fresh and re-request indexing after major content updates

---

### Quick verification commands

```powershell
npm run build
Get-ChildItem dist -Recurse -Filter index.html | Select-Object FullName
Get-Content dist\sitemap.xml
Get-Content dist\robots.txt
npm run preview   # then open http://localhost:4173/compress-pdf/ and check the tab title
```

Test your structured data with Google's [Rich Results Test](https://search.google.com/test/rich-results) and social previews with [opengraph.xyz](https://www.opengraph.xyz/).

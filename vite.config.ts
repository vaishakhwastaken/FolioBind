import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {
  COMPRESSION_PRESETS_TABLE,
  SEO_ROUTES,
  SITE_URL,
  SUPPORTED_FORMATS_TABLE,
  buildFaqSchema,
  type SeoRoute,
} from './src/lib/seoRoutes';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

function buildPrerenderBody(route: SeoRoute): string {
  const formatRows = SUPPORTED_FORMATS_TABLE.map(
    (row) =>
      `<tr><td>${escapeHtml(row.category)}</td><td>${escapeHtml(row.extensions)}</td><td>${escapeHtml(row.details)}</td></tr>`,
  ).join('');

  const presetSection = route.showCompressionPresets
    ? `<section><h2>Compression Presets &amp; Guarantees</h2><table><thead><tr><th>Preset</th><th>Quality</th><th>Max Dimension</th><th>Best For</th></tr></thead><tbody>${COMPRESSION_PRESETS_TABLE.map(
        (row) =>
          `<tr><td>${escapeHtml(row.preset)}</td><td>${escapeHtml(row.quality)}</td><td>${escapeHtml(row.maxDimension)}</td><td>${escapeHtml(row.bestFor)}</td></tr>`,
      ).join('')}</tbody></table></section>`
    : '';

  const faqItems = route.faqs
    .map(
      (faq) =>
        `<details><summary>${escapeHtml(faq.question)}</summary><p>${escapeHtml(faq.answer)}</p></details>`,
    )
    .join('');

  const navLinks = SEO_ROUTES.map(
    (r) => `<a href="${r.path}">${escapeHtml(r.title)}</a>`,
  ).join(' · ');

  return [
    `<main style="max-width:860px;margin:40px auto;padding:0 20px;font-family:system-ui,sans-serif;color:#0f172a">`,
    `<h1>${escapeHtml(route.h1)}</h1>`,
    `<section><h2>${escapeHtml(route.summaryHeading)}</h2><p>${escapeHtml(route.summary)}</p></section>`,
    `<section><h2>Supported File Formats</h2><table><thead><tr><th>Category</th><th>Extensions</th><th>Local Browser Processing</th></tr></thead><tbody>${formatRows}</tbody></table></section>`,
    presetSection,
    `<section><h2>Frequently Asked Questions</h2>${faqItems}</section>`,
    `<nav aria-label="FolioBind tools">${navLinks}</nav>`,
    `</main>`,
  ].join('');
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      {
        name: 'seo-prerender-heads',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const indexHtmlPath = path.join(distDir, 'index.html');
          if (!fs.existsSync(indexHtmlPath)) {
            return;
          }

          const template = fs.readFileSync(indexHtmlPath, 'utf8');

          for (const route of SEO_ROUTES) {
            const url = `${SITE_URL}${route.path}`;
            const head = [
              `<title>${escapeHtml(route.title)}</title>`,
              `<meta name="description" content="${escapeHtml(route.description)}" />`,
              `<link rel="canonical" href="${url}" />`,
              `<meta property="og:title" content="${escapeHtml(route.title)}" />`,
              `<meta property="og:description" content="${escapeHtml(route.description)}" />`,
              `<meta property="og:url" content="${url}" />`,
              `<meta name="twitter:title" content="${escapeHtml(route.title)}" />`,
              `<meta name="twitter:description" content="${escapeHtml(route.description)}" />`,
              `<meta name="twitter:url" content="${url}" />`,
            ].join('\n    ');

            const faqScript = `<script type="application/ld+json" id="schema-faq">${serializeJsonLd(
              buildFaqSchema(route.faqs, url),
            )}</script>`;

            const bodyHtml = buildPrerenderBody(route);

            let html = template
              .replace(/<!--seo:start-->[\s\S]*?<!--seo:end-->/, head)
              .replace(/<!--faq-schema:start-->[\s\S]*?<!--faq-schema:end-->/, faqScript)
              .replace('<!--prerender:body-->', bodyHtml);

            if (SITE_URL !== 'https://foliobind.tech') {
              html = html.replaceAll('https://foliobind.tech', SITE_URL);
            }

            const outDir =
              route.path === '/'
                ? distDir
                : path.join(distDir, route.path.replace(/^\/+|\/+$/g, ''));
            fs.mkdirSync(outDir, {recursive: true});
            fs.writeFileSync(path.join(outDir, 'index.html'), html);
          }

          const today = new Date().toISOString().slice(0, 10);
          const sitemap =
            `<?xml version="1.0" encoding="UTF-8"?>\n` +
            `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
            SEO_ROUTES.map(
              (r) =>
                `  <url>\n    <loc>${SITE_URL}${r.path}</loc>\n    <lastmod>${today}</lastmod>\n  </url>`,
            ).join('\n') +
            `\n</urlset>\n`;
          fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemap);

          const robotsPath = path.join(distDir, 'robots.txt');
          if (fs.existsSync(robotsPath) && SITE_URL !== 'https://foliobind.tech') {
            const robots = fs
              .readFileSync(robotsPath, 'utf8')
              .replaceAll('https://foliobind.tech', SITE_URL);
            fs.writeFileSync(robotsPath, robots);
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

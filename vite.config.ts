import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {SEO_ROUTES, SITE_URL} from './src/lib/seoRoutes';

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
          const esc = (s: string) =>
            s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

          for (const route of SEO_ROUTES) {
            const url = `${SITE_URL}${route.path}`;
            const head = [
              `<title>${esc(route.title)}</title>`,
              `<meta name="description" content="${esc(route.description)}" />`,
              `<link rel="canonical" href="${url}" />`,
              `<meta property="og:title" content="${esc(route.title)}" />`,
              `<meta property="og:description" content="${esc(route.description)}" />`,
              `<meta property="og:url" content="${url}" />`,
              `<meta name="twitter:title" content="${esc(route.title)}" />`,
              `<meta name="twitter:description" content="${esc(route.description)}" />`,
              `<meta name="twitter:url" content="${url}" />`,
            ].join('\n    ');

            let html = template.replace(/<!--seo:start-->[\s\S]*?<!--seo:end-->/, head);
            if (SITE_URL !== 'https://www.foliobind.tech') {
              html = html.replaceAll('https://www.foliobind.tech', SITE_URL);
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
                `  <url><loc>${SITE_URL}${r.path}</loc><lastmod>${today}</lastmod></url>`,
            ).join('\n') +
            `\n</urlset>\n`;
          fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemap);

          const robotsPath = path.join(distDir, 'robots.txt');
          if (fs.existsSync(robotsPath) && SITE_URL !== 'https://www.foliobind.tech') {
            const robots = fs
              .readFileSync(robotsPath, 'utf8')
              .replaceAll('https://www.foliobind.tech', SITE_URL);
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

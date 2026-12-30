import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { PDFDocument } from 'pdf-lib';
import { classifyFile } from './pdfPipeline';
import {
  convertDocumentBytesToPdf,
  parseHtmlToFlow,
  parseMarkdownToFlow,
  parseRtfToFlow,
  sanitizePdfText,
} from './documentConverter';
import type { DocumentPdfSettings } from './types';

const DEFAULT_SETTINGS: DocumentPdfSettings = {
  pageSize: 'a4',
  orientation: 'auto',
  margin: 'compact',
  spreadsheetFit: 'fit-width',
  showGridlines: true,
};

test('classifyFile recognizes Microsoft Office, LibreOffice ODF, and text/markup formats', () => {
  assert.deepEqual(classifyFile('proposal.docx', ''), {
    supported: true,
    kind: 'document',
    format: 'DOCX',
  });
  assert.deepEqual(classifyFile('budget.xlsx', ''), {
    supported: true,
    kind: 'document',
    format: 'XLSX',
  });
  assert.deepEqual(classifyFile('slides.pptx', ''), {
    supported: true,
    kind: 'document',
    format: 'PPTX',
  });
  assert.deepEqual(classifyFile('writer.odt', ''), {
    supported: true,
    kind: 'document',
    format: 'ODT',
  });
  assert.deepEqual(classifyFile('calc.ods', ''), {
    supported: true,
    kind: 'document',
    format: 'ODS',
  });
  assert.deepEqual(classifyFile('impress.odp', ''), {
    supported: true,
    kind: 'document',
    format: 'ODP',
  });
  assert.deepEqual(classifyFile('notes.md', ''), {
    supported: true,
    kind: 'document',
    format: 'MD',
  });
  assert.deepEqual(classifyFile('page.html', 'text/html'), {
    supported: true,
    kind: 'document',
    format: 'HTML',
  });
  assert.deepEqual(classifyFile('memo.rtf', 'application/rtf'), {
    supported: true,
    kind: 'document',
    format: 'RTF',
  });
});

test('sanitizePdfText normalizes smart punctuation and strips non-WinAnsi characters', () => {
  const cleaned = sanitizePdfText('“Hello” — Q4 → Q1 • 100× faster 🚀');
  assert.ok(cleaned.includes('"Hello"'));
  assert.ok(cleaned.includes('--'));
  assert.ok(cleaned.includes('->'));
  assert.ok(cleaned.includes('100x'));
});

test('converts genuine DOCX archive into valid selectable PDF', async () => {
  const zip = new JSZip();
  zip.file(
    'word/document.xml',
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body>
        <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Client Contract</w:t></w:r></w:p>
        <w:p><w:r><w:t>Agreed deliverables and milestones for Q4 delivery.</w:t></w:r></w:p>
      </w:body>
    </w:document>`
  );
  const docxBytes = await zip.generateAsync({ type: 'uint8array' });
  const result = await convertDocumentBytesToPdf(docxBytes, 'DOCX', 'contract.docx', DEFAULT_SETTINGS);
  assert.ok(result.pageCount >= 1);
  const loaded = await PDFDocument.load(result.pdfBytes);
  assert.equal(loaded.getPageCount(), result.pageCount);
});

test('converts multi-sheet XLSX workbook into valid PDF with auto-landscape for wide sheets', async () => {
  const wb = XLSX.utils.book_new();
  const wideSheet = XLSX.utils.aoa_to_sheet([
    ['Col1', 'Col2', 'Col3', 'Col4', 'Col5', 'Col6', 'Col7'],
    ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
  ]);
  const secondSheet = XLSX.utils.aoa_to_sheet([
    ['Item', 'Amount'],
    ['Print', '$450'],
  ]);
  XLSX.utils.book_append_sheet(wb, wideSheet, 'Wide');
  XLSX.utils.book_append_sheet(wb, secondSheet, 'Summary');
  const xlsxBuf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;

  const result = await convertDocumentBytesToPdf(
    new Uint8Array(xlsxBuf),
    'XLSX',
    'budget.xlsx',
    DEFAULT_SETTINGS
  );
  assert.equal(result.pageCount, 2);
  const loaded = await PDFDocument.load(result.pdfBytes);
  const p1Size = loaded.getPage(0).getSize();
  // Auto orientation selects landscape when wide sheet has >= 6 columns
  assert.ok(p1Size.width > p1Size.height);
});

test('converts 2-slide PPTX and LibreOffice ODP decks into 2-page landscape PDFs', async () => {
  const pptx = new JSZip();
  pptx.file(
    'ppt/slides/slide1.xml',
    `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
      <p:cSld><p:spTree><p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>Slide One</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld>
    </p:sld>`
  );
  pptx.file(
    'ppt/slides/slide2.xml',
    `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
      <p:cSld><p:spTree><p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>Slide Two</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld>
    </p:sld>`
  );
  const pptxBytes = await pptx.generateAsync({ type: 'uint8array' });
  const pptxRes = await convertDocumentBytesToPdf(pptxBytes, 'PPTX', 'deck.pptx', DEFAULT_SETTINGS);
  assert.equal(pptxRes.pageCount, 2);
  const loadedPptx = await PDFDocument.load(pptxRes.pdfBytes);
  assert.ok(loadedPptx.getPage(0).getSize().width > loadedPptx.getPage(0).getSize().height);

  const odp = new JSZip();
  odp.file(
    'content.xml',
    `<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0">
      <office:body><office:presentation>
        <draw:page><draw:frame><text:p>Impress Slide 1</text:p></draw:frame></draw:page>
        <draw:page><draw:frame><text:p>Impress Slide 2</text:p></draw:frame></draw:page>
      </office:presentation></office:body>
    </office:document-content>`
  );
  const odpBytes = await odp.generateAsync({ type: 'uint8array' });
  const odpRes = await convertDocumentBytesToPdf(odpBytes, 'ODP', 'deck.odp', DEFAULT_SETTINGS);
  assert.equal(odpRes.pageCount, 2);
});

test('converts LibreOffice ODT, Markdown, HTML, and RTF into valid PDFs', async () => {
  const odt = new JSZip();
  odt.file(
    'content.xml',
    `<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0">
      <office:body><office:text><text:h text:outline-level="1">Writer Heading</text:h><text:p>Body paragraph.</text:p></office:text></office:body>
    </office:document-content>`
  );
  const odtRes = await convertDocumentBytesToPdf(
    await odt.generateAsync({ type: 'uint8array' }),
    'ODT',
    'notes.odt',
    DEFAULT_SETTINGS
  );
  assert.equal(odtRes.pageCount, 1);

  const mdFlow = parseMarkdownToFlow('# Title\n\n- Bullet one\n\n| A | B |\n|---|---|\n| 1 | 2 |', 'spec.md');
  assert.equal(mdFlow.blocks.length, 3);
  const mdRes = await convertDocumentBytesToPdf(
    new TextEncoder().encode('# Title\n\nBody text'),
    'MD',
    'spec.md',
    DEFAULT_SETTINGS
  );
  assert.equal(mdRes.pageCount, 1);

  const htmlFlow = parseHtmlToFlow('<h1>Report</h1><p>Summary &amp; data</p>', 'report.html');
  assert.equal(htmlFlow.blocks.length, 2);

  const rtfFlow = parseRtfToFlow('{\\rtf1\\ansi{\\fonttbl\\f0 Arial;}Meeting Title\\par Action items for Friday.}', 'memo.rtf');
  assert.equal(rtfFlow.blocks.length, 2);
  const rtfRes = await convertDocumentBytesToPdf(
    new TextEncoder().encode('{\\rtf1\\ansi Memo Heading\\par Details here.}'),
    'RTF',
    'memo.rtf',
    DEFAULT_SETTINGS
  );
  assert.equal(rtfRes.pageCount, 1);
});

test('classifies and converts genuine EPUB archive in OPF spine order into valid selectable PDF', async () => {
  const classified = classifyFile('handbook.epub', 'application/epub+zip');
  assert.equal(classified.supported, true);
  assert.equal(classified.kind, 'document');
  assert.equal(classified.format, 'EPUB');

  const epubZip = new JSZip();
  epubZip.file('mimetype', 'application/epub+zip');
  epubZip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
    <container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
      <rootfiles>
        <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
      </rootfiles>
    </container>`
  );
  epubZip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
    <package xmlns="http://www.idpf.org/2007/opf" version="3.0">
      <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
        <dc:title>Client-Side PDF Engineering</dc:title>
        <dc:creator>FolioBind Press</dc:creator>
      </metadata>
      <manifest>
        <item id="ch1" href="text/ch1.xhtml" media-type="application/xhtml+xml"/>
        <item id="ch2" href="text/ch2.xhtml" media-type="application/xhtml+xml"/>
      </manifest>
      <spine>
        <itemref idref="ch1"/>
        <itemref idref="ch2"/>
      </spine>
    </package>`
  );
  epubZip.file(
    'OEBPS/text/ch1.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
    <html xmlns="http://www.w3.org/1999/xhtml">
      <body>
        <h2>Chapter 1: Foundations</h2>
        <p>EPUB chapters are XHTML documents packaged in a ZIP archive.</p>
      </body>
    </html>`
  );
  epubZip.file(
    'OEBPS/text/ch2.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
    <html xmlns="http://www.w3.org/1999/xhtml">
      <body>
        <h2>Chapter 2: Conversion</h2>
        <ul><li>Parse OPF spine order</li><li>Render selectable vector PDF</li></ul>
      </body>
    </html>`
  );

  const epubBytes = await epubZip.generateAsync({ type: 'uint8array' });
  const converted = await convertDocumentBytesToPdf(
    epubBytes,
    'EPUB',
    'handbook.epub',
    DEFAULT_SETTINGS
  );

  assert.ok(converted.pageCount >= 1);
  assert.ok(converted.pdfBytes.byteLength > 500);
  const loaded = await PDFDocument.load(converted.pdfBytes);
  assert.equal(loaded.getPageCount(), converted.pageCount);
});

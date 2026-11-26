import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import {
  classifyFile,
  computeImagePlacement,
  convertImageBytesToPdf,
  formatByteSize,
  mergePdfDocuments,
  reorderItems,
  rotateDegrees,
  sanitizeOutputFilename,
} from './pdfPipeline';

// Valid 1x1 PNG (red pixel)
const SAMPLE_PNG_BYTES = Uint8Array.from(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  )
);

// Valid 1x1 JPEG
const SAMPLE_JPEG_BYTES = Uint8Array.from(
  Buffer.from(
    '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==',
    'base64'
  )
);

async function makeSamplePdf(pageCount: number, width = 612, height = 792): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i += 1) {
    doc.addPage([width, height]);
  }
  return doc.save();
}

test('classifyFile identifies PDF and multi-format images and rejects unsupported types', () => {
  assert.deepEqual(classifyFile('report.pdf', 'application/pdf'), {
    supported: true,
    kind: 'pdf',
    format: 'PDF',
  });
  assert.deepEqual(classifyFile('diagram.png', 'image/png'), {
    supported: true,
    kind: 'image',
    format: 'PNG',
  });
  assert.deepEqual(classifyFile('photo.JPG', ''), {
    supported: true,
    kind: 'image',
    format: 'JPEG',
  });
  assert.deepEqual(classifyFile('scan.webp', 'image/webp'), {
    supported: true,
    kind: 'image',
    format: 'WEBP',
  });
  assert.deepEqual(classifyFile('vector.svg', 'image/svg+xml'), {
    supported: true,
    kind: 'image',
    format: 'SVG',
  });
  const unsupported = classifyFile('archive.zip', 'application/zip');
  assert.equal(unsupported.supported, false);
  assert.ok(unsupported.reason && unsupported.reason.includes('Unsupported'));
});

test('sanitizeOutputFilename strips unsafe characters and ensures .pdf suffix', () => {
  assert.equal(sanitizeOutputFilename('Q4 Report / Final'), 'Q4-Report-Final.pdf');
  assert.equal(sanitizeOutputFilename('packet.PDF'), 'packet.PDF');
  assert.equal(sanitizeOutputFilename('   '), 'combined-document.pdf');
});

test('formatByteSize formats bytes, kilobytes, and megabytes cleanly', () => {
  assert.equal(formatByteSize(0), '0 B');
  assert.equal(formatByteSize(512), '512 B');
  assert.equal(formatByteSize(1536), '1.5 KB');
  assert.equal(formatByteSize(2.5 * 1024 * 1024), '2.50 MB');
});

test('reorderItems and rotateDegrees perform immutable queue mutations', () => {
  const list = ['a', 'b', 'c', 'd'];
  assert.deepEqual(reorderItems(list, 0, 2), ['b', 'c', 'a', 'd']);
  assert.deepEqual(reorderItems(list, 3, 1), ['a', 'd', 'b', 'c']);
  assert.deepEqual(reorderItems(list, 1, 99), ['a', 'b', 'c', 'd']);
  assert.deepEqual(list, ['a', 'b', 'c', 'd']);

  assert.equal(rotateDegrees(0), 90);
  assert.equal(rotateDegrees(90), 180);
  assert.equal(rotateDegrees(180), 270);
  assert.equal(rotateDegrees(270), 0);
});

test('computeImagePlacement respects A4, Letter, auto orientation, margins, and original dimensions', () => {
  const landscapeA4 = computeImagePlacement(1600, 900, {
    pageSize: 'a4',
    orientation: 'auto',
    margin: 'standard',
  });
  assert.ok(landscapeA4.pageWidth > landscapeA4.pageHeight);
  assert.ok(landscapeA4.drawX >= 47.9);
  assert.ok(landscapeA4.drawY >= 47.9);

  const forcedPortraitLetter = computeImagePlacement(1600, 900, {
    pageSize: 'letter',
    orientation: 'portrait',
    margin: 'compact',
  });
  assert.equal(forcedPortraitLetter.pageWidth, 612);
  assert.equal(forcedPortraitLetter.pageHeight, 792);
  assert.ok(forcedPortraitLetter.drawWidth <= 612 - 48 + 0.01);

  const originalFit = computeImagePlacement(800, 600, {
    pageSize: 'original',
    orientation: 'auto',
    margin: 'none',
  });
  assert.equal(originalFit.pageWidth, 600);
  assert.equal(originalFit.pageHeight, 450);
  assert.equal(originalFit.drawX, 0);
  assert.equal(originalFit.drawY, 0);
});

test('Stage 1 & Stage 2: converts PNG and JPEG images to standalone PDFs then merges with existing PDFs', async () => {
  const pdfOne = await makeSamplePdf(2, 595.28, 841.89);
  const pdfTwo = await makeSamplePdf(1, 612, 792);

  const convertedPng = await convertImageBytesToPdf(
    SAMPLE_PNG_BYTES,
    'PNG',
    { pageSize: 'a4', orientation: 'portrait', margin: 'compact' },
    'chart.png'
  );
  const loadedPngPdf = await PDFDocument.load(convertedPng.pdfBytes);
  assert.equal(loadedPngPdf.getPageCount(), 1);

  const convertedJpg = await convertImageBytesToPdf(
    SAMPLE_JPEG_BYTES,
    'JPEG',
    { pageSize: 'letter', orientation: 'auto', margin: 'standard' },
    'receipt.jpg'
  );
  const loadedJpgPdf = await PDFDocument.load(convertedJpg.pdfBytes);
  assert.equal(loadedJpgPdf.getPageCount(), 1);

  const result = await mergePdfDocuments(
    [
      {
        id: '1',
        name: 'brief.pdf',
        format: 'PDF',
        wasImageConverted: false,
        pdfBytes: pdfOne,
        rotation: 0,
      },
      {
        id: '2',
        name: 'chart.png',
        format: 'PNG',
        wasImageConverted: true,
        pdfBytes: convertedPng.pdfBytes,
        rotation: 90,
      },
      {
        id: '3',
        name: 'receipt.jpg',
        format: 'JPEG',
        wasImageConverted: true,
        pdfBytes: convertedJpg.pdfBytes,
        rotation: 0,
      },
      {
        id: '4',
        name: 'appendix.pdf',
        format: 'PDF',
        wasImageConverted: false,
        pdfBytes: pdfTwo,
        rotation: 180,
      },
    ],
    { title: 'Unified Packet' }
  );

  assert.equal(result.totalPages, 5);
  assert.equal(result.manifest.length, 4);
  assert.deepEqual(
    result.manifest.map((m) => [m.sourceName, m.startPage, m.endPage, m.wasImageConverted]),
    [
      ['brief.pdf', 1, 2, false],
      ['chart.png', 3, 3, true],
      ['receipt.jpg', 4, 4, true],
      ['appendix.pdf', 5, 5, false],
    ]
  );

  assert.equal(result.pages.length, 5);
  assert.equal(result.pages[2].wasImageConverted, true);
  assert.equal(result.pages[2].rotation, 90);
  // A4 portrait (595x842) rotated 90° becomes landscape (~842x595)
  assert.ok(result.pages[2].widthPt > result.pages[2].heightPt);

  const mergedLoaded = await PDFDocument.load(result.mergedBytes);
  assert.equal(mergedLoaded.getPageCount(), 5);
  assert.equal(mergedLoaded.getPage(2).getRotation().angle, 90);
  assert.equal(mergedLoaded.getPage(4).getRotation().angle, 180);
});

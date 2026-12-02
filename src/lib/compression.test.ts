import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import {
  buildCompressedFilename,
  clampQuality,
  computeSavings,
  computeScaledDimensions,
  getPresetConfig,
  optimizePdfDocument,
} from './compression';

const MINIMAL_JPEG_BYTES = Uint8Array.from(
  Buffer.from(
    '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==',
    'base64'
  )
);

test('getPresetConfig and clampQuality return valid ordered compression presets', () => {
  const light = getPresetConfig('light');
  const balanced = getPresetConfig('balanced');
  const maximum = getPresetConfig('maximum');

  assert.ok(light.quality > balanced.quality);
  assert.ok(balanced.quality > maximum.quality);
  assert.equal(clampQuality(5), 20);
  assert.equal(clampQuality(120), 95);
  assert.equal(clampQuality(72.6), 73);
});

test('computeScaledDimensions preserves aspect ratio and avoids upscaling', () => {
  assert.deepEqual(computeScaledDimensions(3600, 1800, 1800), {
    width: 1800,
    height: 900,
    wasScaled: true,
  });
  assert.deepEqual(computeScaledDimensions(800, 600, 1800), {
    width: 800,
    height: 600,
    wasScaled: false,
  });
  assert.deepEqual(computeScaledDimensions(2400, 1600, null), {
    width: 2400,
    height: 1600,
    wasScaled: false,
  });
});

test('computeSavings calculates byte savings and enforces never-inflate guard', () => {
  const reduced = computeSavings(100_000, 40_000);
  assert.equal(reduced.savedBytes, 60_000);
  assert.equal(reduced.savedPercent, 60);
  assert.equal(reduced.wasAlreadyOptimal, false);

  const inflated = computeSavings(10_000, 14_000);
  assert.equal(inflated.compressedBytes, 10_000);
  assert.equal(inflated.savedBytes, 0);
  assert.equal(inflated.savedPercent, 0);
  assert.equal(inflated.wasAlreadyOptimal, true);
});

test('buildCompressedFilename appends -compressed and updates extension cleanly', () => {
  assert.equal(buildCompressedFilename('studio-plan.png', 'JPEG'), 'studio-plan-compressed.jpg');
  assert.equal(buildCompressedFilename('report.pdf', 'PDF'), 'report-compressed.pdf');
  assert.equal(
    buildCompressedFilename('photo-compressed.jpg', 'WEBP'),
    'photo-compressed.webp'
  );
});

test('optimizePdfDocument shrinks bloated metadata and re-encodes embedded JPEG streams safely', async () => {
  const doc = await PDFDocument.create();
  doc.setTitle('Quarterly Report '.repeat(60));
  doc.setAuthor('Archival Print Bindery Team '.repeat(40));
  doc.setSubject('Large verbose metadata subject '.repeat(50));
  doc.setKeywords(Array.from({ length: 40 }, (_, i) => `keyword-entry-${i}-metadata`));

  // Pad a valid JPEG stream with trailing comment bytes (>2KB) to simulate an uncompressed photo stream
  const paddedJpeg = new Uint8Array(MINIMAL_JPEG_BYTES.length + 6000);
  paddedJpeg.set(MINIMAL_JPEG_BYTES, 0);
  paddedJpeg.fill(0x20, MINIMAL_JPEG_BYTES.length);
  const embedded = await doc.embedJpg(paddedJpeg);
  const page = doc.addPage([595.28, 841.89]);
  page.drawImage(embedded, { x: 40, y: 40, width: 400, height: 400 });

  const bloatedBytes = await doc.save({ useObjectStreams: false });

  const optimized = await optimizePdfDocument(bloatedBytes, {
    stripMetadata: true,
    reencodeEmbeddedJpeg: async () => ({
      bytes: MINIMAL_JPEG_BYTES,
      width: 1,
      height: 1,
    }),
  });

  assert.equal(optimized.wasAlreadyOptimal, false);
  assert.equal(optimized.embeddedImagesOptimized, 1);
  assert.ok(optimized.compressedBytes < optimized.originalBytes);
  assert.ok(optimized.savedPercent >= 40);

  // Verify optimized PDF still parses cleanly and preserves exact page count
  const reloaded = await PDFDocument.load(optimized.bytes);
  assert.equal(reloaded.getPageCount(), 1);
});

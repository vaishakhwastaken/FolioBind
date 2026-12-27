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
import {
  encodeIndexedPng,
  hasTransparentPixels,
  qualityToPaletteSize,
} from './pngCompressor';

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

test('encodeIndexedPng creates valid compact indexed PNG-8 and preserves alpha transparency', async () => {
  assert.equal(qualityToPaletteSize(85), 256);
  assert.equal(qualityToPaletteSize(70), 128);
  assert.equal(qualityToPaletteSize(48), 64);
  assert.equal(qualityToPaletteSize(30), 32);

  // Build a 128x128 synthetic RGBA image with gradients + transparent border
  const width = 128;
  const height = 128;
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const isBorder = x < 8 || y < 8 || x >= width - 8 || y >= height - 8;
      rgba[idx] = (x * 2) & 255;
      rgba[idx + 1] = (y * 2) & 255;
      rgba[idx + 2] = ((x + y) * 2) & 255;
      rgba[idx + 3] = isBorder ? 0 : 255;
    }
  }

  assert.equal(hasTransparentPixels(rgba), true);

  const highQualityPng = await encodeIndexedPng(rgba, width, height, 256);
  const lowQualityPng = await encodeIndexedPng(rgba, width, height, 32);

  // Verify PNG signature (89 50 4E 47 0D 0A 1A 0A)
  assert.deepEqual(
    Array.from(highQualityPng.slice(0, 8)),
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  );

  // Verify IHDR colorType === 3 (Indexed palette PNG)
  assert.equal(highQualityPng[25], 3);

  // Verify PLTE and tRNS chunks are present
  const ascii = new TextDecoder('latin1').decode(highQualityPng);
  assert.ok(ascii.includes('PLTE'));
  assert.ok(ascii.includes('tRNS'));
  assert.ok(ascii.includes('IDAT'));
  assert.ok(ascii.includes('IEND'));

  // Indexed PNG should be drastically smaller than raw 32-bit RGBA (65,536 bytes)
  assert.ok(highQualityPng.byteLength < rgba.byteLength / 4);
  // Lower palette count should produce an even smaller or equal PNG
  assert.ok(lowQualityPng.byteLength <= highQualityPng.byteLength);

  // Also verify pdf-lib can embed our generated indexed PNG cleanly!
  const pdfDoc = await PDFDocument.create();
  const embedded = await pdfDoc.embedPng(highQualityPng);
  assert.equal(embedded.width, width);
  assert.equal(embedded.height, height);
});

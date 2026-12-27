/**
 * Pure client-side Indexed PNG-8 (color type 3) quantizer and encoder.
 *
 * Browsers' `canvas.toBlob('image/png')` always writes unoptimized 32-bit RGBA PNGs,
 * which frequently inflates PNG file sizes and ignores quality settings.
 * This module quantizes RGBA pixels to an optimal palette (32–256 colors via median-cut),
 * preserves full alpha transparency via the PNG `tRNS` chunk, applies subtle Floyd-Steinberg
 * dithering, and compresses scanlines with native `CompressionStream('deflate')`.
 */

const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// Precomputed IEEE 802.3 CRC-32 lookup table
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length, false);
  chunk[4] = type.charCodeAt(0);
  chunk[5] = type.charCodeAt(1);
  chunk[6] = type.charCodeAt(2);
  chunk[7] = type.charCodeAt(3);
  chunk.set(data, 8);
  const crc = crc32(chunk.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc, false);
  return chunk;
}

async function deflateZlib(raw: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream === 'undefined') {
    throw new Error('CompressionStream is not supported in this browser.');
  }
  const cs = new CompressionStream('deflate');
  const writer = cs.writable.getWriter();
  // Copy into a plain ArrayBuffer-backed Uint8Array for strict DOM BufferSource compatibility
  const copy = new Uint8Array(raw.byteLength);
  copy.set(raw);
  const writePromise = writer.write(copy).then(() => writer.close());

  const reader = cs.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.byteLength;
    }
  }
  await writePromise;

  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of chunks) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

interface ColorBucketEntry {
  r: number;
  g: number;
  b: number;
  a: number;
  count: number;
}

interface ColorBox {
  entries: ColorBucketEntry[];
  totalCount: number;
  rMin: number;
  rMax: number;
  gMin: number;
  gMax: number;
  bMin: number;
  bMax: number;
  aMin: number;
  aMax: number;
}

function buildBox(entries: ColorBucketEntry[]): ColorBox {
  let rMin = 255;
  let rMax = 0;
  let gMin = 255;
  let gMax = 0;
  let bMin = 255;
  let bMax = 0;
  let aMin = 255;
  let aMax = 0;
  let totalCount = 0;

  for (let i = 0; i < entries.length; i += 1) {
    const e = entries[i];
    totalCount += e.count;
    if (e.r < rMin) rMin = e.r;
    if (e.r > rMax) rMax = e.r;
    if (e.g < gMin) gMin = e.g;
    if (e.g > gMax) gMax = e.g;
    if (e.b < bMin) bMin = e.b;
    if (e.b > bMax) bMax = e.b;
    if (e.a < aMin) aMin = e.a;
    if (e.a > aMax) aMax = e.a;
  }

  return { entries, totalCount, rMin, rMax, gMin, gMax, bMin, bMax, aMin, aMax };
}

function boxSpread(box: ColorBox): number {
  return Math.max(
    box.rMax - box.rMin,
    box.gMax - box.gMin,
    box.bMax - box.bMin,
    box.aMax - box.aMin
  );
}

/**
 * Maps compression quality (20–95) to a target indexed PNG palette size (32–256 colors).
 */
export function qualityToPaletteSize(quality: number): number {
  const q = Math.min(95, Math.max(20, Math.round(quality)));
  if (q >= 85) return 256;
  if (q >= 68) return 128;
  if (q >= 48) return 64;
  return 32;
}

/**
 * Checks whether an RGBA pixel buffer contains any non-opaque pixel (alpha < 255).
 */
export function hasTransparentPixels(rgba: Uint8ClampedArray | Uint8Array): boolean {
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] < 255) return true;
  }
  return false;
}

/**
 * Median-cut RGBA quantizer producing up to `maxColors` palette entries `[r, g, b, a]`.
 */
function buildMedianCutPalette(
  rgba: Uint8ClampedArray | Uint8Array,
  maxColors: number
): [number, number, number, number][] {
  // Quantize to 5 bits per channel (20-bit key) for fast histogram aggregation
  const hist = new Map<number, [number, number, number, number, number]>();
  const pixelCount = rgba.length >>> 2;
  // Subsample very large images for fast palette building
  const step = pixelCount > 400_000 ? 4 : pixelCount > 150_000 ? 2 : 1;

  for (let p = 0; p < pixelCount; p += step) {
    const i = p << 2;
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const a = rgba[i + 3];
    // Treat fully transparent pixels as a single canonical transparent bucket
    const key =
      a === 0
        ? 0
        : ((r >> 3) << 15) | ((g >> 3) << 10) | ((b >> 3) << 5) | (a >> 3);
    const prev = hist.get(key);
    if (prev) {
      prev[0] += r;
      prev[1] += g;
      prev[2] += b;
      prev[3] += a;
      prev[4] += 1;
    } else {
      hist.set(key, [r, g, b, a, 1]);
    }
  }

  const entries: ColorBucketEntry[] = [];
  for (const [, v] of hist) {
    const count = v[4];
    entries.push({
      r: Math.round(v[0] / count),
      g: Math.round(v[1] / count),
      b: Math.round(v[2] / count),
      a: Math.round(v[3] / count),
      count,
    });
  }

  if (entries.length === 0) {
    return [[0, 0, 0, 255]];
  }

  if (entries.length <= maxColors) {
    return entries.map((e) => [e.r, e.g, e.b, e.a]);
  }

  const boxes: ColorBox[] = [buildBox(entries)];

  while (boxes.length < maxColors) {
    // Pick the splittable box with highest (spread * sqrt(count)) priority
    let bestIdx = -1;
    let bestScore = -1;
    for (let i = 0; i < boxes.length; i += 1) {
      const b = boxes[i];
      if (b.entries.length < 2) continue;
      const spread = boxSpread(b);
      if (spread <= 0) continue;
      const score = spread * Math.sqrt(b.totalCount);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) break;

    const target = boxes.splice(bestIdx, 1)[0];
    const rRange = target.rMax - target.rMin;
    const gRange = target.gMax - target.gMin;
    const bRange = target.bMax - target.bMin;
    const aRange = target.aMax - target.aMin;

    const maxRange = Math.max(rRange, gRange, bRange, aRange);
    if (maxRange === aRange) {
      target.entries.sort((x, y) => x.a - y.a);
    } else if (maxRange === gRange) {
      target.entries.sort((x, y) => x.g - y.g);
    } else if (maxRange === rRange) {
      target.entries.sort((x, y) => x.r - y.r);
    } else {
      target.entries.sort((x, y) => x.b - y.b);
    }

    const halfCount = target.totalCount / 2;
    let acc = 0;
    let splitIdx = 1;
    for (let i = 0; i < target.entries.length - 1; i += 1) {
      acc += target.entries[i].count;
      if (acc >= halfCount) {
        splitIdx = i + 1;
        break;
      }
    }

    boxes.push(buildBox(target.entries.slice(0, splitIdx)));
    boxes.push(buildBox(target.entries.slice(splitIdx)));
  }

  return boxes.map((box) => {
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let aSum = 0;
    for (let i = 0; i < box.entries.length; i += 1) {
      const e = box.entries[i];
      rSum += e.r * e.count;
      gSum += e.g * e.count;
      bSum += e.b * e.count;
      aSum += e.a * e.count;
    }
    const denom = Math.max(1, box.totalCount);
    return [
      Math.round(rSum / denom),
      Math.round(gSum / denom),
      Math.round(bSum / denom),
      Math.round(aSum / denom),
    ];
  });
}

function findNearestPaletteIndex(
  r: number,
  g: number,
  b: number,
  a: number,
  palette: [number, number, number, number][]
): number {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < palette.length; i += 1) {
    const p = palette[i];
    const da = a - p[3];
    const dr = r - p[0];
    const dg = g - p[1];
    const db = b - p[2];
    // Perceptually weighted RGBA squared distance
    const dist = dr * dr * 2 + dg * dg * 4 + db * db + da * da * 3;
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
      if (dist === 0) break;
    }
  }
  return bestIdx;
}

/**
 * Encodes raw RGBA pixels into a compact, standards-compliant Indexed PNG-8 (color type 3)
 * with optional `tRNS` alpha chunk and zlib-compressed scanlines.
 */
export async function encodeIndexedPng(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  maxColors: number
): Promise<Uint8Array> {
  const clampedColors = Math.min(256, Math.max(2, Math.round(maxColors)));
  const palette = buildMedianCutPalette(rgba, clampedColors);

  // Sort palette so transparent entries come first (keeps `tRNS` chunk as small as possible)
  palette.sort((a, b) => a[3] - b[3]);

  // Cache 16-bit quantized color lookups for speed on large images
  const cache = new Map<number, number>();
  const indices = new Uint8Array(width * height);

  // Light Floyd-Steinberg dithering on RGB channels to prevent banding in gradients
  const errCurr = new Float32Array((width + 2) * 3);
  const errNext = new Float32Array((width + 2) * 3);

  for (let y = 0; y < height; y += 1) {
    errNext.fill(0);
    for (let x = 0; x < width; x += 1) {
      const pIdx = y * width + x;
      const i = pIdx << 2;
      const a = rgba[i + 3];

      let r = rgba[i];
      let g = rgba[i + 1];
      let b = rgba[i + 2];

      if (a > 0) {
        const eOff = (x + 1) * 3;
        r = Math.min(255, Math.max(0, Math.round(r + errCurr[eOff])));
        g = Math.min(255, Math.max(0, Math.round(g + errCurr[eOff + 1])));
        b = Math.min(255, Math.max(0, Math.round(b + errCurr[eOff + 2])));
      }

      const key =
        a === 0 ? -1 : ((r >> 2) << 18) | ((g >> 2) << 12) | ((b >> 2) << 6) | (a >> 2);
      let palIdx = cache.get(key);
      if (palIdx === undefined) {
        palIdx = findNearestPaletteIndex(r, g, b, a, palette);
        cache.set(key, palIdx);
      }
      indices[pIdx] = palIdx;

      if (a > 16) {
        const chosen = palette[palIdx];
        // Dampen error slightly (0.65) to keep flat UI regions & text crisp while smoothing gradients
        const er = (r - chosen[0]) * 0.65;
        const eg = (g - chosen[1]) * 0.65;
        const eb = (b - chosen[2]) * 0.65;

        const rightOff = (x + 2) * 3;
        errCurr[rightOff] += er * (7 / 16);
        errCurr[rightOff + 1] += eg * (7 / 16);
        errCurr[rightOff + 2] += eb * (7 / 16);

        const blOff = x * 3;
        errNext[blOff] += er * (3 / 16);
        errNext[blOff + 1] += eg * (3 / 16);
        errNext[blOff + 2] += eb * (3 / 16);

        const bOff = (x + 1) * 3;
        errNext[bOff] += er * (5 / 16);
        errNext[bOff + 1] += eg * (5 / 16);
        errNext[bOff + 2] += eb * (5 / 16);

        const brOff = (x + 2) * 3;
        errNext[brOff] += er * (1 / 16);
        errNext[brOff + 1] += eg * (1 / 16);
        errNext[brOff + 2] += eb * (1 / 16);
      }
    }
    errCurr.set(errNext);
  }

  // Pack scanlines with PNG filter type 0 (None — best for indexed palette bytes)
  const stride = width + 1;
  const rawScanlines = new Uint8Array(stride * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    rawScanlines[rowStart] = 0;
    rawScanlines.set(indices.subarray(y * width, (y + 1) * width), rowStart + 1);
  }

  const compressedIdat = await deflateZlib(rawScanlines);

  // IHDR chunk (13 bytes): width, height, bitDepth=8, colorType=3 (Indexed), compression=0, filter=0, interlace=0
  const ihdrData = new Uint8Array(13);
  const ihdrView = new DataView(ihdrData.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 3; // indexed color
  ihdrData[10] = 0;
  ihdrData[11] = 0;
  ihdrData[12] = 0;

  // PLTE chunk (3 bytes per palette color)
  const plteData = new Uint8Array(palette.length * 3);
  let lastNonOpaqueIdx = -1;
  for (let i = 0; i < palette.length; i += 1) {
    plteData[i * 3] = palette[i][0];
    plteData[i * 3 + 1] = palette[i][1];
    plteData[i * 3 + 2] = palette[i][2];
    if (palette[i][3] < 255) {
      lastNonOpaqueIdx = i;
    }
  }

  const chunks: Uint8Array[] = [
    PNG_SIGNATURE,
    makeChunk('IHDR', ihdrData),
    makeChunk('PLTE', plteData),
  ];

  // Optional tRNS chunk (only up to the last non-opaque palette index)
  if (lastNonOpaqueIdx >= 0) {
    const trnsData = new Uint8Array(lastNonOpaqueIdx + 1);
    for (let i = 0; i <= lastNonOpaqueIdx; i += 1) {
      trnsData[i] = palette[i][3];
    }
    chunks.push(makeChunk('tRNS', trnsData));
  }

  chunks.push(makeChunk('IDAT', compressedIdat));
  chunks.push(makeChunk('IEND', new Uint8Array(0)));

  const totalLen = chunks.reduce((sum, c) => sum + c.byteLength, 0);
  const output = new Uint8Array(totalLen);
  let pos = 0;
  for (const chunk of chunks) {
    output.set(chunk, pos);
    pos += chunk.byteLength;
  }
  return output;
}

/**
 * Compresses an HTMLCanvasElement into an optimized Indexed PNG-8 using the user's quality setting.
 */
export async function compressCanvasToIndexedPng(
  canvas: HTMLCanvasElement,
  quality: number
): Promise<Uint8Array | null> {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const maxColors = qualityToPaletteSize(quality);
  return encodeIndexedPng(imageData.data, canvas.width, canvas.height, maxColors);
}

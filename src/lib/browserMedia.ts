import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { SupportedFormat } from './types';

export interface InspectedPdf {
  rawBytes: Uint8Array;
  pageCount: number;
  pageWidthPt: number;
  pageHeightPt: number;
}

export interface InspectedImage {
  rawBytes: Uint8Array;
  widthPx: number;
  heightPx: number;
  previewUrl: string;
}

export async function inspectPdfFile(file: File): Promise<InspectedPdf> {
  const buffer = await file.arrayBuffer();
  const rawBytes = new Uint8Array(buffer);
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(rawBytes, { ignoreEncryption: false });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message.toLowerCase().includes('encrypt')) {
      throw new Error('Password-protected PDFs cannot be combined until unlocked.');
    }
    throw new Error('Could not read PDF structure. The file may be corrupted.');
  }

  const pageCount = doc.getPageCount();
  if (pageCount === 0) {
    throw new Error('PDF contains zero pages.');
  }
  const firstPage = doc.getPage(0);
  const { width, height } = firstPage.getSize();

  return {
    rawBytes,
    pageCount,
    pageWidthPt: Math.round(width),
    pageHeightPt: Math.round(height),
  };
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = src;
  });
}

export async function inspectImageFile(file: File): Promise<InspectedImage> {
  const buffer = await file.arrayBuffer();
  const rawBytes = new Uint8Array(buffer);
  const previewUrl = URL.createObjectURL(file);

  try {
    const img = await loadImageElement(previewUrl);
    const widthPx = img.naturalWidth || 800;
    const heightPx = img.naturalHeight || 600;
    return {
      rawBytes,
      widthPx,
      heightPx,
      previewUrl,
    };
  } catch (err) {
    URL.revokeObjectURL(previewUrl);
    throw err;
  }
}

/**
 * Prepares image bytes for Stage 1 (pdf-lib embedding).
 * PNG and JPEG bytes are passed directly when valid; WebP, GIF, BMP, SVG, and AVIF
 * are rasterized onto a clean white-backed HTML5 Canvas and exported as lossless PNG bytes.
 */
export async function prepareImageBytesForPdf(
  rawBytes: Uint8Array,
  format: SupportedFormat,
  mimeType: string
): Promise<{ bytes: Uint8Array; embedFormat: 'PNG' | 'JPEG' }> {
  if (format === 'PNG') {
    return { bytes: rawBytes, embedFormat: 'PNG' };
  }
  if (format === 'JPEG') {
    return { bytes: rawBytes, embedFormat: 'JPEG' };
  }

  const safeMime =
    mimeType ||
    (format === 'SVG'
      ? 'image/svg+xml'
      : format === 'WEBP'
        ? 'image/webp'
        : format === 'GIF'
          ? 'image/gif'
          : format === 'BMP'
            ? 'image/bmp'
            : 'image/avif');

  const blob = new Blob([new Uint8Array(rawBytes)], { type: safeMime });
  const objectUrl = URL.createObjectURL(blob);

  try {
    const img = await loadImageElement(objectUrl);
    const targetWidth = Math.max(1, img.naturalWidth || 1200);
    const targetHeight = Math.max(1, img.naturalHeight || 900);

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas context unavailable for image rasterization.');
    }

    // Fill crisp white background for formats with transparency (SVG, WebP, GIF)
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error(`Failed to convert ${format} image to PNG.`));
        },
        'image/png',
        1
      );
    });

    const pngBuffer = await pngBlob.arrayBuffer();
    return {
      bytes: new Uint8Array(pngBuffer),
      embedFormat: 'PNG',
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function canvasToFile(
  width: number,
  height: number,
  filename: string,
  mimeType: 'image/png' | 'image/jpeg',
  drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas unavailable.');
  }
  drawFn(ctx, width, height);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (res) => (res ? resolve(res) : reject(new Error('Failed to encode sample image.'))),
      mimeType,
      0.92
    );
  });

  return new File([blob], filename, { type: mimeType });
}

/**
 * Generates a realistic mixed bundle of 2 PDF documents and 2 images (PNG + JPEG)
 * entirely in browser memory so users can test the two-stage conversion and merge flow immediately.
 */
export async function createSampleBundleFiles(): Promise<File[]> {
  // 1. Multi-page PDF: Project Proposal Brief (2 pages, A4)
  const briefDoc = await PDFDocument.create();
  const helveticaBold = await briefDoc.embedFont(StandardFonts.HelveticaBold);
  const helvetica = await briefDoc.embedFont(StandardFonts.Helvetica);

  const p1 = briefDoc.addPage([595.28, 841.89]);
  p1.drawRectangle({ x: 0, y: 740, width: 595.28, height: 101.89, color: rgb(0.06, 0.09, 0.16) });
  p1.drawText('Q4 STUDIO PRODUCTION BRIEF', {
    x: 48,
    y: 790,
    size: 20,
    font: helveticaBold,
    color: rgb(1, 1, 1),
  });
  p1.drawText('Page 1 of 2  |  Executive Overview & Deliverables', {
    x: 48,
    y: 764,
    size: 10,
    font: helvetica,
    color: rgb(0.75, 0.82, 0.92),
  });
  p1.drawText('1. Scope & Bindery Specifications', {
    x: 48,
    y: 690,
    size: 14,
    font: helveticaBold,
    color: rgb(0.09, 0.14, 0.24),
  });
  p1.drawText(
    'This sample PDF contains two A4 pages demonstrating multi-page preservation during merging.',
    { x: 48, y: 664, size: 11, font: helvetica, color: rgb(0.28, 0.34, 0.43) }
  );
  p1.drawRectangle({
    x: 48,
    y: 520,
    width: 499,
    height: 110,
    color: rgb(0.96, 0.97, 0.99),
    borderColor: rgb(0.85, 0.88, 0.93),
    borderWidth: 1,
  });
  p1.drawText('Key Milestone Dates', {
    x: 68,
    y: 602,
    size: 12,
    font: helveticaBold,
    color: rgb(0.11, 0.31, 0.85),
  });
  p1.drawText('Press proof review: November 18   |   Final binding: December 04', {
    x: 68,
    y: 574,
    size: 11,
    font: helvetica,
    color: rgb(0.2, 0.25, 0.34),
  });

  const p2 = briefDoc.addPage([595.28, 841.89]);
  p2.drawText('2. Budget & Material Schedule', {
    x: 48,
    y: 760,
    size: 15,
    font: helveticaBold,
    color: rgb(0.09, 0.14, 0.24),
  });
  p2.drawText('Page 2 of 2  |  Print Paper Weight & Finishing Notes', {
    x: 48,
    y: 736,
    size: 10,
    font: helvetica,
    color: rgb(0.42, 0.48, 0.56),
  });
  p2.drawLine({
    start: { x: 48, y: 720 },
    end: { x: 547, y: 720 },
    thickness: 1,
    color: rgb(0.88, 0.9, 0.94),
  });
  p2.drawText('Cover Stock: 300 gsm Uncoated Matte   |   Interior: 120 gsm Archival Natural', {
    x: 48,
    y: 684,
    size: 11,
    font: helvetica,
    color: rgb(0.22, 0.27, 0.36),
  });
  const briefBytes = await briefDoc.save();
  const briefFile = new File([new Uint8Array(briefBytes)], 'q4-production-brief.pdf', {
    type: 'application/pdf',
  });

  // 2. PNG Image: Architecture / Floorplan Diagram (landscape 1200x800)
  const diagramPng = await canvasToFile(
    1200,
    800,
    'studio-floorplan-diagram.png',
    'image/png',
    (ctx, w, h) => {
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(0, 0, w, h);

      // Subtle architectural grid
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      for (let x = 60; x < w; x += 60) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 60; y < h; y += 60) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Header bar
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(60, 56, 1080, 74);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText('EXHIBIT A — STUDIO FLOORPLAN DIAGRAM (PNG)', 92, 103);

      // Architectural rooms
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#1D4ED8';
      ctx.lineWidth = 3;
      ctx.fillRect(90, 180, 480, 480);
      ctx.strokeRect(90, 180, 480, 480);

      ctx.fillRect(620, 180, 490, 220);
      ctx.strokeRect(620, 180, 490, 220);

      ctx.fillRect(620, 440, 490, 220);
      ctx.strokeRect(620, 440, 490, 220);

      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText('PRINT & BINDERY HALL', 130, 240);
      ctx.fillText('COLOR CALIBRATION BAY', 655, 240);
      ctx.fillText('ARCHIVE & SHIPPING', 655, 500);

      ctx.fillStyle = '#475569';
      ctx.font = '18px monospace';
      ctx.fillText('12.4m x 12.4m  |  North Light', 130, 280);
      ctx.fillText('11.2m x 5.4m   |  D50 Lighting', 655, 280);
      ctx.fillText('11.2m x 5.4m   |  Climate Controlled', 655, 540);
    }
  );

  // 3. JPEG Image: Print Swatch & Receipt Scan (portrait 900x1200)
  const receiptJpg = await canvasToFile(
    900,
    1200,
    'vendor-paper-invoice-scan.jpg',
    'image/jpeg',
    (ctx, w, h) => {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2;
      ctx.strokeRect(48, 48, w - 96, h - 96);

      ctx.fillStyle = '#1D4ED8';
      ctx.fillRect(88, 96, 120, 10);

      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText('ARCHIVAL PAPER SUPPLY CO.', 88, 164);

      ctx.fillStyle = '#64748B';
      ctx.font = '20px monospace';
      ctx.fillText('INVOICE #INV-2026-0841  |  JPEG SCAN', 88, 206);

      ctx.strokeStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.moveTo(88, 244);
      ctx.lineTo(812, 244);
      ctx.stroke();

      const rows = [
        ['Cotton Rag 300gsm (400 sheets)', '$640.00'],
        ['Natural Uncoated 120gsm (1,500 sheets)', '$485.00'],
        ['Linen Bookcloth Binding Tape', '$115.00'],
        ['Precision Guillotine Trim Service', '$90.00'],
      ];

      let y = 310;
      rows.forEach(([label, price]) => {
        ctx.fillStyle = '#1E293B';
        ctx.font = '22px sans-serif';
        ctx.fillText(label, 88, y);
        ctx.font = 'bold 22px monospace';
        ctx.fillText(price, 690, y);
        ctx.strokeStyle = '#F1F5F9';
        ctx.beginPath();
        ctx.moveTo(88, y + 24);
        ctx.lineTo(812, y + 24);
        ctx.stroke();
        y += 72;
      });

      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText('TOTAL PAID', 88, 660);
      ctx.fillStyle = '#1D4ED8';
      ctx.font = 'bold 32px monospace';
      ctx.fillText('$1,330.00', 640, 660);

      // Visual swatch strip
      const swatches = ['#0F172A', '#1D4ED8', '#64748B', '#CBD5E1'];
      swatches.forEach((hex, idx) => {
        ctx.fillStyle = hex;
        ctx.fillRect(88 + idx * 184, 780, 168, 220);
      });
      ctx.fillStyle = '#64748B';
      ctx.font = '18px monospace';
      ctx.fillText('CMYK REGISTRATION PROOF STRIP', 88, 1045);
    }
  );

  // 4. Single-page PDF: Sign-off Cover Sheet (1 page, US Letter)
  const signOffDoc = await PDFDocument.create();
  const sBold = await signOffDoc.embedFont(StandardFonts.HelveticaBold);
  const sReg = await signOffDoc.embedFont(StandardFonts.Helvetica);
  const sp = signOffDoc.addPage([612, 792]);
  sp.drawText('APPENDIX — FINAL APPROVAL SIGN-OFF', {
    x: 48,
    y: 710,
    size: 17,
    font: sBold,
    color: rgb(0.09, 0.14, 0.24),
  });
  sp.drawText('Single-page US Letter PDF appended at the end of the combined packet.', {
    x: 48,
    y: 682,
    size: 11,
    font: sReg,
    color: rgb(0.35, 0.41, 0.5),
  });
  sp.drawLine({
    start: { x: 48, y: 540 },
    end: { x: 320, y: 540 },
    thickness: 1,
    color: rgb(0.2, 0.25, 0.34),
  });
  sp.drawText('Authorized Signature & Date', {
    x: 48,
    y: 522,
    size: 10,
    font: sReg,
    color: rgb(0.45, 0.5, 0.58),
  });
  const signOffBytes = await signOffDoc.save();
  const signOffFile = new File([new Uint8Array(signOffBytes)], 'approval-signoff.pdf', {
    type: 'application/pdf',
  });

  // 5. Real Word DOCX brief so Combiner sample bundle demonstrates Office auto-conversion alongside PDFs & images
  const { createSampleOfficeFiles } = await import('./documentConverter');
  const [sampleDocx] = await createSampleOfficeFiles();

  return [briefFile, sampleDocx, diagramPng, receiptJpg, signOffFile];
}

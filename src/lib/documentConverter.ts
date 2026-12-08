import JSZip from 'jszip';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import type {
  DocumentPageSizePreset,
  DocumentPdfSettings,
  MarginPreset,
  SupportedFormat,
} from './types';

export type FlowBlock =
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'bullet'; text: string; indent?: number }
  | { type: 'code'; text: string }
  | { type: 'quote'; text: string }
  | { type: 'table'; rows: string[][] }
  | { type: 'hr' };

export interface FlowDocumentIR {
  kind: 'flow';
  title: string;
  blocks: FlowBlock[];
}

export interface SpreadsheetSheetIR {
  name: string;
  rows: string[][];
}

export interface SpreadsheetIR {
  kind: 'spreadsheet';
  title: string;
  sheets: SpreadsheetSheetIR[];
}

export interface SlideBullet {
  text: string;
  level: number;
}

export interface SlideIR {
  index: number;
  title: string;
  bullets: SlideBullet[];
  tables: string[][][];
}

export interface SlideDeckIR {
  kind: 'slides';
  title: string;
  slides: SlideIR[];
}

export type DocumentIR = FlowDocumentIR | SpreadsheetIR | SlideDeckIR;

export interface DocumentConversionOutput {
  pdfBytes: Uint8Array;
  pageCount: number;
  structureSummary: string;
  pagePreviewUrls?: string[];
}

const DOC_PAGE_SIZES_PT: Record<DocumentPageSizePreset, { width: number; height: number }> = {
  a4: { width: 595.28, height: 841.89 },
  letter: { width: 612, height: 792 },
  legal: { width: 612, height: 1008 },
};

const DOC_MARGINS_PT: Record<MarginPreset, number> = {
  none: 18,
  compact: 36,
  standard: 54,
};

/**
 * Normalizes Unicode punctuation & symbols into WinAnsi-safe ASCII/Latin-1 characters
 * so pdf-lib's StandardFonts never throw encoding errors on real Office/web documents.
 */
export function sanitizePdfText(raw: string): string {
  const replaced = raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\t/g, '  ')
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/\u2014/g, ' -- ')
    .replace(/\u2013/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '*')
    .replace(/\u00A0/g, ' ')
    .replace(/\u00D7/g, 'x')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\u20B9/g, 'INR ')
    .replace(/\u20AC/g, 'EUR ');

  let out = '';
  for (let i = 0; i < replaced.length; i += 1) {
    const code = replaced.charCodeAt(i);
    if (code === 10 || (code >= 32 && code <= 126) || (code >= 160 && code <= 255)) {
      out += replaced[i];
    } else if (code > 255) {
      out += ' ';
    }
  }
  return out;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function stripTags(html: string): string {
  return decodeXmlEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function filenameStem(filename: string): string {
  const lastDot = filename.lastIndexOf('.');
  return lastDot > 0 ? filename.slice(0, lastDot) : filename;
}

// --- Format Parsers ---

export function parseHtmlToFlow(html: string, filename: string): FlowDocumentIR {
  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<head[\s\S]*?<\/head>/gi, '');

  const blocks: FlowBlock[] = [];
  const tokenRegex =
    /<(h1|h2|h3|h4|p|li|pre|blockquote|hr|table)\b[^>]*>([\s\S]*?)<\/\1>|<hr\s*\/?>/gi;

  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(cleaned)) !== null) {
    const full = match[0];
    if (/^<hr/i.test(full)) {
      blocks.push({ type: 'hr' });
      continue;
    }

    const tag = (match[1] || '').toLowerCase();
    const inner = match[2] || '';

    if (tag === 'table') {
      const rows: string[][] = [];
      const rowMatches = inner.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || [];
      for (const rowHtml of rowMatches) {
        const cellMatches = rowHtml.match(/<(td|th)\b[^>]*>[\s\S]*?<\/\1>/gi) || [];
        const cells = cellMatches.map((c) => stripTags(c));
        if (cells.some((c) => c.length > 0)) {
          rows.push(cells);
        }
      }
      if (rows.length > 0) {
        blocks.push({ type: 'table', rows });
      }
      continue;
    }

    if (tag === 'pre') {
      const rawCode = decodeXmlEntities(inner.replace(/<[^>]+>/g, '')).trim();
      if (rawCode) blocks.push({ type: 'code', text: rawCode });
      continue;
    }

    const text = stripTags(inner);
    if (!text) continue;

    if (tag === 'h1') {
      blocks.push({ type: 'heading', level: 1, text });
    } else if (tag === 'h2') {
      blocks.push({ type: 'heading', level: 2, text });
    } else if (tag === 'h3' || tag === 'h4') {
      blocks.push({ type: 'heading', level: 3, text });
    } else if (tag === 'li') {
      blocks.push({ type: 'bullet', text });
    } else if (tag === 'blockquote') {
      blocks.push({ type: 'quote', text });
    } else {
      blocks.push({ type: 'paragraph', text });
    }
  }

  if (blocks.length === 0) {
    const fallback = stripTags(cleaned);
    if (fallback) {
      blocks.push({ type: 'paragraph', text: fallback });
    }
  }

  return { kind: 'flow', title: filenameStem(filename), blocks };
}

export function parseMarkdownToFlow(md: string, filename: string): FlowDocumentIR {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const blocks: FlowBlock[] = [];
  let inCode = false;
  let codeLines: string[] = [];
  let paraBuffer: string[] = [];

  const flushParagraph = () => {
    if (paraBuffer.length > 0) {
      const joined = paraBuffer
        .join(' ')
        .replace(/\*\*(.*?)\*\*/g, '$1')
        .replace(/__(.*?)__/g, '$1')
        .replace(/\*(.*?)\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .trim();
      if (joined) blocks.push({ type: 'paragraph', text: joined });
      paraBuffer = [];
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed.startsWith('```')) {
      flushParagraph();
      if (inCode) {
        blocks.push({ type: 'code', text: codeLines.join('\n') });
        codeLines = [];
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }

    if (inCode) {
      codeLines.push(line);
      continue;
    }

    if (trimmed === '') {
      flushParagraph();
      continue;
    }

    if (/^[-*_]{3,}$/.test(trimmed)) {
      flushParagraph();
      blocks.push({ type: 'hr' });
      continue;
    }

    // Markdown pipe table detection
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      flushParagraph();
      const tableRows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const rowLine = lines[i].trim();
        const rawCells = rowLine
          .slice(1, rowLine.endsWith('|') ? -1 : undefined)
          .split('|')
          .map((c) => c.trim());
        const isSeparator = rawCells.every((c) => /^:?-{2,}:?$/.test(c));
        if (!isSeparator) {
          tableRows.push(rawCells);
        }
        i += 1;
      }
      i -= 1;
      if (tableRows.length > 0) {
        blocks.push({ type: 'table', rows: tableRows });
      }
      continue;
    }

    const headingMatch = /^(#{1,3})\s+(.*)$/.exec(trimmed);
    if (headingMatch) {
      flushParagraph();
      const level = Math.min(3, headingMatch[1].length) as 1 | 2 | 3;
      blocks.push({ type: 'heading', level, text: headingMatch[2].trim() });
      continue;
    }

    if (trimmed.startsWith('>')) {
      flushParagraph();
      blocks.push({ type: 'quote', text: trimmed.replace(/^>\s?/, '').trim() });
      continue;
    }

    const bulletMatch = /^(\s*)(?:[-*+]|\d+\.)\s+(.*)$/.exec(line);
    if (bulletMatch) {
      flushParagraph();
      const indent = Math.min(2, Math.floor(bulletMatch[1].length / 2));
      const cleanItem = bulletMatch[2]
        .replace(/\*\*(.*?)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .trim();
      blocks.push({ type: 'bullet', text: cleanItem, indent });
      continue;
    }

    paraBuffer.push(trimmed);
  }

  flushParagraph();
  if (inCode && codeLines.length > 0) {
    blocks.push({ type: 'code', text: codeLines.join('\n') });
  }

  return { kind: 'flow', title: filenameStem(filename), blocks };
}

export function parseRtfToFlow(rtf: string, filename: string): FlowDocumentIR {
  // Remove common non-content header groups
  let body = rtf
    .replace(/\{\\\*\\[a-z0-9]+[\s\S]*?\}/gi, '')
    .replace(/\{\\(fonttbl|colortbl|stylesheet|info|pict|header|footer)\b[\s\S]*?\}/gi, '');

  // Decode hex escapes (\'xx) and unicode escapes (\uN)
  body = body
    .replace(/\\par\b\s?/gi, '\n\n')
    .replace(/\\line\b\s?/gi, '\n')
    .replace(/\\tab\b\s?/gi, '  ')
    .replace(/\\'([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\u(-?\d+)\??/g, (_, num) => {
      const code = Number(num);
      return String.fromCharCode(code < 0 ? code + 65536 : code);
    })
    .replace(/\\[a-z]+-?\d*\s?/gi, '')
    .replace(/[{}]/g, '');

  const paragraphs = body
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const blocks: FlowBlock[] = paragraphs.map((text, idx) =>
    idx === 0 && text.length < 80
      ? { type: 'heading', level: 1, text }
      : { type: 'paragraph', text }
  );

  return { kind: 'flow', title: filenameStem(filename), blocks };
}

export function parsePlainTextToFlow(text: string, filename: string): FlowDocumentIR {
  const chunks = text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((c) => c.trim())
    .filter(Boolean);

  const blocks: FlowBlock[] = chunks.map((chunk) => ({
    type: 'paragraph',
    text: chunk.replace(/\n/g, ' '),
  }));

  return { kind: 'flow', title: filenameStem(filename), blocks };
}

async function parseDocxXmlFallback(bytes: Uint8Array, filename: string): Promise<FlowDocumentIR> {
  const zip = await JSZip.loadAsync(bytes);
  const docXml = await zip.file('word/document.xml')?.async('string');
  if (!docXml) {
    throw new Error('Missing word/document.xml inside DOCX archive.');
  }

  const blocks: FlowBlock[] = [];
  // Extract top-level tables and paragraphs in document order
  const tokenRegex = /<w:tbl\b[\s\S]*?<\/w:tbl>|<w:p\b[\s\S]*?<\/w:p>/gi;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(docXml)) !== null) {
    const chunk = match[0];
    if (chunk.startsWith('<w:tbl')) {
      const rows: string[][] = [];
      const rowMatches = chunk.match(/<w:tr\b[\s\S]*?<\/w:tr>/gi) || [];
      for (const r of rowMatches) {
        const cellMatches = r.match(/<w:tc\b[\s\S]*?<\/w:tc>/gi) || [];
        const cells = cellMatches.map((c) => {
          const texts = Array.from(c.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/gi)).map((m) =>
            decodeXmlEntities(m[1])
          );
          return texts.join('').trim();
        });
        if (cells.some((c) => c.length > 0)) {
          rows.push(cells);
        }
      }
      if (rows.length > 0) {
        blocks.push({ type: 'table', rows });
      }
      continue;
    }

    const texts = Array.from(chunk.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/gi)).map((m) =>
      decodeXmlEntities(m[1])
    );
    const joined = texts.join('').trim();
    if (!joined) continue;

    const styleMatch = /<w:pStyle\s+w:val="([^"]+)"/i.exec(chunk);
    const styleVal = (styleMatch?.[1] || '').toLowerCase();
    const isList = /<w:numPr\b/i.test(chunk);

    if (styleVal.includes('heading1') || styleVal === 'title') {
      blocks.push({ type: 'heading', level: 1, text: joined });
    } else if (styleVal.includes('heading2') || styleVal === 'subtitle') {
      blocks.push({ type: 'heading', level: 2, text: joined });
    } else if (styleVal.includes('heading3')) {
      blocks.push({ type: 'heading', level: 3, text: joined });
    } else if (isList) {
      blocks.push({ type: 'bullet', text: joined });
    } else {
      blocks.push({ type: 'paragraph', text: joined });
    }
  }

  return { kind: 'flow', title: filenameStem(filename), blocks };
}

export async function parseDocxToFlow(bytes: Uint8Array, filename: string): Promise<FlowDocumentIR> {
  try {
    const arrayBuffer = new Uint8Array(bytes).buffer;
    const result = await mammoth.convertToHtml({ arrayBuffer });
    if (result.value && result.value.trim().length > 0) {
      const parsed = parseHtmlToFlow(result.value, filename);
      if (parsed.blocks.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Fall through cleanly to direct OOXML XML parser
  }
  return parseDocxXmlFallback(bytes, filename);
}

export async function parseOdtToFlow(bytes: Uint8Array, filename: string): Promise<FlowDocumentIR> {
  const zip = await JSZip.loadAsync(bytes);
  const contentXml = await zip.file('content.xml')?.async('string');
  if (!contentXml) {
    throw new Error('Missing content.xml inside ODT archive.');
  }

  const blocks: FlowBlock[] = [];
  const tokenRegex =
    /<table:table\b[\s\S]*?<\/table:table>|<text:h\b([^>]*)>([\s\S]*?)<\/text:h>|<text:list-item\b[^>]*>([\s\S]*?)<\/text:list-item>|<text:p\b[^>]*>([\s\S]*?)<\/text:p>/gi;

  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(contentXml)) !== null) {
    const full = match[0];
    if (full.startsWith('<table:table')) {
      const rows: string[][] = [];
      const rowMatches = full.match(/<table:table-row\b[\s\S]*?<\/table:table-row>/gi) || [];
      for (const r of rowMatches) {
        const cellMatches = r.match(/<table:table-cell\b[\s\S]*?<\/table:table-cell>/gi) || [];
        const cells = cellMatches.map((c) => stripTags(c));
        if (cells.some((c) => c.length > 0)) {
          rows.push(cells);
        }
      }
      if (rows.length > 0) {
        blocks.push({ type: 'table', rows });
      }
      continue;
    }

    if (full.startsWith('<text:h')) {
      const attrs = match[1] || '';
      const levelMatch = /text:outline-level="(\d+)"/i.exec(attrs);
      const level = Math.min(3, Math.max(1, Number(levelMatch?.[1] || 1))) as 1 | 2 | 3;
      const text = stripTags(match[2] || '');
      if (text) blocks.push({ type: 'heading', level, text });
      continue;
    }

    if (full.startsWith('<text:list-item')) {
      const text = stripTags(match[3] || '');
      if (text) blocks.push({ type: 'bullet', text });
      continue;
    }

    const text = stripTags(match[4] || '');
    if (text) blocks.push({ type: 'paragraph', text });
  }

  return { kind: 'flow', title: filenameStem(filename), blocks };
}

export function parseSpreadsheetBytes(
  bytes: Uint8Array,
  format: SupportedFormat,
  filename: string
): SpreadsheetIR {
  let workbook: XLSX.WorkBook;
  if (format === 'CSV' || format === 'TSV') {
    const text = new TextDecoder('utf-8').decode(bytes);
    workbook = XLSX.read(text, {
      type: 'string',
      FS: format === 'TSV' ? '\t' : ',',
    });
  } else {
    workbook = XLSX.read(bytes, { type: 'array' });
  }

  const sheets: SpreadsheetSheetIR[] = workbook.SheetNames.map((name) => {
    const ws = workbook.Sheets[name];
    const rawRows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
      blankrows: false,
    });
    const rows = rawRows
      .map((r) => (Array.isArray(r) ? r.map((cell) => String(cell ?? '').trim()) : []))
      .filter((r) => r.some((cell) => cell.length > 0));
    return { name, rows };
  }).filter((s) => s.rows.length > 0);

  if (sheets.length === 0) {
    sheets.push({ name: 'Sheet 1', rows: [['(Empty spreadsheet)']] });
  }

  return { kind: 'spreadsheet', title: filenameStem(filename), sheets };
}

export async function parsePptxToSlides(bytes: Uint8Array, filename: string): Promise<SlideDeckIR> {
  const zip = await JSZip.loadAsync(bytes);
  const slidePaths = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
    .sort((a, b) => {
      const numA = Number(/slide(\d+)\.xml/i.exec(a)?.[1] || 0);
      const numB = Number(/slide(\d+)\.xml/i.exec(b)?.[1] || 0);
      return numA - numB;
    });

  if (slidePaths.length === 0) {
    throw new Error('No slides found inside PPTX presentation.');
  }

  const slides: SlideIR[] = [];
  for (let idx = 0; idx < slidePaths.length; idx += 1) {
    const xml = await zip.file(slidePaths[idx])?.async('string');
    if (!xml) continue;

    let title = '';
    const bullets: SlideBullet[] = [];
    const tables: string[][][] = [];

    // Extract tables inside slide
    const tableMatches = xml.match(/<a:tbl\b[\s\S]*?<\/a:tbl>/gi) || [];
    for (const tbl of tableMatches) {
      const rows: string[][] = [];
      const trMatches = tbl.match(/<a:tr\b[\s\S]*?<\/a:tr>/gi) || [];
      for (const tr of trMatches) {
        const tcMatches = tr.match(/<a:tc\b[\s\S]*?<\/a:tc>/gi) || [];
        const cells = tcMatches.map((tc) =>
          Array.from(tc.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/gi))
            .map((m) => decodeXmlEntities(m[1]))
            .join('')
            .trim()
        );
        if (cells.some((c) => c.length > 0)) rows.push(cells);
      }
      if (rows.length > 0) tables.push(rows);
    }

    // Extract text shapes (<p:sp>)
    const shapeMatches = xml.match(/<p:sp\b[\s\S]*?<\/p:sp>/gi) || [];
    for (const sp of shapeMatches) {
      const isTitlePlaceholder = /<p:ph[^>]*type="(title|ctrTitle)"/i.test(sp);
      const pMatches = sp.match(/<a:p\b[\s\S]*?<\/a:p>/gi) || [];
      for (const p of pMatches) {
        const text = Array.from(p.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/gi))
          .map((m) => decodeXmlEntities(m[1]))
          .join('')
          .trim();
        if (!text) continue;

        if (!title && isTitlePlaceholder) {
          title = text;
        } else if (!title && bullets.length === 0) {
          title = text;
        } else {
          const lvlMatch = /<a:pPr[^>]*lvl="(\d+)"/i.exec(p);
          const level = Math.min(2, Number(lvlMatch?.[1] || 0));
          bullets.push({ text, level });
        }
      }
    }

    slides.push({
      index: idx + 1,
      title: title || `Slide ${idx + 1}`,
      bullets,
      tables,
    });
  }

  return { kind: 'slides', title: filenameStem(filename), slides };
}

export async function parseOdpToSlides(bytes: Uint8Array, filename: string): Promise<SlideDeckIR> {
  const zip = await JSZip.loadAsync(bytes);
  const contentXml = await zip.file('content.xml')?.async('string');
  if (!contentXml) {
    throw new Error('Missing content.xml inside ODP archive.');
  }

  const pageMatches = contentXml.match(/<draw:page\b[\s\S]*?<\/draw:page>/gi) || [];
  if (pageMatches.length === 0) {
    throw new Error('No slides found inside ODP presentation.');
  }

  const slides: SlideIR[] = pageMatches.map((pageXml, idx) => {
    let title = '';
    const bullets: SlideBullet[] = [];
    const tables: string[][][] = [];

    const tableMatches = pageXml.match(/<table:table\b[\s\S]*?<\/table:table>/gi) || [];
    for (const tbl of tableMatches) {
      const rows: string[][] = [];
      const trMatches = tbl.match(/<table:table-row\b[\s\S]*?<\/table:table-row>/gi) || [];
      for (const tr of trMatches) {
        const tcMatches = tr.match(/<table:table-cell\b[\s\S]*?<\/table:table-cell>/gi) || [];
        const cells = tcMatches.map((tc) => stripTags(tc));
        if (cells.some((c) => c.length > 0)) rows.push(cells);
      }
      if (rows.length > 0) tables.push(rows);
    }

    const frameMatches = pageXml.match(/<draw:frame\b[\s\S]*?<\/draw:frame>/gi) || [];
    for (const frame of frameMatches) {
      const isTitle = /presentation:class="title"/i.test(frame);
      const pMatches = frame.match(/<text:p\b[^>]*>[\s\S]*?<\/text:p>/gi) || [];
      for (const p of pMatches) {
        const text = stripTags(p);
        if (!text) continue;
        if (!title && (isTitle || bullets.length === 0)) {
          title = text;
        } else {
          bullets.push({ text, level: 0 });
        }
      }
    }

    return {
      index: idx + 1,
      title: title || `Slide ${idx + 1}`,
      bullets,
      tables,
    };
  });

  return { kind: 'slides', title: filenameStem(filename), slides };
}

export async function parseDocumentToIR(
  bytes: Uint8Array,
  format: SupportedFormat,
  filename: string
): Promise<DocumentIR> {
  switch (format) {
    case 'DOCX':
      return parseDocxToFlow(bytes, filename);
    case 'ODT':
      return parseOdtToFlow(bytes, filename);
    case 'XLSX':
    case 'XLS':
    case 'ODS':
    case 'CSV':
    case 'TSV':
      return parseSpreadsheetBytes(bytes, format, filename);
    case 'PPTX':
      return parsePptxToSlides(bytes, filename);
    case 'ODP':
      return parseOdpToSlides(bytes, filename);
    case 'MD':
      return parseMarkdownToFlow(new TextDecoder('utf-8').decode(bytes), filename);
    case 'HTML':
      return parseHtmlToFlow(new TextDecoder('utf-8').decode(bytes), filename);
    case 'RTF':
      return parseRtfToFlow(new TextDecoder('utf-8').decode(bytes), filename);
    case 'TXT':
    default:
      return parsePlainTextToFlow(new TextDecoder('utf-8').decode(bytes), filename);
  }
}

export function summarizeDocumentIR(ir: DocumentIR): {
  summary: string;
  estimatedPages: number;
} {
  if (ir.kind === 'slides') {
    const count = ir.slides.length;
    return {
      summary: `${count} ${count === 1 ? 'slide' : 'slides'}`,
      estimatedPages: Math.max(1, count),
    };
  }

  if (ir.kind === 'spreadsheet') {
    const sheetCount = ir.sheets.length;
    const totalRows = ir.sheets.reduce((sum, s) => sum + s.rows.length, 0);
    return {
      summary: `${sheetCount} ${sheetCount === 1 ? 'sheet' : 'sheets'} · ${totalRows} rows`,
      estimatedPages: Math.max(sheetCount, Math.ceil(totalRows / 30)),
    };
  }

  const wordCount = ir.blocks.reduce((sum, block) => {
    if (block.type === 'table') {
      return (
        sum +
        block.rows.reduce(
          (rs, r) => rs + r.reduce((cs, c) => cs + c.split(/\s+/).filter(Boolean).length, 0),
          0
        )
      );
    }
    if (block.type === 'hr') return sum;
    return sum + block.text.split(/\s+/).filter(Boolean).length;
  }, 0);

  return {
    summary: `${ir.blocks.length} ${ir.blocks.length === 1 ? 'block' : 'blocks'} · ${wordCount} words`,
    estimatedPages: Math.max(1, Math.ceil(wordCount / 380)),
  };
}

// --- Vector PDF Layout & Pagination Engine (pdf-lib) ---

function wrapTextToLines(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const safe = sanitizePdfText(text);
  const paragraphs = safe.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }

    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        // Break oversized single tokens (e.g., long URLs or IDs) cleanly
        if (font.widthOfTextAtSize(word, fontSize) > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (font.widthOfTextAtSize(chunk + ch, fontSize) > maxWidth && chunk.length > 0) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }

  return lines.length > 0 ? lines : [''];
}

function resolvePageSize(
  settings: DocumentPdfSettings,
  preferLandscape: boolean
): { width: number; height: number; margin: number } {
  const base = DOC_PAGE_SIZES_PT[settings.pageSize] || DOC_PAGE_SIZES_PT.a4;
  const margin = DOC_MARGINS_PT[settings.margin] ?? 36;
  const isLandscape =
    settings.orientation === 'landscape' ||
    (settings.orientation === 'auto' && preferLandscape);
  return {
    width: isLandscape ? base.height : base.width,
    height: isLandscape ? base.width : base.height,
    margin,
  };
}

function addPageFooters(pdfDoc: PDFDocument, font: PDFFont, title: string, margin: number) {
  const pages = pdfDoc.getPages();
  const total = pages.length;
  const safeTitle = sanitizePdfText(title).slice(0, 64);

  pages.forEach((page, idx) => {
    const { width } = page.getSize();
    const y = Math.max(14, margin * 0.45);
    page.drawText(safeTitle, {
      x: margin,
      y,
      size: 8,
      font,
      color: rgb(0.45, 0.5, 0.58),
    });
    const label = `Page ${idx + 1} of ${total}`;
    const labelW = font.widthOfTextAtSize(label, 8);
    page.drawText(label, {
      x: width - margin - labelW,
      y,
      size: 8,
      font,
      color: rgb(0.45, 0.5, 0.58),
    });
  });
}

async function renderFlowToPdf(
  ir: FlowDocumentIR,
  settings: DocumentPdfSettings
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(sanitizePdfText(ir.title));
  pdfDoc.setCreator('FolioBind Document Converter');

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontItalic = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);

  const { width, height, margin } = resolvePageSize(settings, false);
  const contentWidth = width - margin * 2;
  const bottomLimit = margin + 16;

  let page: PDFPage = pdfDoc.addPage([width, height]);
  let cursorY = height - margin;

  const ensureSpace = (needed: number) => {
    if (cursorY - needed < bottomLimit) {
      page = pdfDoc.addPage([width, height]);
      cursorY = height - margin;
    }
  };

  for (const block of ir.blocks) {
    if (block.type === 'hr') {
      ensureSpace(18);
      cursorY -= 6;
      page.drawLine({
        start: { x: margin, y: cursorY },
        end: { x: width - margin, y: cursorY },
        thickness: 0.75,
        color: rgb(0.82, 0.85, 0.9),
      });
      cursorY -= 12;
      continue;
    }

    if (block.type === 'heading') {
      const size = block.level === 1 ? 18 : block.level === 2 ? 14 : 11.5;
      const lineHeight = size * 1.35;
      const lines = wrapTextToLines(block.text, fontBold, size, contentWidth);
      ensureSpace(lines.length * lineHeight + 12);
      if (cursorY < height - margin - 4) {
        cursorY -= block.level === 1 ? 10 : 6;
      }
      for (const line of lines) {
        page.drawText(line, {
          x: margin,
          y: cursorY - size,
          size,
          font: fontBold,
          color: rgb(0.06, 0.09, 0.16),
        });
        cursorY -= lineHeight;
      }
      if (block.level === 1) {
        page.drawLine({
          start: { x: margin, y: cursorY + 2 },
          end: { x: width - margin, y: cursorY + 2 },
          thickness: 0.75,
          color: rgb(0.85, 0.88, 0.93),
        });
        cursorY -= 8;
      } else {
        cursorY -= 4;
      }
      continue;
    }

    if (block.type === 'bullet') {
      const fontSize = 10.5;
      const lineHeight = 15;
      const indentPx = 14 + (block.indent || 0) * 14;
      const lines = wrapTextToLines(block.text, fontRegular, fontSize, contentWidth - indentPx);
      ensureSpace(lineHeight + 2);
      lines.forEach((line, idx) => {
        ensureSpace(lineHeight);
        if (idx === 0) {
          page.drawText('-', {
            x: margin + indentPx - 10,
            y: cursorY - fontSize,
            size: fontSize,
            font: fontBold,
            color: rgb(0.11, 0.31, 0.85),
          });
        }
        page.drawText(line, {
          x: margin + indentPx,
          y: cursorY - fontSize,
          size: fontSize,
          font: fontRegular,
          color: rgb(0.16, 0.21, 0.29),
        });
        cursorY -= lineHeight;
      });
      cursorY -= 3;
      continue;
    }

    if (block.type === 'quote') {
      const fontSize = 10.5;
      const lineHeight = 15;
      const lines = wrapTextToLines(block.text, fontItalic, fontSize, contentWidth - 18);
      const blockHeight = lines.length * lineHeight + 6;
      ensureSpace(blockHeight);
      page.drawRectangle({
        x: margin,
        y: cursorY - blockHeight + 4,
        width: 2.5,
        height: blockHeight - 4,
        color: rgb(0.11, 0.31, 0.85),
      });
      for (const line of lines) {
        page.drawText(line, {
          x: margin + 12,
          y: cursorY - fontSize,
          size: fontSize,
          font: fontItalic,
          color: rgb(0.3, 0.35, 0.44),
        });
        cursorY -= lineHeight;
      }
      cursorY -= 8;
      continue;
    }

    if (block.type === 'code') {
      const fontSize = 8.5;
      const lineHeight = 12;
      const lines = wrapTextToLines(block.text, fontMono, fontSize, contentWidth - 16);
      const boxHeight = lines.length * lineHeight + 12;
      if (boxHeight < height - margin * 2 - 20) {
        ensureSpace(boxHeight);
      }
      const startY = cursorY;
      let drawnCount = 0;
      for (const line of lines) {
        ensureSpace(lineHeight + 4);
        if (drawnCount === 0 && cursorY === startY && boxHeight < height - margin * 2 - 20) {
          page.drawRectangle({
            x: margin,
            y: cursorY - boxHeight,
            width: contentWidth,
            height: boxHeight,
            color: rgb(0.96, 0.97, 0.99),
            borderColor: rgb(0.87, 0.9, 0.94),
            borderWidth: 0.5,
          });
          cursorY -= 6;
        }
        page.drawText(line, {
          x: margin + 8,
          y: cursorY - fontSize,
          size: fontSize,
          font: fontMono,
          color: rgb(0.12, 0.16, 0.23),
        });
        cursorY -= lineHeight;
        drawnCount += 1;
      }
      cursorY -= 10;
      continue;
    }

    if (block.type === 'table') {
      const colCount = Math.max(1, ...block.rows.map((r) => r.length));
      const colW = contentWidth / colCount;
      const fontSize = colCount > 5 ? 8 : 9;
      const lineHeight = fontSize * 1.35;

      for (let rIdx = 0; rIdx < block.rows.length; rIdx += 1) {
        const row = block.rows[rIdx];
        const isHeader = rIdx === 0;
        const activeFont = isHeader ? fontBold : fontRegular;
        const wrappedCells = Array.from({ length: colCount }, (_, cIdx) =>
          wrapTextToLines(row[cIdx] || '', activeFont, fontSize, Math.max(20, colW - 8))
        );
        const maxLines = Math.max(1, ...wrappedCells.map((c) => c.length));
        const rowH = maxLines * lineHeight + 8;

        ensureSpace(rowH);

        if (isHeader) {
          page.drawRectangle({
            x: margin,
            y: cursorY - rowH,
            width: contentWidth,
            height: rowH,
            color: rgb(0.94, 0.96, 0.99),
          });
        }

        wrappedCells.forEach((cellLines, cIdx) => {
          const cellX = margin + cIdx * colW;
          if (settings.showGridlines) {
            page.drawRectangle({
              x: cellX,
              y: cursorY - rowH,
              width: colW,
              height: rowH,
              borderColor: rgb(0.84, 0.87, 0.92),
              borderWidth: 0.5,
            });
          }
          cellLines.forEach((line, lIdx) => {
            page.drawText(line, {
              x: cellX + 4,
              y: cursorY - 4 - fontSize - lIdx * lineHeight,
              size: fontSize,
              font: activeFont,
              color: isHeader ? rgb(0.06, 0.09, 0.16) : rgb(0.2, 0.25, 0.34),
            });
          });
        });

        cursorY -= rowH;
      }
      cursorY -= 10;
      continue;
    }

    // Standard paragraph
    const fontSize = 10.5;
    const lineHeight = 15.5;
    const lines = wrapTextToLines(block.text, fontRegular, fontSize, contentWidth);
    for (const line of lines) {
      ensureSpace(lineHeight);
      page.drawText(line, {
        x: margin,
        y: cursorY - fontSize,
        size: fontSize,
        font: fontRegular,
        color: rgb(0.16, 0.21, 0.29),
      });
      cursorY -= lineHeight;
    }
    cursorY -= 7;
  }

  addPageFooters(pdfDoc, fontRegular, ir.title, margin);
  return pdfDoc.save({ useObjectStreams: true });
}

async function renderSpreadsheetToPdf(
  ir: SpreadsheetIR,
  settings: DocumentPdfSettings
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(sanitizePdfText(ir.title));
  pdfDoc.setCreator('FolioBind Spreadsheet Converter');

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const maxColsOverall = Math.max(
    1,
    ...ir.sheets.flatMap((s) => s.rows.map((r) => r.length))
  );
  const preferLandscape = maxColsOverall >= 6;
  const { width, height, margin } = resolvePageSize(settings, preferLandscape);
  const contentWidth = width - margin * 2;
  const bottomLimit = margin + 18;

  for (const sheet of ir.sheets) {
    const colCount = Math.max(1, ...sheet.rows.map((r) => r.length));
    const headerRow = sheet.rows[0] || [];
    const dataRows = sheet.rows.slice(1);

    // Split columns into horizontal bands only in 'natural' mode when very wide
    const colsPerBand =
      settings.spreadsheetFit === 'fit-width' ? colCount : Math.max(1, Math.floor(contentWidth / 90));

    for (let bandStart = 0; bandStart < colCount; bandStart += colsPerBand) {
      const bandEnd = Math.min(colCount, bandStart + colsPerBand);
      const bandColCount = bandEnd - bandStart;

      // Compute proportional column widths based on sample text lengths
      const weights: number[] = [];
      for (let c = bandStart; c < bandEnd; c += 1) {
        let maxLen = 6;
        for (let r = 0; r < Math.min(40, sheet.rows.length); r += 1) {
          const val = (sheet.rows[r]?.[c] || '').length;
          if (val > maxLen) maxLen = Math.min(36, val);
        }
        weights.push(maxLen);
      }
      const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
      const colWidths = weights.map((w) => (w / totalWeight) * contentWidth);

      const fontSize =
        settings.spreadsheetFit === 'fit-width'
          ? bandColCount >= 10
            ? 7
            : bandColCount >= 7
              ? 8
              : 9
          : 9;
      const lineHeight = fontSize * 1.35;

      let page = pdfDoc.addPage([width, height]);
      let cursorY = height - margin;

      const drawSheetBanner = (isContinuation: boolean) => {
        const bandSuffix =
          colCount > colsPerBand ? ` (Cols ${bandStart + 1}-${bandEnd})` : '';
        const contSuffix = isContinuation ? ' (continued)' : '';
        page.drawText(sanitizePdfText(`${sheet.name}${bandSuffix}${contSuffix}`), {
          x: margin,
          y: cursorY - 12,
          size: 12,
          font: fontBold,
          color: rgb(0.06, 0.09, 0.16),
        });
        cursorY -= 22;
      };

      const drawRow = (row: string[], isHeader: boolean, zebra: boolean) => {
        const activeFont = isHeader ? fontBold : fontRegular;
        const wrappedCells = colWidths.map((cw, i) =>
          wrapTextToLines(row[bandStart + i] || '', activeFont, fontSize, Math.max(16, cw - 6))
        );
        const maxLines = Math.max(1, ...wrappedCells.map((l) => l.length));
        const rowH = maxLines * lineHeight + 7;

        if (!isHeader && cursorY - rowH < bottomLimit) {
          page = pdfDoc.addPage([width, height]);
          cursorY = height - margin;
          drawSheetBanner(true);
          if (headerRow.length > 0) {
            drawRow(headerRow, true, false);
          }
        }

        if (isHeader) {
          page.drawRectangle({
            x: margin,
            y: cursorY - rowH,
            width: contentWidth,
            height: rowH,
            color: rgb(0.92, 0.95, 0.99),
          });
        } else if (zebra) {
          page.drawRectangle({
            x: margin,
            y: cursorY - rowH,
            width: contentWidth,
            height: rowH,
            color: rgb(0.98, 0.985, 0.995),
          });
        }

        let xCursor = margin;
        wrappedCells.forEach((lines, idx) => {
          const cw = colWidths[idx];
          if (settings.showGridlines) {
            page.drawRectangle({
              x: xCursor,
              y: cursorY - rowH,
              width: cw,
              height: rowH,
              borderColor: rgb(0.84, 0.87, 0.92),
              borderWidth: 0.45,
            });
          }
          lines.forEach((line, lIdx) => {
            page.drawText(line, {
              x: xCursor + 3,
              y: cursorY - 3.5 - fontSize - lIdx * lineHeight,
              size: fontSize,
              font: activeFont,
              color: isHeader ? rgb(0.06, 0.09, 0.16) : rgb(0.2, 0.25, 0.34),
            });
          });
          xCursor += cw;
        });

        cursorY -= rowH;
      };

      drawSheetBanner(false);
      if (headerRow.length > 0) {
        drawRow(headerRow, true, false);
      }
      dataRows.forEach((row, rIdx) => {
        drawRow(row, false, rIdx % 2 === 1);
      });
    }
  }

  addPageFooters(pdfDoc, fontRegular, ir.title, margin);
  return pdfDoc.save({ useObjectStreams: true });
}

async function renderSlideDeckToPdf(
  ir: SlideDeckIR,
  settings: DocumentPdfSettings
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(sanitizePdfText(ir.title));
  pdfDoc.setCreator('FolioBind Presentation Converter');

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const { width, height, margin } = resolvePageSize(settings, true);
  const contentWidth = width - margin * 2;
  const totalSlides = ir.slides.length;

  for (const slide of ir.slides) {
    const page = pdfDoc.addPage([width, height]);

    // Crisp editorial slide top header strip
    const headerH = 54;
    page.drawRectangle({
      x: 0,
      y: height - headerH,
      width,
      height: headerH,
      color: rgb(0.06, 0.09, 0.16),
    });
    page.drawRectangle({
      x: 0,
      y: height - headerH - 3,
      width,
      height: 3,
      color: rgb(0.11, 0.31, 0.85),
    });

    const slideBadge = `Slide ${slide.index} / ${totalSlides}`;
    const badgeW = fontRegular.widthOfTextAtSize(slideBadge, 9.5);
    page.drawText(slideBadge, {
      x: width - margin - badgeW,
      y: height - 32,
      size: 9.5,
      font: fontRegular,
      color: rgb(0.75, 0.82, 0.92),
    });

    const titleLines = wrapTextToLines(slide.title, fontBold, 17, contentWidth - badgeW - 20);
    page.drawText(titleLines[0] || `Slide ${slide.index}`, {
      x: margin,
      y: height - 34,
      size: 17,
      font: fontBold,
      color: rgb(1, 1, 1),
    });

    let cursorY = height - headerH - 34;

    if (titleLines.length > 1) {
      for (const extra of titleLines.slice(1)) {
        page.drawText(extra, {
          x: margin,
          y: cursorY - 14,
          size: 14,
          font: fontBold,
          color: rgb(0.06, 0.09, 0.16),
        });
        cursorY -= 20;
      }
      cursorY -= 6;
    }

    // Slide bullets
    const bulletSize = 12.5;
    const bulletLeading = 19;
    for (const bullet of slide.bullets) {
      if (cursorY < margin + 28) break;
      const indent = 16 + bullet.level * 18;
      const lines = wrapTextToLines(bullet.text, fontRegular, bulletSize, contentWidth - indent);
      lines.forEach((line, idx) => {
        if (cursorY < margin + 24) return;
        if (idx === 0) {
          page.drawCircle({
            x: margin + indent - 9,
            y: cursorY - bulletSize + 4,
            size: bullet.level === 0 ? 2.5 : 1.8,
            color: rgb(0.11, 0.31, 0.85),
          });
        }
        page.drawText(line, {
          x: margin + indent,
          y: cursorY - bulletSize,
          size: bulletSize,
          font: fontRegular,
          color: rgb(0.14, 0.19, 0.28),
        });
        cursorY -= bulletLeading;
      });
      cursorY -= 6;
    }

    // Slide tables
    for (const rows of slide.tables) {
      if (cursorY < margin + 40) break;
      const colCount = Math.max(1, ...rows.map((r) => r.length));
      const colW = contentWidth / colCount;
      const tFontSize = 9.5;
      const tLineH = 13;

      for (let rIdx = 0; rIdx < rows.length; rIdx += 1) {
        if (cursorY < margin + 28) break;
        const row = rows[rIdx];
        const isHeader = rIdx === 0;
        const activeFont = isHeader ? fontBold : fontRegular;
        const wrapped = Array.from({ length: colCount }, (_, cIdx) =>
          wrapTextToLines(row[cIdx] || '', activeFont, tFontSize, Math.max(20, colW - 8))
        );
        const rowH = Math.max(1, ...wrapped.map((w) => w.length)) * tLineH + 8;

        if (isHeader) {
          page.drawRectangle({
            x: margin,
            y: cursorY - rowH,
            width: contentWidth,
            height: rowH,
            color: rgb(0.93, 0.95, 0.99),
          });
        }

        wrapped.forEach((lines, cIdx) => {
          const cx = margin + cIdx * colW;
          page.drawRectangle({
            x: cx,
            y: cursorY - rowH,
            width: colW,
            height: rowH,
            borderColor: rgb(0.84, 0.87, 0.92),
            borderWidth: 0.5,
          });
          lines.forEach((line, lIdx) => {
            page.drawText(line, {
              x: cx + 4,
              y: cursorY - 4 - tFontSize - lIdx * tLineH,
              size: tFontSize,
              font: activeFont,
              color: isHeader ? rgb(0.06, 0.09, 0.16) : rgb(0.2, 0.25, 0.34),
            });
          });
        });

        cursorY -= rowH;
      }
      cursorY -= 12;
    }
  }

  addPageFooters(pdfDoc, fontRegular, ir.title, margin);
  return pdfDoc.save({ useObjectStreams: true });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 40
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      if (lines.length >= maxLines) return lines;
      current = word;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function renderDocumentPreviewPages(
  ir: DocumentIR,
  pageCount: number,
  settings: DocumentPdfSettings
): string[] {
  if (typeof document === 'undefined') return [];

  const base = DOC_PAGE_SIZES_PT[settings.pageSize] ?? DOC_PAGE_SIZES_PT.a4;
  const isLandscape =
    settings.orientation === 'landscape' ||
    (settings.orientation === 'auto' &&
      (ir.kind === 'slides' ||
        (ir.kind === 'spreadsheet' &&
          ir.sheets.some((s) => (s.rows[0]?.length ?? 0) >= 6))));

  const width = Math.round(isLandscape ? base.height : base.width);
  const height = Math.round(isLandscape ? base.width : base.height);
  const margin = DOC_MARGINS_PT[settings.margin] ?? 36;
  const contentWidth = width - margin * 2;
  const footerReserve = 28;
  const maxY = height - margin - footerReserve;

  const makePageCanvas = (): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    return { canvas, ctx };
  };

  const finalizePage = (
    canvas: HTMLCanvasElement,
    ctx: CanvasRenderingContext2D,
    pageNum: number,
    total: number
  ): string => {
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(margin, height - margin - 14);
    ctx.lineTo(width - margin, height - margin - 14);
    ctx.stroke();

    ctx.font = '500 9px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.textBaseline = 'top';
    ctx.fillText(ir.title.slice(0, 60), margin, height - margin - 8);
    const label = `Page ${pageNum} of ${total}`;
    const labelW = ctx.measureText(label).width;
    ctx.fillText(label, width - margin - labelW, height - margin - 8);
    return canvas.toDataURL('image/png');
  };

  try {
    const pages: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }[] = [];

    if (ir.kind === 'slides') {
      for (const slide of ir.slides) {
        const page = makePageCanvas();
        if (!page) return [];
        const { ctx } = page;
        ctx.textBaseline = 'top';

        // Header bar
        ctx.fillStyle = '#1d4ed8';
        ctx.fillRect(margin, margin, 48, 4);
        ctx.font = '600 10px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = '#64748b';
        ctx.fillText(`SLIDE ${slide.index}`, margin, margin + 10);

        let y = margin + 30;
        ctx.font = '700 20px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = '#0f172a';
        for (const line of wrapCanvasText(ctx, slide.title || ir.title, contentWidth, 3)) {
          ctx.fillText(line, margin, y);
          y += 26;
        }
        y += 10;

        ctx.font = '400 13px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = '#334155';
        for (const bullet of slide.bullets) {
          if (y > maxY - 18) break;
          const indent = Math.min(3, bullet.level) * 16;
          ctx.fillStyle = '#1d4ed8';
          ctx.fillText('•', margin + indent, y);
          ctx.fillStyle = '#334155';
          for (const line of wrapCanvasText(ctx, bullet.text, contentWidth - indent - 14, 4)) {
            if (y > maxY - 16) break;
            ctx.fillText(line, margin + indent + 14, y);
            y += 18;
          }
          y += 4;
        }
        pages.push(page);
      }
    } else if (ir.kind === 'spreadsheet') {
      for (const sheet of ir.sheets) {
        const page = makePageCanvas();
        if (!page) return [];
        const { ctx } = page;
        ctx.textBaseline = 'top';

        ctx.fillStyle = '#1d4ed8';
        ctx.fillRect(margin, margin, 36, 4);
        ctx.font = '700 15px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = '#0f172a';
        ctx.fillText(sheet.name || ir.title, margin, margin + 12);

        let y = margin + 38;
        const colCount = Math.max(1, Math.min(8, sheet.rows[0]?.length ?? 1));
        const colW = contentWidth / colCount;
        const rowH = 20;

        for (let r = 0; r < sheet.rows.length; r += 1) {
          if (y + rowH > maxY) break;
          const row = sheet.rows[r];
          const isHeader = r === 0;
          if (isHeader) {
            ctx.fillStyle = '#f1f5f9';
            ctx.fillRect(margin, y, contentWidth, rowH);
          }
          ctx.font = isHeader
            ? '600 9.5px system-ui, -apple-system, sans-serif'
            : '400 9.5px system-ui, -apple-system, sans-serif';
          ctx.fillStyle = isHeader ? '#0f172a' : '#334155';

          for (let c = 0; c < colCount; c += 1) {
            const cell = String(row[c] ?? '').slice(0, 22);
            ctx.fillText(cell, margin + c * colW + 5, y + 5, colW - 10);
          }
          if (settings.showGridlines) {
            ctx.strokeStyle = '#e2e8f0';
            ctx.lineWidth = 0.8;
            ctx.strokeRect(margin, y, contentWidth, rowH);
          }
          y += rowH;
        }
        pages.push(page);
      }
    } else {
      // FlowDocumentIR: DOCX, ODT, MD, HTML, RTF, TXT
      const firstPage = makePageCanvas();
      if (!firstPage) return [];
      let currentPage = firstPage;
      pages.push(currentPage);
      let y = margin;

      const ensureSpace = (needed: number) => {
        if (y + needed > maxY) {
          const next = makePageCanvas();
          if (next) {
            currentPage = next;
            pages.push(currentPage);
            y = margin;
          }
        }
      };

      const { ctx: firstCtx } = currentPage;
      firstCtx.fillStyle = '#1d4ed8';
      firstCtx.fillRect(margin, y, 42, 4);
      y += 14;

      for (const block of ir.blocks) {
        const ctx = currentPage.ctx;
        ctx.textBaseline = 'top';

        if (block.type === 'heading') {
          const size = block.level === 1 ? 18 : block.level === 2 ? 14 : 12;
          const lineH = size + 6;
          ctx.font = `700 ${size}px system-ui, -apple-system, sans-serif`;
          const lines = wrapCanvasText(ctx, block.text, contentWidth, 6);
          ensureSpace(lines.length * lineH + 10);
          const drawCtx = currentPage.ctx;
          drawCtx.textBaseline = 'top';
          drawCtx.font = `700 ${size}px system-ui, -apple-system, sans-serif`;
          drawCtx.fillStyle = '#0f172a';
          for (const line of lines) {
            drawCtx.fillText(line, margin, y);
            y += lineH;
          }
          y += 6;
        } else if (block.type === 'paragraph') {
          ctx.font = '400 11px system-ui, -apple-system, sans-serif';
          const lines = wrapCanvasText(ctx, block.text, contentWidth, 30);
          for (const line of lines) {
            ensureSpace(16);
            const drawCtx = currentPage.ctx;
            drawCtx.textBaseline = 'top';
            drawCtx.font = '400 11px system-ui, -apple-system, sans-serif';
            drawCtx.fillStyle = '#334155';
            drawCtx.fillText(line, margin, y);
            y += 15.5;
          }
          y += 7;
        } else if (block.type === 'bullet') {
          const indent = Math.min(3, block.indent ?? 0) * 14;
          ctx.font = '400 11px system-ui, -apple-system, sans-serif';
          const lines = wrapCanvasText(ctx, block.text, contentWidth - indent - 14, 15);
          lines.forEach((line, li) => {
            ensureSpace(16);
            const drawCtx = currentPage.ctx;
            drawCtx.textBaseline = 'top';
            drawCtx.font = '400 11px system-ui, -apple-system, sans-serif';
            if (li === 0) {
              drawCtx.fillStyle = '#1d4ed8';
              drawCtx.fillText('•', margin + indent, y);
            }
            drawCtx.fillStyle = '#334155';
            drawCtx.fillText(line, margin + indent + 12, y);
            y += 15;
          });
          y += 3;
        } else if (block.type === 'quote') {
          ctx.font = 'italic 11px system-ui, -apple-system, sans-serif';
          const lines = wrapCanvasText(ctx, block.text, contentWidth - 16, 15);
          const blockH = lines.length * 15 + 6;
          ensureSpace(blockH);
          const drawCtx = currentPage.ctx;
          drawCtx.fillStyle = '#cbd5e1';
          drawCtx.fillRect(margin, y, 3, blockH - 4);
          drawCtx.textBaseline = 'top';
          drawCtx.font = 'italic 11px system-ui, -apple-system, sans-serif';
          drawCtx.fillStyle = '#475569';
          for (const line of lines) {
            drawCtx.fillText(line, margin + 12, y);
            y += 15;
          }
          y += 8;
        } else if (block.type === 'code') {
          const codeLines = block.text.split('\n').slice(0, 12);
          const blockH = codeLines.length * 13 + 12;
          ensureSpace(blockH);
          const drawCtx = currentPage.ctx;
          drawCtx.fillStyle = '#f8fafc';
          drawCtx.fillRect(margin, y, contentWidth, blockH);
          drawCtx.strokeStyle = '#e2e8f0';
          drawCtx.strokeRect(margin, y, contentWidth, blockH);
          drawCtx.textBaseline = 'top';
          drawCtx.font = '400 9.5px ui-monospace, SFMono-Regular, monospace';
          drawCtx.fillStyle = '#1e293b';
          let cy = y + 6;
          for (const cl of codeLines) {
            drawCtx.fillText(cl.slice(0, 82), margin + 8, cy);
            cy += 13;
          }
          y += blockH + 8;
        } else if (block.type === 'table' && block.rows.length > 0) {
          const colCount = Math.max(1, Math.min(6, block.rows[0].length));
          const colW = contentWidth / colCount;
          const rowH = 19;
          for (let r = 0; r < block.rows.length; r += 1) {
            ensureSpace(rowH);
            const drawCtx = currentPage.ctx;
            const isHeader = r === 0;
            if (isHeader) {
              drawCtx.fillStyle = '#f1f5f9';
              drawCtx.fillRect(margin, y, contentWidth, rowH);
            }
            drawCtx.strokeStyle = '#e2e8f0';
            drawCtx.lineWidth = 0.8;
            drawCtx.strokeRect(margin, y, contentWidth, rowH);
            drawCtx.textBaseline = 'top';
            drawCtx.font = isHeader
              ? '600 9.5px system-ui, -apple-system, sans-serif'
              : '400 9.5px system-ui, -apple-system, sans-serif';
            drawCtx.fillStyle = isHeader ? '#0f172a' : '#334155';
            for (let c = 0; c < colCount; c += 1) {
              const cell = String(block.rows[r][c] ?? '').slice(0, 26);
              drawCtx.fillText(cell, margin + c * colW + 5, y + 5, colW - 10);
            }
            y += rowH;
          }
          y += 10;
        } else if (block.type === 'hr') {
          ensureSpace(12);
          const drawCtx = currentPage.ctx;
          drawCtx.strokeStyle = '#e2e8f0';
          drawCtx.beginPath();
          drawCtx.moveTo(margin, y + 4);
          drawCtx.lineTo(width - margin, y + 4);
          drawCtx.stroke();
          y += 12;
        }
      }
    }

    const total = Math.max(pageCount, pages.length);
    return pages.map((p, idx) => finalizePage(p.canvas, p.ctx, idx + 1, total));
  } catch {
    return [];
  }
}

export async function convertDocumentBytesToPdf(
  bytes: Uint8Array,
  format: SupportedFormat,
  filename: string,
  settings: DocumentPdfSettings
): Promise<DocumentConversionOutput> {
  const ir = await parseDocumentToIR(bytes, format, filename);
  const { summary } = summarizeDocumentIR(ir);

  let pdfBytes: Uint8Array;
  if (ir.kind === 'spreadsheet') {
    pdfBytes = await renderSpreadsheetToPdf(ir, settings);
  } else if (ir.kind === 'slides') {
    pdfBytes = await renderSlideDeckToPdf(ir, settings);
  } else {
    pdfBytes = await renderFlowToPdf(ir, settings);
  }

  const loaded = await PDFDocument.load(pdfBytes);
  const pageCount = loaded.getPageCount();
  const pagePreviewUrls = renderDocumentPreviewPages(ir, pageCount, settings);

  return {
    pdfBytes,
    pageCount,
    structureSummary: summary,
    pagePreviewUrls: pagePreviewUrls.length > 0 ? pagePreviewUrls : undefined,
  };
}

export async function inspectDocumentBytes(
  bytes: Uint8Array,
  format: SupportedFormat,
  filename: string
): Promise<{ structureSummary: string; estimatedPages: number }> {
  const ir = await parseDocumentToIR(bytes, format, filename);
  const { summary, estimatedPages } = summarizeDocumentIR(ir);
  return { structureSummary: summary, estimatedPages };
}

/**
 * Generates a realistic multi-app sample set of genuine binary Office, LibreOffice, and Markdown
 * documents (.docx, .xlsx, .pptx, .odt, .md) in memory so users can test universal PDF conversion immediately.
 */
export async function createSampleOfficeFiles(): Promise<File[]> {
  // 1. Real OOXML Word document (.docx)
  const docxZip = new JSZip();
  docxZip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8"?>
    <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Default Extension="xml" ContentType="application/xml"/>
      <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
    </Types>`
  );
  docxZip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8"?>
    <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
      <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
    </Relationships>`
  );
  docxZip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body>
        <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Q4 Product Rollout Specification</w:t></w:r></w:p>
        <w:p><w:r><w:t>Prepared for executive review across engineering, design, and studio operations. This genuine Word DOCX archive converts cleanly into selectable vector PDF text.</w:t></w:r></w:p>
        <w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t>Key Deliverables</w:t></w:r></w:p>
        <w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Universal client-side conversion for Office and OpenDocument files</w:t></w:r></w:p>
        <w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Zero-upload privacy guarantee with instant PDF pagination</w:t></w:r></w:p>
        <w:tbl>
          <w:tr><w:tc><w:p><w:r><w:t>Phase</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Owner</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Target Date</w:t></w:r></w:p></w:tc></w:tr>
          <w:tr><w:tc><w:p><w:r><w:t>Parser Engine</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Core Systems</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Dec 05</w:t></w:r></w:p></w:tc></w:tr>
          <w:tr><w:tc><w:p><w:r><w:t>Print QA &amp; Release</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Studio Ops</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Dec 14</w:t></w:r></w:p></w:tc></w:tr>
        </w:tbl>
      </w:body>
    </w:document>`
  );
  const docxBytes = await docxZip.generateAsync({ type: 'uint8array' });
  const docxFile = new File([new Uint8Array(docxBytes)], 'executive-project-brief.docx', {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });

  // 2. Real Multi-Sheet Excel Workbook (.xlsx)
  const wb = XLSX.utils.book_new();
  const budgetSheet = XLSX.utils.aoa_to_sheet([
    ['Department', 'Category', 'Q3 Actual', 'Q4 Budget', 'Variance', 'Status'],
    ['Engineering', 'Cloud Infrastructure', '$18,400', '$19,000', '+3.3%', 'Approved'],
    ['Design Studio', 'Type Licenses & Paper', '$4,200', '$4,800', '+14.3%', 'Approved'],
    ['Operations', 'Security & Audits', '$6,500', '$6,200', '-4.6%', 'On Track'],
    ['Marketing', 'Launch Campaigns', '$11,000', '$12,500', '+13.6%', 'In Review'],
    ['Total', 'All Departments', '$40,100', '$42,500', '+6.0%', 'Balanced'],
  ]);
  const teamSheet = XLSX.utils.aoa_to_sheet([
    ['Team Member', 'Role', 'Location', 'Allocation'],
    ['A. Menon', 'Principal Architect', 'Bengaluru', '100%'],
    ['L. Chen', 'Document Systems Lead', 'Toronto', '100%'],
    ['M. Rossi', 'Print Design Director', 'Milan', '80%'],
  ]);
  XLSX.utils.book_append_sheet(wb, budgetSheet, 'Q4 Budget');
  XLSX.utils.book_append_sheet(wb, teamSheet, 'Team Roster');
  const xlsxArray = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  const xlsxFile = new File([new Uint8Array(xlsxArray)], 'quarterly-budget-sheet.xlsx', {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  // 3. Real 3-Slide PowerPoint Deck (.pptx)
  const pptxZip = new JSZip();
  pptxZip.file(
    'ppt/slides/slide1.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
    <p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
      <p:cSld><p:spTree>
        <p:sp><p:nvSpPr><p:nvPr><p:ph type="ctrTitle"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>FolioBind 2026 Product Roadmap</a:t></a:r></a:p></p:txBody></p:sp>
        <p:sp><p:txBody>
          <a:p><a:r><a:t>Universal client-side document conversion, compression, and PDF merging</a:t></a:r></a:p>
          <a:p><a:r><a:t>Supports Microsoft Office, LibreOffice, Google Workspace exports, and web markup</a:t></a:r></a:p>
        </p:txBody></p:sp>
      </p:spTree></p:cSld>
    </p:sld>`
  );
  pptxZip.file(
    'ppt/slides/slide2.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
    <p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
      <p:cSld><p:spTree>
        <p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>Quarterly Performance Highlights</a:t></a:r></a:p></p:txBody></p:sp>
        <p:sp><p:txBody>
          <a:p><a:r><a:t>100% browser-local processing with zero external server uploads</a:t></a:r></a:p>
          <a:p><a:pPr lvl="1"/><a:r><a:t>Average PDF compression reduction of 55% to 88% on image-heavy decks</a:t></a:r></a:p>
          <a:p><a:r><a:t>Automatic landscape orientation for slide decks and wide financial sheets</a:t></a:r></a:p>
        </p:txBody></p:sp>
      </p:spTree></p:cSld>
    </p:sld>`
  );
  pptxZip.file(
    'ppt/slides/slide3.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
    <p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
      <p:cSld><p:spTree>
        <p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>Next Milestones &amp; Sign-Off</a:t></a:r></a:p></p:txBody></p:sp>
        <p:sp><p:txBody>
          <a:p><a:r><a:t>Finalize multi-format PDF export validation across desktop and mobile</a:t></a:r></a:p>
          <a:p><a:r><a:t>Ship unified Converter, Combiner, and Compressor workflow</a:t></a:r></a:p>
        </p:txBody></p:sp>
      </p:spTree></p:cSld>
    </p:sld>`
  );
  const pptxBytes = await pptxZip.generateAsync({ type: 'uint8array' });
  const pptxFile = new File([new Uint8Array(pptxBytes)], 'product-launch-deck.pptx', {
    type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  });

  // 4. Real LibreOffice Writer (.odt)
  const odtZip = new JSZip();
  odtZip.file('mimetype', 'application/vnd.oasis.opendocument.text');
  odtZip.file(
    'content.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
    <office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0">
      <office:body><office:text>
        <text:h text:outline-level="1">LibreOffice Studio Review Notes</text:h>
        <text:p>This OpenDocument Text (.odt) archive demonstrates direct client-side conversion from LibreOffice Writer without server dependencies.</text:p>
        <text:h text:outline-level="2">Action Items</text:h>
        <text:list>
          <text:list-item><text:p>Confirm A4 and US Letter page margins for client distribution.</text:p></text:list-item>
          <text:list-item><text:p>Merge converted Writer notes with Excel budget tables into one PDF packet.</text:p></text:list-item>
        </text:list>
      </office:text></office:body>
    </office:document-content>`
  );
  const odtBytes = await odtZip.generateAsync({ type: 'uint8array' });
  const odtFile = new File([new Uint8Array(odtBytes)], 'libreoffice-meeting-notes.odt', {
    type: 'application/vnd.oasis.opendocument.text',
  });

  // 5. Markdown Technical Note (.md)
  const mdContent = `# Document Pipeline Notes

All local files convert directly into selectable vector PDF pages.

## Supported Families

- Microsoft Office: Word (DOCX), Excel (XLSX, XLS, CSV), PowerPoint (PPTX)
- LibreOffice & OpenDocument: Writer (ODT), Calc (ODS), Impress (ODP)
- Text & Web Markup: Markdown (MD), HTML, Rich Text (RTF), Plain Text (TXT)

| Format | Default Orientation | Engine |
| --- | --- | --- |
| DOCX / ODT | Portrait | Flow Text Renderer |
| XLSX / ODS | Auto Landscape (6+ cols) | Multi-Sheet Table Renderer |
| PPTX / ODP | Landscape | Slide Deck Renderer |
`;
  const mdFile = new File([mdContent], 'architecture-readme.md', {
    type: 'text/markdown',
  });

  return [docxFile, xlsxFile, pptxFile, odtFile, mdFile];
}

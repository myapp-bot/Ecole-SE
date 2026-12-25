import DOMPurify from 'dompurify';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { extractEpubCoverBlob, parseEpubBuffer } from './epub';
import type { ParsedEpubBook, ParsedEpubChapter, ParsedTocEntry } from './types';

// Bundle the PDF.js worker locally for 100% offline PWA / Capacitor APK reading
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export type SupportedEbookFormat = 'epub' | 'pdf' | 'txt' | 'md' | 'html' | 'fb2';

export const SUPPORTED_EBOOK_EXTENSIONS = '.epub,.pdf,.txt,.md,.markdown,.html,.htm,.fb2';

export const EBOOK_FORMAT_META: Record<
  SupportedEbookFormat,
  { label: string; category: string }
> = {
  epub: { label: 'EPUB', category: 'EPUB importé' },
  pdf: { label: 'PDF', category: 'PDF importé' },
  txt: { label: 'TXT', category: 'TXT importé' },
  md: { label: 'MD', category: 'Markdown importé' },
  html: { label: 'HTML', category: 'HTML importé' },
  fb2: { label: 'FB2', category: 'FB2 importé' },
};

const FORMAT_KEY_PREFIX = 'ese_book_fmt_';

export function getBookFormatFromName(filename: string): SupportedEbookFormat | null {
  const lower = filename.toLowerCase().trim();
  if (lower.endsWith('.epub')) return 'epub';
  if (lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.txt')) return 'txt';
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'md';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.fb2')) return 'fb2';
  return null;
}

export function inferFormatFromCategory(category?: string): SupportedEbookFormat {
  const c = (category || '').toLowerCase();
  if (c.includes('pdf')) return 'pdf';
  if (c.includes('txt')) return 'txt';
  if (c.includes('markdown') || c.includes('md')) return 'md';
  if (c.includes('html')) return 'html';
  if (c.includes('fb2')) return 'fb2';
  return 'epub';
}

export function saveBookFormat(bookId: string, format: SupportedEbookFormat): void {
  try {
    localStorage.setItem(`${FORMAT_KEY_PREFIX}${bookId}`, format);
  } catch {
    // ignore
  }
}

export function loadBookFormat(bookId: string, fallbackCategory?: string): SupportedEbookFormat {
  try {
    const saved = localStorage.getItem(`${FORMAT_KEY_PREFIX}${bookId}`) as SupportedEbookFormat | null;
    if (saved && saved in EBOOK_FORMAT_META) return saved;
  } catch {
    // ignore
  }
  return inferFormatFromCategory(fallbackCategory);
}

export function deleteBookFormat(bookId: string): void {
  try {
    localStorage.removeItem(`${FORMAT_KEY_PREFIX}${bookId}`);
  } catch {
    // ignore
  }
}

function stripExtension(filename: string): string {
  return filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Livre importé';
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeBookHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'svg'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'style'],
    ADD_ATTR: ['id', 'name', 'data-epub-href'],
  });
}

function paragraphsToHtml(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((p) => p.replace(/\n/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((p) => p.length > 0)
    .map((p) => `<p>${escapeHtml(p)}</p>`)
    .join('\n');
}

function inlineMarkdownToHtml(line: string): string {
  let out = escapeHtml(line);
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  return out;
}

function markdownSectionToHtml(md: string): string {
  const lines = md.split(/\r?\n/);
  const htmlParts: string[] = [];
  let inList = false;
  let paraBuffer: string[] = [];

  const flushPara = () => {
    if (paraBuffer.length > 0) {
      htmlParts.push(`<p>${inlineMarkdownToHtml(paraBuffer.join(' '))}</p>`);
      paraBuffer = [];
    }
  };
  const closeList = () => {
    if (inList) {
      htmlParts.push('</ul>');
      inList = false;
    }
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flushPara();
      closeList();
      continue;
    }
    if (/^(-{3,}|\*{3,})$/.test(line)) {
      flushPara();
      closeList();
      htmlParts.push('<hr/>');
    } else if (line.startsWith('### ')) {
      flushPara();
      closeList();
      htmlParts.push(`<h3>${inlineMarkdownToHtml(line.slice(4))}</h3>`);
    } else if (line.startsWith('## ')) {
      flushPara();
      closeList();
      htmlParts.push(`<h2>${inlineMarkdownToHtml(line.slice(3))}</h2>`);
    } else if (line.startsWith('# ')) {
      flushPara();
      closeList();
      htmlParts.push(`<h1>${inlineMarkdownToHtml(line.slice(2))}</h1>`);
    } else if (line.startsWith('>')) {
      flushPara();
      closeList();
      htmlParts.push(`<blockquote><p>${inlineMarkdownToHtml(line.replace(/^>\s?/, ''))}</p></blockquote>`);
    } else if (/^[-*•]\s+/.test(line)) {
      flushPara();
      if (!inList) {
        htmlParts.push('<ul>');
        inList = true;
      }
      htmlParts.push(`<li>${inlineMarkdownToHtml(line.replace(/^[-*•]\s+/, ''))}</li>`);
    } else {
      closeList();
      paraBuffer.push(line);
    }
  }
  flushPara();
  closeList();
  return sanitizeBookHtml(htmlParts.join('\n'));
}

async function parsePdfBuffer(buffer: ArrayBuffer, fallbackTitle: string): Promise<ParsedEpubBook> {
  const dataCopy = new Uint8Array(buffer.slice(0));
  const loadingTask = pdfjsLib.getDocument({ data: dataCopy });
  const pdf = await loadingTask.promise;

  let title = fallbackTitle;
  let author = 'Auteur inconnu';
  let language = 'fr';
  try {
    const meta = await pdf.getMetadata();
    const info = (meta.info || {}) as Record<string, unknown>;
    if (typeof info.Title === 'string' && info.Title.trim().length > 1) {
      title = info.Title.trim().slice(0, 200);
    }
    if (typeof info.Author === 'string' && info.Author.trim().length > 1) {
      author = info.Author.trim().slice(0, 140);
    }
    if (typeof info.Language === 'string' && info.Language.trim().length >= 2) {
      language = info.Language.trim().slice(0, 16);
    }
  } catch {
    // ignore missing PDF metadata
  }

  const totalPages = pdf.numPages;
  if (totalPages === 0) {
    throw new Error('Ce fichier PDF ne contient aucune page lisible.');
  }

  // Group pages into comfortable reading chapters (or single page per chapter for short PDFs)
  const pageTexts: string[] = [];
  for (let p = 1; p <= totalPages; p += 1) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    const lines: string[] = [];
    let currentLine = '';
    let lastY: number | null = null;

    for (const item of tc.items) {
      if (!('str' in item)) continue;
      const textItem = item as { str: string; hasEOL?: boolean; transform?: number[] };
      const y = Array.isArray(textItem.transform) ? Math.round(textItem.transform[5]) : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 6) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = textItem.str;
      } else {
        currentLine += (currentLine && !currentLine.endsWith(' ') && !textItem.str.startsWith(' ') ? ' ' : '') + textItem.str;
      }
      if (textItem.hasEOL) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = '';
      }
      if (y !== null) lastY = y;
    }
    if (currentLine.trim()) lines.push(currentLine.trim());

    // Rejoin wrapped lines into readable paragraphs
    const rebuilt: string[] = [];
    let buf = '';
    for (const l of lines) {
      if (!l) continue;
      if (buf && (/[.!?:;»"']$/.test(buf) && /^[A-ZÉÈÊËÀÂÄÎÏÔÖÙÛÜ«—-]/.test(l))) {
        rebuilt.push(buf);
        buf = l;
      } else if (buf.endsWith('-')) {
        buf = buf.slice(0, -1) + l;
      } else {
        buf = buf ? `${buf} ${l}` : l;
      }
    }
    if (buf) rebuilt.push(buf);
    pageTexts.push(rebuilt.join('\n\n'));
  }

  // Try to read PDF outline / bookmarks recursively to split chapters cleanly
  interface OutlineMark { title: string; pageIndex: number; level: number }
  const marks: OutlineMark[] = [];
  try {
    const outline = await pdf.getOutline();
    type RawOutlineItem = NonNullable<typeof outline>[number];
    const walkOutline = async (items: RawOutlineItem[], level: number) => {
      for (const entry of items) {
        if (marks.length >= 160) break;
        try {
          if (entry.title) {
            let pageIdx = -1;
            if (typeof entry.dest === 'string') {
              const dest = await pdf.getDestination(entry.dest);
              if (Array.isArray(dest) && dest[0]) {
                pageIdx = await pdf.getPageIndex(dest[0] as Parameters<typeof pdf.getPageIndex>[0]);
              }
            } else if (Array.isArray(entry.dest) && entry.dest[0]) {
              pageIdx = await pdf.getPageIndex(entry.dest[0] as Parameters<typeof pdf.getPageIndex>[0]);
            }
            if (pageIdx >= 0 && pageIdx < totalPages) {
              marks.push({
                title: entry.title.trim().slice(0, 160),
                pageIndex: pageIdx,
                level: Math.min(3, level),
              });
            }
          }
          if (Array.isArray(entry.items) && entry.items.length > 0) {
            await walkOutline(entry.items, level + 1);
          }
        } catch {
          // ignore invalid bookmark
        }
      }
    };
    if (Array.isArray(outline)) {
      await walkOutline(outline, 0);
    }
  } catch {
    // ignore missing outline
  }

  marks.sort((a, b) => a.pageIndex - b.pageIndex);
  const topMarks = marks.filter((m, idx) => idx === 0 || m.pageIndex !== marks[idx - 1].pageIndex);

  const chapters: ParsedEpubChapter[] = [];
  const pageToChapter = new Map<number, number>();

  if (topMarks.length >= 2) {
    if (topMarks[0].pageIndex > 0) {
      const slice = pageTexts.slice(0, topMarks[0].pageIndex);
      const html = sanitizeBookHtml(
        slice
          .map((t, i) => `<h4 id="pdf-page-${i + 1}">Page ${i + 1}</h4>${paragraphsToHtml(t)}`)
          .join('\n')
      );
      const plain = slice.join('\n\n').replace(/\s+/g, ' ').trim();
      if (plain.length > 5) {
        const chIdx = chapters.length;
        for (let p = 0; p < topMarks[0].pageIndex; p += 1) pageToChapter.set(p, chIdx);
        chapters.push({ index: chIdx, title: 'Préliminaires', href: 'pdf-0', html, text: plain });
      }
    }
    for (let i = 0; i < topMarks.length; i += 1) {
      const start = topMarks[i].pageIndex;
      const end = i + 1 < topMarks.length ? topMarks[i + 1].pageIndex : totalPages;
      const slice = pageTexts.slice(start, end);
      const plain = slice.join('\n\n').replace(/\s+/g, ' ').trim();
      if (plain.length < 5) continue;
      const chIdx = chapters.length;
      for (let p = start; p < end; p += 1) pageToChapter.set(p, chIdx);
      const html = sanitizeBookHtml(
        slice
          .map(
            (t, offset) =>
              `<p id="pdf-page-${start + offset + 1}"><strong>Page ${start + offset + 1}</strong></p>${paragraphsToHtml(t)}`
          )
          .join('\n<hr/>\n')
      );
      chapters.push({
        index: chIdx,
        title: topMarks[i].title,
        href: `pdf-${start + 1}`,
        html,
        text: plain,
      });
    }
  } else {
    const groupSize = totalPages <= 10 ? 1 : totalPages <= 40 ? 4 : 8;
    for (let start = 0; start < totalPages; start += groupSize) {
      const end = Math.min(totalPages, start + groupSize);
      const slice = pageTexts.slice(start, end);
      const plain = slice.join('\n\n').replace(/\s+/g, ' ').trim();
      if (!plain) continue;
      const chIdx = chapters.length;
      for (let p = start; p < end; p += 1) pageToChapter.set(p, chIdx);
      const label =
        end - start === 1 ? `Page ${start + 1}` : `Pages ${start + 1} à ${end}`;
      const html = sanitizeBookHtml(
        slice
          .map((t, offset) =>
            groupSize === 1
              ? `<div id="pdf-page-${start + offset + 1}">${paragraphsToHtml(t)}</div>`
              : `<h3 id="pdf-page-${start + offset + 1}">Page ${start + offset + 1}</h3>${paragraphsToHtml(t)}`
          )
          .join('\n')
      );
      chapters.push({
        index: chIdx,
        title: label,
        href: `pdf-${start + 1}`,
        html,
        text: plain,
      });
    }
  }

  if (chapters.length === 0) {
    throw new Error(
      'Ce PDF semble être composé uniquement d’images scannées sans texte extractible.'
    );
  }

  const toc: ParsedTocEntry[] = [];
  for (const m of marks) {
    const chIdx = pageToChapter.get(m.pageIndex);
    if (chIdx !== undefined) {
      toc.push({
        label: m.title,
        chapterIndex: chIdx,
        anchor: `pdf-page-${m.pageIndex + 1}`,
        level: m.level,
      });
    }
  }

  return {
    title,
    author,
    language,
    chapters,
    toc: toc.length > 0 ? toc : chapters.map((c) => ({ label: c.title, chapterIndex: c.index, level: 0 })),
  };
}

function decodeTextBuffer(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: false }).decode(buffer);
  } catch {
    return new TextDecoder().decode(buffer);
  }
}

function parsePlainTextBuffer(buffer: ArrayBuffer, fallbackTitle: string): ParsedEpubBook {
  const raw = decodeTextBuffer(buffer).replace(/\r\n/g, '\n');
  const trimmed = raw.trim();
  if (!trimmed) throw new Error('Ce fichier texte est vide.');

  // Split by common chapter markers if present, otherwise chunk by ~12,000 chars
  const chapterRegex = /\n(?=(?:CHAPITRE|Chapitre|Chapter|PARTIE|Partie)\s+[IVXLCDM\d]+\b)/;
  const parts = trimmed.split(chapterRegex).map((p) => p.trim()).filter(Boolean);

  const chapters: ParsedEpubChapter[] = [];
  if (parts.length >= 2) {
    parts.forEach((part, idx) => {
      const firstLine = part.split('\n')[0]?.trim() || `Section ${idx + 1}`;
      chapters.push({
        index: idx,
        title: firstLine.slice(0, 120),
        href: `txt-${idx}`,
        html: sanitizeBookHtml(paragraphsToHtml(part)),
        text: part.replace(/\s+/g, ' ').trim(),
      });
    });
  } else {
    const chunkSize = 12000;
    for (let i = 0; i < trimmed.length; i += chunkSize) {
      let end = Math.min(trimmed.length, i + chunkSize);
      if (end < trimmed.length) {
        const paraBreak = trimmed.lastIndexOf('\n\n', end);
        if (paraBreak > i + chunkSize * 0.5) end = paraBreak;
      }
      const chunk = trimmed.slice(i, end).trim();
      if (!chunk) continue;
      chapters.push({
        index: chapters.length,
        title: trimmed.length <= chunkSize ? fallbackTitle : `Partie ${chapters.length + 1}`,
        href: `txt-${chapters.length}`,
        html: sanitizeBookHtml(paragraphsToHtml(chunk)),
        text: chunk.replace(/\s+/g, ' ').trim(),
      });
      if (end <= i) break;
    }
  }

  return { title: fallbackTitle, author: 'Auteur inconnu', language: 'fr', chapters };
}

function parseMarkdownBuffer(buffer: ArrayBuffer, fallbackTitle: string): ParsedEpubBook {
  const raw = decodeTextBuffer(buffer).replace(/\r\n/g, '\n').trim();
  if (!raw) throw new Error('Ce fichier Markdown est vide.');

  const h1Match = raw.match(/^#\s+(.+)$/m);
  const title = h1Match ? h1Match[1].trim().slice(0, 180) : fallbackTitle;

  const sections = raw.split(/\n(?=##?\s+)/).map((s) => s.trim()).filter(Boolean);
  const chapters: ParsedEpubChapter[] = sections.map((sec, idx) => {
    const first = sec.split('\n')[0]?.replace(/^#{1,3}\s+/, '').trim() || `Section ${idx + 1}`;
    const html = markdownSectionToHtml(sec);
    const plain = sec.replace(/[#>*_`]/g, '').replace(/\s+/g, ' ').trim();
    return {
      index: idx,
      title: first.slice(0, 150),
      href: `md-${idx}`,
      html,
      text: plain,
    };
  });

  if (chapters.length === 0) {
    throw new Error('Aucun contenu lisible dans ce fichier Markdown.');
  }

  return { title, author: 'Auteur inconnu', language: 'fr', chapters };
}

function parseHtmlBuffer(buffer: ArrayBuffer, fallbackTitle: string): ParsedEpubBook {
  const raw = decodeTextBuffer(buffer);
  const doc = new DOMParser().parseFromString(raw, 'text/html');
  const title = doc.querySelector('title')?.textContent?.trim() || fallbackTitle;
  const author =
    doc.querySelector('meta[name="author"]')?.getAttribute('content')?.trim() ||
    'Auteur inconnu';

  doc.querySelectorAll('script, style, nav, footer').forEach((el) => el.remove());
  const sanitized = sanitizeBookHtml(doc.body.innerHTML);
  const text = (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
  if (!text) throw new Error('Ce fichier HTML ne contient aucun texte lisible.');

  return {
    title,
    author,
    language: doc.documentElement.getAttribute('lang') || 'fr',
    chapters: [{ index: 0, title, href: 'html-0', html: sanitized, text }],
  };
}

function parseFb2Buffer(buffer: ArrayBuffer, fallbackTitle: string): ParsedEpubBook {
  const raw = decodeTextBuffer(buffer);
  const doc = new DOMParser().parseFromString(raw, 'application/xml');
  const title =
    doc.querySelector('title-info > book-title')?.textContent?.trim() || fallbackTitle;
  const firstName = doc.querySelector('title-info > author > first-name')?.textContent?.trim() || '';
  const lastName = doc.querySelector('title-info > author > last-name')?.textContent?.trim() || '';
  const author = `${firstName} ${lastName}`.trim() || 'Auteur inconnu';
  const language = doc.querySelector('title-info > lang')?.textContent?.trim() || 'fr';

  const sections = Array.from(doc.querySelectorAll('body > section'));
  const chapters: ParsedEpubChapter[] = [];

  if (sections.length === 0) {
    const bodyText = doc.querySelector('body')?.textContent?.trim() || '';
    if (!bodyText) throw new Error('Aucun chapitre lisible dans ce fichier FB2.');
    chapters.push({
      index: 0,
      title,
      href: 'fb2-0',
      html: sanitizeBookHtml(paragraphsToHtml(bodyText)),
      text: bodyText.replace(/\s+/g, ' ').trim(),
    });
  } else {
    sections.forEach((sec, idx) => {
      const secTitle =
        sec.querySelector(':scope > title')?.textContent?.replace(/\s+/g, ' ').trim() ||
        `Chapitre ${idx + 1}`;
      const paras = Array.from(sec.querySelectorAll('p, v, subtitle'));
      const html = sanitizeBookHtml(
        paras
          .map((p) => {
            const content = escapeHtml((p.textContent || '').trim());
            if (!content) return '';
            return p.tagName.toLowerCase() === 'subtitle'
              ? `<h3>${content}</h3>`
              : `<p>${content}</p>`;
          })
          .filter(Boolean)
          .join('\n')
      );
      const plain = paras.map((p) => (p.textContent || '').trim()).filter(Boolean).join(' ');
      if (!plain) return;
      chapters.push({
        index: chapters.length,
        title: secTitle.slice(0, 160),
        href: `fb2-${idx}`,
        html,
        text: plain,
      });
    });
  }

  if (chapters.length === 0) {
    throw new Error('Aucun chapitre lisible dans ce fichier FB2.');
  }

  return { title, author, language, chapters };
}

export async function parseEbookBuffer(
  buffer: ArrayBuffer,
  filenameOrTitle: string,
  explicitFormat?: SupportedEbookFormat
): Promise<{ parsed: ParsedEpubBook; format: SupportedEbookFormat }> {
  const format = explicitFormat || getBookFormatFromName(filenameOrTitle) || 'epub';
  const fallbackTitle = stripExtension(filenameOrTitle);

  switch (format) {
    case 'pdf':
      return { parsed: await parsePdfBuffer(buffer, fallbackTitle), format };
    case 'txt':
      return { parsed: parsePlainTextBuffer(buffer, fallbackTitle), format };
    case 'md':
      return { parsed: parseMarkdownBuffer(buffer, fallbackTitle), format };
    case 'html':
      return { parsed: parseHtmlBuffer(buffer, fallbackTitle), format };
    case 'fb2':
      return { parsed: parseFb2Buffer(buffer, fallbackTitle), format };
    case 'epub':
    default:
      return { parsed: await parseEpubBuffer(buffer), format: 'epub' };
  }
}

export async function extractEbookCoverBlob(
  buffer: ArrayBuffer,
  format: SupportedEbookFormat
): Promise<Blob | null> {
  if (format === 'epub') {
    return extractEpubCoverBlob(buffer);
  }
  if (format === 'pdf') {
    try {
      const dataCopy = new Uint8Array(buffer.slice(0));
      const pdf = await pdfjsLib.getDocument({ data: dataCopy }).promise;
      if (pdf.numPages < 1) return null;
      const page = await pdf.getPage(1);
      const viewport = page.getViewport({ scale: 1 });
      const targetWidth = 420;
      const scale = targetWidth / Math.max(1, viewport.width);
      const scaledViewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(scaledViewport.width);
      canvas.height = Math.round(scaledViewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      await page.render({ canvas, canvasContext: ctx, viewport: scaledViewport }).promise;
      return new Promise((resolve) => {
        canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.82);
      });
    } catch {
      return null;
    }
  }
  return null;
}

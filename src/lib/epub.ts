import JSZip from 'jszip';
import DOMPurify from 'dompurify';
import type { ParsedEpubBook, ParsedEpubChapter, ParsedTocEntry } from './types';

const IDB_NAME = 'ecole_saint_esprit_epub_v1';
const IDB_STORE = 'books';
const IDB_VERSION = 1;

function openEpubDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveEpubFile(bookId: string, data: ArrayBuffer): Promise<void> {
  const db = await openEpubDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(data, bookId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadEpubFile(bookId: string): Promise<ArrayBuffer | null> {
  const db = await openEpubDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(bookId);
    req.onsuccess = () => resolve((req.result as ArrayBuffer) || null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteEpubFile(bookId: string): Promise<void> {
  const db = await openEpubDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(bookId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getLocalBookIds(): Promise<string[]> {
  try {
    const db = await openEpubDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAllKeys();
      req.onsuccess = () => resolve((req.result || []).map(String));
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export function resolveZipPath(baseFile: string, relativeHref: string): string {
  const raw = relativeHref.split('#')[0].trim();
  let cleanHref = raw;
  try {
    cleanHref = decodeURIComponent(raw);
  } catch {
    // keep raw if malformed percent encoding
  }
  if (!cleanHref) return '';
  if (cleanHref.startsWith('/')) return cleanHref.slice(1);
  const parts = baseFile.split('/');
  parts.pop();
  const relParts = cleanHref.split('/');
  for (const seg of relParts) {
    if (seg === '.' || seg === '') continue;
    if (seg === '..') parts.pop();
    else parts.push(seg);
  }
  return parts.join('/');
}

function splitHrefAndAnchor(rawHref: string): { path: string; anchor: string } {
  const hashIdx = rawHref.indexOf('#');
  if (hashIdx === -1) return { path: rawHref.trim(), anchor: '' };
  return {
    path: rawHref.slice(0, hashIdx).trim(),
    anchor: rawHref.slice(hashIdx + 1).trim(),
  };
}

function safeMimeForImage(filename: string): string | null {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  return null;
}

function findZipEntry(zip: JSZip, targetPath: string): JSZip.JSZipObject | null {
  const exact = zip.file(targetPath);
  if (exact) return exact;
  const normalized = targetPath.replace(/\\/g, '/').toLowerCase();
  for (const name of Object.keys(zip.files)) {
    if (name.replace(/\\/g, '/').toLowerCase() === normalized) {
      return zip.files[name];
    }
  }
  return null;
}

interface RawTocItem {
  label: string;
  resolvedPath: string;
  anchor: string;
  level: number;
}

function extractTocEntries(doc: Document, basePath: string): RawTocItem[] {
  const out: RawTocItem[] = [];

  // NCX recursive navPoints
  const walkNavPoint = (np: Element, level: number) => {
    const label = np.querySelector(':scope > navLabel > text')?.textContent?.trim();
    const src = np.querySelector(':scope > content')?.getAttribute('src');
    if (label && src) {
      const { path, anchor } = splitHrefAndAnchor(src);
      const resolved = path ? resolveZipPath(basePath, path).toLowerCase() : basePath.toLowerCase();
      out.push({ label: label.slice(0, 180), resolvedPath: resolved, anchor, level });
    }
    const children = Array.from(np.children).filter((c) => c.localName === 'navPoint');
    for (const child of children) {
      walkNavPoint(child, Math.min(3, level + 1));
    }
  };

  const navMap = doc.querySelector('navMap');
  if (navMap) {
    const topPoints = Array.from(navMap.children).filter((c) => c.localName === 'navPoint');
    for (const np of topPoints) {
      walkNavPoint(np, 0);
    }
  }

  // Fallback / EPUB 3 nav xhtml
  if (out.length === 0) {
    const tocNav =
      doc.querySelector('nav[epub\\:type="toc"], nav[role="doc-toc"], nav') || doc.body;
    if (tocNav) {
      const links = Array.from(tocNav.querySelectorAll('a[href]'));
      for (const link of links) {
        const label = link.textContent?.replace(/\s+/g, ' ').trim();
        const href = link.getAttribute('href');
        if (!label || !href || href.startsWith('http://') || href.startsWith('https://')) continue;
        const { path, anchor } = splitHrefAndAnchor(href);
        const resolved = path ? resolveZipPath(basePath, path).toLowerCase() : basePath.toLowerCase();
        // Count nested <ol>/<ul> ancestors to estimate level
        let depth = 0;
        let p = link.parentElement;
        while (p && p !== tocNav) {
          if (p.tagName.toLowerCase() === 'ol' || p.tagName.toLowerCase() === 'ul') depth += 1;
          p = p.parentElement;
        }
        out.push({
          label: label.slice(0, 180),
          resolvedPath: resolved,
          anchor,
          level: Math.max(0, Math.min(3, depth - 1)),
        });
      }
    }
  }

  return out;
}

export async function extractEpubCoverBlob(buffer: ArrayBuffer): Promise<Blob | null> {
  try {
    const zip = await JSZip.loadAsync(buffer);
    const parser = new DOMParser();
    const containerFile = findZipEntry(zip, 'META-INF/container.xml');
    if (!containerFile) return null;
    const containerXml = await containerFile.async('text');
    const containerDoc = parser.parseFromString(containerXml, 'application/xml');
    const opfPath = containerDoc.querySelector('rootfile')?.getAttribute('full-path');
    if (!opfPath) return null;
    const opfEntry = findZipEntry(zip, opfPath);
    if (!opfEntry) return null;
    const opfXml = await opfEntry.async('text');
    const opfDoc = parser.parseFromString(opfXml, 'application/xml');

    const items = Array.from(opfDoc.querySelectorAll('manifest > item'));
    let coverHref = '';

    // 1. EPUB 3 cover-image property
    const epub3Cover = items.find((i) =>
      (i.getAttribute('properties') || '').toLowerCase().split(/\s+/).includes('cover-image')
    );
    if (epub3Cover) coverHref = epub3Cover.getAttribute('href') || '';

    // 2. EPUB 2 <meta name="cover" content="cover-id" />
    if (!coverHref) {
      const metaCover = Array.from(opfDoc.querySelectorAll('metadata > meta')).find(
        (m) => (m.getAttribute('name') || '').toLowerCase() === 'cover'
      );
      const coverId = metaCover?.getAttribute('content');
      if (coverId) {
        const match = items.find((i) => i.getAttribute('id') === coverId);
        if (match) coverHref = match.getAttribute('href') || '';
      }
    }

    // 3. Fallback: manifest image whose id or href mentions "cover"
    if (!coverHref) {
      const fallback = items.find((i) => {
        const mt = (i.getAttribute('media-type') || '').toLowerCase();
        const id = (i.getAttribute('id') || '').toLowerCase();
        const href = (i.getAttribute('href') || '').toLowerCase();
        return mt.startsWith('image/') && (id.includes('cover') || href.includes('cover'));
      });
      if (fallback) coverHref = fallback.getAttribute('href') || '';
    }

    if (!coverHref) return null;
    const imgPath = resolveZipPath(opfPath, coverHref);
    const mime = safeMimeForImage(imgPath);
    const zipObj = mime ? findZipEntry(zip, imgPath) : null;
    if (!zipObj || !mime) return null;
    const u8 = await zipObj.async('uint8array');
    const copy = new Uint8Array(u8.byteLength);
    copy.set(u8);
    return new Blob([copy.buffer], { type: mime });
  } catch {
    return null;
  }
}

export async function parseEpubBuffer(buffer: ArrayBuffer): Promise<ParsedEpubBook> {
  const zip = await JSZip.loadAsync(buffer);
  const parser = new DOMParser();

  // 1. Read META-INF/container.xml
  const containerFile = findZipEntry(zip, 'META-INF/container.xml');
  if (!containerFile) {
    throw new Error('Fichier EPUB invalide : META-INF/container.xml introuvable.');
  }
  const containerXml = await containerFile.async('text');
  const containerDoc = parser.parseFromString(containerXml, 'application/xml');
  const rootfileEl = containerDoc.querySelector('rootfile');
  const opfPath = rootfileEl?.getAttribute('full-path');
  if (!opfPath) {
    throw new Error('Fichier EPUB invalide : chemin du paquet OPF introuvable.');
  }

  // 2. Read OPF file
  const opfEntry = findZipEntry(zip, opfPath);
  if (!opfEntry) {
    throw new Error('Fichier EPUB invalide : paquet OPF introuvable.');
  }
  const opfXml = await opfEntry.async('text');
  const opfDoc = parser.parseFromString(opfXml, 'application/xml');

  const getMeta = (localName: string): string => {
    const els = opfDoc.getElementsByTagName('*');
    for (let i = 0; i < els.length; i += 1) {
      if (els[i].localName?.toLowerCase() === localName) {
        const txt = els[i].textContent?.trim();
        if (txt) return txt;
      }
    }
    return '';
  };

  const title = getMeta('title') || 'Livre sans titre';
  const author = getMeta('creator') || 'Auteur inconnu';
  const language = getMeta('language') || 'fr';

  // 3. Build manifest map
  const manifest = new Map<string, { href: string; mediaType: string; properties: string }>();
  const items = Array.from(opfDoc.querySelectorAll('manifest > item'));
  for (const item of items) {
    const id = item.getAttribute('id');
    const href = item.getAttribute('href');
    const mediaType = item.getAttribute('media-type') || '';
    const properties = item.getAttribute('properties') || '';
    if (id && href) {
      manifest.set(id, { href, mediaType, properties });
    }
  }

  // 4. Optional TOC titles & structured entries from NCX or EPUB3 nav
  const tocTitles = new Map<string, string>();
  const rawTocItems: RawTocItem[] = [];
  for (const [, entry] of manifest) {
    if (
      entry.mediaType.includes('dtbncx') ||
      entry.href.toLowerCase().endsWith('.ncx') ||
      entry.properties.includes('nav')
    ) {
      const tocPath = resolveZipPath(opfPath, entry.href);
      const tocFile = findZipEntry(zip, tocPath);
      if (tocFile) {
        try {
          const tocText = await tocFile.async('text');
          const mime = entry.href.toLowerCase().endsWith('.ncx')
            ? 'application/xml'
            : 'text/html';
          const tocDoc = parser.parseFromString(tocText, mime);
          const extracted = extractTocEntries(tocDoc, tocPath);
          if (rawTocItems.length === 0 && extracted.length > 0) {
            rawTocItems.push(...extracted);
          }
          for (const item of extracted) {
            if (!tocTitles.has(item.resolvedPath)) {
              tocTitles.set(item.resolvedPath, item.label);
            }
          }
        } catch {
          // Ignore malformed TOC gracefully
        }
      }
    }
  }

  // 5. Read spine chapters
  const spineRefs = Array.from(opfDoc.querySelectorAll('spine > itemref'));
  const chapters: ParsedEpubChapter[] = [];

  for (const ref of spineRefs) {
    const idref = ref.getAttribute('idref');
    if (!idref) continue;
    const item = manifest.get(idref);
    if (!item) continue;
    if (
      !item.mediaType.includes('html') &&
      !item.href.toLowerCase().match(/\.(xhtml|html|htm)$/)
    ) {
      continue;
    }

    const chapterPath = resolveZipPath(opfPath, item.href);
    const chapterFile = findZipEntry(zip, chapterPath);
    if (!chapterFile) continue;

    const rawHtml = await chapterFile.async('text');
    const htmlDoc = parser.parseFromString(rawHtml, 'text/html');
    const body = htmlDoc.body;
    if (!body) continue;

    // Remove script/style/iframe/object before sanitizing
    body
      .querySelectorAll('script, style, iframe, object, embed, noscript, link, meta')
      .forEach((el) => el.remove());

    // Inline safe raster images from the zip
    const imgs = Array.from(body.querySelectorAll('img'));
    for (const img of imgs) {
      const src = img.getAttribute('src');
      if (!src) {
        img.remove();
        continue;
      }
      if (src.startsWith('http://') || src.startsWith('https://')) {
        img.setAttribute('referrerpolicy', 'no-referrer');
        continue;
      }
      const imgPath = resolveZipPath(chapterPath, src);
      const mime = safeMimeForImage(imgPath);
      const imgZip = mime ? findZipEntry(zip, imgPath) : null;
      if (imgZip && mime) {
        try {
          const base64 = await imgZip.async('base64');
          img.setAttribute('src', `data:${mime};base64,${base64}`);
        } catch {
          img.remove();
        }
      } else {
        img.remove();
      }
    }

    // Rewrite internal links cleanly as data-epub-href so in-book TOC / footnotes navigate inside reader
    body.querySelectorAll('a').forEach((a) => {
      const href = (a.getAttribute('href') || '').trim();
      if (!href) return;
      if (href.startsWith('https://') || href.startsWith('http://')) {
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
      } else {
        const { path, anchor } = splitHrefAndAnchor(href);
        const resolved = path ? resolveZipPath(chapterPath, path) : chapterPath;
        const target = anchor ? `${resolved}#${anchor}` : resolved;
        a.removeAttribute('href');
        a.setAttribute('data-epub-href', target);
        a.setAttribute('role', 'button');
        a.setAttribute('tabindex', '0');
      }
    });

    const sanitizedHtml = DOMPurify.sanitize(body.innerHTML, {
      FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'svg'],
      FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'style'],
      ADD_ATTR: ['data-epub-href', 'id', 'name', 'role', 'tabindex', 'referrerpolicy'],
    });

    const plainText = (body.textContent || '').replace(/\s+/g, ' ').trim();

    if (plainText.length < 10 && !sanitizedHtml.includes('<img')) {
      continue;
    }

    const headingText = body.querySelector('h1, h2, h3')?.textContent?.trim();
    const tocLabel = tocTitles.get(chapterPath.toLowerCase());
    const chapterTitle = (
      tocLabel ||
      headingText ||
      `Section ${chapters.length + 1}`
    ).slice(0, 180);

    chapters.push({
      index: chapters.length,
      title: chapterTitle,
      href: chapterPath,
      html: sanitizedHtml,
      text: plainText,
    });
  }

  if (chapters.length === 0) {
    throw new Error("Aucun chapitre lisible n'a été trouvé dans ce fichier EPUB.");
  }

  // Resolve full TOC entries onto actual chapters
  const chapterIndexByPath = new Map<string, number>();
  for (const ch of chapters) {
    const norm = ch.href.toLowerCase();
    chapterIndexByPath.set(norm, ch.index);
    const base = norm.split('/').pop() || norm;
    if (!chapterIndexByPath.has(base)) chapterIndexByPath.set(base, ch.index);
  }

  const toc: ParsedTocEntry[] = [];
  for (const raw of rawTocItems) {
    const base = raw.resolvedPath.split('/').pop() || raw.resolvedPath;
    const chIdx =
      chapterIndexByPath.get(raw.resolvedPath) ?? chapterIndexByPath.get(base);
    if (chIdx !== undefined) {
      toc.push({
        label: raw.label,
        chapterIndex: chIdx,
        href: chapters[chIdx].href,
        anchor: raw.anchor || undefined,
        level: raw.level,
      });
    }
  }

  return {
    title,
    author,
    language,
    chapters,
    toc: toc.length > 0 ? toc : chapters.map((c) => ({ label: c.title, chapterIndex: c.index, href: c.href, level: 0 })),
  };
}

export interface BookSearchResult {
  chapterIndex: number;
  chapterTitle: string;
  snippet: string;
  count: number;
}

export function searchInBook(chapters: ParsedEpubChapter[], queryText: string): BookSearchResult[] {
  const q = queryText.trim().toLowerCase();
  if (q.length < 2) return [];

  const results: BookSearchResult[] = [];
  for (const ch of chapters) {
    const lower = ch.text.toLowerCase();
    let idx = lower.indexOf(q);
    if (idx === -1) continue;

    const start = Math.max(0, idx - 60);
    const end = Math.min(ch.text.length, idx + q.length + 100);
    const snippet =
      (start > 0 ? '…' : '') + ch.text.slice(start, end).trim() + (end < ch.text.length ? '…' : '');

    let count = 0;
    while (idx !== -1 && count < 50) {
      count += 1;
      idx = lower.indexOf(q, idx + q.length);
    }

    results.push({
      chapterIndex: ch.index,
      chapterTitle: ch.title,
      snippet,
      count,
    });
  }
  return results;
}

/**
 * Extracts a representative bounded excerpt across a book for global copyright-safe AI study.
 */
export function buildRepresentativeExcerpt(
  chapters: ParsedEpubChapter[],
  maxChars = 16000
): string {
  if (chapters.length === 0) return '';
  const perChapterBudget = Math.max(400, Math.floor(maxChars / Math.min(chapters.length, 10)));
  const step = Math.max(1, Math.floor(chapters.length / 10));
  const selected: string[] = [];
  let total = 0;

  for (let i = 0; i < chapters.length && total < maxChars; i += step) {
    const ch = chapters[i];
    const slice = ch.text.slice(0, perChapterBudget);
    const block = `[${ch.title}]\n${slice}`;
    selected.push(block);
    total += block.length;
  }

  return selected.join('\n\n').slice(0, maxChars);
}

/**
 * Highlights search text safely inside sanitized HTML without introducing XSS.
 */
export function highlightTextInSanitizedHtml(html: string, highlights: string[]): string {
  if (highlights.length === 0) return html;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let node = walker.nextNode();
  while (node) {
    textNodes.push(node as Text);
    node = walker.nextNode();
  }

  for (const h of highlights) {
    const needle = h.trim();
    if (needle.length < 4) continue;
    for (const tn of textNodes) {
      const value = tn.nodeValue || '';
      const idx = value.toLowerCase().indexOf(needle.toLowerCase());
      if (idx !== -1 && tn.parentNode) {
        const before = doc.createTextNode(value.slice(0, idx));
        const mark = doc.createElement('mark');
        mark.className = 'user-highlight-amber';
        mark.textContent = value.slice(idx, idx + needle.length);
        const after = doc.createTextNode(value.slice(idx + needle.length));
        const frag = doc.createDocumentFragment();
        frag.appendChild(before);
        frag.appendChild(mark);
        frag.appendChild(after);
        tn.parentNode.replaceChild(frag, tn);
        break;
      }
    }
  }

  return doc.body.innerHTML;
}

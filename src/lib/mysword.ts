import DOMPurify from 'dompurify';
import initSqlJs, { type Database } from 'sql.js';
import { CANONICAL_BOOKS } from './bible';

export type MySwordModuleKind = 'dictionary' | 'commentary';

export interface MySwordModuleMeta {
  id: string;
  kind: MySwordModuleKind;
  title: string;
  abbreviation: string;
  description: string;
  fileName: string;
  entryCount: number;
  importedAt: number;
  sizeBytes: number;
  hasImages?: boolean;
}

export interface MySwordDictEntry {
  word: string;
  wordNorm: string;
  data: string;
}

export interface MySwordCommentEntry {
  bookNumber: number; // App canonical bookNumber (10..730)
  chapter: number;
  fromVerse: number;
  toVerse: number;
  data: string;
}

export const BIBLE_DOWNLOAD_FOLDER_URL =
  'https://drive.google.com/drive/folders/11ELgfBrQfHBam8d5IUnzvBe9tpd6Orh-?usp=drive_link';

export const BUNDLED_EASTON_URL = '/assets/aistudio/eastons_d5859de2.txt';
export const BUNDLED_EASTON_ID = 'ms_bundled_easton_dict';

const DB_NAME = 'ecole_saint_esprit_mysword_v1';
const DB_VERSION = 1;
const META_STORE = 'meta';
const ENTRIES_STORE = 'entries';

let sqlPromise: Promise<Awaited<ReturnType<typeof initSqlJs>>> | null = null;

function getSql() {
  if (!sqlPromise) {
    sqlPromise = initSqlJs({
      locateFile: () => '/wasm/sql-wasm.wasm',
    }).catch((err) => {
      sqlPromise = null;
      throw err;
    });
  }
  return sqlPromise;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(ENTRIES_STORE)) {
        db.createObjectStore(ENTRIES_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB inaccessible.'));
  });
}

function normalizeWord(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * MySword uses 1..66 canonical Protestant book ordering.
 * Maps 1..66 directly onto our CANONICAL_BOOKS array (bookNumber 10..730).
 */
export function mySwordBookToCanonical(mySwordBook: number): number {
  const idx = Math.round(mySwordBook) - 1;
  if (idx >= 0 && idx < CANONICAL_BOOKS.length) {
    return CANONICAL_BOOKS[idx].bookNumber;
  }
  return CANONICAL_BOOKS[0].bookNumber;
}

function getTableNames(db: Database): string[] {
  const res = db.exec("SELECT name FROM sqlite_master WHERE type='table'");
  if (!res[0]) return [];
  return res[0].values.map((row) => String(row[0] || ''));
}

function findTable(tables: string[], candidates: string[]): string | null {
  const lowerMap = new Map(tables.map((t) => [t.toLowerCase(), t]));
  for (const c of candidates) {
    const found = lowerMap.get(c.toLowerCase());
    if (found) return found;
  }
  return null;
}

function getColumnNames(db: Database, table: string): string[] {
  const safeTable = table.replace(/"/g, '""');
  const res = db.exec(`PRAGMA table_info("${safeTable}")`);
  if (!res[0]) return [];
  return res[0].values.map((row) => String(row[1] || ''));
}

function pickColumn(cols: string[], candidates: string[]): string | null {
  const lowerMap = new Map(cols.map((c) => [c.toLowerCase(), c]));
  for (const cand of candidates) {
    const found = lowerMap.get(cand.toLowerCase());
    if (found) return found;
  }
  return null;
}

function readDetails(db: Database, tables: string[], fallbackTitle: string) {
  let title = fallbackTitle;
  let abbreviation = '';
  let description = '';

  const detailsTable = findTable(tables, ['Details', 'info', 'metadata']);
  if (detailsTable) {
    const safe = detailsTable.replace(/"/g, '""');
    const cols = getColumnNames(db, detailsTable);
    const titleCol = pickColumn(cols, ['Title', 'Description', 'Name']);
    const abbrCol = pickColumn(cols, ['Abbreviation', 'Abbr', 'ShortTitle']);
    const descCol = pickColumn(cols, ['Description', 'Comments', 'Information', 'About']);

    try {
      const res = db.exec(`SELECT * FROM "${safe}" LIMIT 1`);
      if (res[0] && res[0].values[0]) {
        const colList = res[0].columns;
        const row = res[0].values[0];
        const getVal = (name: string | null) => {
          if (!name) return '';
          const idx = colList.indexOf(name);
          return idx >= 0 && row[idx] != null ? String(row[idx]).trim() : '';
        };
        const t = getVal(titleCol);
        if (t) title = t.replace(/<[^>]+>/g, '').slice(0, 120);
        const a = getVal(abbrCol);
        if (a) abbreviation = a.replace(/<[^>]+>/g, '').slice(0, 24);
        const d = getVal(descCol);
        if (d) description = d.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 320);
      }
    } catch {
      // ignore metadata read errors
    }
  }

  if (!abbreviation) {
    abbreviation = title
      .replace(/[^A-Za-z0-9À-ÿ]/g, '')
      .slice(0, 8)
      .toUpperCase() || 'MOD';
  }

  return { title, abbreviation, description };
}

function escapeAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const SAFE_IMG_SRC_RE =
  /^(?:data:image\/(?:png|jpe?g|gif|webp|bmp|svg\+xml|x-png|pjpeg|avif)(?:;[^;,]+)*;base64,[A-Za-z0-9+/=_-]+|https?:\/\/[^\s"'<>]+)$/i;

export function normalizeImageSrc(rawSrc: string): string {
  const trimmed = (rawSrc || '').trim();
  if (/^data:image\//i.test(trimmed)) {
    return trimmed.replace(/\s+/g, '');
  }
  return trimmed;
}

export function isSafeImageSrc(rawSrc: string): boolean {
  return SAFE_IMG_SRC_RE.test(normalizeImageSrc(rawSrc));
}

let imgHookInstalled = false;
function ensureImageSanitizerHook() {
  if (imgHookInstalled) return;
  imgHookInstalled = true;
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'IMG') {
      const normalized = normalizeImageSrc(node.getAttribute('src') || '');
      if (!SAFE_IMG_SRC_RE.test(normalized)) {
        node.removeAttribute('src');
        node.parentNode?.removeChild(node);
      } else {
        node.setAttribute('src', normalized);
        if (/^data:/i.test(normalized)) {
          node.removeAttribute('loading');
        } else {
          node.setAttribute('loading', 'lazy');
        }
      }
    }
  });
}

function uint8ToBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  const chunk = 0x2000;
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, i + chunk);
    let s = '';
    for (let j = 0; j < slice.length; j += 1) {
      s += String.fromCharCode(slice[j]);
    }
    parts.push(s);
  }
  return btoa(parts.join(''));
}

function sniffImageMime(bytes: Uint8Array, nameHint = ''): string | null {
  if (bytes.length >= 4) {
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)
      return 'image/png';
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'image/gif';
    if (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes.length >= 12 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    ) {
      return 'image/webp';
    }
    if (bytes[0] === 0x42 && bytes[1] === 0x4d) return 'image/bmp';
  }
  const lower = nameHint.toLowerCase();
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  return null;
}

function registerImageKeyVariants(map: Map<string, string>, rawKey: string, dataUrl: string) {
  let clean = rawKey.replace(/\\/g, '/').trim();
  try {
    if (clean.includes('%')) clean = decodeURIComponent(clean);
  } catch {
    // ignore malformed encoding
  }
  const lower = clean.toLowerCase().replace(/^file:\/+/i, '').replace(/^\.?\//, '');
  if (!lower) return;
  const base = lower.split('/').pop() || lower;
  const noExt = base.replace(/\.[^.]+$/, '');
  const alnum = noExt.replace(/[^a-z0-9]/g, '');

  map.set(lower, dataUrl);
  map.set(base, dataUrl);
  if (noExt) map.set(noExt, dataUrl);
  if (alnum && alnum.length >= 2) map.set(`__alnum__${alnum}`, dataUrl);
}

function lookupImageMap(map: Map<string, string>, rawSrc: string): string | undefined {
  let clean = rawSrc.replace(/\\/g, '/').trim();
  try {
    if (clean.includes('%')) clean = decodeURIComponent(clean);
  } catch {
    // ignore
  }
  const lower = clean
    .toLowerCase()
    .replace(/^file:\/+/i, '')
    .replace(/^\.?\//, '')
    .split(/[?#]/)[0];
  const base = lower.split('/').pop() || lower;
  const noExt = base.replace(/\.[^.]+$/, '');
  const alnum = noExt.replace(/[^a-z0-9]/g, '');

  return (
    map.get(lower) ||
    map.get(base) ||
    map.get(noExt) ||
    (alnum ? map.get(`__alnum__${alnum}`) : undefined)
  );
}

function decodeCellToString(val: unknown, imageMap?: Map<string, string>): string {
  if (val == null) return '';
  if (val instanceof Uint8Array) {
    const mime = sniffImageMime(val);
    if (mime) {
      return `<img src="data:${mime};base64,${uint8ToBase64(val)}" alt="Illustration biblique" />`;
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(val).trim();
  }
  let s = String(val).trim();
  if (/<img\b/i.test(s)) {
    s = s.replace(
      /(<img\b[^>]*?\bsrc\s*=\s*)(?:(["'])([^"']+)\2|([^\s"'=<>`]+))([^>]*>)/gi,
      (full, prefix: string, quote: string | undefined, qSrc: string | undefined, uSrc: string | undefined, suffix: string) => {
        const rawSrc = (qSrc ?? uSrc ?? '').trim();
        if (!rawSrc) return full;
        if (/^data:image\//i.test(rawSrc)) {
          return `${prefix}"${normalizeImageSrc(rawSrc)}"${suffix}`;
        }
        if (/^https?:\/\//i.test(rawSrc)) {
          return quote ? full : `${prefix}"${rawSrc}"${suffix}`;
        }
        if (imageMap && imageMap.size > 0) {
          const resolved = lookupImageMap(imageMap, rawSrc);
          if (resolved) {
            return `${prefix}"${resolved}"${suffix}`;
          }
        }
        return full;
      }
    );
  }
  return s;
}

const SKIP_IMAGE_SCAN_TABLES = new Set([
  'details',
  'info',
  'metadata',
  'bible',
  'commentary',
  'commentaries',
  'comments',
  'comment',
  'dictionary',
  'entries',
  'lexicon',
  'topics',
  'sqlite_sequence',
  'sqlite_stat1',
]);

function buildEmbeddedImageMap(db: Database, tables: string[]): Map<string, string> {
  const map = new Map<string, string>();
  // Prioritize named image tables first, then inspect any remaining auxiliary tables
  const namedTables = tables.filter((t) =>
    /(image|picture|pic|media|resource|blob|photo|graphic|figure|file|illustrat)/i.test(t)
  );
  const otherTables = tables.filter(
    (t) => !namedTables.includes(t) && !SKIP_IMAGE_SCAN_TABLES.has(t.toLowerCase())
  );
  const candidates = [...namedTables, ...otherTables];

  for (const table of candidates) {
    const safe = table.replace(/"/g, '""');
    const cols = getColumnNames(db, table);
    if (cols.length === 0) continue;
    let nameCol = pickColumn(cols, ['Name', 'FileName', 'Filename', 'Key', 'ID', 'Id', 'Path', 'Title', 'ImgName']);
    let dataCol = pickColumn(cols, ['Data', 'Image', 'Picture', 'Pic', 'Content', 'Blob', 'Bytes', 'File', 'Value', 'ImgData']);

    if (!nameCol || !dataCol) {
      // Fallback: inspect up to 5 sample rows to infer BLOB column and key column
      try {
        const probe = db.exec(`SELECT * FROM "${safe}" LIMIT 5`);
        if (probe[0] && probe[0].values.length > 0) {
          const pCols = probe[0].columns;
          for (let ci = 0; ci < pCols.length; ci += 1) {
            const hasBlob = probe[0].values.some(
              (r) => r[ci] instanceof Uint8Array && (r[ci] as Uint8Array).length > 16
            );
            const hasName = probe[0].values.some(
              (r) => typeof r[ci] === 'string' && String(r[ci]).trim().length > 0
            );
            if (!dataCol && hasBlob) dataCol = pCols[ci];
            else if (!nameCol && hasName) nameCol = pCols[ci];
          }
          if (!nameCol && dataCol) {
            const fallbackCol = pCols.find((c) => c !== dataCol);
            if (fallbackCol) nameCol = fallbackCol;
          }
        }
      } catch {
        // ignore probe error
      }
    }

    if (!nameCol || !dataCol) continue;
    try {
      const stmt = db.prepare(
        `SELECT "${nameCol.replace(/"/g, '""')}", "${dataCol.replace(/"/g, '""')}" FROM "${safe}"`
      );
      while (stmt.step()) {
        const row = stmt.get();
        const rawName = row[0] != null ? String(row[0]).trim() : '';
        const rawData = row[1];
        if (!rawName || !(rawData instanceof Uint8Array) || rawData.length === 0) continue;
        const mime = sniffImageMime(rawData, rawName);
        if (!mime) continue;
        const dataUrl = `data:${mime};base64,${uint8ToBase64(rawData)}`;
        registerImageKeyVariants(map, rawName, dataUrl);
      }
      stmt.free();
    } catch {
      // skip unreadable auxiliary table
    }
  }
  return map;
}

function cleanRawMySwordMarkup(raw: string): string {
  // Replace MySword bracket tags / line breaks into clean HTML before sanitization
  let s = raw
    .replace(/\r\n/g, '\n')
    .replace(/<CM>/gi, '<br/><br/>')
    .replace(/<CL>/gi, '<br/>')
    .replace(/<CI>/gi, ' ')
    .replace(/<PI\d*>/gi, '<br/>')
    .replace(/<RF[^>]*>([\s\S]*?)<Rf>/gi, ' ($1) ')
    .replace(/<TS\d*>([\s\S]*?)<Ts>/gi, '<h4>$1</h4>')
    .replace(/<FI>([\s\S]*?)<Fi>/gi, '<em>$1</em>')
    .replace(/<FO>([\s\S]*?)<Fo>/gi, '<strong>$1</strong>')
    .replace(/<FR>([\s\S]*?)<Fr>/gi, '<span>$1</span>')
    .replace(/<W([HG]\d+)>/gi, ' [$1] ')
    .replace(/<RX\s+([^>]+)>/gi, ' ($1) ');

  // Convert internal MySword Bible references (#bBook.Chapter.Verse[-End]) into safe interactive spans
  s = s.replace(
    /<a\b[^>]*href=["']#b(\d{1,2})\.(\d{1,3})\.(\d{1,3})(?:-[\d.]+)?["'][^>]*>([\s\S]*?)<\/a>/gi,
    (_, b: string, c: string, v: string, label: string) =>
      `<span data-ms-bible="${b}.${c}.${v}">${label}</span>`
  );

  // Convert internal MySword commentary cross-references (#c...) into interactive spans
  s = s.replace(
    /<a\b[^>]*href=["']#c([^"'<>]+)["'][^>]*>([\s\S]*?)<\/a>/gi,
    (_, rawRef: string, label: string) => {
      const cleaned = rawRef.replace(/\s+/g, ' ').trim().slice(0, 120);
      if (!cleaned) return label;
      return `<span data-ms-cmt="${escapeAttr(cleaned)}">${label}</span>`;
    }
  );

  // Convert internal MySword dictionary cross-references (#dTerm) into safe interactive spans
  s = s.replace(
    /<a\b[^>]*href=["']#d([^"'<>]+)["'][^>]*>([\s\S]*?)<\/a>/gi,
    (_, rawTerm: string, label: string) => {
      const cleaned = rawTerm.replace(/\s+/g, ' ').trim().slice(0, 120);
      if (!cleaned) return label;
      return `<span data-ms-dict="${escapeAttr(cleaned)}">${label}</span>`;
    }
  );

  // Also convert bare inline xref links (<a ...>xref-2</a>) to clickable spans when href is relative/empty
  s = s.replace(
    /<a\b[^>]*href=["'](?:#|b)(\d{1,2})\.(\d{1,3})\.(\d{1,3})(?:-[\d.]+)?["'][^>]*>([\s\S]*?)<\/a>/gi,
    (_, b: string, c: string, v: string, label: string) =>
      `<span data-ms-bible="${b}.${c}.${v}">${label}</span>`
  );

  // Convert bare newlines to <br> if entry looks like plain text
  if (!/<(p|br|div|h[1-6]|li|ul|ol|img)\b/i.test(s) && s.includes('\n')) {
    s = s.replace(/\n/g, '<br/>');
  }
  return s;
}

const IMG_SRC_EXTRACT_RE =
  /<img\b[^>]*?\bsrc\s*=\s*(?:["']([^"']+)["']|([^\s"'=<>`]+))[^>]*>/gi;

export function hasImageMarkup(raw: string): boolean {
  return extractDataImageSrcs(raw, 1).length > 0;
}

export function extractDataImageSrcs(raw: string, max = 6): string[] {
  const out: string[] = [];
  const regex = new RegExp(IMG_SRC_EXTRACT_RE.source, 'gi');
  let match: RegExpExecArray | null = regex.exec(raw || '');
  while (match !== null && out.length < max) {
    const candidate = normalizeImageSrc(match[1] ?? match[2] ?? '');
    if (candidate && SAFE_IMG_SRC_RE.test(candidate) && !out.includes(candidate)) {
      out.push(candidate);
    }
    match = regex.exec(raw || '');
  }
  return out;
}

export function stripImagesFromHtml(raw: string): string {
  return (raw || '').replace(/<img\b[^>]*>/gi, '').trim();
}

export function isLikelyPictureModule(meta: MySwordModuleMeta): boolean {
  if (meta.hasImages) return true;
  const hay = `${meta.title} ${meta.fileName} ${meta.abbreviation}`.toLowerCase();
  return /(picture|image|illustrat|photo|atlas|map)/.test(hay);
}

export function sanitizeMySwordHtml(raw: string): string {
  ensureImageSanitizerHook();
  const prepared = cleanRawMySwordMarkup(raw || '');
  return DOMPurify.sanitize(prepared, {
    ALLOWED_TAGS: [
      'b',
      'strong',
      'i',
      'em',
      'u',
      'br',
      'p',
      'div',
      'span',
      'ul',
      'ol',
      'li',
      'h1',
      'h2',
      'h3',
      'h4',
      'blockquote',
      'hr',
      'sup',
      'sub',
      'table',
      'thead',
      'tbody',
      'tr',
      'th',
      'td',
      'img',
    ],
    ALLOWED_ATTR: ['data-ms-bible', 'data-ms-dict', 'data-ms-cmt', 'src', 'alt', 'title', 'loading'],
    ALLOW_DATA_ATTR: false,
  });
}

export function stripHtmlToPlainText(raw: string): string {
  const clean = sanitizeMySwordHtml(raw);
  return clean
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-4])>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface ImportMySwordOptions {
  fixedId?: string;
  overrideTitle?: string;
  overrideAbbreviation?: string;
  overrideDescription?: string;
}

export async function importMySwordFile(file: File): Promise<MySwordModuleMeta> {
  const buffer = await file.arrayBuffer();
  return importMySwordBytes(new Uint8Array(buffer), file.name, file.size);
}

export async function importMySwordFromUrl(
  url: string,
  fileName: string,
  options?: ImportMySwordOptions
): Promise<MySwordModuleMeta> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Impossible de charger le module intégré (HTTP ${res.status}).`);
  }
  const buffer = await res.arrayBuffer();
  return importMySwordBytes(new Uint8Array(buffer), fileName, buffer.byteLength, options);
}

export async function importMySwordBytes(
  bytes: Uint8Array,
  fileName: string,
  sizeBytes: number,
  options?: ImportMySwordOptions
): Promise<MySwordModuleMeta> {
  // Verify SQLite header ("SQLite format 3\0")
  const header = new TextDecoder().decode(bytes.slice(0, 15));
  if (!header.startsWith('SQLite format 3')) {
    throw new Error(
      'Ce fichier n’est pas une base SQLite MySword valide (.dct.mybible ou .cmt.mybible).'
    );
  }

  const SQL = await getSql();
  const db = new SQL.Database(bytes);
  try {
    const tables = getTableNames(db);
    const lowerFile = fileName.toLowerCase();
    const baseName = fileName
      .replace(/\.(dct|cmt|bbl)\.mybible$/i, '')
      .replace(/\.(mybible|dct|cmt|sqlite3?|db|txt)$/i, '')
      .replace(/[_-]+/g, ' ')
      .trim();

    const details = readDetails(db, tables, baseName || 'Module MySword');
    const finalTitle = options?.overrideTitle || details.title;
    const finalAbbreviation = options?.overrideAbbreviation || details.abbreviation;
    const finalDescription = options?.overrideDescription ?? details.description;

    const dictTable = findTable(tables, ['Dictionary', 'Entries', 'Lexicon', 'Topics']);
    const cmtTable = findTable(tables, ['Bible', 'Commentary', 'Commentaries', 'Comments', 'Comment']);
    const imageMap = buildEmbeddedImageMap(db, tables);

    let detectedKind: MySwordModuleKind | null = null;
    if (lowerFile.includes('.cmt')) {
      detectedKind = cmtTable ? 'commentary' : dictTable ? 'dictionary' : null;
    } else if (lowerFile.includes('.dct')) {
      detectedKind = dictTable ? 'dictionary' : cmtTable ? 'commentary' : null;
    } else if (dictTable && !cmtTable) {
      detectedKind = 'dictionary';
    } else if (cmtTable && !dictTable) {
      detectedKind = 'commentary';
    } else if (dictTable) {
      detectedKind = 'dictionary';
    } else if (cmtTable) {
      detectedKind = 'commentary';
    }

    if (!detectedKind) {
      throw new Error(
        'Structure MySword non reconnue. Tables trouvées : ' + (tables.join(', ') || 'aucune')
      );
    }

    const id =
      options?.fixedId ||
      `ms_${detectedKind}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    if (detectedKind === 'dictionary' && dictTable) {
      const safe = dictTable.replace(/"/g, '""');
      const cols = getColumnNames(db, dictTable);
      const wordCol = pickColumn(cols, ['word', 'topic', 'term', 'key', 'title', 'id']);
      const dataCol = pickColumn(cols, ['data', 'definition', 'content', 'text', 'body', 'entry']);
      if (!wordCol || !dataCol) {
        throw new Error(
          `Colonnes attendues introuvables dans la table ${dictTable} (${cols.join(', ')}).`
        );
      }

      const safeWord = wordCol.replace(/"/g, '""');
      const safeData = dataCol.replace(/"/g, '""');
      const stmt = db.prepare(`SELECT "${safeWord}", "${safeData}" FROM "${safe}"`);
      const entries: MySwordDictEntry[] = [];
      let foundImages = false;
      while (stmt.step()) {
        const row = stmt.get();
        const w = row[0] != null ? String(row[0]).trim() : '';
        const d = decodeCellToString(row[1], imageMap);
        if (!w || !d) continue;
        if (!foundImages && hasImageMarkup(d)) foundImages = true;
        entries.push({ word: w, wordNorm: normalizeWord(w), data: d });
      }
      stmt.free();

      if (entries.length === 0) {
        throw new Error('Ce dictionnaire MySword ne contient aucune entrée lisible.');
      }

      entries.sort((a, b) => a.wordNorm.localeCompare(b.wordNorm, 'fr'));

      const meta: MySwordModuleMeta = {
        id,
        kind: 'dictionary',
        title: finalTitle,
        abbreviation: finalAbbreviation,
        description: finalDescription,
        fileName,
        entryCount: entries.length,
        importedAt: Date.now(),
        sizeBytes,
        hasImages: foundImages,
      };
      await saveModule(meta, entries);
      return meta;
    }

    if (detectedKind === 'commentary' && cmtTable) {
      const safe = cmtTable.replace(/"/g, '""');
      const cols = getColumnNames(db, cmtTable);
      const bookCol = pickColumn(cols, ['Book', 'book_number', 'b']);
      const chapterCol = pickColumn(cols, ['Chapter', 'c']);
      const fromVerseCol = pickColumn(cols, ['FromVerse', 'Verse', 'from_verse', 'v']);
      const toVerseCol = pickColumn(cols, ['ToVerse', 'to_verse']);
      const dataCol = pickColumn(cols, ['Data', 'Scripture', 'Text', 'Comment', 'Content', 'Body']);

      if (!bookCol || !chapterCol || !fromVerseCol || !dataCol) {
        throw new Error(
          `Colonnes de commentaire introuvables dans ${cmtTable} (${cols.join(', ')}).`
        );
      }

      const selectCols = toVerseCol
        ? `"${bookCol}", "${chapterCol}", "${fromVerseCol}", "${toVerseCol}", "${dataCol}"`
        : `"${bookCol}", "${chapterCol}", "${fromVerseCol}", "${fromVerseCol}", "${dataCol}"`;

      const stmt = db.prepare(`SELECT ${selectCols} FROM "${safe}"`);
      const entries: MySwordCommentEntry[] = [];
      let foundImages = false;
      while (stmt.step()) {
        const row = stmt.get();
        const bRaw = Number(row[0]);
        const cRaw = Number(row[1]);
        const vFrom = Number(row[2]);
        const vTo = Number(row[3]);
        const d = decodeCellToString(row[4], imageMap);
        if (!Number.isFinite(bRaw) || !Number.isFinite(cRaw) || !d) continue;
        if (!foundImages && hasImageMarkup(d)) foundImages = true;
        // Support MySword 1..66 (and fallback if already 10..730 multiple)
        const bookNumber = bRaw >= 1 && bRaw <= 66 ? mySwordBookToCanonical(bRaw) : bRaw;
        const f = Number.isFinite(vFrom) ? Math.max(0, Math.round(vFrom)) : 0;
        const t = Number.isFinite(vTo) ? Math.max(f, Math.round(vTo)) : f;
        entries.push({
          bookNumber,
          chapter: Math.max(0, Math.round(cRaw)),
          fromVerse: f,
          toVerse: t,
          data: d,
        });
      }
      stmt.free();

      if (entries.length === 0) {
        throw new Error('Ce commentaire MySword ne contient aucune entrée lisible.');
      }

      const meta: MySwordModuleMeta = {
        id,
        kind: 'commentary',
        title: finalTitle,
        abbreviation: finalAbbreviation,
        description: finalDescription,
        fileName,
        entryCount: entries.length,
        importedAt: Date.now(),
        sizeBytes,
        hasImages: foundImages,
      };
      await saveModule(meta, entries);
      return meta;
    }

    throw new Error('Format MySword non pris en charge.');
  } finally {
    db.close();
  }
}

async function saveModule(
  meta: MySwordModuleMeta,
  entries: MySwordDictEntry[] | MySwordCommentEntry[]
): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([META_STORE, ENTRIES_STORE], 'readwrite');
    tx.objectStore(META_STORE).put(meta);
    tx.objectStore(ENTRIES_STORE).put(entries, meta.id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Erreur d’enregistrement local du module.'));
    };
  });
}

export async function listMySwordModules(): Promise<MySwordModuleMeta[]> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(META_STORE, 'readonly');
      const req = tx.objectStore(META_STORE).getAll();
      req.onsuccess = () => {
        db.close();
        const items = (req.result as MySwordModuleMeta[]) || [];
        items.sort((a, b) => b.importedAt - a.importedAt);
        resolve(items);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return [];
  }
}

export async function loadMySwordEntries<T = MySwordDictEntry[] | MySwordCommentEntry[]>(
  moduleId: string
): Promise<T | null> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(ENTRIES_STORE, 'readonly');
      const req = tx.objectStore(ENTRIES_STORE).get(moduleId);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as T) || null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return null;
  }
}

export async function deleteMySwordModule(moduleId: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([META_STORE, ENTRIES_STORE], 'readwrite');
    tx.objectStore(META_STORE).delete(moduleId);
    tx.objectStore(ENTRIES_STORE).delete(moduleId);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export function searchDictEntries(
  entries: MySwordDictEntry[],
  query: string,
  limit = 60
): MySwordDictEntry[] {
  const norm = normalizeWord(query);
  if (!norm) return entries.slice(0, limit);

  const prefixMatches: MySwordDictEntry[] = [];
  const wordMatches: MySwordDictEntry[] = [];

  for (const e of entries) {
    if (e.wordNorm.startsWith(norm)) {
      prefixMatches.push(e);
    } else if (e.wordNorm.includes(norm)) {
      wordMatches.push(e);
    }
    if (prefixMatches.length >= limit) break;
  }

  return [...prefixMatches, ...wordMatches].slice(0, limit);
}

export function findDictEntryByTerm(
  entries: MySwordDictEntry[],
  term: string
): MySwordDictEntry | null {
  const norm = normalizeWord(term);
  if (!norm) return null;
  const exact = entries.find((e) => e.wordNorm === norm);
  if (exact) return exact;
  return entries.find((e) => e.wordNorm.startsWith(norm)) || null;
}

export function lookupCommentsForChapter(
  entries: MySwordCommentEntry[],
  bookNumber: number,
  chapter: number
): MySwordCommentEntry[] {
  return entries
    .filter((e) => e.bookNumber === bookNumber && e.chapter === chapter)
    .sort((a, b) => a.fromVerse - b.fromVerse || a.toVerse - b.toVerse);
}

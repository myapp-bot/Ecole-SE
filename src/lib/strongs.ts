import type { StrongLexiconEntry } from './types';

const STRONGS_DB_NAME = 'ecole_saint_esprit_strongs_v1';
const STRONGS_STORE_NAME = 'entries';
const STRONGS_META_KEY = 'ese_strongs_meta_v1';

export interface StrongsMeta {
  count: number;
  fileName: string;
  importedAt: string;
}

function openStrongsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(STRONGS_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STRONGS_STORE_NAME)) {
        db.createObjectStore(STRONGS_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function normalizeStrongRef(raw: string): string {
  const m = String(raw || '').trim().toUpperCase().match(/^([HG])\s*0*(\d+)$/);
  if (m) return `${m[1]}${Number(m[2])}`;
  return String(raw || '').trim().toUpperCase();
}

function decodeStrongEntities(raw: string): string {
  if (!raw || !raw.includes('&')) return raw;
  return raw
    .replace(/&#(\d+)[;-]/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) ? String.fromCodePoint(n) : '';
    })
    .replace(/&#x([\da-f]+)[;-]/gi, (_, hex) => {
      const n = parseInt(hex, 16);
      return Number.isFinite(n) ? String.fromCodePoint(n) : '';
    })
    .replace(/&quot[;-]/gi, '"')
    .replace(/&apos[;-]/gi, "'")
    .replace(/&amp[;-]/gi, '&')
    .replace(/&lt[;-]/gi, '<')
    .replace(/&gt[;-]/gi, '>')
    .replace(/&nbsp[;-]/gi, ' ')
    .trim();
}

export function parseStrongsJson(raw: unknown): StrongLexiconEntry[] {
  const arr = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && 'entries' in raw && Array.isArray((raw as { entries: unknown }).entries)
      ? (raw as { entries: unknown[] }).entries
      : null;

  if (!arr || arr.length === 0) {
    throw new Error('Format JSON Lexique Strong’s non reconnu : un tableau JSON est attendu.');
  }

  const out: StrongLexiconEntry[] = [];
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const strongRef = normalizeStrongRef(String(obj.strongRef ?? obj.strong ?? obj.id ?? ''));
    const term = decodeStrongEntities(String(obj.term ?? obj.word ?? '').trim());
    if (!strongRef && !term) continue;
    out.push({
      term,
      originalWord: decodeStrongEntities(String(obj.originalWord ?? '').trim()),
      language: String(obj.language ?? (strongRef.startsWith('H') ? 'Hébreu' : 'Grec')).trim(),
      strongRef,
      transliteration: decodeStrongEntities(String(obj.transliteration ?? '').trim()),
      definition: decodeStrongEntities(String(obj.definition ?? '').trim()),
      theologicalSignificance: decodeStrongEntities(String(obj.theologicalSignificance ?? '').trim()),
      keyVerses: decodeStrongEntities(String(obj.keyVerses ?? '').trim()),
      isCustom: Boolean(obj.isCustom),
      dateMillis: typeof obj.dateMillis === 'number' ? obj.dateMillis : 0,
    });
  }

  if (out.length === 0) {
    throw new Error('Aucune entrée Strong’s valide trouvée dans ce fichier JSON.');
  }
  return out;
}

export async function saveStrongsLexicon(
  entries: StrongLexiconEntry[],
  fileName: string
): Promise<StrongsMeta> {
  const db = await openStrongsDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STRONGS_STORE_NAME, 'readwrite');
    const store = tx.objectStore(STRONGS_STORE_NAME);
    store.clear();
    const map: Record<string, StrongLexiconEntry> = {};
    for (const e of entries) {
      if (e.strongRef) {
        map[e.strongRef] = e;
      }
    }
    store.put(map, 'by_ref');
    store.put(entries, 'all_entries');
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
  const meta: StrongsMeta = {
    count: entries.length,
    fileName,
    importedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(STRONGS_META_KEY, JSON.stringify(meta));
  } catch {
    // ignore storage errors
  }
  return meta;
}

export function loadStrongsMeta(): StrongsMeta | null {
  try {
    const raw = localStorage.getItem(STRONGS_META_KEY);
    return raw ? (JSON.parse(raw) as StrongsMeta) : null;
  } catch {
    return null;
  }
}

export async function loadStrongsMap(): Promise<Record<string, StrongLexiconEntry>> {
  const db = await openStrongsDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STRONGS_STORE_NAME, 'readonly');
    const req = tx.objectStore(STRONGS_STORE_NAME).get('by_ref');
    req.onsuccess = () => {
      db.close();
      resolve((req.result as Record<string, StrongLexiconEntry>) || {});
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

export async function loadAllStrongsEntries(): Promise<StrongLexiconEntry[]> {
  const db = await openStrongsDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STRONGS_STORE_NAME, 'readonly');
    const req = tx.objectStore(STRONGS_STORE_NAME).get('all_entries');
    req.onsuccess = () => {
      db.close();
      resolve((req.result as StrongLexiconEntry[]) || []);
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

export async function clearStrongsLexicon(): Promise<void> {
  const db = await openStrongsDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STRONGS_STORE_NAME, 'readwrite');
    tx.objectStore(STRONGS_STORE_NAME).clear();
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
  try {
    localStorage.removeItem(STRONGS_META_KEY);
  } catch {
    // ignore
  }
}

export const BUNDLED_STRONGS_URL = '/assets/aistudio/bible_strongs_lexicon_7aaf02ad.json';

export async function importStrongsFile(file: File): Promise<StrongsMeta> {
  const text = await file.text();
  const parsed = JSON.parse(text) as unknown;
  const entries = parseStrongsJson(parsed);
  return saveStrongsLexicon(entries, file.name);
}

export async function importStrongsFromUrl(
  url: string,
  fileName = 'bible_strongs_lexicon.json'
): Promise<StrongsMeta> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Impossible de charger le lexique intégré (HTTP ${res.status}).`);
  }
  const parsed = (await res.json()) as unknown;
  const entries = parseStrongsJson(parsed);
  return saveStrongsLexicon(entries, fileName);
}

export function lookupStrong(
  map: Record<string, StrongLexiconEntry>,
  ref: string
): StrongLexiconEntry | null {
  const norm = normalizeStrongRef(ref);
  return map[norm] || map[ref.trim().toUpperCase()] || null;
}

export function searchStrongsEntries(
  entries: StrongLexiconEntry[],
  query: string,
  limit = 40
): StrongLexiconEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return entries.slice(0, limit);
  const normQ = normalizeStrongRef(query).toLowerCase();
  const out: StrongLexiconEntry[] = [];
  for (const e of entries) {
    const refLow = e.strongRef.toLowerCase();
    const match =
      refLow === normQ ||
      refLow.includes(q) ||
      e.term.toLowerCase().includes(q) ||
      e.transliteration.toLowerCase().includes(q) ||
      e.originalWord.toLowerCase().includes(q) ||
      e.definition.toLowerCase().includes(q) ||
      e.theologicalSignificance.toLowerCase().includes(q);
    if (match) {
      out.push(e);
      if (out.length >= limit) break;
    }
  }
  return out;
}

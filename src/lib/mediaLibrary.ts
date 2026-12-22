export type MediaKind = 'audio' | 'video';

export interface MediaLibraryItem {
  id: string;
  title: string;
  speaker?: string;
  category: string;
  kind: MediaKind;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  positionSec: number;
  completed: boolean;
  notes?: string;
  addedAt: string;
}

const DB_NAME = 'ecole_saint_esprit_media_library_v1';
const META_KEY = 'ese_media_library_meta_v1';
const STORE_NAME = 'blobs';

export const DEFAULT_MEDIA_CATEGORIES = [
  'Prédications',
  'Louange & adoration',
  'Enseignements',
  'Témoignages',
  'Conférences',
  'Méditations guidées',
  'Autre',
];

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function loadMediaMetaList(): MediaLibraryItem[] {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as MediaLibraryItem[]) : [];
  } catch {
    return [];
  }
}

export function saveMediaMetaList(items: MediaLibraryItem[]): void {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

export async function saveMediaBlob(id: string, blob: Blob): Promise<void> {
  const db = await openMediaDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(blob, id);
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

export async function loadMediaBlob(id: string): Promise<Blob | null> {
  const db = await openMediaDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => {
      db.close();
      resolve((req.result as Blob) ?? null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

export async function deleteMediaBlob(id: string): Promise<void> {
  const db = await openMediaDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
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

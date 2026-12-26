/**
 * Offline-first compressed visual image storage (IndexedDB).
 * Keeps declaration & meditation images strictly local so Firestore documents
 * and Cloudflare D1 snapshots (< 450 Ko) stay light and fast.
 */

const MEDIA_DB_NAME = 'ecole_saint_esprit_media_v1';
const MEDIA_STORE = 'images';
const MEDIA_DB_VERSION = 1;

export interface StoredVisualImage {
  key: string;
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  updatedAt: string;
}

export interface CompressedImageResult {
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
}

export function declarationImageKey(id: string): string {
  return `decl_img_${id}`;
}

export function meditationImageKey(id: string): string {
  return `med_img_${id}`;
}

export function dashboardHeroImageKey(): string {
  return 'dashboard_hero_bg';
}

export function bookAnalysisImageKey(analysisId: string): string {
  return `analysis_img_${analysisId}`;
}

export function bookCoverImageKey(bookId: string): string {
  return `book_cover_${bookId}`;
}

export function habitImageKey(habitId: string): string {
  return `habit_img_${habitId}`;
}

export function notebookLmImageKey(bookId: string, imageId: string): string {
  return `nlm_img_${bookId}_${imageId}`;
}

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(MEDIA_DB_NAME, MEDIA_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MEDIA_STORE)) {
        db.createObjectStore(MEDIA_STORE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  preferredType: string,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        canvas.toBlob(
          (fallback) => {
            if (fallback) resolve(fallback);
            else reject(new Error('Impossible de compresser cette image.'));
          },
          'image/jpeg',
          quality
        );
      },
      preferredType,
      quality
    );
  });
}

function loadBitmapOrImage(file: Blob): Promise<{
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(file).then((bitmap) => ({
      width: bitmap.width,
      height: bitmap.height,
      draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
      cleanup: () => bitmap.close(),
    }));
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
        cleanup: () => URL.revokeObjectURL(url),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Format d’image non reconnu.'));
    };
    img.src = url;
  });
}

/**
 * Compresses any image file/blob via HTML Canvas to lightweight WebP (JPEG fallback).
 * Targets ~40–180 Ko for fast offline rendering inside Meditation & Visualization views.
 */
export async function compressImageFile(
  file: Blob,
  maxWidth = 1024,
  quality = 0.78
): Promise<CompressedImageResult> {
  const source = await loadBitmapOrImage(file);
  try {
    const srcW = Math.max(1, source.width);
    const srcH = Math.max(1, source.height);
    const scale = srcW > maxWidth ? maxWidth / srcW : 1;
    const width = Math.max(1, Math.round(srcW * scale));
    const height = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Contexte graphique indisponible pour la compression.');
    source.draw(ctx, width, height);

    let blob = await canvasToBlob(canvas, 'image/webp', quality);
    // If still larger than 280 Ko, compress slightly harder
    if (blob.size > 280 * 1024) {
      blob = await canvasToBlob(canvas, 'image/webp', 0.62);
    }

    return {
      blob,
      mimeType: blob.type || 'image/webp',
      sizeBytes: blob.size,
      width,
      height,
    };
  } finally {
    source.cleanup();
  }
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  if (!res.ok) throw new Error('Impossible de lire l’image générée.');
  return res.blob();
}

export async function saveVisualImage(
  key: string,
  compressed: CompressedImageResult
): Promise<StoredVisualImage> {
  const db = await openMediaDb();
  const record: StoredVisualImage = {
    key,
    blob: compressed.blob,
    mimeType: compressed.mimeType,
    sizeBytes: compressed.sizeBytes,
    width: compressed.width,
    height: compressed.height,
    updatedAt: new Date().toISOString(),
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE, 'readwrite');
    tx.objectStore(MEDIA_STORE).put(record);
    tx.oncomplete = () => resolve(record);
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadVisualImage(key: string): Promise<StoredVisualImage | null> {
  try {
    const db = await openMediaDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, 'readonly');
      const req = tx.objectStore(MEDIA_STORE).get(key);
      req.onsuccess = () => resolve((req.result as StoredVisualImage) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteVisualImage(key: string): Promise<void> {
  try {
    const db = await openMediaDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, 'readwrite');
      tx.objectStore(MEDIA_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore cleanup failures
  }
}

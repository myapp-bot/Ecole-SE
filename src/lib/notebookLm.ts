import { deleteAudioBlob, loadAudioBlob, saveAudioBlob } from './audio';
import { notifyLocalExtrasMutated } from './extrasEvents';
import {
  compressImageFile,
  deleteVisualImage,
  loadVisualImage,
  notebookLmImageKey,
  saveVisualImage,
} from './visualMedia';

export interface NotebookLmNoteEntry {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotebookLmImageMeta {
  id: string;
  label: string;
  sizeBytes: number;
  addedAt: string;
}

export interface NotebookLmBookBundle {
  bookId: string;
  notes: NotebookLmNoteEntry[];
  images: NotebookLmImageMeta[];
  hasAudioOverview: boolean;
  audioFileName?: string;
  audioSizeBytes?: number;
  audioUpdatedAt?: string;
}

const STORAGE_KEY = 'ese_notebooklm_books_v1';

export function notebookLmAudioKey(bookId: string): string {
  return `nlm_audio_${bookId}`;
}

function loadAllBundles(): Record<string, NotebookLmBookBundle> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, NotebookLmBookBundle>) : {};
  } catch {
    return {};
  }
}

function saveAllBundles(map: Record<string, NotebookLmBookBundle>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    notifyLocalExtrasMutated();
  } catch {
    // ignore storage quota errors
  }
}

export function loadNotebookLmBundle(bookId: string): NotebookLmBookBundle {
  const map = loadAllBundles();
  return (
    map[bookId] || {
      bookId,
      notes: [],
      images: [],
      hasAudioOverview: false,
    }
  );
}

export function saveNotebookLmBundle(bundle: NotebookLmBookBundle): void {
  const map = loadAllBundles();
  map[bundle.bookId] = bundle;
  saveAllBundles(map);
}

export function hasNotebookLmContent(bookId: string): boolean {
  const b = loadNotebookLmBundle(bookId);
  return b.notes.length > 0 || b.images.length > 0 || b.hasAudioOverview;
}

export function getNotebookLmSummaryCounts(bookId: string): {
  notes: number;
  images: number;
  hasAudio: boolean;
} {
  const b = loadNotebookLmBundle(bookId);
  return {
    notes: b.notes.length,
    images: b.images.length,
    hasAudio: b.hasAudioOverview,
  };
}

export function addOrUpdateNotebookLmNote(
  bookId: string,
  draft: { id?: string; title: string; content: string }
): NotebookLmBookBundle {
  const bundle = loadNotebookLmBundle(bookId);
  const now = new Date().toISOString();
  const title = draft.title.trim() || 'Analyse NotebookLM';
  const content = draft.content.trim();
  if (!content) return bundle;

  if (draft.id) {
    bundle.notes = bundle.notes.map((n) =>
      n.id === draft.id ? { ...n, title, content, updatedAt: now } : n
    );
  } else {
    const id = `nlm_note_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    bundle.notes = [{ id, title, content, createdAt: now, updatedAt: now }, ...bundle.notes];
  }
  saveNotebookLmBundle(bundle);
  return { ...bundle };
}

export function deleteNotebookLmNote(bookId: string, noteId: string): NotebookLmBookBundle {
  const bundle = loadNotebookLmBundle(bookId);
  bundle.notes = bundle.notes.filter((n) => n.id !== noteId);
  saveNotebookLmBundle(bundle);
  return { ...bundle };
}

export async function addNotebookLmInfographic(
  bookId: string,
  file: Blob,
  label?: string
): Promise<NotebookLmBookBundle> {
  const compressed = await compressImageFile(file, 1400, 0.82);
  const id = `inf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  await saveVisualImage(notebookLmImageKey(bookId, id), compressed);

  const bundle = loadNotebookLmBundle(bookId);
  const meta: NotebookLmImageMeta = {
    id,
    label: label?.trim() || `Infographie ${bundle.images.length + 1}`,
    sizeBytes: compressed.sizeBytes,
    addedAt: new Date().toISOString(),
  };
  bundle.images = [meta, ...bundle.images];
  saveNotebookLmBundle(bundle);
  return { ...bundle };
}

export async function removeNotebookLmInfographic(
  bookId: string,
  imageId: string
): Promise<NotebookLmBookBundle> {
  await deleteVisualImage(notebookLmImageKey(bookId, imageId));
  const bundle = loadNotebookLmBundle(bookId);
  bundle.images = bundle.images.filter((i) => i.id !== imageId);
  saveNotebookLmBundle(bundle);
  return { ...bundle };
}

export async function loadNotebookLmImageUrl(bookId: string, imageId: string): Promise<string | null> {
  const rec = await loadVisualImage(notebookLmImageKey(bookId, imageId));
  return rec ? URL.createObjectURL(rec.blob) : null;
}

export async function saveNotebookLmAudioOverview(
  bookId: string,
  file: File | Blob,
  fileName?: string
): Promise<NotebookLmBookBundle> {
  const name = fileName || (file instanceof File ? file.name : 'Résumé audio NotebookLM');
  const rec = await saveAudioBlob(notebookLmAudioKey(bookId), file, name);
  const bundle = loadNotebookLmBundle(bookId);
  bundle.hasAudioOverview = true;
  bundle.audioFileName = name;
  bundle.audioSizeBytes = rec.sizeBytes;
  bundle.audioUpdatedAt = new Date().toISOString();
  saveNotebookLmBundle(bundle);
  return { ...bundle };
}

export async function loadNotebookLmAudioUrl(bookId: string): Promise<string | null> {
  const rec = await loadAudioBlob(notebookLmAudioKey(bookId));
  return rec ? URL.createObjectURL(rec.blob) : null;
}

export async function removeNotebookLmAudioOverview(bookId: string): Promise<NotebookLmBookBundle> {
  await deleteAudioBlob(notebookLmAudioKey(bookId)).catch(() => {});
  const bundle = loadNotebookLmBundle(bookId);
  bundle.hasAudioOverview = false;
  delete bundle.audioFileName;
  delete bundle.audioSizeBytes;
  delete bundle.audioUpdatedAt;
  saveNotebookLmBundle(bundle);
  return { ...bundle };
}

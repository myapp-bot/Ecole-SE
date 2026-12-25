import { useCallback, useEffect, useState } from 'react';
import type { BookMetadata, BookReadingStatus } from './types';

const STATUS_MAP_KEY = 'ese_book_statuses_v1';
const VIEW_MODE_KEY = 'ese_library_view_mode_v1';
const STATUS_EVENT = 'ese-book-status-updated';

export type LibraryViewMode = 'shelf3d' | 'grid';

function readStatusMap(): Record<string, BookReadingStatus> {
  try {
    const raw = localStorage.getItem(STATUS_MAP_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, BookReadingStatus>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeStatusMap(map: Record<string, BookReadingStatus>): void {
  try {
    localStorage.setItem(STATUS_MAP_KEY, JSON.stringify(map));
    window.dispatchEvent(new Event(STATUS_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function getBookReadingStatus(
  book: Pick<BookMetadata, 'id' | 'progressPercent'>,
  map?: Record<string, BookReadingStatus>
): BookReadingStatus {
  const source = map || readStatusMap();
  const explicit = source[book.id];
  if (
    explicit === 'to_read' ||
    explicit === 'reading' ||
    explicit === 'finished' ||
    explicit === 'paused'
  ) {
    return explicit;
  }
  if (book.progressPercent >= 98) return 'finished';
  if (book.progressPercent > 0) return 'reading';
  return 'to_read';
}

export function setBookReadingStatus(bookId: string, status: BookReadingStatus): void {
  const map = readStatusMap();
  map[bookId] = status;
  writeStatusMap(map);
}

export function deleteBookReadingStatus(bookId: string): void {
  const map = readStatusMap();
  if (bookId in map) {
    delete map[bookId];
    writeStatusMap(map);
  }
}

export function useBookStatuses(): [
  Record<string, BookReadingStatus>,
  (bookId: string, status: BookReadingStatus) => void,
] {
  const [map, setMap] = useState<Record<string, BookReadingStatus>>(() => readStatusMap());

  useEffect(() => {
    const sync = () => setMap(readStatusMap());
    window.addEventListener(STATUS_EVENT, sync);
    return () => window.removeEventListener(STATUS_EVENT, sync);
  }, []);

  const update = useCallback((bookId: string, status: BookReadingStatus) => {
    setBookReadingStatus(bookId, status);
    setMap((prev) => ({ ...prev, [bookId]: status }));
  }, []);

  return [map, update];
}

export function loadLibraryViewMode(): LibraryViewMode {
  try {
    return localStorage.getItem(VIEW_MODE_KEY) === 'grid' ? 'grid' : 'shelf3d';
  } catch {
    return 'shelf3d';
  }
}

export function saveLibraryViewMode(mode: LibraryViewMode): void {
  try {
    localStorage.setItem(VIEW_MODE_KEY, mode);
  } catch {
    // ignore
  }
}

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  ImagePlus,
  LayoutGrid,
  Library,
  Loader2,
  PauseCircle,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { ASSETS, BOOK_THEMES, generateDocId } from '../lib/constants';
import { CategorySelect } from '../components/CategorySelect';
import { useSectionCategories } from '../lib/customCategories';
import { deleteEpubFile, getLocalBookIds, loadEpubFile, saveEpubFile } from '../lib/epub';
import {
  deleteBookFormat,
  EBOOK_FORMAT_META,
  extractEbookCoverBlob,
  getBookFormatFromName,
  loadBookFormat,
  parseEbookBuffer,
  saveBookFormat,
  SUPPORTED_EBOOK_EXTENSIONS,
} from '../lib/ebook';
import {
  deleteBookReadingStatus,
  getBookReadingStatus,
  loadLibraryViewMode,
  saveLibraryViewMode,
  useBookStatuses,
  type LibraryViewMode,
} from '../lib/bookPrefs';
import {
  bookCoverImageKey,
  compressImageFile,
  deleteVisualImage,
  loadVisualImage,
  saveVisualImage,
} from '../lib/visualMedia';
import { getNotebookLmSummaryCounts } from '../lib/notebookLm';
import { useLanguage } from '../context/LanguageContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useBackOverlay } from '../lib/backNavigation';
import type { BookMetadata, BookReadingStatus, VerseHandoff } from '../lib/types';
import { EpubReader } from './EpubReader';

interface LibraryViewProps {
  initialBookId?: string | null;
  onConsumeInitialBook?: () => void;
  onSendToPreaching?: (payload: VerseHandoff) => void;
}

const COVER_PALETTES = [
  { bg: 'linear-gradient(145deg, #1E3A5F 0%, #10243C 100%)', border: '#8FB0D9', text: '#F4F1EA' },
  { bg: 'linear-gradient(145deg, #5C3A21 0%, #362011 100%)', border: '#D2AA6D', text: '#FAF4E8' },
  { bg: 'linear-gradient(145deg, #2B4C3F 0%, #182D25 100%)', border: '#9EC2B0', text: '#F2F7F4' },
  { bg: 'linear-gradient(145deg, #5B2E35 0%, #37191E 100%)', border: '#D8A29C', text: '#FBF3F2' },
  { bg: 'linear-gradient(145deg, #3A3852 0%, #212033 100%)', border: '#B4B0D6', text: '#F4F4FA' },
];

function getCoverPalette(title: string) {
  let sum = 0;
  for (let i = 0; i < title.length; i += 1) sum += title.charCodeAt(i);
  return COVER_PALETTES[sum % COVER_PALETTES.length];
}

function getShelfColumns(): number {
  if (typeof window === 'undefined') return 4;
  if (window.innerWidth < 640) return 3;
  if (window.innerWidth < 1024) return 4;
  return 5;
}

export function LibraryView({
  initialBookId,
  onConsumeInitialBook,
  onSendToPreaching,
}: LibraryViewProps) {
  const { t } = useLanguage();
  const { books, createBookMeta, toggleBookFavorite, removeBook, showToast } = useWorkspace();
  const [localIds, setLocalIds] = useState<Set<string>>(new Set());
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<LibraryViewMode>(() => loadLibraryViewMode());
  const [filterMode, setFilterMode] = useState<'all' | 'favorites'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | BookReadingStatus>('all');
  const [themeFilter, setThemeFilter] = useState<string>('all');
  const [formatFilter, setFormatFilter] = useState<string>('all');
  const [shelfCols, setShelfCols] = useState<number>(() => getShelfColumns());

  const [statusMap, updateBookStatus] = useBookStatuses();
  const [coverUrls, setCoverUrls] = useState<Record<string, string>>({});
  const coverUrlsRef = useRef<Record<string, string>>({});
  const coverInputRef = useRef<Record<string, HTMLInputElement | null>>({});
  const attemptedCoverExtractRef = useRef<Set<string>>(new Set());

  const {
    categories: bookThemes,
    customCategories: customBookThemes,
    hiddenDefaults: hiddenBookThemes,
    labelOverrides: bookThemeOverrides,
    addCategory: addBookTheme,
    renameCategory: renameBookTheme,
    removeCategory: removeBookTheme,
    restoreDefaults: restoreBookThemes,
  } = useSectionCategories('library', BOOK_THEMES);
  const [selectedThemeForImport, setSelectedThemeForImport] = useState<string>(BOOK_THEMES[0]);
  const [activeBook, setActiveBook] = useState<BookMetadata | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useBackOverlay('library-active-book', activeBook !== null, 50, () => setActiveBook(null));

  useEffect(() => {
    const onResize = () => setShelfCols(getShelfColumns());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    getLocalBookIds().then((ids) => setLocalIds(new Set(ids)));
  }, [books.length]);

  // Load saved cover images & lazily extract missing covers from local EPUB/PDF files
  useEffect(() => {
    let active = true;
    (async () => {
      const next: Record<string, string> = {};
      const missingCoverBooks: BookMetadata[] = [];

      for (const b of books) {
        const stored = await loadVisualImage(bookCoverImageKey(b.id));
        if (!active) return;
        if (stored) {
          const existing = coverUrlsRef.current[b.id];
          next[b.id] = existing || URL.createObjectURL(stored.blob);
        } else if (localIds.has(b.id) && !attemptedCoverExtractRef.current.has(b.id)) {
          missingCoverBooks.push(b);
        }
      }

      for (const [id, url] of Object.entries(coverUrlsRef.current)) {
        if (!next[id]) URL.revokeObjectURL(url);
      }
      coverUrlsRef.current = next;
      setCoverUrls(next);

      // Background cover extraction for existing local books (limit 2 at a time to stay light)
      for (const b of missingCoverBooks.slice(0, 3)) {
        if (!active) return;
        attemptedCoverExtractRef.current.add(b.id);
        try {
          const buf = await loadEpubFile(b.id);
          if (!buf || !active) continue;
          const fmt = loadBookFormat(b.id, b.category);
          const blob = await extractEbookCoverBlob(buf, fmt);
          if (!blob || !active) continue;
          const compressed = await compressImageFile(blob, 480, 0.82);
          await saveVisualImage(bookCoverImageKey(b.id), compressed);
          if (!active) return;
          const url = URL.createObjectURL(compressed.blob);
          setCoverUrls((prev) => {
            if (prev[b.id]) URL.revokeObjectURL(prev[b.id]);
            const updated = { ...prev, [b.id]: url };
            coverUrlsRef.current = updated;
            return updated;
          });
        } catch {
          // ignore silent extraction errors
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [books, localIds]);

  useEffect(() => {
    return () => {
      for (const url of Object.values(coverUrlsRef.current)) {
        URL.revokeObjectURL(url);
      }
      coverUrlsRef.current = {};
    };
  }, []);

  useEffect(() => {
    if (initialBookId && books.length > 0) {
      const target = books.find((b) => b.id === initialBookId);
      if (target) setActiveBook(target);
      onConsumeInitialBook?.();
    }
  }, [initialBookId, books, onConsumeInitialBook]);

  const statusMeta = useMemo(
    () => ({
      to_read: {
        label: t.library.statusToRead,
        icon: Clock,
        badgeCls: 'bg-slate-500/12 text-slate-700 dark:text-slate-300',
      },
      reading: {
        label: t.library.statusReading,
        icon: BookOpen,
        badgeCls: 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]',
      },
      finished: {
        label: t.library.statusFinished,
        icon: CheckCircle2,
        badgeCls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
      },
      paused: {
        label: t.library.statusPaused,
        icon: PauseCircle,
        badgeCls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
      },
    }),
    [t.library]
  );

  const handleToggleViewMode = (mode: LibraryViewMode) => {
    setViewMode(mode);
    saveLibraryViewMode(mode);
  };

  const handleImport = async (file: File | null) => {
    if (!file) return;
    const detectedFormat = getBookFormatFromName(file.name);
    if (!detectedFormat) {
      setImportError(
        'Format non pris en charge. Choisissez un fichier .epub, .pdf, .txt, .md, .html ou .fb2.'
      );
      return;
    }
    if (file.size > 40 * 1024 * 1024) {
      setImportError('Le fichier dépasse la limite locale de 40 Mo.');
      return;
    }

    setImporting(true);
    setImportError(null);
    let createdBookId: string | null = null;
    try {
      const buffer = await file.arrayBuffer();
      const { parsed, format } = await parseEbookBuffer(buffer, file.name, detectedFormat);
      const bookId = generateDocId('book');
      createdBookId = bookId;
      await saveEpubFile(bookId, buffer);
      saveBookFormat(bookId, format);

      // Extract cover blob if available (EPUB cover or PDF page 1)
      try {
        const coverBlob = await extractEbookCoverBlob(buffer, format);
        if (coverBlob) {
          const compressed = await compressImageFile(coverBlob, 480, 0.82);
          await saveVisualImage(bookCoverImageKey(bookId), compressed);
          const url = URL.createObjectURL(compressed.blob);
          setCoverUrls((prev) => {
            const next = { ...prev, [bookId]: url };
            coverUrlsRef.current = next;
            return next;
          });
        }
      } catch {
        // non-blocking
      }

      await createBookMeta(
        {
          title: parsed.title,
          author: parsed.author,
          theme: selectedThemeForImport,
          category: EBOOK_FORMAT_META[format].category,
          chapterCount: parsed.chapters.length,
          lastChapterIndex: 0,
          lastScrollRatio: 0,
          progressPercent: 0,
          isFavorite: false,
        },
        bookId
      );
      setLocalIds((prev) => new Set(prev).add(bookId));
      showToast(`« ${parsed.title} » (${EBOOK_FORMAT_META[format].label}) ajouté à votre bibliothèque.`);
    } catch (err) {
      if (createdBookId) {
        await deleteEpubFile(createdBookId).catch(() => {});
        await deleteVisualImage(bookCoverImageKey(createdBookId)).catch(() => {});
        deleteBookFormat(createdBookId);
      }
      const raw = err instanceof Error ? err.message : "Impossible d'importer ce livre électronique.";
      if (raw.includes('Missing or insufficient permissions') || raw.includes('permission-denied')) {
        setImportError(
          "Accès refusé lors de l'enregistrement des métadonnées. Rechargez la page après reconnexion ou vérifiez que les règles Firestore sont bien déployées."
        );
      } else {
        setImportError(raw);
      }
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleUploadCustomCover = async (bookId: string, file: File | null) => {
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const compressed = await compressImageFile(file, 480, 0.84);
      await saveVisualImage(bookCoverImageKey(bookId), compressed);
      const url = URL.createObjectURL(compressed.blob);
      setCoverUrls((prev) => {
        if (prev[bookId]) URL.revokeObjectURL(prev[bookId]);
        const next = { ...prev, [bookId]: url };
        coverUrlsRef.current = next;
        return next;
      });
      showToast('Couverture enregistrée.');
    } catch {
      showToast('Impossible de traiter cette image.');
    }
  };

  const handleRemoveBook = async (b: BookMetadata) => {
    deleteBookFormat(b.id);
    deleteBookReadingStatus(b.id);
    await deleteVisualImage(bookCoverImageKey(b.id));
    await removeBook(b.id);
    showToast('Livre supprimé.');
  };

  const openBook = (b: BookMetadata) => {
    const currentStatus = getBookReadingStatus(b, statusMap);
    if (currentStatus === 'to_read') {
      updateBookStatus(b.id, 'reading');
    }
    setActiveBook(b);
  };

  if (activeBook) {
    return (
      <EpubReader
        book={activeBook}
        onClose={() => setActiveBook(null)}
        onSendToPreaching={onSendToPreaching}
      />
    );
  }

  const filtered = books.filter((b) => {
    if (filterMode === 'favorites' && !b.isFavorite) return false;
    if (statusFilter !== 'all' && getBookReadingStatus(b, statusMap) !== statusFilter) return false;
    if (themeFilter !== 'all' && b.theme !== themeFilter) return false;
    if (formatFilter !== 'all' && loadBookFormat(b.id, b.category) !== formatFilter) return false;
    return true;
  });

  // Group books into shelf rows for realistic 3D wooden planks
  const shelfRows: BookMetadata[][] = [];
  for (let i = 0; i < filtered.length; i += shelfCols) {
    shelfRows.push(filtered.slice(i, i + shelfCols));
  }

  const statusCounts = {
    to_read: books.filter((b) => getBookReadingStatus(b, statusMap) === 'to_read').length,
    reading: books.filter((b) => getBookReadingStatus(b, statusMap) === 'reading').length,
    finished: books.filter((b) => getBookReadingStatus(b, statusMap) === 'finished').length,
    paused: books.filter((b) => getBookReadingStatus(b, statusMap) === 'paused').length,
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Header banner */}
      <div className="app-surface grid items-center gap-6 overflow-hidden rounded-2xl md:grid-cols-3">
        <div className="min-w-0 space-y-3 p-6 sm:p-8 md:col-span-2">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-[var(--app-gold)]">
            {t.library.eyebrow}
          </p>
          <h1 className="font-serif text-3xl text-[var(--app-ink)] sm:text-4xl">
            {t.library.title}
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-[var(--app-ink-muted)]">
            {t.library.subtitle}
          </p>
          <p className="text-[11px] font-medium tracking-[0.06em] text-[var(--app-ink-muted)]">
            {t.library.formatsAccepted}
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <CategorySelect
              value={selectedThemeForImport}
              onChange={setSelectedThemeForImport}
              categories={bookThemes}
              customCategories={customBookThemes}
              onAddCategory={addBookTheme}
              onRenameCategory={renameBookTheme}
              onRemoveCustomCategory={removeBookTheme}
              onRestoreDefaults={restoreBookThemes}
              hasHiddenDefaults={hiddenBookThemes.length > 0}
              labelOverrides={bookThemeOverrides}
              ariaLabel="Thème pour l'import"
              placeholder="Nouveau thème…"
              className="w-full sm:w-auto sm:min-w-[230px]"
              selectClassName="min-h-[42px] min-w-0 flex-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs text-[var(--app-ink)]"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept={SUPPORTED_EBOOK_EXTENSIONS}
              onChange={(e) => handleImport(e.target.files?.[0] || null)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              className="app-accent-btn inline-flex min-h-[42px] cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg px-4 text-xs font-medium disabled:opacity-60"
            >
              {importing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>{t.library.extracting}</span>
                </>
              ) : (
                <>
                  <Upload className="h-3.5 w-3.5" />
                  <span>{t.library.importBtn}</span>
                </>
              )}
            </button>
          </div>
          {importError && (
            <p className="text-xs text-red-600 dark:text-red-400">{importError}</p>
          )}
        </div>
        <div className="relative hidden h-full min-h-[220px] md:block">
          <img
            src={ASSETS.libraryRoom}
            alt="Salle de lecture calme avec rayonnages en chêne clair"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover"
          />
        </div>
      </div>

      {/* Filters & 3D Shelf / Cards toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--app-border)] pb-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-muted)] p-1">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium ${
                filterMode === 'all'
                  ? 'bg-[var(--app-surface)] text-[var(--app-ink)] shadow-sm'
                  : 'text-[var(--app-ink-muted)]'
              }`}
            >
              {t.common.all} ({books.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('favorites')}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium ${
                filterMode === 'favorites'
                  ? 'bg-[var(--app-surface)] text-[var(--app-ink)] shadow-sm'
                  : 'text-[var(--app-ink-muted)]'
              }`}
            >
              {t.common.favorites}
            </button>
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | BookReadingStatus)}
            aria-label={t.library.allStatuses}
            className="min-h-[38px] rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs text-[var(--app-ink)]"
          >
            <option value="all">{t.library.allStatuses}</option>
            <option value="to_read">
              {t.library.statusToRead} ({statusCounts.to_read})
            </option>
            <option value="reading">
              {t.library.statusReading} ({statusCounts.reading})
            </option>
            <option value="finished">
              {t.library.statusFinished} ({statusCounts.finished})
            </option>
            <option value="paused">
              {t.library.statusPaused} ({statusCounts.paused})
            </option>
          </select>

          <select
            value={themeFilter}
            onChange={(e) => setThemeFilter(e.target.value)}
            aria-label={t.library.allThemes}
            className="min-h-[38px] rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs text-[var(--app-ink)]"
          >
            <option value="all">{t.library.allThemes}</option>
            {bookThemes.map((th) => (
              <option key={th} value={th}>
                {th}
              </option>
            ))}
          </select>

          <select
            value={formatFilter}
            onChange={(e) => setFormatFilter(e.target.value)}
            aria-label={t.library.allFormats}
            className="min-h-[38px] rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs text-[var(--app-ink)]"
          >
            <option value="all">{t.library.allFormats}</option>
            {(Object.keys(EBOOK_FORMAT_META) as (keyof typeof EBOOK_FORMAT_META)[]).map((fmt) => (
              <option key={fmt} value={fmt}>
                {EBOOK_FORMAT_META[fmt].label}
              </option>
            ))}
          </select>
        </div>

        {/* 3D Bookshelf vs Grid switcher */}
        <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-muted)] p-1">
          <button
            type="button"
            onClick={() => handleToggleViewMode('shelf3d')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
              viewMode === 'shelf3d'
                ? 'bg-[var(--app-surface)] text-[var(--app-ink)] shadow-sm'
                : 'text-[var(--app-ink-muted)]'
            }`}
          >
            <Library className="h-3.5 w-3.5" />
            <span>{t.library.viewShelf3d}</span>
          </button>
          <button
            type="button"
            onClick={() => handleToggleViewMode('grid')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
              viewMode === 'grid'
                ? 'bg-[var(--app-surface)] text-[var(--app-ink)] shadow-sm'
                : 'text-[var(--app-ink-muted)]'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span>{t.library.viewGrid}</span>
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="app-surface rounded-2xl p-10 text-center sm:p-12">
          <BookOpen className="mx-auto mb-3 h-7 w-7 text-[var(--app-gold)] opacity-85" />
          <h3 className="mb-2 font-serif text-2xl text-[var(--app-ink)]">
            {t.library.emptyTitle}
          </h3>
          <p className="mx-auto max-w-md text-sm text-[var(--app-ink-muted)]">
            {t.library.emptyDesc}
          </p>
        </div>
      ) : viewMode === 'shelf3d' ? (
        /* REALISTIC 3D WOODEN BOOKCASE / COFFRET BIBLIOTHÈQUE */
        <div className="overflow-hidden rounded-2xl border border-[#8E643B]/40 bg-gradient-to-b from-[#EDE1CE] via-[#E5D5BE] to-[#DCC8AA] p-4 shadow-inner dark:border-[#4A3520] dark:from-[#231B13] dark:via-[#1C150F] dark:to-[#17110C] sm:p-6">
          <div className="mb-4 flex items-center justify-between text-xs text-[#6B4A2B] dark:text-[#C5A47E]">
            <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-[0.1em]">
              <Sparkles className="h-3.5 w-3.5" />
              {filtered.length} {t.library.shelfCountLabel}
            </span>
          </div>

          <div className="space-y-8">
            {shelfRows.map((row, rowIdx) => (
              <div key={rowIdx} className="relative">
                {/* Books sitting upright on the wooden shelf */}
                <div
                  className="grid items-end gap-4 px-2 sm:gap-6 sm:px-4"
                  style={{ gridTemplateColumns: `repeat(${shelfCols}, minmax(0, 1fr))` }}
                >
                  {row.map((b) => {
                    const fmt = loadBookFormat(b.id, b.category);
                    const status = getBookReadingStatus(b, statusMap);
                    const sMeta = statusMeta[status];
                    const coverUrl = coverUrls[b.id];
                    const palette = getCoverPalette(b.title);
                    const availableLocally = localIds.has(b.id);

                    return (
                      <div key={b.id} className="group flex flex-col items-center">
                        <input
                          ref={(el) => {
                            coverInputRef.current[b.id] = el;
                          }}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e: ChangeEvent<HTMLInputElement>) => {
                            const file = e.target.files?.[0] || null;
                            e.target.value = '';
                            handleUploadCustomCover(b.id, file);
                          }}
                        />

                        {/* 3D Book Cover Jacket */}
                        <div className="relative w-full max-w-[148px]">
                          <button
                            type="button"
                            onClick={() => openBook(b)}
                            className="relative block aspect-[2/3] w-full cursor-pointer overflow-hidden rounded-r-md rounded-l-[2px] text-left transition-transform duration-200 group-hover:-translate-y-1.5"
                            style={{
                              boxShadow:
                                '4px 3px 0 rgba(236, 229, 216, 0.92), 6px 8px 16px rgba(24, 15, 7, 0.42)',
                              background: coverUrl ? '#1e1b18' : palette.bg,
                            }}
                          >
                            {coverUrl ? (
                              <img
                                src={coverUrl}
                                alt={b.title}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div
                                className="flex h-full w-full flex-col justify-between p-2.5 sm:p-3"
                                style={{ color: palette.text }}
                              >
                                <div
                                  className="border-b pb-1 text-[9px] font-semibold uppercase tracking-[0.12em] opacity-80"
                                  style={{ borderColor: `${palette.border}66` }}
                                >
                                  {EBOOK_FORMAT_META[fmt].label}
                                </div>
                                <p className="line-clamp-4 font-serif text-xs font-semibold leading-snug sm:text-sm">
                                  {b.title}
                                </p>
                                <p className="truncate text-[9px] opacity-75">{b.author}</p>
                              </div>
                            )}

                            {/* 3D Left Spine Binding Crease Shading */}
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-y-0 left-0 w-3.5"
                              style={{
                                background:
                                  'linear-gradient(90deg, rgba(0,0,0,0.42) 0%, rgba(255,255,255,0.22) 32%, rgba(0,0,0,0.16) 62%, transparent 100%)',
                              }}
                            />

                            {/* Bottom progress ribbon */}
                            {b.progressPercent > 0 && (
                              <div className="absolute inset-x-0 bottom-0 h-1.5 bg-black/45">
                                <div
                                  className="h-full bg-[#E3B567]"
                                  style={{ width: `${b.progressPercent}%` }}
                                />
                              </div>
                            )}
                          </button>

                          {/* Favorite Star on corner */}
                          <button
                            type="button"
                            onClick={() => toggleBookFavorite(b)}
                            aria-label={
                              b.isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'
                            }
                            className={`absolute top-1.5 right-1.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-black/45 backdrop-blur-xs transition ${
                              b.isFavorite
                                ? 'text-[#F5C662]'
                                : 'text-white/75 opacity-80 hover:opacity-100'
                            }`}
                          >
                            <Star className={`h-3.5 w-3.5 ${b.isFavorite ? 'fill-current' : ''}`} />
                          </button>

                          {/* Format badge */}
                          <span className="pointer-events-none absolute bottom-2.5 left-2 rounded bg-black/65 px-1.5 py-0.5 text-[9px] font-bold text-white backdrop-blur-xs">
                            {EBOOK_FORMAT_META[fmt].label}
                            {b.progressPercent > 0 ? ` · ${b.progressPercent}%` : ''}
                          </span>
                        </div>

                        {/* Metadata & quick status selector sitting neatly on/under shelf */}
                        <div className="mt-2 w-full max-w-[148px] space-y-1 text-center">
                          <p
                            className="line-clamp-1 font-serif text-xs font-semibold text-[#2A1D12] dark:text-[#F3E9D8]"
                            title={b.title}
                          >
                            {b.title}
                          </p>
                          {!availableLocally && (
                            <p className="text-[10px] text-amber-700 dark:text-amber-400">
                              {t.library.missingLocalFile}
                            </p>
                          )}
                          <div className="flex items-center justify-center gap-1">
                            <select
                              value={status}
                              onChange={(e) =>
                                updateBookStatus(b.id, e.target.value as BookReadingStatus)
                              }
                              aria-label={b.title}
                              className={`max-w-[98px] cursor-pointer rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${sMeta.badgeCls}`}
                            >
                              <option value="to_read">{t.library.statusToRead}</option>
                              <option value="reading">{t.library.statusReading}</option>
                              <option value="finished">{t.library.statusFinished}</option>
                              <option value="paused">{t.library.statusPaused}</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => coverInputRef.current[b.id]?.click()}
                              title={t.library.changeCover}
                              aria-label={t.library.changeCover}
                              className="cursor-pointer rounded p-1 text-[#6B4A2B] hover:bg-black/10 dark:text-[#C5A47E]"
                            >
                              <ImagePlus className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveBook(b)}
                              aria-label={t.common.deleteLabel}
                              className="cursor-pointer rounded p-1 text-[#6B4A2B] hover:text-red-600 dark:text-[#C5A47E] dark:hover:text-red-400"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 3D Wooden Shelf Plank Ledge */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none relative mt-2 h-4 w-full rounded-sm bg-gradient-to-b from-[#B98552] via-[#915E32] to-[#5B3719] shadow-[0_10px_18px_rgba(35,20,8,0.42)] dark:from-[#724C2B] dark:via-[#53341A] dark:to-[#321E0E]"
                >
                  <div className="h-1 w-full bg-white/25" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        /* CLASSIC CARDS GRID WITH COVER PREVIEW & STATUS MANAGEMENT */
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((b) => {
            const availableLocally = localIds.has(b.id);
            const fmt = loadBookFormat(b.id, b.category);
            const status = getBookReadingStatus(b, statusMap);
            const sMeta = statusMeta[status];
            const StatusIcon = sMeta.icon;
            const coverUrl = coverUrls[b.id];
            const palette = getCoverPalette(b.title);

            return (
              <article
                key={b.id}
                className="app-surface flex min-w-0 flex-col justify-between gap-4 rounded-2xl p-5"
              >
                <input
                  ref={(el) => {
                    coverInputRef.current[b.id] = el;
                  }}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e: ChangeEvent<HTMLInputElement>) => {
                    const file = e.target.files?.[0] || null;
                    e.target.value = '';
                    handleUploadCustomCover(b.id, file);
                  }}
                />

                <div className="flex min-w-0 gap-4">
                  {/* Miniature 3D Cover thumbnail */}
                  <button
                    type="button"
                    onClick={() => openBook(b)}
                    className="relative h-28 w-20 shrink-0 cursor-pointer overflow-hidden rounded-r-md rounded-l-[2px] shadow-md transition-transform hover:scale-[1.03]"
                    style={{ background: coverUrl ? '#1e1b18' : palette.bg }}
                  >
                    {coverUrl ? (
                      <img src={coverUrl} alt={b.title} className="h-full w-full object-cover" />
                    ) : (
                      <div
                        className="flex h-full w-full flex-col justify-between p-2 text-left"
                        style={{ color: palette.text }}
                      >
                        <span className="text-[8px] font-bold uppercase opacity-75">
                          {EBOOK_FORMAT_META[fmt].label}
                        </span>
                        <span className="line-clamp-3 font-serif text-[10px] font-semibold leading-tight">
                          {b.title}
                        </span>
                      </div>
                    )}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-0 w-2"
                      style={{
                        background:
                          'linear-gradient(90deg, rgba(0,0,0,0.4) 0%, rgba(255,255,255,0.2) 50%, transparent 100%)',
                      }}
                    />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="mb-1.5 flex items-start justify-between gap-2">
                      <p className="inline-flex min-w-0 items-center gap-1.5 text-xs text-[var(--app-ink-muted)]">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--app-gold)]" />
                        <span className="font-semibold text-[var(--app-ink)]">
                          {EBOOK_FORMAT_META[fmt].label}
                        </span>
                        <span>·</span>
                        <span className="truncate">{b.theme || 'Étude'}</span>
                      </p>
                      <button
                        type="button"
                        onClick={() => toggleBookFavorite(b)}
                        aria-label={
                          b.isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'
                        }
                        className={`shrink-0 cursor-pointer p-1 ${
                          b.isFavorite
                            ? 'text-[var(--app-gold)]'
                            : 'text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]'
                        }`}
                      >
                        <Star className={`h-4 w-4 ${b.isFavorite ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                    <h3 className="line-clamp-2 break-words font-serif text-xl leading-snug text-[var(--app-ink)]">
                      {b.title}
                    </h3>
                    <p className="mt-0.5 truncate text-xs text-[var(--app-ink-muted)]">{b.author}</p>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${sMeta.badgeCls}`}
                      >
                        <StatusIcon className="h-3 w-3" />
                        <select
                          value={status}
                          onChange={(e) =>
                            updateBookStatus(b.id, e.target.value as BookReadingStatus)
                          }
                          aria-label={b.title}
                          className="cursor-pointer bg-transparent focus:outline-none"
                        >
                          <option value="to_read">{t.library.statusToRead}</option>
                          <option value="reading">{t.library.statusReading}</option>
                          <option value="finished">{t.library.statusFinished}</option>
                          <option value="paused">{t.library.statusPaused}</option>
                        </select>
                      </span>
                      <span className="text-[11px] tabular-nums text-[var(--app-ink-muted)]">
                        {b.chapterCount} sect.
                      </span>
                      {(() => {
                        const nlm = getNotebookLmSummaryCounts(b.id);
                        if (!nlm.notes && !nlm.images && !nlm.hasAudio) return null;
                        return (
                          <span
                            title="Contenu NotebookLM local enregistré"
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--app-gold)]/40 bg-[var(--app-gold)]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--app-gold)]"
                          >
                            NLM
                            {nlm.notes > 0 ? ` ${nlm.notes}n` : ''}
                            {nlm.images > 0 ? ` ${nlm.images}i` : ''}
                            {nlm.hasAudio ? ' ♪' : ''}
                          </span>
                        );
                      })()}
                    </div>

                    {!availableLocally && (
                      <p className="mt-1.5 text-[11px] text-amber-700 dark:text-amber-400">
                        {t.library.missingLocalFile}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="mb-1.5 flex justify-between text-xs tabular-nums text-[var(--app-ink-muted)]">
                      <span>{t.library.progressLabel}</span>
                      <span>{b.progressPercent}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--app-surface-muted)]">
                      <div
                        className="h-full rounded-full bg-[var(--app-gold)] transition-all"
                        style={{ width: `${b.progressPercent}%` }}
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openBook(b)}
                      className="app-accent-btn min-h-[40px] cursor-pointer rounded-lg px-4 text-xs font-medium hover:opacity-90"
                    >
                      {b.progressPercent > 0 ? t.library.resumeBtn : t.library.openBtn}
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => coverInputRef.current[b.id]?.click()}
                        title={t.library.changeCover}
                        aria-label={t.library.changeCover}
                        className="cursor-pointer rounded-lg p-2 text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)] hover:text-[var(--app-ink)]"
                      >
                        <ImagePlus className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveBook(b)}
                        aria-label={t.common.deleteLabel}
                        className="cursor-pointer rounded-lg p-2 text-[var(--app-ink-muted)] hover:text-red-600 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

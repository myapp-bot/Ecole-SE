import { useEffect, useRef, useState } from 'react';
import { BookOpen, FileText, Loader2, Star, Trash2, Upload } from 'lucide-react';
import { ASSETS, BOOK_THEMES, generateDocId } from '../lib/constants';
import { CategorySelect } from '../components/CategorySelect';
import { useSectionCategories } from '../lib/customCategories';
import { deleteEpubFile, getLocalBookIds, saveEpubFile } from '../lib/epub';
import {
  deleteBookFormat,
  EBOOK_FORMAT_META,
  getBookFormatFromName,
  loadBookFormat,
  parseEbookBuffer,
  saveBookFormat,
  SUPPORTED_EBOOK_EXTENSIONS,
} from '../lib/ebook';
import { useWorkspace } from '../context/WorkspaceContext';
import type { BookMetadata } from '../lib/types';
import { EpubReader } from './EpubReader';

interface LibraryViewProps {
  initialBookId?: string | null;
  onConsumeInitialBook?: () => void;
}

export function LibraryView({ initialBookId, onConsumeInitialBook }: LibraryViewProps) {
  const { books, createBookMeta, toggleBookFavorite, removeBook, showToast } = useWorkspace();
  const [localIds, setLocalIds] = useState<Set<string>>(new Set());
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'favorites'>('all');
  const [themeFilter, setThemeFilter] = useState<string>('all');
  const [formatFilter, setFormatFilter] = useState<string>('all');
  const {
    categories: bookThemes,
    customCategories: customBookThemes,
    addCategory: addBookTheme,
    removeCategory: removeBookTheme,
  } = useSectionCategories('library', BOOK_THEMES);
  const [selectedThemeForImport, setSelectedThemeForImport] = useState<string>(BOOK_THEMES[0]);
  const [activeBook, setActiveBook] = useState<BookMetadata | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    getLocalBookIds().then((ids) => setLocalIds(new Set(ids)));
  }, [books.length]);

  useEffect(() => {
    if (initialBookId && books.length > 0) {
      const target = books.find((b) => b.id === initialBookId);
      if (target) setActiveBook(target);
      onConsumeInitialBook?.();
    }
  }, [initialBookId, books, onConsumeInitialBook]);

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

  if (activeBook) {
    return (
      <EpubReader
        book={activeBook}
        onClose={() => setActiveBook(null)}
      />
    );
  }

  const filtered = books.filter((b) => {
    if (filterMode === 'favorites' && !b.isFavorite) return false;
    if (themeFilter !== 'all' && b.theme !== themeFilter) return false;
    if (formatFilter !== 'all' && loadBookFormat(b.id, b.category) !== formatFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6 pb-10">
      {/* Header banner */}
      <div className="app-surface grid items-center gap-6 overflow-hidden rounded-2xl md:grid-cols-3">
        <div className="min-w-0 space-y-3 p-6 sm:p-8 md:col-span-2">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-[var(--app-gold)]">
            Étude personnelle · Hors ligne
          </p>
          <h1 className="font-serif text-3xl text-[var(--app-ink)] sm:text-4xl">
            Bibliothèque numérique
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-[var(--app-ink-muted)]">
            Importez vos livres électroniques et documents d’étude. Tous les fichiers sont lus et
            stockés localement sur votre appareil pour une lecture privée et 100 % hors ligne, avec
            signets, surlignages, notes mises en forme et analyses IA.
          </p>
          <p className="text-[11px] font-medium tracking-[0.06em] text-[var(--app-ink-muted)]">
            Formats acceptés : EPUB · PDF · TXT · Markdown · HTML · FB2
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <CategorySelect
              value={selectedThemeForImport}
              onChange={setSelectedThemeForImport}
              categories={bookThemes}
              customCategories={customBookThemes}
              onAddCategory={addBookTheme}
              onRemoveCustomCategory={removeBookTheme}
              ariaLabel="Thème pour l'import"
              placeholder="Nouveau thème…"
              className="w-full sm:w-auto sm:min-w-[210px]"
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
                  <span>Extraction hors ligne…</span>
                </>
              ) : (
                <>
                  <Upload className="h-3.5 w-3.5" />
                  <span>Importer un livre / PDF</span>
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

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 border-b border-[var(--app-border)] pb-4">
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
            Tous ({books.length})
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
            Favoris
          </button>
        </div>

        <select
          value={themeFilter}
          onChange={(e) => setThemeFilter(e.target.value)}
          aria-label="Filtrer par thème"
          className="min-h-[38px] rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs text-[var(--app-ink)]"
        >
          <option value="all">Tous les thèmes</option>
          {bookThemes.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>

        <select
          value={formatFilter}
          onChange={(e) => setFormatFilter(e.target.value)}
          aria-label="Filtrer par format"
          className="min-h-[38px] rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs text-[var(--app-ink)]"
        >
          <option value="all">Tous les formats</option>
          {(Object.keys(EBOOK_FORMAT_META) as (keyof typeof EBOOK_FORMAT_META)[]).map((fmt) => (
            <option key={fmt} value={fmt}>
              {EBOOK_FORMAT_META[fmt].label}
            </option>
          ))}
        </select>
      </div>

      {/* Book grid */}
      {filtered.length === 0 ? (
        <div className="app-surface rounded-2xl p-10 text-center sm:p-12">
          <BookOpen className="mx-auto mb-3 h-7 w-7 text-[var(--app-gold)] opacity-85" />
          <h3 className="mb-2 font-serif text-2xl text-[var(--app-ink)]">
            Votre bibliothèque est prête
          </h3>
          <p className="mx-auto max-w-md text-sm text-[var(--app-ink-muted)]">
            Importez un fichier EPUB, PDF, TXT, Markdown, HTML ou FB2 pour le lire hors ligne,
            l’annoter avec mise en forme personnalisable et générer des synthèses d’étude.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((b) => {
            const availableLocally = localIds.has(b.id);
            const fmt = loadBookFormat(b.id, b.category);
            return (
              <article
                key={b.id}
                className="app-surface flex min-w-0 flex-col justify-between gap-5 rounded-2xl p-6"
              >
                <div className="min-w-0">
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <p className="inline-flex min-w-0 items-center gap-1.5 text-xs text-[var(--app-ink-muted)]">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--app-gold)]" />
                      <span className="font-semibold text-[var(--app-ink)]">
                        {EBOOK_FORMAT_META[fmt].label}
                      </span>
                      <span>·</span>
                      <span className="truncate">{b.theme || 'Étude'}</span>
                      <span>·</span>
                      <span className="shrink-0 tabular-nums">{b.chapterCount} sect.</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => toggleBookFavorite(b)}
                      aria-label={b.isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                      className={`shrink-0 cursor-pointer p-1 ${
                        b.isFavorite
                          ? 'text-[var(--app-gold)]'
                          : 'text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]'
                      }`}
                    >
                      <Star className={`h-4 w-4 ${b.isFavorite ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                  <h3 className="break-words font-serif text-2xl leading-snug text-[var(--app-ink)]">
                    {b.title}
                  </h3>
                  <p className="mt-1 truncate text-xs text-[var(--app-ink-muted)]">{b.author}</p>
                  {!availableLocally && (
                    <p className="mt-2 text-[11px] text-amber-700 dark:text-amber-400">
                      Fichier local absent sur cet appareil
                    </p>
                  )}
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="mb-1.5 flex justify-between text-xs tabular-nums text-[var(--app-ink-muted)]">
                      <span>Progression</span>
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
                      onClick={() => setActiveBook(b)}
                      className="app-accent-btn min-h-[40px] cursor-pointer rounded-lg px-4 text-xs font-medium hover:opacity-90"
                    >
                      {b.progressPercent > 0 ? 'Reprendre la lecture' : 'Ouvrir'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        deleteBookFormat(b.id);
                        await removeBook(b.id);
                        showToast('Livre supprimé.');
                      }}
                      aria-label="Supprimer le livre"
                      className="cursor-pointer p-2 text-[var(--app-ink-muted)] hover:text-red-600 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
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

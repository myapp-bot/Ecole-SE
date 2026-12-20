import { useEffect, useRef, useState } from 'react';
import { BookOpen, Loader2, Star, Trash2, Upload } from 'lucide-react';
import { ASSETS, BOOK_THEMES, generateDocId } from '../lib/constants';
import { deleteEpubFile, getLocalBookIds, parseEpubBuffer, saveEpubFile } from '../lib/epub';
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
    if (!file.name.toLowerCase().endsWith('.epub')) {
      setImportError('Veuillez sélectionner un fichier au format .epub.');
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
      const parsed = await parseEpubBuffer(buffer);
      const bookId = generateDocId('book');
      createdBookId = bookId;
      await saveEpubFile(bookId, buffer);
      await createBookMeta(
        {
          title: parsed.title,
          author: parsed.author,
          theme: selectedThemeForImport,
          category: 'EPUB importé',
          chapterCount: parsed.chapters.length,
          lastChapterIndex: 0,
          lastScrollRatio: 0,
          progressPercent: 0,
          isFavorite: false,
        },
        bookId
      );
      setLocalIds((prev) => new Set(prev).add(bookId));
      showToast(`« ${parsed.title} » ajouté à votre bibliothèque.`);
    } catch (err) {
      if (createdBookId) {
        await deleteEpubFile(createdBookId).catch(() => {});
      }
      const raw = err instanceof Error ? err.message : "Impossible d'importer ce fichier EPUB.";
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
    return true;
  });

  return (
    <div className="space-y-6 pb-10">
      {/* Header banner */}
      <div className="grid md:grid-cols-3 gap-6 items-center bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl overflow-hidden">
        <div className="md:col-span-2 p-6 sm:p-8 space-y-3">
          <p className="text-xs tracking-[0.14em] uppercase text-[#57534E] dark:text-[#A6A29A]">
            Étude personnelle
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl text-[#1C1917] dark:text-[#F2EFEA]">
            Bibliothèque EPUB
          </h1>
          <p className="text-sm text-[#57534E] dark:text-[#A6A29A] max-w-xl leading-relaxed">
            Importez vos livres chrétiens au format EPUB. Les fichiers restent stockés localement dans
            votre navigateur pour une lecture privée et hors ligne, tandis que vos signets, notes et
            progressions sont synchronisés.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <select
              value={selectedThemeForImport}
              onChange={(e) => setSelectedThemeForImport(e.target.value)}
              aria-label="Thème pour l'import"
              className="px-3 py-2 text-xs rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
            >
              {BOOK_THEMES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <input
              ref={fileInputRef}
              type="file"
              accept=".epub"
              onChange={(e) => handleImport(e.target.files?.[0] || null)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316] text-xs font-medium cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {importing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Importation…</span>
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5" />
                  <span>Importer un livre EPUB</span>
                </>
              )}
            </button>
          </div>
          {importError && (
            <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">{importError}</p>
          )}
        </div>
        <div className="hidden md:block h-full min-h-[200px] relative">
          <img
            src={ASSETS.libraryRoom}
            alt="Salle de lecture calme avec rayonnages en chêne clair"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 pb-4 border-b border-[#E4DFD6] dark:border-[#2A2F38]">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F0ECE4] dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38]">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              filterMode === 'all'
                ? 'bg-white dark:bg-[#252A33] text-[#1C1917] dark:text-[#F2EFEA]'
                : 'text-[#57534E] dark:text-[#A6A29A]'
            }`}
          >
            Tous ({books.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('favorites')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              filterMode === 'favorites'
                ? 'bg-white dark:bg-[#252A33] text-[#1C1917] dark:text-[#F2EFEA]'
                : 'text-[#57534E] dark:text-[#A6A29A]'
            }`}
          >
            Favoris
          </button>
        </div>

        <select
          value={themeFilter}
          onChange={(e) => setThemeFilter(e.target.value)}
          aria-label="Filtrer par thème"
          className="px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38]"
        >
          <option value="all">Tous les thèmes</option>
          {BOOK_THEMES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      {/* Book grid */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-12 text-center">
          <BookOpen className="w-7 h-7 mx-auto mb-3 text-[#8B6D3B] dark:text-[#C4A56E] opacity-80" />
          <h3 className="font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA] mb-2">
            Votre bibliothèque est prête
          </h3>
          <p className="text-sm text-[#57534E] dark:text-[#A6A29A] max-w-md mx-auto mb-5">
            Cliquez sur « Importer un livre EPUB » pour ajouter un ouvrage, le lire hors ligne,
            l’annoter et demander des synthèses intelligentes chapitre par chapitre.
          </p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((b) => {
            const availableLocally = localIds.has(b.id);
            return (
              <article
                key={b.id}
                className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-6 flex flex-col justify-between gap-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <p className="text-xs text-[#57534E] dark:text-[#A6A29A]">
                      {b.theme || 'Étude'} · {b.chapterCount} ch.
                    </p>
                    <button
                      type="button"
                      onClick={() => toggleBookFavorite(b)}
                      aria-label={b.isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                      className={`p-1 cursor-pointer ${
                        b.isFavorite
                          ? 'text-[#8B6D3B] dark:text-[#C4A56E]'
                          : 'text-[#A6A29A] hover:text-[#1C1917]'
                      }`}
                    >
                      <Star className={`w-4 h-4 ${b.isFavorite ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                  <h3 className="font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA] leading-snug">
                    {b.title}
                  </h3>
                  <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mt-1">{b.author}</p>
                  {!availableLocally && (
                    <p className="text-[11px] text-[#9A3412] dark:text-[#FDBA74] mt-2">
                      Fichier local absent sur cet appareil
                    </p>
                  )}
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-xs mb-1.5 tabular-nums text-[#57534E] dark:text-[#A6A29A]">
                      <span>Progression</span>
                      <span>{b.progressPercent}%</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#EFEBE3] dark:bg-[#252A32] overflow-hidden">
                      <div
                        className="h-full bg-[#8B6D3B] dark:bg-[#C4A56E] rounded-full"
                        style={{ width: `${b.progressPercent}%` }}
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setActiveBook(b)}
                      className="px-4 py-2 text-xs font-medium rounded-lg bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316] hover:opacity-90 cursor-pointer"
                    >
                      {b.progressPercent > 0 ? 'Reprendre la lecture' : 'Ouvrir'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await removeBook(b.id);
                        showToast('Livre supprimé.');
                      }}
                      aria-label="Supprimer le livre"
                      className="p-2 text-[#57534E] hover:text-[#B91C1C] dark:text-[#A6A29A] dark:hover:text-[#F87171] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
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

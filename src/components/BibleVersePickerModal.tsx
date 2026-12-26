import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Check, Download, Search, X } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  formatVerseRangeRef,
  loadBibleData,
  parseBibleJsonFileVersions,
  saveBibleData,
  searchInBible,
} from '../lib/bible';
import type { ParsedBibleData, ParsedBibleVerse, VerseHandoff } from '../lib/types';

interface BibleVersePickerModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (handoff: VerseHandoff) => void;
  title?: string;
  allowRange?: boolean;
}

export function BibleVersePickerModal({
  open,
  onClose,
  onSelect,
  title = 'Insérer un verset biblique',
  allowRange = true,
}: BibleVersePickerModalProps) {
  const { bibles, createBibleMeta, showToast } = useWorkspace();
  const [selectedBibleId, setSelectedBibleId] = useState<string>('');
  const [loadedData, setLoadedData] = useState<ParsedBibleData | null>(null);
  const [loadingBible, setLoadingBible] = useState(false);
  const [importingSample, setImportingSample] = useState(false);

  const [tab, setTab] = useState<'nav' | 'search'>('nav');
  const [testament, setTestament] = useState<'OT' | 'NT'>('OT');
  const [step, setStep] = useState<'book' | 'chapter' | 'verse'>('book');
  const [bookNumber, setBookNumber] = useState<number>(10);
  const [chapter, setChapter] = useState<number>(1);
  const [verseStart, setVerseStart] = useState<number | null>(null);
  const [verseEnd, setVerseEnd] = useState<number | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [insertMode, setInsertMode] = useState<'full' | 'ref_only'>(() => {
    try {
      return localStorage.getItem('ese_verse_insert_mode_v1') === 'ref_only' ? 'ref_only' : 'full';
    } catch {
      return 'full';
    }
  });
  const [includeVersion, setIncludeVersion] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ese_verse_include_version_v1') !== '0';
    } catch {
      return true;
    }
  });

  const handleSetInsertMode = (mode: 'full' | 'ref_only') => {
    setInsertMode(mode);
    try {
      localStorage.setItem('ese_verse_insert_mode_v1', mode);
    } catch {
      // ignore storage errors
    }
  };

  const handleToggleIncludeVersion = () => {
    setIncludeVersion((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('ese_verse_include_version_v1', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Pick default bible when opened
  useEffect(() => {
    if (!open) return;
    if (bibles.length > 0 && (!selectedBibleId || !bibles.some((b) => b.id === selectedBibleId))) {
      const fav = bibles.find((b) => b.isFavorite) || bibles[0];
      setSelectedBibleId(fav.id);
    }
  }, [open, bibles, selectedBibleId]);

  // Load selected bible from IndexedDB
  useEffect(() => {
    if (!open || !selectedBibleId) {
      setLoadedData(null);
      return;
    }
    let cancelled = false;
    setLoadingBible(true);
    loadBibleData(selectedBibleId)
      .then((data) => {
        if (cancelled) return;
        setLoadedData(data);
        if (data && data.books.length > 0) {
          const meta = bibles.find((b) => b.id === selectedBibleId);
          const targetBook =
            data.books.find((b) => b.bookNumber === meta?.lastBookNumber) || data.books[0];
          setBookNumber(targetBook.bookNumber);
          setTestament(targetBook.testament);
          setChapter(
            meta?.lastChapter ? Math.min(meta.lastChapter, targetBook.chapterCount) : 1
          );
          setVerseStart(null);
          setVerseEnd(null);
          setStep('book');
        }
      })
      .catch(() => {
        if (!cancelled) setLoadedData(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingBible(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, selectedBibleId, bibles]);

  const activeBook = useMemo(() => {
    if (!loadedData) return null;
    return loadedData.books.find((b) => b.bookNumber === bookNumber) || loadedData.books[0] || null;
  }, [loadedData, bookNumber]);

  const filteredBooks = useMemo(() => {
    if (!loadedData) return [];
    return loadedData.books.filter((b) => b.testament === testament);
  }, [loadedData, testament]);

  const chapterVerses = useMemo<ParsedBibleVerse[]>(() => {
    if (!loadedData || !activeBook) return [];
    return loadedData.verses.filter(
      (v) => v.bookNumber === activeBook.bookNumber && v.chapter === chapter
    );
  }, [loadedData, activeBook, chapter]);

  const searchHits = useMemo(() => {
    if (!loadedData || searchQuery.trim().length < 2) return [];
    return searchInBible(loadedData, searchQuery.trim(), 'all', 40);
  }, [loadedData, searchQuery]);

  if (!open) return null;

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportingSample(true);
    try {
      const versions = await parseBibleJsonFileVersions(file);
      let firstId = '';
      let firstData: ParsedBibleData | null = null;
      for (let i = 0; i < versions.length; i++) {
        const parsed = versions[i];
        const bibleId = `bible_${Date.now()}_${i}`;
        await saveBibleData(bibleId, parsed);
        await createBibleMeta(
          {
            name: parsed.name,
            description: parsed.description || 'Version importée (format JSON)',
            language: parsed.language || 'mg',
            format: parsed.format,
            bookCount: parsed.books.length,
            verseCount: parsed.verses.length,
            isFavorite: bibles.length === 0 && i === 0,
            lastBookNumber: parsed.books[0]?.bookNumber ?? 10,
            lastChapter: 1,
          },
          bibleId
        );
        if (!firstId) {
          firstId = bibleId;
          firstData = parsed;
        }
      }
      if (firstId && firstData) {
        setSelectedBibleId(firstId);
        setLoadedData(firstData);
      }
      if (versions.length > 1) {
        showToast(`${versions.length} versions séparées : ${versions.map((v) => v.name).join(' · ')}`);
      } else if (firstData) {
        showToast(`Bible « ${firstData.name} » importée (${firstData.verses.length} versets).`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Format JSON Bible non reconnu.');
    } finally {
      setImportingSample(false);
    }
  };

  const handlePickVerse = (vNum: number) => {
    if (!allowRange || verseStart === null) {
      setVerseStart(vNum);
      setVerseEnd(vNum);
      return;
    }
    if (verseEnd !== null && verseStart !== verseEnd) {
      setVerseStart(vNum);
      setVerseEnd(vNum);
      return;
    }
    if (vNum === verseStart) {
      setVerseStart(null);
      setVerseEnd(null);
      return;
    }
    setVerseStart(Math.min(verseStart, vNum));
    setVerseEnd(Math.max(verseStart, vNum));
  };

  const handleConfirmSelection = () => {
    if (!loadedData || !activeBook || verseStart === null) return;
    const s = Math.min(verseStart, verseEnd ?? verseStart);
    const e = Math.max(verseStart, verseEnd ?? verseStart);
    const picked = chapterVerses.filter((v) => v.verse >= s && v.verse <= e);
    const baseRef = formatVerseRangeRef(activeBook.longName, chapter, s, e);
    const reference = includeVersion && loadedData.name ? `${baseRef} (${loadedData.name})` : baseRef;
    const text =
      insertMode === 'ref_only'
        ? ''
        : picked.map((v) => (picked.length > 1 ? `${v.verse} ${v.text}` : v.text)).join(' ');
    onSelect({
      reference,
      text,
      versionName: includeVersion ? loadedData.name : undefined,
      insertMode,
      bookNumber: activeBook.bookNumber,
      chapter,
      verseStart: s,
      verseEnd: e,
    });
    onClose();
  };

  const handleSelectSearchHit = (hit: {
    bookNumber: number;
    bookName: string;
    chapter: number;
    verse: number;
    text: string;
  }) => {
    const baseRef = formatVerseRangeRef(hit.bookName, hit.chapter, hit.verse, hit.verse);
    const vName = loadedData?.name;
    const reference = includeVersion && vName ? `${baseRef} (${vName})` : baseRef;
    onSelect({
      reference,
      text: insertMode === 'ref_only' ? '' : hit.text,
      versionName: includeVersion ? vName : undefined,
      insertMode,
      bookNumber: hit.bookNumber,
      chapter: hit.chapter,
      verseStart: hit.verse,
      verseEnd: hit.verse,
    });
    onClose();
  };

  const selectedRangeLabel =
    activeBook && verseStart !== null
      ? formatVerseRangeRef(activeBook.longName, chapter, verseStart, verseEnd ?? verseStart)
      : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink)] shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--app-border)] px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <BookOpen className="h-4.5 w-4.5 shrink-0 text-[var(--app-accent)]" />
            <h2 className="truncate font-serif text-xl font-medium">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Version + Tabs */}
        {bibles.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--app-border)] px-4 py-2.5 sm:px-6">
            <div className="flex items-center gap-1 rounded-lg bg-[var(--app-surface-muted)] p-0.5">
              <button
                type="button"
                onClick={() => setTab('nav')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  tab === 'nav'
                    ? 'bg-[var(--app-surface)] text-[var(--app-ink)] shadow-xs'
                    : 'text-[var(--app-ink-muted)]'
                }`}
              >
                Table des livres
              </button>
              <button
                type="button"
                onClick={() => setTab('search')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  tab === 'search'
                    ? 'bg-[var(--app-surface)] text-[var(--app-ink)] shadow-xs'
                    : 'text-[var(--app-ink-muted)]'
                }`}
              >
                Recherche
              </button>
            </div>

            <select
              value={selectedBibleId}
              onChange={(e) => setSelectedBibleId(e.target.value)}
              className="min-w-0 max-w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1.5 text-xs text-[var(--app-ink)] sm:max-w-[220px]"
            >
              {bibles.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            <div className="flex w-full flex-wrap items-center justify-between gap-2 border-t border-[var(--app-border)]/70 pt-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-[var(--app-ink-muted)]">
                  Insertion :
                </span>
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--app-border)] bg-[var(--app-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--app-ink)]">
                  <input
                    type="checkbox"
                    checked={includeVersion}
                    onChange={handleToggleIncludeVersion}
                    className="accent-[var(--app-accent)]"
                  />
                  <span>Avec version</span>
                </label>
              </div>
              <div className="inline-flex rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-muted)] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => handleSetInsertMode('full')}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition ${
                    insertMode === 'full'
                      ? 'bg-[var(--app-surface)] text-[var(--app-ink)] shadow-xs'
                      : 'text-[var(--app-ink-muted)]'
                  }`}
                >
                  Texte + réf.
                </button>
                <button
                  type="button"
                  onClick={() => handleSetInsertMode('ref_only')}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition ${
                    insertMode === 'ref_only'
                      ? 'bg-[var(--app-surface)] text-[var(--app-accent)] shadow-xs'
                      : 'text-[var(--app-ink-muted)]'
                  }`}
                >
                  Réf. cliquable
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          {bibles.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <BookOpen className="mb-3 h-10 w-10 text-[var(--app-gold)] opacity-80" />
              <p className="font-serif text-xl font-medium">Aucune Bible disponible hors ligne</p>
              <p className="mt-1.5 max-w-md text-sm text-[var(--app-ink-muted)]">
                Importez votre fichier Bible au format JSON (Malagasy MG ou King James KJV avec numéros Strong’s) pour sélectionner et insérer des versets hors ligne.
              </p>
              <label className="app-accent-btn mt-5 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-medium">
                <Download className="h-4 w-4" />
                <span>{importingSample ? 'Import en cours…' : 'Importer une Bible JSON'}</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  disabled={importingSample}
                  onChange={handleImportJsonFile}
                  className="hidden"
                />
              </label>
            </div>
          ) : loadingBible ? (
            <div className="py-12 text-center text-sm text-[var(--app-ink-muted)]">
              Lecture de la version locale…
            </div>
          ) : !loadedData ? (
            <div className="py-10 text-center text-sm text-[var(--app-ink-muted)]">
              Impossible de lire cette version sur cet appareil. Importez-la à nouveau dans la section Bible.
            </div>
          ) : tab === 'nav' ? (
            <div className="space-y-4">
              {/* Breadcrumb */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setStep('book')}
                  className={`rounded-md px-2.5 py-1.5 font-medium ${
                    step === 'book'
                      ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                      : 'text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)]'
                  }`}
                >
                  1. {activeBook ? activeBook.longName : 'Livre'}
                </button>
                <span className="text-[var(--app-ink-muted)]">/</span>
                <button
                  type="button"
                  onClick={() => setStep('chapter')}
                  className={`rounded-md px-2.5 py-1.5 font-medium tabular-nums ${
                    step === 'chapter'
                      ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                      : 'text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)]'
                  }`}
                >
                  2. Ch. {chapter}
                </button>
                <span className="text-[var(--app-ink-muted)]">/</span>
                <button
                  type="button"
                  onClick={() => setStep('verse')}
                  className={`rounded-md px-2.5 py-1.5 font-medium tabular-nums ${
                    step === 'verse'
                      ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                      : 'text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)]'
                  }`}
                >
                  3. Versets{verseStart !== null ? ` (${verseStart}${verseEnd && verseEnd !== verseStart ? `-${verseEnd}` : ''})` : ''}
                </button>
              </div>

              {step === 'book' && (
                <div className="space-y-3">
                  <div className="flex gap-1.5 border-b border-[var(--app-border)] pb-2">
                    <button
                      type="button"
                      onClick={() => setTestament('OT')}
                      className={`min-h-[38px] rounded-md px-3 text-xs font-medium transition ${
                        testament === 'OT'
                          ? 'app-accent-btn'
                          : 'bg-[var(--app-surface-muted)] text-[var(--app-ink-muted)]'
                      }`}
                    >
                      Ancien Testament
                    </button>
                    <button
                      type="button"
                      onClick={() => setTestament('NT')}
                      className={`min-h-[38px] rounded-md px-3 text-xs font-medium transition ${
                        testament === 'NT'
                          ? 'app-accent-btn'
                          : 'bg-[var(--app-surface-muted)] text-[var(--app-ink-muted)]'
                      }`}
                    >
                      Nouveau Testament
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {filteredBooks.map((b) => {
                      const active = b.bookNumber === bookNumber;
                      return (
                        <button
                          key={b.bookNumber}
                          type="button"
                          onClick={() => {
                            setBookNumber(b.bookNumber);
                            setChapter(1);
                            setVerseStart(null);
                            setVerseEnd(null);
                            setStep('chapter');
                          }}
                          className={`min-h-[42px] truncate rounded-lg border px-3 py-2 text-left text-xs font-medium transition ${
                            active
                              ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                              : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink)] hover:border-[var(--app-border-strong)]'
                          }`}
                        >
                          {b.longName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {step === 'chapter' && activeBook && (
                <div className="space-y-3">
                  <p className="text-xs text-[var(--app-ink-muted)]">
                    Choisissez un chapitre dans <strong className="text-[var(--app-ink)]">{activeBook.longName}</strong> :
                  </p>
                  <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-8">
                    {Array.from({ length: activeBook.chapterCount }, (_, i) => i + 1).map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => {
                          setChapter(ch);
                          setVerseStart(null);
                          setVerseEnd(null);
                          setStep('verse');
                        }}
                        className={`flex min-h-[42px] items-center justify-center rounded-lg border text-sm font-medium tabular-nums transition ${
                          ch === chapter
                            ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                            : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink)] hover:border-[var(--app-border-strong)]'
                        }`}
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {step === 'verse' && activeBook && (
                <div className="space-y-3">
                  <p className="text-xs text-[var(--app-ink-muted)]">
                    {allowRange
                      ? 'Touchez un verset (ou deux pour sélectionner une plage) puis validez :'
                      : 'Touchez le verset à insérer :'}
                  </p>
                  <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-10">
                    {chapterVerses.map((v) => {
                      const inRange =
                        verseStart !== null &&
                        v.verse >= Math.min(verseStart, verseEnd ?? verseStart) &&
                        v.verse <= Math.max(verseStart, verseEnd ?? verseStart);
                      return (
                        <button
                          key={v.verse}
                          type="button"
                          onClick={() => handlePickVerse(v.verse)}
                          className={`flex min-h-[40px] items-center justify-center rounded-lg border text-xs font-medium tabular-nums transition ${
                            inRange
                              ? 'app-accent-btn border-transparent'
                              : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink)] hover:border-[var(--app-border-strong)]'
                          }`}
                        >
                          {v.verse}
                        </button>
                      );
                    })}
                  </div>

                  {/* Verse text preview */}
                  <div className="max-h-60 space-y-2 overflow-y-auto rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3.5">
                    {chapterVerses.map((v) => {
                      const inRange =
                        verseStart !== null &&
                        v.verse >= Math.min(verseStart, verseEnd ?? verseStart) &&
                        v.verse <= Math.max(verseStart, verseEnd ?? verseStart);
                      return (
                        <button
                          key={v.verse}
                          type="button"
                          onClick={() => handlePickVerse(v.verse)}
                          className={`block w-full rounded-lg px-2.5 py-2 text-left text-sm leading-relaxed transition ${
                            inRange
                              ? 'bg-[var(--app-accent-soft)] text-[var(--app-ink)]'
                              : 'hover:bg-[var(--app-surface-muted)]'
                          }`}
                        >
                          <span className="mr-1.5 text-xs font-semibold text-[var(--app-gold)] tabular-nums">
                            {v.verse}
                          </span>
                          <span className="break-words">{v.text}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--app-ink-muted)]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher un mot-clé (paix, lumière, foi…)"
                  className="min-h-[44px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] pl-9 pr-3 text-sm text-[var(--app-ink)] placeholder:text-[var(--app-ink-muted)] focus:border-[var(--app-accent)] focus:outline-none"
                />
              </div>
              {searchQuery.trim().length < 2 ? (
                <p className="py-8 text-center text-xs text-[var(--app-ink-muted)]">
                  Saisissez au moins 2 caractères pour rechercher instantanément hors ligne.
                </p>
              ) : searchHits.length === 0 ? (
                <p className="py-8 text-center text-xs text-[var(--app-ink-muted)]">
                  Aucun verset trouvé pour « {searchQuery.trim()} ».
                </p>
              ) : (
                <div className="space-y-2">
                  {searchHits.map((h) => (
                    <button
                      key={`${h.bookNumber}-${h.chapter}-${h.verse}`}
                      type="button"
                      onClick={() => handleSelectSearchHit(h)}
                      className="block w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3 text-left transition hover:border-[var(--app-accent)]"
                    >
                      <div className="text-xs font-semibold text-[var(--app-gold)]">
                        {formatVerseRangeRef(h.bookName, h.chapter, h.verse, h.verse)}
                      </div>
                      <p className="mt-1 break-words text-sm leading-relaxed text-[var(--app-ink)]">
                        {h.text}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer confirm bar for navigation mode */}
        {tab === 'nav' && loadedData && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--app-border)] bg-[var(--app-surface-muted)] px-4 py-3 sm:px-6">
            <div className="min-w-0 truncate text-xs text-[var(--app-ink-muted)]">
              {selectedRangeLabel ? (
                <span className="font-medium text-[var(--app-ink)]">{selectedRangeLabel}</span>
              ) : (
                'Sélectionnez un verset à insérer'
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3.5 text-xs font-medium text-[var(--app-ink-muted)]"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={verseStart === null}
                onClick={handleConfirmSelection}
                className="app-accent-btn inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-4 text-xs font-medium disabled:opacity-45"
              >
                <Check className="h-3.5 w-3.5" />
                Insérer
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

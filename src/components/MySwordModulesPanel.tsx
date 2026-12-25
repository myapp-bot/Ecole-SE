import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookA,
  Check,
  Loader2,
  MessageSquareText,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  BUNDLED_EASTON_ID,
  BUNDLED_EASTON_URL,
  deleteMySwordModule,
  findDictEntryByTerm,
  importMySwordFile,
  importMySwordFromUrl,
  listMySwordModules,
  loadMySwordEntries,
  lookupCommentsForChapter,
  mySwordBookToCanonical,
  sanitizeMySwordHtml,
  searchDictEntries,
  stripHtmlToPlainText,
  type MySwordCommentEntry,
  type MySwordDictEntry,
  type MySwordModuleMeta,
} from '../lib/mysword';

interface MySwordModulesPanelProps {
  bookNumber: number;
  bookName: string;
  chapter: number;
  selectedVerse?: number | null;
  defaultSubTab?: 'dictionary' | 'commentary';
  refreshKey?: number;
  onOpenBibleRef?: (bookNumber: number, chapter: number, verse: number) => void;
  onNotify?: (msg: string) => void;
  onModulesChanged?: (modules: MySwordModuleMeta[]) => void;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export function MySwordModulesPanel({
  bookNumber,
  bookName,
  chapter,
  selectedVerse,
  defaultSubTab,
  refreshKey,
  onOpenBibleRef,
  onNotify,
  onModulesChanged,
}: MySwordModulesPanelProps) {
  const { t } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [modules, setModules] = useState<MySwordModuleMeta[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [importing, setImporting] = useState(false);
  const [installingEaston, setInstallingEaston] = useState(false);
  const [subTab, setSubTab] = useState<'dictionary' | 'commentary'>(
    defaultSubTab || 'dictionary'
  );

  // Dictionary state
  const [activeDictId, setActiveDictId] = useState<string>('');
  const [dictEntries, setDictEntries] = useState<MySwordDictEntry[]>([]);
  const [dictLoading, setDictLoading] = useState(false);
  const [dictQuery, setDictQuery] = useState('');
  const [selectedWord, setSelectedWord] = useState<MySwordDictEntry | null>(null);
  const [wordHistory, setWordHistory] = useState<MySwordDictEntry[]>([]);

  // Commentary state
  const [activeCmtId, setActiveCmtId] = useState<string>('');
  const [cmtEntries, setCmtEntries] = useState<MySwordCommentEntry[]>([]);
  const [cmtLoading, setCmtLoading] = useState(false);

  const [listError, setListError] = useState<string | null>(null);
  const onModulesChangedRef = useRef(onModulesChanged);
  onModulesChangedRef.current = onModulesChanged;

  const dictModules = useMemo(
    () => modules.filter((m) => m.kind === 'dictionary'),
    [modules]
  );
  const cmtModules = useMemo(
    () => modules.filter((m) => m.kind === 'commentary'),
    [modules]
  );

  const refreshModules = async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const list = await listMySwordModules();
      setModules(list);
      onModulesChangedRef.current?.(list);
      const firstDict = list.find((m) => m.kind === 'dictionary');
      const firstCmt = list.find((m) => m.kind === 'commentary');
      setActiveDictId((curr) =>
        curr && list.some((m) => m.id === curr && m.kind === 'dictionary')
          ? curr
          : firstDict?.id || ''
      );
      setActiveCmtId((curr) =>
        curr && list.some((m) => m.id === curr && m.kind === 'commentary')
          ? curr
          : firstCmt?.id || ''
      );
      if (!defaultSubTab && !firstDict && firstCmt) {
        setSubTab('commentary');
      }
    } catch (err) {
      setListError(
        err instanceof Error ? err.message : 'Impossible de lire les modules locaux.'
      );
    } finally {
      setLoadingList(false);
    }
  };

  const hasBundledEaston = useMemo(
    () =>
      modules.some(
        (m) => m.id === BUNDLED_EASTON_ID || m.abbreviation.toLowerCase() === 'easton'
      ),
    [modules]
  );

  useEffect(() => {
    refreshModules();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  useEffect(() => {
    if (defaultSubTab) setSubTab(defaultSubTab);
  }, [defaultSubTab]);

  // Load selected dictionary entries
  useEffect(() => {
    if (!activeDictId) {
      setDictEntries([]);
      setSelectedWord(null);
      setWordHistory([]);
      return;
    }
    let cancelled = false;
    setDictLoading(true);
    setWordHistory([]);
    loadMySwordEntries<MySwordDictEntry[]>(activeDictId)
      .then((list) => {
        if (cancelled) return;
        const items = list || [];
        setDictEntries(items);
        setSelectedWord(items[0] || null);
      })
      .catch(() => {
        if (!cancelled) {
          setDictEntries([]);
          setSelectedWord(null);
        }
      })
      .finally(() => {
        if (!cancelled) setDictLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeDictId]);

  // Load selected commentary entries
  useEffect(() => {
    if (!activeCmtId) {
      setCmtEntries([]);
      return;
    }
    let cancelled = false;
    setCmtLoading(true);
    loadMySwordEntries<MySwordCommentEntry[]>(activeCmtId)
      .then((list) => {
        if (!cancelled) setCmtEntries(list || []);
      })
      .catch(() => {
        if (!cancelled) setCmtEntries([]);
      })
      .finally(() => {
        if (!cancelled) setCmtLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCmtId]);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true);
    try {
      const meta = await importMySwordFile(file);
      await refreshModules();
      if (meta.kind === 'dictionary') {
        setActiveDictId(meta.id);
        setSubTab('dictionary');
      } else {
        setActiveCmtId(meta.id);
        setSubTab('commentary');
      }
      onNotify?.(
        `« ${meta.title} » importé (${meta.entryCount.toLocaleString('fr-FR')} entrées).`
      );
    } catch (err) {
      onNotify?.(
        err instanceof Error
          ? err.message
          : 'Erreur lors de la lecture du module MySword.'
      );
    } finally {
      setImporting(false);
    }
  };

  const handleInstallEaston = async () => {
    setInstallingEaston(true);
    try {
      const meta = await importMySwordFromUrl(
        BUNDLED_EASTON_URL,
        'eastons.dct.mybible',
        {
          fixedId: BUNDLED_EASTON_ID,
          overrideTitle: 'Easton’s Illustrated Bible Dictionary',
          overrideAbbreviation: 'Easton',
        }
      );
      await refreshModules();
      setActiveDictId(meta.id);
      setSubTab('dictionary');
      onNotify?.(
        `« ${meta.title} » installé (${meta.entryCount.toLocaleString('fr-FR')} entrées).`
      );
    } catch (err) {
      onNotify?.(
        err instanceof Error
          ? err.message
          : 'Erreur lors de l’installation du dictionnaire Easton.'
      );
    } finally {
      setInstallingEaston(false);
    }
  };

  const handleRichTextClick = (e: React.MouseEvent<HTMLElement>) => {
    const target = (e.target as HTMLElement).closest('[data-ms-bible], [data-ms-dict]');
    if (!target) return;

    const bibleAttr = target.getAttribute('data-ms-bible');
    if (bibleAttr) {
      const match = bibleAttr.match(/^(\d{1,2})\.(\d{1,3})\.(\d{1,3})$/);
      if (match && onOpenBibleRef) {
        const bCanonical = mySwordBookToCanonical(Number(match[1]));
        const ch = Math.max(1, Number(match[2]));
        const vs = Math.max(1, Number(match[3]));
        onOpenBibleRef(bCanonical, ch, vs);
      }
      return;
    }

    const dictAttr = target.getAttribute('data-ms-dict');
    if (dictAttr && dictEntries.length > 0) {
      const found = findDictEntryByTerm(dictEntries, dictAttr);
      if (found) {
        if (selectedWord && selectedWord.word !== found.word) {
          setWordHistory((prev) => [...prev.slice(-19), selectedWord]);
        }
        setSelectedWord(found);
      } else {
        setDictQuery(dictAttr);
        onNotify?.(`Terme « ${dictAttr} » non trouvé exactement — filtré dans la liste.`);
      }
    }
  };

  const handleDelete = async (mod: MySwordModuleMeta) => {
    try {
      await deleteMySwordModule(mod.id);
      await refreshModules();
      onNotify?.(`Module « ${mod.title} » supprimé.`);
    } catch {
      onNotify?.('Impossible de supprimer ce module.');
    }
  };

  const filteredDict = useMemo(
    () => searchDictEntries(dictEntries, dictQuery, 60),
    [dictEntries, dictQuery]
  );

  const chapterComments = useMemo(
    () => lookupCommentsForChapter(cmtEntries, bookNumber, chapter),
    [cmtEntries, bookNumber, chapter]
  );

  return (
    <div className="space-y-3">
      <input
        ref={fileInputRef}
        type="file"
        accept=".mybible,.dct,.cmt,.sqlite,.sqlite3,.db"
        onChange={handleImportFile}
        className="hidden"
      />

      {/* Header + Import button */}
      <div className="flex flex-col gap-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h3 className="font-serif text-xl font-semibold text-[var(--app-ink)]">
            {t.common.modulesTitle}
          </h3>
          <p className="mt-0.5 text-xs text-[var(--app-ink-muted)]">
            {t.common.modulesDesc}
          </p>
        </div>
        <button
          type="button"
          disabled={importing}
          onClick={() => fileInputRef.current?.click()}
          className="app-accent-btn inline-flex min-h-[40px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold disabled:opacity-60"
        >
          {importing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Upload className="h-4 w-4" />
          )}
          <span>{t.common.importModuleBtn}</span>
        </button>
      </div>

      {/* Sub-tabs */}
      <div className="inline-flex rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-muted)] p-1 text-xs">
        <button
          type="button"
          onClick={() => setSubTab('dictionary')}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold ${
            subTab === 'dictionary'
              ? 'bg-[var(--app-surface)] text-[var(--app-ink)] shadow-xs'
              : 'text-[var(--app-ink-muted)]'
          }`}
        >
          <BookA className="h-3.5 w-3.5" />
          <span>
            {t.common.dictionaries} ({dictModules.length})
          </span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('commentary')}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold ${
            subTab === 'commentary'
              ? 'bg-[var(--app-surface)] text-[var(--app-ink)] shadow-xs'
              : 'text-[var(--app-ink-muted)]'
          }`}
        >
          <MessageSquareText className="h-3.5 w-3.5" />
          <span>
            {t.common.commentaries} ({cmtModules.length})
          </span>
        </button>
      </div>

      {loadingList ? (
        <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--app-ink-muted)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--app-accent)]" />
          <span>{t.common.loadingModules}</span>
        </div>
      ) : listError ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-rose-300 bg-rose-50/70 p-4 text-center text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-200">
          <p>{listError}</p>
          <button
            type="button"
            onClick={refreshModules}
            className="cursor-pointer rounded-lg border border-current px-3 py-1.5 font-semibold"
          >
            {t.common.retry}
          </button>
        </div>
      ) : subTab === 'dictionary' ? (
        <>
          {!hasBundledEaston && (
            <div className="flex flex-col gap-3 rounded-xl border border-[var(--app-accent)]/35 bg-[var(--app-accent-soft)]/35 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="font-serif text-base font-semibold text-[var(--app-ink)]">
                  {t.bible.eastonTitle}
                </p>
                <p className="mt-0.5 text-xs text-[var(--app-ink-muted)]">
                  {t.bible.eastonDesc}
                </p>
              </div>
              <button
                type="button"
                disabled={installingEaston}
                onClick={handleInstallEaston}
                className="app-accent-btn inline-flex min-h-[38px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold disabled:opacity-65"
              >
                {installingEaston ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : hasBundledEaston ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <BookA className="h-3.5 w-3.5" />
                )}
                <span>
                  {installingEaston ? t.bible.installingLabel : t.bible.installEaston}
                </span>
              </button>
            </div>
          )}

          {dictModules.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--app-border)] bg-[var(--app-surface)] p-8 text-center text-xs text-[var(--app-ink-muted)]">
              <BookA className="mx-auto mb-2 h-7 w-7 opacity-45" />
              <p>{t.common.noModules}</p>
              <p className="mt-1 text-[11px]">
                Formats compatibles : <strong>.dct.mybible</strong>, <strong>.dct</strong>, <strong>.sqlite</strong>
              </p>
            </div>
          ) : (
          <div className="space-y-3">
            {/* Active Dictionary Selector */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={activeDictId}
                onChange={(e) => setActiveDictId(e.target.value)}
                aria-label="Dictionnaire actif"
                className="min-w-0 flex-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2 text-xs font-medium text-[var(--app-ink)]"
              >
                {dictModules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title} ({m.entryCount.toLocaleString('fr-FR')} entrées)
                  </option>
                ))}
              </select>
              {activeDictId && (
                <button
                  type="button"
                  onClick={() => {
                    const m = dictModules.find((x) => x.id === activeDictId);
                    if (m) handleDelete(m);
                  }}
                  title={t.common.deleteLabel}
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)] hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Search bar */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--app-ink-muted)]" />
              <input
                type="text"
                value={dictQuery}
                onChange={(e) => setDictQuery(e.target.value)}
                placeholder={t.bible.searchDictPlaceholder}
                className="w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] py-2.5 pl-9 pr-3 text-xs text-[var(--app-ink)]"
              />
            </div>

            {dictLoading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-xs text-[var(--app-ink-muted)]">
                <Loader2 className="h-4 w-4 animate-spin text-[var(--app-accent)]" />
                <span>Lecture du dictionnaire…</span>
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-[230px_1fr]">
                {/* Word list */}
                <div className="max-h-72 divide-y divide-[var(--app-border)] overflow-y-auto rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] md:max-h-[420px]">
                  {filteredDict.length === 0 ? (
                    <p className="p-4 text-center text-xs text-[var(--app-ink-muted)]">
                      Aucun terme trouvé.
                    </p>
                  ) : (
                    filteredDict.map((entry, idx) => {
                      const active = selectedWord?.word === entry.word;
                      return (
                        <button
                          key={`${entry.word}-${idx}`}
                          type="button"
                          onClick={() => {
                            if (selectedWord && selectedWord.word !== entry.word) {
                              setWordHistory((prev) => [...prev.slice(-19), selectedWord]);
                            }
                            setSelectedWord(entry);
                          }}
                          className={`block w-full cursor-pointer px-3 py-2 text-left text-xs transition ${
                            active
                              ? 'bg-[var(--app-accent-soft)] font-semibold text-[var(--app-accent)]'
                              : 'text-[var(--app-ink)] hover:bg-[var(--app-surface-muted)]'
                          }`}
                        >
                          <p className="truncate">{entry.word}</p>
                          <p className="mt-0.5 line-clamp-1 text-[10.5px] font-normal text-[var(--app-ink-muted)]">
                            {stripHtmlToPlainText(entry.data).slice(0, 70)}
                          </p>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Article viewer */}
                <article className="min-w-0 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-5">
                  {selectedWord ? (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 border-b border-[var(--app-border)] pb-2">
                        <h4 className="min-w-0 truncate font-serif text-2xl font-semibold text-[var(--app-ink)]">
                          {selectedWord.word}
                        </h4>
                        {wordHistory.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const prev = wordHistory[wordHistory.length - 1];
                              setWordHistory((h) => h.slice(0, -1));
                              setSelectedWord(prev);
                            }}
                            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-muted)] px-2.5 py-1 text-[11px] font-semibold text-[var(--app-ink)] hover:border-[var(--app-accent)]"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            <span>{wordHistory[wordHistory.length - 1].word}</span>
                          </button>
                        )}
                      </div>
                      <div
                        onClick={handleRichTextClick}
                        className="prose-sm max-w-none space-y-2 text-sm leading-relaxed text-[var(--app-ink)] [&_b]:font-bold [&_h1]:font-serif [&_h1]:text-lg [&_h2]:font-serif [&_h2]:text-base [&_h3]:font-semibold [&_h4]:font-semibold [&_i]:italic [&_img]:my-2 [&_img]:max-h-72 [&_img]:max-w-full [&_img]:rounded-lg [&_img]:border [&_img]:border-[var(--app-border)] [&_img]:object-contain [&_strong]:font-bold [&_ul]:list-disc [&_ul]:pl-5 [&_[data-ms-bible]]:cursor-pointer [&_[data-ms-bible]]:font-medium [&_[data-ms-bible]]:text-[var(--app-accent)] [&_[data-ms-bible]]:underline [&_[data-ms-bible]]:decoration-[var(--app-accent)]/40 [&_[data-ms-bible]]:underline-offset-2 [&_[data-ms-cmt]]:cursor-pointer [&_[data-ms-cmt]]:font-medium [&_[data-ms-cmt]]:text-blue-600 [&_[data-ms-cmt]]:underline [&_[data-ms-dict]]:cursor-pointer [&_[data-ms-dict]]:font-semibold [&_[data-ms-dict]]:text-[var(--app-gold)] [&_[data-ms-dict]]:underline [&_[data-ms-dict]]:underline-offset-2"
                        dangerouslySetInnerHTML={{
                          __html: sanitizeMySwordHtml(selectedWord.data),
                        }}
                      />
                    </div>
                  ) : (
                    <p className="py-10 text-center text-xs text-[var(--app-ink-muted)]">
                      Sélectionnez un mot à gauche pour lire son article.
                    </p>
                  )}
                </article>
              </div>
            )}
          </div>
          )}
        </>
      ) : cmtModules.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--app-border)] bg-[var(--app-surface)] p-8 text-center text-xs text-[var(--app-ink-muted)]">
          <MessageSquareText className="mx-auto mb-2 h-7 w-7 opacity-45" />
          <p>{t.common.noModules}</p>
          <p className="mt-1 text-[11px]">
            Formats compatibles : <strong>.cmt.mybible</strong>, <strong>.cmt</strong>, <strong>.sqlite</strong>
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeCmtId}
              onChange={(e) => setActiveCmtId(e.target.value)}
              aria-label="Commentaire actif"
              className="min-w-0 flex-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2 text-xs font-medium text-[var(--app-ink)]"
            >
              {cmtModules.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title} ({m.entryCount.toLocaleString('fr-FR')} notes)
                </option>
              ))}
            </select>
            {activeCmtId && (
              <button
                type="button"
                onClick={() => {
                  const m = cmtModules.find((x) => x.id === activeCmtId);
                  if (m) handleDelete(m);
                }}
                title={t.common.deleteLabel}
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)] hover:text-rose-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>

          <p className="text-xs font-medium text-[var(--app-ink-muted)]">
            {t.bible.commentaryIntro} :{' '}
            <strong className="text-[var(--app-ink)]">
              {bookName} {chapter}
              {selectedVerse ? `:${selectedVerse}` : ''}
            </strong>
          </p>

          {cmtLoading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-[var(--app-ink-muted)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--app-accent)]" />
              <span>Lecture des commentaires…</span>
            </div>
          ) : chapterComments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--app-border)] bg-[var(--app-surface)] p-6 text-center text-xs text-[var(--app-ink-muted)]">
              {t.bible.noCommentsChapter}
            </div>
          ) : (
            <div className="space-y-2.5">
              {chapterComments.map((cmt, idx) => {
                const isVerseMatch =
                  Boolean(selectedVerse) &&
                  selectedVerse! >= cmt.fromVerse &&
                  selectedVerse! <= cmt.toVerse;
                const refLabel =
                  cmt.fromVerse === 0
                    ? `${bookName} ${chapter} (Intro)`
                    : cmt.fromVerse === cmt.toVerse
                      ? `${bookName} ${chapter}:${cmt.fromVerse}`
                      : `${bookName} ${chapter}:${cmt.fromVerse}-${cmt.toVerse}`;
                return (
                  <article
                    key={`${cmt.bookNumber}-${cmt.chapter}-${cmt.fromVerse}-${idx}`}
                    className={`rounded-xl border p-4 text-xs ${
                      isVerseMatch
                        ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)]/50'
                        : 'border-[var(--app-border)] bg-[var(--app-surface)]'
                    }`}
                  >
                    <p className="mb-2 text-xs font-bold text-[var(--app-accent)]">
                      {refLabel}
                    </p>
                    <div
                      onClick={handleRichTextClick}
                      className="max-w-none space-y-1.5 text-sm leading-relaxed text-[var(--app-ink)] [&_b]:font-bold [&_h4]:font-semibold [&_i]:italic [&_img]:my-2 [&_img]:max-h-72 [&_img]:max-w-full [&_img]:rounded-lg [&_img]:border [&_img]:border-[var(--app-border)] [&_img]:object-contain [&_strong]:font-bold [&_ul]:list-disc [&_ul]:pl-5 [&_[data-ms-bible]]:cursor-pointer [&_[data-ms-bible]]:font-medium [&_[data-ms-bible]]:text-[var(--app-accent)] [&_[data-ms-bible]]:underline [&_[data-ms-bible]]:decoration-[var(--app-accent)]/40 [&_[data-ms-bible]]:underline-offset-2 [&_[data-ms-cmt]]:cursor-pointer [&_[data-ms-cmt]]:font-medium [&_[data-ms-cmt]]:text-blue-600 [&_[data-ms-cmt]]:underline [&_[data-ms-dict]]:cursor-pointer [&_[data-ms-dict]]:font-semibold [&_[data-ms-dict]]:text-[var(--app-gold)] [&_[data-ms-dict]]:underline [&_[data-ms-dict]]:underline-offset-2"
                      dangerouslySetInnerHTML={{
                        __html: sanitizeMySwordHtml(cmt.data),
                      }}
                    />
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Compact installed modules summary list */}
      {modules.length > 0 && (
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--app-ink-muted)]">
            Modules installés hors ligne ({modules.length})
          </p>
          <div className="divide-y divide-[var(--app-border)]">
            {modules.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-2 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[var(--app-ink)]">
                    {m.title}
                  </p>
                  <p className="text-[10.5px] text-[var(--app-ink-muted)]">
                    {m.kind === 'dictionary' ? 'Dictionnaire' : 'Commentaire'} ·{' '}
                    {m.entryCount.toLocaleString('fr-FR')} entrées ·{' '}
                    {formatSize(m.sizeBytes)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(m)}
                  className="shrink-0 cursor-pointer p-1 text-[var(--app-ink-muted)] hover:text-rose-600"
                  aria-label={t.common.deleteLabel}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

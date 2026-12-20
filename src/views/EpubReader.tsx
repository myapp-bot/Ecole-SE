import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Highlighter,
  Loader2,
  PanelRightClose,
  PanelRightOpen,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ANALYSIS_KIND_LABELS } from '../lib/constants';
import {
  buildRepresentativeExcerpt,
  highlightTextInSanitizedHtml,
  loadEpubFile,
  parseEpubBuffer,
  searchInBook,
} from '../lib/epub';
import { useWorkspace } from '../context/WorkspaceContext';
import { MarkdownText } from '../components/MarkdownText';
import type {
  BookAnalysis,
  BookAnalysisKind,
  BookAnnotation,
  BookMetadata,
  HighlightColor,
  ParsedEpubBook,
  ReaderFont,
  ReaderTheme,
} from '../lib/types';

interface EpubReaderProps {
  book: BookMetadata;
  onClose: () => void;
}

type SideTab = 'toc' | 'search' | 'notes' | 'ai';

const READER_THEMES: Record<ReaderTheme, { label: string; bg: string; text: string; border: string }> = {
  alabaster: {
    label: 'Albâtre',
    bg: 'bg-[#FBF9F5]',
    text: 'text-[#1C1917]',
    border: 'border-[#E4DFD6]',
  },
  sepia: {
    label: 'Sépia',
    bg: 'bg-[#F3E9D2]',
    text: 'text-[#3A2E1F]',
    border: 'border-[#DFCFAF]',
  },
  night: {
    label: 'Nuit',
    bg: 'bg-[#121519]',
    text: 'text-[#E7E3DB]',
    border: 'border-[#252B34]',
  },
};

const READER_FONTS: Record<ReaderFont, { label: string; css: string }> = {
  lora: { label: 'Lora', css: 'var(--font-reading)' },
  cormorant: { label: 'Cormorant', css: 'var(--font-serif)' },
  manrope: { label: 'Manrope', css: 'var(--font-sans)' },
};

export function EpubReader({ book, onClose }: EpubReaderProps) {
  const {
    profile,
    updateProfileSettings,
    updateBookProgress,
    loadBookAnnotations,
    addBookAnnotation,
    removeBookAnnotation,
    loadBookAnalyses,
    addBookAnalysis,
    removeBookAnalysis,
    saveGoal,
    showToast,
  } = useWorkspace();

  const [parsed, setParsed] = useState<ParsedEpubBook | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [chapterIndex, setChapterIndex] = useState(book.lastChapterIndex || 0);
  const [sideOpen, setSideOpen] = useState(true);
  const [sideTab, setSideTab] = useState<SideTab>('toc');

  const [readerTheme, setReaderTheme] = useState<ReaderTheme>(profile?.readerTheme || 'alabaster');
  const [readerFont, setReaderFont] = useState<ReaderFont>(profile?.readerFont || 'lora');
  const [fontSize, setFontSize] = useState<number>(profile?.readerFontSize || 18);

  const [annotations, setAnnotations] = useState<BookAnnotation[]>([]);
  const [analyses, setAnalyses] = useState<BookAnalysis[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Note / highlight creator
  const [selectedQuote, setSelectedQuote] = useState('');
  const [noteText, setNoteText] = useState('');
  const [hlColor, setHlColor] = useState<HighlightColor>('amber');

  // AI analysis state
  const [aiKind, setAiKind] = useState<BookAnalysisKind>('chapter');
  const [compareIdx, setCompareIdx] = useState<number>(0);
  const [customQuestion, setCustomQuestion] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    (async () => {
      try {
        const buffer = await loadEpubFile(book.id);
        if (!buffer) {
          if (active) {
            setLoadError(
              "Le fichier EPUB n'est pas stocké sur cet appareil. Réimportez-le pour reprendre la lecture hors ligne."
            );
          }
          return;
        }
        const docBook = await parseEpubBuffer(buffer);
        if (!active) return;
        setParsed(docBook);
        const safeIdx = Math.min(book.lastChapterIndex || 0, docBook.chapters.length - 1);
        setChapterIndex(Math.max(0, safeIdx));

        const [anns, anls] = await Promise.all([
          loadBookAnnotations(book.id),
          loadBookAnalyses(book.id),
        ]);
        if (active) {
          setAnnotations(anns);
          setAnalyses(anls);
        }
      } catch (err) {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'Erreur de lecture du fichier EPUB.');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [book.id, book.lastChapterIndex, loadBookAnnotations, loadBookAnalyses]);

  // Restore scroll position when opening initial chapter
  useEffect(() => {
    if (!parsed || !scrollRef.current) return;
    if (chapterIndex === book.lastChapterIndex && (book.lastScrollRatio || 0) > 0.02) {
      const el = scrollRef.current;
      requestAnimationFrame(() => {
        el.scrollTop = (el.scrollHeight - el.clientHeight) * (book.lastScrollRatio || 0);
      });
    } else {
      scrollRef.current.scrollTop = 0;
    }
  }, [chapterIndex, parsed, book.lastChapterIndex, book.lastScrollRatio]);

  const currentChapter = parsed?.chapters[chapterIndex] || null;

  const scheduleProgressSave = (chIdx: number, ratio: number) => {
    if (!parsed) return;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      const pct = Math.round(((chIdx + Math.max(0.05, ratio)) / parsed.chapters.length) * 100);
      updateBookProgress(book.id, chIdx, ratio, Math.min(100, pct)).catch(() => {});
    }, 1500);
  };

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el || !parsed) return;
    const denom = Math.max(1, el.scrollHeight - el.clientHeight);
    const ratio = Math.max(0, Math.min(1, el.scrollTop / denom));
    scheduleProgressSave(chapterIndex, ratio);
  };

  const goToChapter = (idx: number) => {
    if (!parsed) return;
    const safe = Math.max(0, Math.min(parsed.chapters.length - 1, idx));
    setChapterIndex(safe);
    const pct = Math.round(((safe + 1) / parsed.chapters.length) * 100);
    updateBookProgress(book.id, safe, 0, Math.min(100, pct)).catch(() => {});
  };

  const handleTextSelect = () => {
    const sel = window.getSelection()?.toString().trim() || '';
    if (sel.length >= 4 && sel.length <= 1200) {
      setSelectedQuote(sel);
    }
  };

  const handleAddBookmark = async () => {
    if (!currentChapter) return;
    const ann = await addBookAnnotation(book.id, {
      type: 'bookmark',
      chapterIndex: currentChapter.index,
      chapterTitle: currentChapter.title,
      note: 'Signet de lecture',
      color: 'slate',
    });
    setAnnotations((prev) => [ann, ...prev]);
    setSideTab('notes');
    setSideOpen(true);
    showToast('Signet ajouté à ce chapitre.');
  };

  const handleSaveHighlight = async () => {
    if (!currentChapter || (!selectedQuote.trim() && !noteText.trim())) return;
    const ann = await addBookAnnotation(book.id, {
      type: selectedQuote.trim() ? 'highlight' : 'note',
      chapterIndex: currentChapter.index,
      chapterTitle: currentChapter.title,
      quote: selectedQuote.trim(),
      note: noteText.trim(),
      color: hlColor,
    });
    setAnnotations((prev) => [ann, ...prev]);
    setSelectedQuote('');
    setNoteText('');
    showToast('Annotation enregistrée.');
  };

  const handleSavePrefs = (nextTheme: ReaderTheme, nextFont: ReaderFont, nextSize: number) => {
    setReaderTheme(nextTheme);
    setReaderFont(nextFont);
    setFontSize(nextSize);
    updateProfileSettings({
      readerTheme: nextTheme,
      readerFont: nextFont,
      readerFontSize: nextSize,
    }).catch(() => {});
  };

  const chapterHighlights = useMemo(
    () =>
      annotations
        .filter((a) => a.chapterIndex === chapterIndex && a.type === 'highlight' && a.quote)
        .map((a) => a.quote!),
    [annotations, chapterIndex]
  );

  // Content is strictly sanitized with DOMPurify during parsing (src/lib/epub.ts)
  const renderedHtml = useMemo(() => {
    if (!currentChapter) return '';
    return highlightTextInSanitizedHtml(currentChapter.html, chapterHighlights);
  }, [currentChapter, chapterHighlights]);

  const searchHits = useMemo(() => {
    if (!parsed) return [];
    return searchInBook(parsed.chapters, searchQuery);
  }, [parsed, searchQuery]);

  const handleRunAiAnalysis = async () => {
    if (!parsed || !currentChapter) return;
    setAiBusy(true);
    setAiError(null);
    try {
      const isGlobal = aiKind === 'global' || aiKind === 'study_plan';
      const excerpt = isGlobal
        ? buildRepresentativeExcerpt(parsed.chapters, 16000)
        : currentChapter.text.slice(0, 16000);

      if (excerpt.trim().length < 20) {
        throw new Error("Ce chapitre ne contient pas assez de texte pour une analyse.");
      }

      const compareChapter =
        aiKind === 'comparison' ? parsed.chapters[compareIdx] : undefined;

      const res = await fetch('/api/ai/analyze-book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookTitle: book.title,
          author: book.author,
          kind: aiKind,
          chapterTitle: isGlobal ? 'Synthèse de l’ouvrage' : currentChapter.title,
          excerpt,
          comparisonTitle: compareChapter?.title,
          comparisonExcerpt: compareChapter?.text.slice(0, 10000),
          customQuestion: customQuestion.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Erreur lors de l'analyse IA.");
      }

      const saved = await addBookAnalysis(book.id, {
        kind: aiKind,
        chapterIndex: isGlobal ? undefined : currentChapter.index,
        chapterTitle: isGlobal ? 'Ouvrage complet' : currentChapter.title,
        authorIdeas: json.authorIdeas,
        bibleReferences: json.bibleReferences,
        aiInsights: json.aiInsights,
      });
      setAnalyses((prev) => [saved, ...prev]);
      setCustomQuestion('');
      showToast('Analyse d’étude sauvegardée.');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Erreur inattendue.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleTurnIntoGoal = async () => {
    try {
      await saveGoal({
        title: `Étudier « ${book.title} »`,
        category: 'books',
        description: `Parcourir et méditer les ${book.chapterCount} chapitres de ${book.author}.`,
        targetValue: Math.max(1, book.chapterCount),
        currentValue: Math.min(book.chapterCount, chapterIndex + 1),
        unit: 'chapitres',
        deadline: '',
        reminderTime: '',
        status: 'active',
      });
      showToast('Objectif d’étude ajouté à votre parcours.');
    } catch {
      showToast('Impossible de créer l’objectif.');
    }
  };

  const themeStyle = READER_THEMES[readerTheme];

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-[#FBF9F5] dark:bg-[#111316]">
      {/* Reader top bar */}
      <header className="h-14 px-4 sm:px-6 flex items-center justify-between gap-4 border-b border-[#E4DFD6] dark:border-[#2A2F38] bg-white dark:bg-[#191C21] shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57534E] dark:text-[#A6A29A] hover:text-[#1C1917] dark:hover:text-[#F2EFEA] cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Bibliothèque</span>
          </button>
          <span className="text-[#D6CEBE] dark:text-[#2A2F38]">/</span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#1C1917] dark:text-[#F2EFEA] truncate">
              {book.title}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleAddBookmark}
            disabled={!currentChapter}
            title="Ajouter un signet"
            className="p-2 rounded-lg text-[#57534E] dark:text-[#A6A29A] hover:bg-[#F0ECE4] dark:hover:bg-[#23272F] cursor-pointer disabled:opacity-40"
          >
            <Bookmark className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setSideTab('ai');
              setSideOpen(true);
            }}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316] text-xs font-medium cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Analyser avec l’IA</span>
          </button>
          <button
            type="button"
            onClick={() => setSideOpen((v) => !v)}
            aria-label={sideOpen ? 'Masquer le panneau' : 'Afficher le panneau'}
            className="p-2 rounded-lg text-[#57534E] dark:text-[#A6A29A] hover:bg-[#F0ECE4] dark:hover:bg-[#23272F] cursor-pointer"
          >
            {sideOpen ? (
              <PanelRightClose className="w-4 h-4" />
            ) : (
              <PanelRightOpen className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Main split body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Reading pane */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          onMouseUp={handleTextSelect}
          className={`flex-1 overflow-y-auto transition-colors ${themeStyle.bg} ${themeStyle.text}`}
        >
          {loading ? (
            <div className="h-full flex items-center justify-center gap-3 text-sm opacity-70">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Ouverture du livre…</span>
            </div>
          ) : loadError ? (
            <div className="max-w-lg mx-auto my-20 p-8 text-center rounded-xl border border-[#E4DFD6] dark:border-[#2A2F38] bg-white dark:bg-[#191C21]">
              <BookOpen className="w-7 h-7 mx-auto mb-3 text-[#8B6D3B] dark:text-[#C4A56E]" />
              <p className="text-sm text-[#57534E] dark:text-[#A6A29A] leading-relaxed mb-5">
                {loadError}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-[#1E3A5F] text-white cursor-pointer"
              >
                Retour à la bibliothèque
              </button>
            </div>
          ) : currentChapter ? (
            <div className="max-w-[720px] mx-auto px-6 sm:px-10 py-10">
              {/* Reading customization bar */}
              <div
                className={`flex flex-wrap items-center justify-between gap-3 pb-4 mb-8 border-b text-xs ${themeStyle.border}`}
              >
                <div className="flex items-center gap-1.5">
                  {(['alabaster', 'sepia', 'night'] as ReaderTheme[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => handleSavePrefs(t, readerFont, fontSize)}
                      className={`px-2.5 py-1 rounded border cursor-pointer ${
                        readerTheme === t
                          ? 'border-current font-medium'
                          : 'border-transparent opacity-65 hover:opacity-100'
                      }`}
                    >
                      {READER_THEMES[t].label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={readerFont}
                    onChange={(e) => handleSavePrefs(readerTheme, e.target.value as ReaderFont, fontSize)}
                    aria-label="Police de lecture"
                    className="bg-transparent border border-current/20 rounded px-2 py-1 text-xs cursor-pointer"
                  >
                    {(Object.entries(READER_FONTS) as [ReaderFont, { label: string }][]).map(([k, v]) => (
                      <option key={k} value={k} className="text-[#1C1917] bg-white">
                        {v.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleSavePrefs(readerTheme, readerFont, Math.max(14, fontSize - 1))}
                    className="px-2 py-0.5 rounded border border-current/20 cursor-pointer"
                  >
                    A-
                  </button>
                  <span className="tabular-nums opacity-70">{fontSize}px</span>
                  <button
                    type="button"
                    onClick={() => handleSavePrefs(readerTheme, readerFont, Math.min(26, fontSize + 1))}
                    className="px-2 py-0.5 rounded border border-current/20 cursor-pointer"
                  >
                    A+
                  </button>
                </div>
              </div>

              {/* Selected text highlight floating prompt */}
              {selectedQuote && (
                <div
                  className={`mb-6 p-3.5 rounded-lg border ${themeStyle.border} bg-black/[0.03] flex flex-wrap items-center justify-between gap-3 text-xs`}
                >
                  <span className="truncate max-w-sm italic">
                    « {selectedQuote.slice(0, 90)}{selectedQuote.length > 90 ? '…' : ''} »
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSideTab('notes');
                      setSideOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#1E3A5F] text-white cursor-pointer"
                  >
                    <Highlighter className="w-3.5 h-3.5" />
                    <span>Surligner / Annoter</span>
                  </button>
                </div>
              )}

              <p className="text-xs opacity-60 mb-2 tabular-nums">
                Chapitre {chapterIndex + 1} sur {parsed!.chapters.length}
              </p>
              <h1 className="font-serif text-3xl sm:text-4xl font-medium mb-8 leading-tight">
                {currentChapter.title}
              </h1>

              <div
                className="reading-prose"
                style={{
                  fontFamily: READER_FONTS[readerFont].css,
                  fontSize: `${fontSize}px`,
                }}
                // HTML has been strictly sanitized via DOMPurify inside parseEpubBuffer()
                dangerouslySetInnerHTML={{ __html: renderedHtml }}
              />

              {/* Prev / Next Chapter navigation */}
              <div
                className={`mt-14 pt-6 border-t ${themeStyle.border} flex items-center justify-between gap-4`}
              >
                <button
                  type="button"
                  onClick={() => goToChapter(chapterIndex - 1)}
                  disabled={chapterIndex <= 0}
                  className="inline-flex items-center gap-1.5 text-sm font-medium disabled:opacity-35 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Précédent</span>
                </button>
                <span className="text-xs tabular-nums opacity-65">
                  {Math.round(((chapterIndex + 1) / parsed!.chapters.length) * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => goToChapter(chapterIndex + 1)}
                  disabled={chapterIndex >= parsed!.chapters.length - 1}
                  className="inline-flex items-center gap-1.5 text-sm font-medium disabled:opacity-35 cursor-pointer"
                >
                  <span>Suivant</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {/* Side panel */}
        {sideOpen && parsed && (
          <aside className="w-full max-w-[380px] border-l border-[#E4DFD6] dark:border-[#2A2F38] bg-white dark:bg-[#191C21] flex flex-col min-h-0 shrink-0 max-md:fixed max-md:inset-y-14 max-md:right-0 max-md:z-50 max-md:shadow-2xl">
            <div className="flex border-b border-[#E4DFD6] dark:border-[#2A2F38] px-2">
              {([
                ['toc', 'Chapitres'],
                ['search', 'Recherche'],
                ['notes', 'Notes'],
                ['ai', 'Analyse IA'],
              ] as [SideTab, string][]).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSideTab(id)}
                  className={`flex-1 py-3 text-xs font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                    sideTab === id
                      ? 'border-[#1E3A5F] text-[#1E3A5F] dark:border-[#7EA6D8] dark:text-[#7EA6D8]'
                      : 'border-transparent text-[#57534E] dark:text-[#A6A29A]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {sideTab === 'toc' && (
                <div className="space-y-1">
                  {parsed.chapters.map((ch) => (
                    <button
                      key={ch.index}
                      type="button"
                      onClick={() => goToChapter(ch.index)}
                      className={`w-full text-left px-3 py-2.5 rounded-lg text-xs leading-snug transition-colors cursor-pointer ${
                        ch.index === chapterIndex
                          ? 'bg-[#1E3A5F]/10 text-[#1E3A5F] dark:bg-[#7EA6D8]/15 dark:text-[#7EA6D8] font-medium'
                          : 'text-[#3F3A35] dark:text-[#D5D0C7] hover:bg-[#F5F2EC] dark:hover:bg-[#22262D]'
                      }`}
                    >
                      <span className="tabular-nums opacity-60 mr-2">{ch.index + 1}.</span>
                      {ch.title}
                    </button>
                  ))}
                </div>
              )}

              {sideTab === 'search' && (
                <div className="space-y-3">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#57534E]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Rechercher dans le livre…"
                      className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
                    />
                  </div>
                  {searchQuery.trim().length >= 2 && searchHits.length === 0 && (
                    <p className="text-xs text-[#57534E] dark:text-[#A6A29A] text-center py-4">
                      Aucune occurrence trouvée.
                    </p>
                  )}
                  <div className="space-y-2">
                    {searchHits.map((hit) => (
                      <button
                        key={hit.chapterIndex}
                        type="button"
                        onClick={() => goToChapter(hit.chapterIndex)}
                        className="w-full text-left p-3 rounded-lg border border-[#E4DFD6] dark:border-[#2A2F38] hover:border-[#1E3A5F] dark:hover:border-[#7EA6D8] cursor-pointer"
                      >
                        <p className="text-xs font-medium text-[#1C1917] dark:text-[#F2EFEA]">
                          {hit.chapterTitle} ({hit.count})
                        </p>
                        <p className="text-[11px] text-[#57534E] dark:text-[#A6A29A] mt-1 leading-relaxed">
                          {hit.snippet}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {sideTab === 'notes' && (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-lg border border-[#E4DFD6] dark:border-[#2A2F38] bg-[#FBF9F5] dark:bg-[#111316] space-y-2.5">
                    <p className="text-xs font-medium text-[#1C1917] dark:text-[#F2EFEA]">
                      Ajouter une note ou un surlignage
                    </p>
                    <textarea
                      rows={2}
                      value={selectedQuote}
                      onChange={(e) => setSelectedQuote(e.target.value)}
                      placeholder="Citation (sélectionnez un passage dans le texte)…"
                      className="w-full px-2.5 py-2 text-xs rounded border border-[#E4DFD6] dark:border-[#2A2F38] bg-white dark:bg-[#191C21]"
                    />
                    <textarea
                      rows={2}
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      placeholder="Ma réflexion ou annotation…"
                      className="w-full px-2.5 py-2 text-xs rounded border border-[#E4DFD6] dark:border-[#2A2F38] bg-white dark:bg-[#191C21]"
                    />
                    <div className="flex items-center justify-between">
                      <select
                        value={hlColor}
                        onChange={(e) => setHlColor(e.target.value as HighlightColor)}
                        className="text-xs px-2 py-1 rounded border border-[#E4DFD6] dark:border-[#2A2F38] bg-white dark:bg-[#191C21]"
                      >
                        <option value="amber">Ambre</option>
                        <option value="sage">Sauge</option>
                        <option value="slate">Ardoise</option>
                      </select>
                      <button
                        type="button"
                        onClick={handleSaveHighlight}
                        disabled={!selectedQuote.trim() && !noteText.trim()}
                        className="px-3 py-1.5 text-xs font-medium rounded bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316] disabled:opacity-40 cursor-pointer"
                      >
                        Enregistrer
                      </button>
                    </div>
                  </div>

                  {annotations.length === 0 ? (
                    <p className="text-xs text-[#57534E] dark:text-[#A6A29A] text-center py-4">
                      Aucun signet ni annotation pour l’instant.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {annotations.map((ann) => (
                        <div
                          key={ann.id}
                          className="p-3 rounded-lg border border-[#E4DFD6] dark:border-[#2A2F38] text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => goToChapter(ann.chapterIndex)}
                              className="font-medium text-[#1E3A5F] dark:text-[#7EA6D8] hover:underline truncate cursor-pointer"
                            >
                              {ann.type === 'bookmark' ? 'Signet · ' : ''}
                              {ann.chapterTitle}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await removeBookAnnotation(book.id, ann.id);
                                setAnnotations((prev) => prev.filter((a) => a.id !== ann.id));
                              }}
                              aria-label="Supprimer"
                              className="text-[#57534E] hover:text-[#B91C1C] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          {ann.quote && <p className="italic text-[#3F3A35] dark:text-[#D5D0C7]">« {ann.quote} »</p>}
                          {ann.note && <p className="text-[#57534E] dark:text-[#A6A29A]">{ann.note}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {sideTab === 'ai' && (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-lg border border-[#E4DFD6] dark:border-[#2A2F38] bg-[#FBF9F5] dark:bg-[#111316] space-y-3">
                    <p className="text-[11px] text-[#57534E] dark:text-[#A6A29A] leading-relaxed">
                      Étude personnelle respectueuse des droits d’auteur : l’IA synthétise sans reproduire
                      intégralement l’ouvrage et sépare idées de l’auteur, Écritures et pistes proposées.
                    </p>
                    <div>
                      <label className="block text-xs font-medium mb-1">Type d’analyse</label>
                      <select
                        value={aiKind}
                        onChange={(e) => setAiKind(e.target.value as BookAnalysisKind)}
                        className="w-full px-2.5 py-2 text-xs rounded-lg bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38]"
                      >
                        {(Object.entries(ANALYSIS_KIND_LABELS) as [BookAnalysisKind, string][]).map(
                          ([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          )
                        )}
                      </select>
                    </div>

                    {aiKind === 'comparison' && (
                      <div>
                        <label className="block text-xs font-medium mb-1">Comparer avec</label>
                        <select
                          value={compareIdx}
                          onChange={(e) => setCompareIdx(Number(e.target.value))}
                          className="w-full px-2.5 py-2 text-xs rounded-lg bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38]"
                        >
                          {parsed.chapters.map((ch) => (
                            <option key={ch.index} value={ch.index}>
                              {ch.index + 1}. {ch.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <textarea
                      rows={2}
                      value={customQuestion}
                      onChange={(e) => setCustomQuestion(e.target.value)}
                      placeholder="Question précise (optionnel)…"
                      className="w-full px-2.5 py-2 text-xs rounded-lg bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38]"
                    />

                    <button
                      type="button"
                      onClick={handleRunAiAnalysis}
                      disabled={aiBusy}
                      className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-lg bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316] text-xs font-medium disabled:opacity-60 cursor-pointer"
                    >
                      {aiBusy ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Analyse en cours…</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Lancer l’analyse</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleTurnIntoGoal}
                      className="w-full py-1.5 text-[11px] font-medium text-[#1E3A5F] dark:text-[#7EA6D8] hover:underline cursor-pointer"
                    >
                      Convertir en objectif d’étude
                    </button>
                  </div>

                  {aiError && (
                    <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">{aiError}</p>
                  )}

                  {analyses.map((a) => (
                    <article
                      key={a.id}
                      className="p-4 rounded-lg border border-[#E4DFD6] dark:border-[#2A2F38] space-y-3 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-medium text-[#1C1917] dark:text-[#F2EFEA]">
                            {ANALYSIS_KIND_LABELS[a.kind]}
                          </p>
                          {a.chapterTitle && (
                            <p className="text-[11px] text-[#57534E] dark:text-[#A6A29A]">
                              {a.chapterTitle}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await removeBookAnalysis(book.id, a.id);
                            setAnalyses((prev) => prev.filter((item) => item.id !== a.id));
                          }}
                          aria-label="Supprimer l'analyse"
                          className="text-[#57534E] hover:text-[#B91C1C] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div>
                        <p className="text-[11px] font-medium uppercase tracking-wider text-[#8B6D3B] dark:text-[#C4A56E] mb-1">
                          Idées de l’auteur
                        </p>
                        <MarkdownText text={a.authorIdeas} className="text-xs" />
                      </div>

                      <div className="pt-2 border-t border-[#ECE7DF] dark:border-[#262B33]">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-[#1E3A5F] dark:text-[#7EA6D8] mb-1">
                          Références bibliques
                        </p>
                        <MarkdownText text={a.bibleReferences} className="text-xs" />
                      </div>

                      <div className="pt-2 border-t border-[#ECE7DF] dark:border-[#262B33]">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-[#57534E] dark:text-[#A6A29A] mb-1">
                          Analyse & pistes proposées par l’IA
                        </p>
                        <MarkdownText text={a.aiInsights} className="text-xs" />
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

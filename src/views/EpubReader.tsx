import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignJustify,
  AlignLeft,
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
  searchInBook,
} from '../lib/epub';
import {
  EBOOK_FORMAT_META,
  loadBookFormat,
  parseEbookBuffer,
  type SupportedEbookFormat,
} from '../lib/ebook';
import {
  CONTENT_WIDTH_OPTIONS,
  LINE_HEIGHT_OPTIONS,
  useTypographyPrefs,
  type TypoContentWidth,
  type TypoLineHeight,
} from '../lib/formattingPrefs';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiUrl } from '../lib/api';
import {
  FormattedNoteToolbar,
  TypographyPopoverButton,
} from '../components/FormattedNoteToolbar';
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
  const [notePreview, setNotePreview] = useState(false);
  const [hlColor, setHlColor] = useState<HighlightColor>('amber');
  const [bookFormat, setBookFormat] = useState<SupportedEbookFormat>(() =>
    loadBookFormat(book.id, book.category)
  );
  const [typoPrefs, updateTypoPrefs] = useTypographyPrefs();

  // AI analysis state
  const [aiKind, setAiKind] = useState<BookAnalysisKind>('chapter');
  const [compareIdx, setCompareIdx] = useState<number>(0);
  const [customQuestion, setCustomQuestion] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const noteTextareaRef = useRef<HTMLTextAreaElement | null>(null);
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
              "Le fichier du livre n'est pas stocké sur cet appareil. Réimportez-le pour reprendre la lecture hors ligne."
            );
          }
          return;
        }
        const detected = loadBookFormat(book.id, book.category);
        const { parsed: docBook, format } = await parseEbookBuffer(
          buffer,
          book.title,
          detected
        );
        if (!active) return;
        setBookFormat(format);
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
          setLoadError(err instanceof Error ? err.message : 'Erreur de lecture du livre électronique.');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [book.id, book.title, book.category, book.lastChapterIndex, loadBookAnnotations, loadBookAnalyses]);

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

      const res = await fetch(apiUrl('/api/ai/analyze-book'), {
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
    <div className="fixed inset-0 z-40 flex flex-col bg-[var(--app-bg)]">
      {/* Reader top bar */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--app-border)] bg-[var(--app-surface)] px-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap text-xs font-medium text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]"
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
            <div
              className="mx-auto w-full max-w-full overflow-x-hidden px-4 py-6 sm:px-10 sm:py-10"
              style={{
                maxWidth:
                  typoPrefs.contentWidth === 'narrow'
                    ? '640px'
                    : typoPrefs.contentWidth === 'wide'
                    ? '980px'
                    : '760px',
              }}
            >
              {/* Reading customization bar */}
              <div
                className={`mb-8 flex flex-wrap items-center justify-between gap-2.5 border-b pb-4 text-xs ${themeStyle.border}`}
              >
                <div className="flex flex-wrap items-center gap-1">
                  {(['alabaster', 'sepia', 'night'] as ReaderTheme[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => handleSavePrefs(t, readerFont, fontSize)}
                      className={`cursor-pointer rounded px-2.5 py-1 border ${
                        readerTheme === t
                          ? 'border-current font-medium'
                          : 'border-transparent opacity-65 hover:opacity-100'
                      }`}
                    >
                      {READER_THEMES[t].label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={readerFont}
                    onChange={(e) => handleSavePrefs(readerTheme, e.target.value as ReaderFont, fontSize)}
                    aria-label="Police de lecture"
                    className="cursor-pointer rounded border border-current/20 bg-transparent px-2 py-1 text-xs"
                  >
                    {(Object.entries(READER_FONTS) as [ReaderFont, { label: string }][]).map(([k, v]) => (
                      <option key={k} value={k} className="bg-white text-[#1C1917]">
                        {v.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={typoPrefs.lineHeight}
                    onChange={(e) => updateTypoPrefs({ lineHeight: e.target.value as TypoLineHeight })}
                    aria-label="Interligne"
                    className="cursor-pointer rounded border border-current/20 bg-transparent px-2 py-1 text-xs"
                  >
                    {LINE_HEIGHT_OPTIONS.map((l) => (
                      <option key={l.id} value={l.id} className="bg-white text-[#1C1917]">
                        {l.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={typoPrefs.contentWidth}
                    onChange={(e) => updateTypoPrefs({ contentWidth: e.target.value as TypoContentWidth })}
                    aria-label="Largeur du texte"
                    className="hidden cursor-pointer rounded border border-current/20 bg-transparent px-2 py-1 text-xs sm:inline-block"
                  >
                    {CONTENT_WIDTH_OPTIONS.map((w) => (
                      <option key={w.id} value={w.id} className="bg-white text-[#1C1917]">
                        {w.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => updateTypoPrefs({ textAlign: typoPrefs.textAlign === 'justify' ? 'left' : 'justify' })}
                    aria-label={typoPrefs.textAlign === 'justify' ? 'Aligner à gauche' : 'Justifier le texte'}
                    title={typoPrefs.textAlign === 'justify' ? 'Aligné : Justifié (cliquer pour gauche)' : 'Aligné : Gauche (cliquer pour justifier)'}
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-current/25 px-2 py-1 text-xs"
                  >
                    {typoPrefs.textAlign === 'justify' ? (
                      <AlignJustify className="h-3.5 w-3.5" />
                    ) : (
                      <AlignLeft className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSavePrefs(readerTheme, readerFont, Math.max(14, fontSize - 1))}
                    className="cursor-pointer rounded border border-current/20 px-2 py-0.5"
                  >
                    A-
                  </button>
                  <span className="tabular-nums opacity-70">{fontSize}px</span>
                  <button
                    type="button"
                    onClick={() => handleSavePrefs(readerTheme, readerFont, Math.min(26, fontSize + 1))}
                    className="cursor-pointer rounded border border-current/20 px-2 py-0.5"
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

              <p className="mb-2 text-xs tabular-nums opacity-60">
                {EBOOK_FORMAT_META[bookFormat].label} · Section {chapterIndex + 1} sur {parsed!.chapters.length}
              </p>
              <h1 className="mb-8 font-serif text-3xl font-medium leading-tight sm:text-4xl">
                {currentChapter.title}
              </h1>

              <div
                className="reading-prose max-w-full break-words overflow-x-hidden"
                style={{
                  fontFamily: READER_FONTS[readerFont].css,
                  fontSize: `${fontSize}px`,
                  lineHeight:
                    LINE_HEIGHT_OPTIONS.find((l) => l.id === typoPrefs.lineHeight)?.value || 1.72,
                  textAlign: typoPrefs.textAlign,
                }}
                // HTML has been strictly sanitized via DOMPurify inside parseEbookBuffer()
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
          <>
            <div
              className="fixed inset-0 top-14 z-40 bg-black/35 md:hidden"
              onClick={() => setSideOpen(false)}
            />
            <aside className="flex min-h-0 w-full max-w-[380px] shrink-0 flex-col border-l border-[var(--app-border)] bg-[var(--app-surface)] max-md:fixed max-md:inset-y-14 max-md:right-0 max-md:z-50 max-md:shadow-2xl">
            <div className="flex border-b border-[var(--app-border)] px-2">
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
                  <div className="space-y-2.5 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-[var(--app-ink)]">
                        Ajouter une note ou un surlignage
                      </p>
                      <TypographyPopoverButton compact />
                    </div>
                    <textarea
                      rows={2}
                      value={selectedQuote}
                      onChange={(e) => setSelectedQuote(e.target.value)}
                      placeholder="Citation (sélectionnez un passage dans le texte)…"
                      className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-2 text-xs text-[var(--app-ink)]"
                    />
                    <div>
                      <FormattedNoteToolbar
                        compact
                        value={noteText}
                        onChange={setNoteText}
                        textareaRef={noteTextareaRef}
                        previewMode={notePreview}
                        onTogglePreview={() => setNotePreview((v) => !v)}
                      />
                      {notePreview ? (
                        <div className="min-h-[82px] rounded-b-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3">
                          {noteText.trim() ? (
                            <MarkdownText text={noteText} compact />
                          ) : (
                            <p className="text-xs italic text-[var(--app-ink-muted)]">
                              Aucun texte à prévisualiser.
                            </p>
                          )}
                        </div>
                      ) : (
                        <textarea
                          ref={noteTextareaRef}
                          rows={3}
                          value={noteText}
                          onChange={(e) => setNoteText(e.target.value)}
                          placeholder="Ma réflexion ou annotation (Markdown pris en charge)…"
                          className="w-full rounded-b-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-2 text-xs text-[var(--app-ink)] focus:border-[var(--app-accent)] focus:outline-none"
                        />
                      )}
                    </div>
                    <div className="flex items-center justify-between">
                      <select
                        value={hlColor}
                        onChange={(e) => setHlColor(e.target.value as HighlightColor)}
                        className="rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2 py-1 text-xs text-[var(--app-ink)]"
                      >
                        <option value="amber">Ambre</option>
                        <option value="sage">Sauge</option>
                        <option value="slate">Ardoise</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          handleSaveHighlight();
                          setNotePreview(false);
                        }}
                        disabled={!selectedQuote.trim() && !noteText.trim()}
                        className="app-accent-btn cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-40"
                      >
                        Enregistrer
                      </button>
                    </div>
                  </div>

                  {annotations.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[var(--app-ink-muted)]">
                      Aucun signet ni annotation pour l’instant.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {annotations.map((ann) => (
                        <div
                          key={ann.id}
                          className="space-y-1.5 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => goToChapter(ann.chapterIndex)}
                              className="cursor-pointer truncate font-medium text-[var(--app-accent)] hover:underline"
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
                              className="cursor-pointer text-[var(--app-ink-muted)] hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          {ann.quote && (
                            <blockquote className="border-l-2 border-[var(--app-gold)]/70 pl-2.5 font-serif italic text-[var(--app-ink)]">
                              « {ann.quote} »
                            </blockquote>
                          )}
                          {ann.note && <MarkdownText text={ann.note} compact />}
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

                  {analyses.length > 0 && (
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--app-ink-muted)]">
                        {analyses.length} analyse{analyses.length > 1 ? 's' : ''} enregistrée{analyses.length > 1 ? 's' : ''}
                      </p>
                      <TypographyPopoverButton compact />
                    </div>
                  )}

                  {analyses.map((a) => (
                    <article
                      key={a.id}
                      className="space-y-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-medium text-[var(--app-ink)]">
                            {ANALYSIS_KIND_LABELS[a.kind]}
                          </p>
                          {a.chapterTitle && (
                            <p className="text-[11px] text-[var(--app-ink-muted)]">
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
                          className="cursor-pointer text-[var(--app-ink-muted)] hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div>
                        <p className="mb-1 text-[11px] font-medium uppercase tracking-wider text-[var(--app-gold)]">
                          Idées de l’auteur
                        </p>
                        <MarkdownText text={a.authorIdeas} compact />
                      </div>

                      <div className="border-t border-[var(--app-border)] pt-2.5">
                        <p className="mb-1 text-[11px] font-medium uppercase tracking-wider text-[var(--app-accent)]">
                          Références bibliques
                        </p>
                        <MarkdownText text={a.bibleReferences} compact />
                      </div>

                      <div className="border-t border-[var(--app-border)] pt-2.5">
                        <p className="mb-1 text-[11px] font-medium uppercase tracking-wider text-[var(--app-ink-muted)]">
                          Analyse & pistes proposées par l’IA
                        </p>
                        <MarkdownText text={a.aiInsights} compact />
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </aside>
          </>
        )}
      </div>
    </div>
  );
}

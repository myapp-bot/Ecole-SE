import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Copy,
  Feather,
  FileJson,
  Flame,
  Highlighter,
  Info,
  ListTree,
  Loader2,
  Mic,
  Search,
  Sparkles,
  Star,
  StickyNote,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  deleteBibleData,
  formatVerseRangeRef,
  loadBibleData,
  parseBibleJsonFile,
  parseBibleJsonFromUrl,
  parseBibleReference,
  saveBibleData,
  searchInBible,
  type BibleSearchHit,
} from '../lib/bible';
import { generateDocId } from '../lib/constants';
import type {
  BibleVerseAnnotation,
  HighlightColor,
  ParsedBibleData,
  VerseHandoff,
} from '../lib/types';

type BibleTab = 'read' | 'compare' | 'search' | 'notes';

interface BibleViewProps {
  onSendToPreaching: (handoff: VerseHandoff) => void;
  onSendToMeditation: (handoff: VerseHandoff) => void;
  onSendToDialogue: (handoff: VerseHandoff) => void;
  onSendToAffirmations?: (handoff: VerseHandoff) => void;
}

const HIGHLIGHT_STYLES: Record<HighlightColor, { bg: string; dot: string; label: string }> = {
  amber: {
    bg: 'bg-[#F5E7C4]/70 dark:bg-[#8B6D3B]/30',
    dot: 'bg-[#C49A45]',
    label: 'Ambre',
  },
  sage: {
    bg: 'bg-[#DCE8DC]/75 dark:bg-[#42664A]/35',
    dot: 'bg-[#5A8562]',
    label: 'Sauge',
  },
  slate: {
    bg: 'bg-[#DCE5F0]/80 dark:bg-[#1E3A5F]/45',
    dot: 'bg-[#3D6594]',
    label: 'Ardoise',
  },
};

export function BibleView({
  onSendToPreaching,
  onSendToMeditation,
  onSendToDialogue,
  onSendToAffirmations,
}: BibleViewProps) {
  const {
    bibles,
    bibleNotes,
    createBibleMeta,
    updateBiblePosition,
    toggleBibleFavorite,
    removeBible,
    addBibleNote,
    removeBibleNote,
    showToast,
  } = useWorkspace();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<BibleTab>('read');
  const [importing, setImporting] = useState(false);
  const [loadingBible, setLoadingBible] = useState(false);
  const [showFormatGuide, setShowFormatGuide] = useState(false);

  const [selectedBibleId, setSelectedBibleId] = useState<string>('');
  const [bibleCache, setBibleCache] = useState<Record<string, ParsedBibleData>>({});

  const [bookNumber, setBookNumber] = useState<number>(10);
  const [chapter, setChapter] = useState<number>(1);
  const [refQuery, setRefQuery] = useState('');

  // Verse selection range
  const [selStart, setSelStart] = useState<number | null>(null);
  const [selEnd, setSelEnd] = useState<number | null>(null);
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteColor, setNoteColor] = useState<HighlightColor>('amber');

  // Compare
  const [compareIds, setCompareIds] = useState<string[]>([]);

  // Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchScope, setSearchScope] = useState<'all' | 'OT' | 'NT' | number>('all');
  const [searchHits, setSearchHits] = useState<BibleSearchHit[]>([]);
  const [hasSearched, setHasSearched] = useState(false);

  // Notes filter
  const [notesFilter, setNotesFilter] = useState<'all' | 'bookmark' | 'highlight' | 'note'>('all');

  // 3-step Navigation Table (Livre -> Chapitre -> Verset)
  const [navOpen, setNavOpen] = useState(false);
  const [navStep, setNavStep] = useState<'book' | 'chapter' | 'verse'>('book');
  const [navTestament, setNavTestament] = useState<'OT' | 'NT'>('OT');
  const [navBookNum, setNavBookNum] = useState<number>(10);
  const [navChapter, setNavChapter] = useState<number>(1);

  // Pick initial Bible automatically
  useEffect(() => {
    if (!selectedBibleId && bibles.length > 0) {
      const fav = bibles.find((b) => b.isFavorite) || bibles[0];
      setSelectedBibleId(fav.id);
      if (fav.lastBookNumber) setBookNumber(fav.lastBookNumber);
      if (fav.lastChapter) setChapter(fav.lastChapter);
    }
  }, [bibles, selectedBibleId]);

  // Pre-select compare IDs when bibles change
  useEffect(() => {
    setCompareIds((prev) => {
      const valid = prev.filter((id) => bibles.some((b) => b.id === id));
      if (valid.length >= 2) return valid.slice(0, 3);
      return bibles.slice(0, 3).map((b) => b.id);
    });
  }, [bibles]);

  const ensureBibleLoaded = useCallback(
    async (bibleId: string): Promise<ParsedBibleData | null> => {
      if (bibleCache[bibleId]) return bibleCache[bibleId];
      const loaded = await loadBibleData(bibleId);
      if (loaded) {
        setBibleCache((prev) => ({ ...prev, [bibleId]: loaded }));
        return loaded;
      }
      return null;
    },
    [bibleCache]
  );

  useEffect(() => {
    if (!selectedBibleId) return;
    if (bibleCache[selectedBibleId]) return;
    setLoadingBible(true);
    ensureBibleLoaded(selectedBibleId)
      .then((data) => {
        if (!data) {
          showToast('Le texte local de cette Bible est introuvable sur cet appareil. Réimportez le fichier JSON.');
        } else {
          const meta = bibles.find((b) => b.id === selectedBibleId);
          const targetBook =
            data.books.find((bk) => bk.bookNumber === (meta?.lastBookNumber || 10)) ||
            data.books[0];
          if (targetBook) {
            setBookNumber(targetBook.bookNumber);
            const targetCh = Math.min(
              meta?.lastChapter || 1,
              targetBook.chapterCount
            );
            setChapter(Math.max(1, targetCh));
          }
        }
      })
      .finally(() => setLoadingBible(false));
  }, [selectedBibleId, bibleCache, ensureBibleLoaded, bibles, showToast]);

  // Load comparison Bibles when compare tab is active
  useEffect(() => {
    if (tab !== 'compare') return;
    compareIds.forEach((id) => {
      if (!bibleCache[id]) {
        ensureBibleLoaded(id).catch(() => {});
      }
    });
  }, [tab, compareIds, bibleCache, ensureBibleLoaded]);

  const activeBible = selectedBibleId ? bibleCache[selectedBibleId] || null : null;
  const activeMeta = bibles.find((b) => b.id === selectedBibleId) || null;

  const activeBook = useMemo(() => {
    if (!activeBible) return null;
    return activeBible.books.find((b) => b.bookNumber === bookNumber) || activeBible.books[0] || null;
  }, [activeBible, bookNumber]);

  const chapterVerses = useMemo(() => {
    if (!activeBible || !activeBook) return [];
    return activeBible.verses.filter(
      (v) => v.bookNumber === activeBook.bookNumber && v.chapter === chapter
    );
  }, [activeBible, activeBook, chapter]);

  const chapterAnnotations = useMemo(() => {
    if (!activeBook) return [];
    return bibleNotes.filter(
      (n) =>
        n.bibleId === selectedBibleId &&
        n.bookNumber === activeBook.bookNumber &&
        n.chapter === chapter
    );
  }, [bibleNotes, selectedBibleId, activeBook, chapter]);

  const verseAnnotationMap = useMemo(() => {
    const map = new Map<number, BibleVerseAnnotation>();
    chapterAnnotations.forEach((a) => {
      for (let v = a.verseStart; v <= a.verseEnd; v++) {
        map.set(v, a);
      }
    });
    return map;
  }, [chapterAnnotations]);

  // Import helper (file or bundled MG'65)
  const finishImport = async (parsed: ParsedBibleData) => {
    const newId = generateDocId('bible');
    await saveBibleData(newId, parsed);
    try {
      await createBibleMeta(
        {
          name: parsed.name,
          description: parsed.description,
          language: parsed.language,
          format: parsed.format,
          bookCount: parsed.books.length,
          verseCount: parsed.verses.length,
          lastBookNumber: parsed.books[0]?.bookNumber || 10,
          lastChapter: 1,
          isFavorite: bibles.length === 0,
        },
        newId
      );
    } catch (err) {
      await deleteBibleData(newId).catch(() => {});
      throw err;
    }
    setBibleCache((prev) => ({ ...prev, [newId]: parsed }));
    setSelectedBibleId(newId);
    setBookNumber(parsed.books[0]?.bookNumber || 10);
    setChapter(1);
    setSelStart(null);
    setSelEnd(null);
    setTab('read');
    showToast(`« ${parsed.name} » importée (${parsed.verses.length.toLocaleString('fr-FR')} versets).`);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true);
    try {
      const parsed = await parseBibleJsonFile(file);
      await finishImport(parsed);
    } catch (err) {
      console.error('Bible import failed:', err);
      const msg = err instanceof Error ? err.message : 'Erreur lors de l’import JSON.';
      showToast(msg);
    } finally {
      setImporting(false);
    }
  };

  const handleImportBundledMg65 = async () => {
    setImporting(true);
    try {
      const parsed = await parseBibleJsonFromUrl(
        '/assets/aistudio/Bible_MG65_c98048dd.json',
        "MG'65"
      );
      await finishImport(parsed);
    } catch (err) {
      console.error('Bundled Bible import failed:', err);
      showToast("Impossible de charger la Bible MG'65 incluse.");
    } finally {
      setImporting(false);
    }
  };

  const goToChapter = (nextBook: number, nextCh: number) => {
    setBookNumber(nextBook);
    setChapter(nextCh);
    setSelStart(null);
    setSelEnd(null);
    if (selectedBibleId) {
      updateBiblePosition(selectedBibleId, nextBook, nextCh).catch(() => {});
    }
  };

  const jumpToVerse = (targetBook: number, targetCh: number, targetVerse: number) => {
    setBookNumber(targetBook);
    setChapter(targetCh);
    setSelStart(targetVerse);
    setSelEnd(targetVerse);
    setTab('read');
    if (selectedBibleId) {
      updateBiblePosition(selectedBibleId, targetBook, targetCh).catch(() => {});
    }
    window.setTimeout(() => {
      const el = document.getElementById(`verse-${targetVerse}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 90);
  };

  const openNavTable = () => {
    if (activeBook) {
      setNavTestament(activeBook.testament);
      setNavBookNum(activeBook.bookNumber);
      setNavChapter(chapter);
    }
    setNavStep('book');
    setNavOpen(true);
  };

  const handlePrevChapter = () => {
    if (!activeBible || !activeBook) return;
    if (chapter > 1) {
      goToChapter(activeBook.bookNumber, chapter - 1);
    } else {
      const idx = activeBible.books.findIndex((b) => b.bookNumber === activeBook.bookNumber);
      if (idx > 0) {
        const prevBook = activeBible.books[idx - 1];
        goToChapter(prevBook.bookNumber, prevBook.chapterCount);
      }
    }
  };

  const handleNextChapter = () => {
    if (!activeBible || !activeBook) return;
    if (chapter < activeBook.chapterCount) {
      goToChapter(activeBook.bookNumber, chapter + 1);
    } else {
      const idx = activeBible.books.findIndex((b) => b.bookNumber === activeBook.bookNumber);
      if (idx >= 0 && idx < activeBible.books.length - 1) {
        const nextBook = activeBible.books[idx + 1];
        goToChapter(nextBook.bookNumber, 1);
      }
    }
  };

  const handleRefJump = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBible) return;
    const parsed = parseBibleReference(refQuery, activeBible.books);
    if (!parsed) {
      showToast('Référence non reconnue. Exemple : Jean 3:16 ou Ps 23.');
      return;
    }
    goToChapter(parsed.bookNumber, parsed.chapter);
    if (parsed.verseStart) {
      setSelStart(parsed.verseStart);
      setSelEnd(parsed.verseEnd || parsed.verseStart);
      setTimeout(() => {
        document.getElementById(`verse-${parsed.verseStart}`)?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }, 120);
    }
    setTab('read');
  };

  const handleVerseClick = (vNum: number, shiftKey: boolean) => {
    if (selStart === null) {
      setSelStart(vNum);
      setSelEnd(vNum);
      return;
    }
    if (shiftKey) {
      setSelEnd(vNum);
      return;
    }
    if (selStart === vNum && selEnd === vNum) {
      setSelStart(null);
      setSelEnd(null);
    } else {
      setSelStart(vNum);
      setSelEnd(vNum);
    }
  };

  const selectionRange = useMemo(() => {
    if (selStart === null) return null;
    const e = selEnd ?? selStart;
    return { start: Math.min(selStart, e), end: Math.max(selStart, e) };
  }, [selStart, selEnd]);

  const selectedVersesText = useMemo(() => {
    if (!selectionRange || !activeBook) return null;
    const list = chapterVerses.filter(
      (v) => v.verse >= selectionRange.start && v.verse <= selectionRange.end
    );
    if (list.length === 0) return null;
    const refLabel = formatVerseRangeRef(
      activeBook.longName,
      chapter,
      selectionRange.start,
      selectionRange.end
    );
    const text = list.map((v) => `${v.verse} ${v.text}`).join(' ');
    return { refLabel, text, list };
  }, [selectionRange, activeBook, chapterVerses, chapter]);

  const handleCopySelection = async () => {
    if (!selectedVersesText || !activeBible) return;
    const formatted = `« ${selectedVersesText.text} » — ${selectedVersesText.refLabel} (${activeBible.name})`;
    try {
      await navigator.clipboard.writeText(formatted);
      showToast('Passage copié avec sa référence.');
    } catch {
      showToast('Impossible de copier automatiquement.');
    }
  };

  const handleSaveHighlight = async (
    type: 'bookmark' | 'highlight' | 'note',
    color: HighlightColor,
    noteText = ''
  ) => {
    if (!selectionRange || !selectedVersesText || !activeBible || !activeBook) return;
    try {
      await addBibleNote({
        bibleId: selectedBibleId,
        bibleName: activeBible.name,
        bookNumber: activeBook.bookNumber,
        chapter,
        verseStart: selectionRange.start,
        verseEnd: selectionRange.end,
        refLabel: selectedVersesText.refLabel,
        textSnapshot: selectedVersesText.text.slice(0, 4000),
        type,
        color,
        note: noteText.trim(),
      });
      setNoteModalOpen(false);
      setNoteDraft('');
      showToast(
        type === 'bookmark'
          ? 'Signet ajouté.'
          : type === 'highlight'
            ? 'Verset surligné.'
            : 'Note biblique enregistrée.'
      );
    } catch {
      showToast('Impossible d’enregistrer cette annotation.');
    }
  };

  const handleRunSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBible) return;
    const hits = searchInBible(activeBible, searchQuery, searchScope, 100);
    setSearchHits(hits);
    setHasSearched(true);
  };

  const renderHighlightedSnippet = (text: string, query: string) => {
    const q = query.trim();
    if (q.length < 2) return text;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(${escaped})`, 'gi');
    const parts = text.split(regex);
    return parts.map((part, i) =>
      part.toLowerCase() === q.toLowerCase() ? (
        <mark
          key={i}
          className="rounded bg-[#F5E7C4] px-0.5 text-[#1C1917] dark:bg-[#8B6D3B]/45 dark:text-[#F2EFEA]"
        >
          {part}
        </mark>
      ) : (
        <span key={i}>{part}</span>
      )
    );
  };

  // Comparison aligned verses
  const comparisonRows = useMemo(() => {
    if (tab !== 'compare' || compareIds.length === 0) return [];
    const loadedBibles = compareIds
      .map((id) => ({ id, data: bibleCache[id] }))
      .filter((item): item is { id: string; data: ParsedBibleData } => Boolean(item.data));
    if (loadedBibles.length === 0) return [];

    const verseNums = new Set<number>();
    const maps = loadedBibles.map(({ id, data }) => {
      const m = new Map<number, string>();
      data.verses
        .filter((v) => v.bookNumber === bookNumber && v.chapter === chapter)
        .forEach((v) => {
          verseNums.add(v.verse);
          m.set(v.verse, v.text);
        });
      return { id, name: data.name, map: m };
    });

    return {
      columns: maps.map((m) => ({ id: m.id, name: m.name })),
      rows: Array.from(verseNums)
        .sort((a, b) => a - b)
        .map((vNum) => ({
          verse: vNum,
          texts: maps.map((m) => m.map.get(vNum) || '—'),
        })),
    };
  }, [tab, compareIds, bibleCache, bookNumber, chapter]);

  const filteredNotes = useMemo(() => {
    if (notesFilter === 'all') return bibleNotes;
    return bibleNotes.filter((n) => n.type === notesFilter);
  }, [bibleNotes, notesFilter]);

  const otBooks = activeBible?.books.filter((b) => b.testament === 'OT') || [];
  const ntBooks = activeBible?.books.filter((b) => b.testament === 'NT') || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="font-sans text-xs uppercase tracking-[0.18em] text-[#8B6D3B] dark:text-[#C4A56E]">
            Écritures & étude
          </p>
          <h2 className="mt-1 font-serif text-3xl font-semibold text-[#1C1917] dark:text-[#F2EFEA]">
            Sainte Bible & comparaison
          </h2>
          <p className="mt-1 max-w-2xl font-sans text-sm text-[#6B655D] dark:text-[#A39E96]">
            Importez vos Bibles au format JSON (stockage local hors-ligne), sélectionnez jusqu’au verset et comparez plusieurs traductions côte à côte.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={handleImportBundledMg65}
            disabled={importing}
            className="inline-flex items-center gap-2 rounded-lg border border-[#8B6D3B]/40 bg-[#FBF6EC] px-3.5 py-2 text-xs font-medium text-[#6F5327] transition hover:bg-[#F3E9D4] disabled:opacity-60 dark:border-[#C4A56E]/35 dark:bg-[#231F17] dark:text-[#DEC28F]"
          >
            {importing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BookOpen className="h-3.5 w-3.5" />}
            Charger MG&apos;65 incluse
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#172E4C] disabled:opacity-60 dark:bg-[#7EA6D8] dark:text-[#111316]"
          >
            {importing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            Importer JSON
          </button>
        </div>
      </div>

      {/* Collapsible JSON Format Guide */}
      <div className="rounded-xl border border-[#E4DFD6] bg-white dark:border-[#2A2F38] dark:bg-[#191C21]">
        <button
          type="button"
          onClick={() => setShowFormatGuide((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-medium text-[#57524A] transition hover:text-[#1C1917] dark:text-[#B8B2A9] dark:hover:text-[#F2EFEA]"
        >
          <span className="inline-flex items-center gap-2">
            <FileJson className="h-4 w-4 text-[#8B6D3B] dark:text-[#C4A56E]" />
            Formats JSON compatibles (MG&apos;65 / MyBible, Livres-Chapitres, Tableau de versets…)
          </span>
          <ChevronDown
            className={`h-4 w-4 transition-transform ${showFormatGuide ? 'rotate-180' : ''}`}
          />
        </button>
        {showFormatGuide && (
          <div className="grid gap-4 border-t border-[#E4DFD6] p-4 text-xs text-[#57524A] dark:border-[#2A2F38] dark:text-[#B8B2A9] md:grid-cols-2">
            <div>
              <p className="font-semibold text-[#1C1917] dark:text-[#F2EFEA]">
                1. Export MyBible / SQLiteStudio (comme votre MG&apos;65)
              </p>
              <pre className="mt-1.5 max-w-full overflow-x-auto rounded-lg bg-[#F6F3EC] p-2.5 font-mono text-[11px] dark:bg-[#111316]">
{`{
  "type": "database",
  "name": "MG'65",
  "objects": [
    { "type": "table", "name": "books",
      "columns": ["book_color","book_number","short_name","long_name"],
      "rows": [["#ccccff", 10, "Gen", "Genesisy"]] },
    { "type": "table", "name": "verses",
      "columns": ["book_number","chapter","verse","text"],
      "rows": [[10, 1, 1, "Tamin'ny voalohany..."]] }
  ]
}`}
              </pre>
            </div>
            <div className="space-y-2">
              <p className="font-semibold text-[#1C1917] dark:text-[#F2EFEA]">
                Autres structures reconnues automatiquement
              </p>
              <ul className="space-y-1.5 leading-relaxed">
                <li>
                  <span className="font-medium text-[#1E3A5F] dark:text-[#7EA6D8]">• Livres/Chapitres :</span>{' '}
                  <code>{`{ "books": [{ "name": "Genèse", "chapters": [["verset 1", ...]] }] }`}</code>
                </li>
                <li>
                  <span className="font-medium text-[#1E3A5F] dark:text-[#7EA6D8]">• Tableau de versets :</span>{' '}
                  <code>{`[{ "book": "Genèse", "chapter": 1, "verse": 1, "text": "..." }]`}</code>
                </li>
                <li>
                  <span className="font-medium text-[#1E3A5F] dark:text-[#7EA6D8]">• Dictionnaire imbriqué :</span>{' '}
                  <code>{`{ "Genèse": { "1": { "1": "Au commencement..." } } }`}</code>
                </li>
              </ul>
              <p className="flex items-start gap-1.5 pt-1 text-[11px] text-[#7A746B] dark:text-[#8F8980]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Les fichiers volumineux restent stockés localement dans votre navigateur (IndexedDB) pour préserver votre confidentialité et la rapidité.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Empty state if no Bible yet */}
      {bibles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D6CFC3] bg-white px-6 py-14 text-center dark:border-[#343B46] dark:bg-[#191C21]">
          <BookOpen className="mx-auto h-10 w-10 text-[#8B6D3B]/70 dark:text-[#C4A56E]/70" />
          <h3 className="mt-4 font-serif text-2xl font-medium text-[#1C1917] dark:text-[#F2EFEA]">
            Votre bibliothèque biblique est prête
          </h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#6B655D] dark:text-[#A39E96]">
            Chargez la Bible malgache <strong>MG&apos;65</strong> incluse en un clic, ou importez vos propres traductions françaises, anglaises ou autres en JSON.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={handleImportBundledMg65}
              disabled={importing}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1E3A5F] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#172E4C] disabled:opacity-60 dark:bg-[#7EA6D8] dark:text-[#111316]"
            >
              {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <BookOpen className="h-4 w-4" />}
              Importer MG&apos;65 maintenant
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              className="inline-flex items-center gap-2 rounded-lg border border-[#D8D1C6] px-5 py-2.5 text-sm font-medium text-[#3D3933] hover:bg-[#F5F1E9] dark:border-[#343B46] dark:text-[#E5E0D8] dark:hover:bg-[#22272F]"
            >
              <Upload className="h-4 w-4" />
              Choisir un fichier JSON
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Imported Versions Strip */}
          <div className="flex flex-wrap items-center gap-2">
            {bibles.map((b) => {
              const isActive = b.id === selectedBibleId;
              return (
                <div
                  key={b.id}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition ${
                    isActive
                      ? 'border-[#1E3A5F] bg-[#1E3A5F]/10 text-[#1E3A5F] dark:border-[#7EA6D8] dark:bg-[#7EA6D8]/15 dark:text-[#AFCBF0]'
                      : 'border-[#E4DFD6] bg-white text-[#57524A] hover:border-[#C9C1B4] dark:border-[#2A2F38] dark:bg-[#191C21] dark:text-[#B8B2A9]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedBibleId(b.id)}
                    className="font-medium"
                  >
                    {b.name}
                    <span className="ml-1.5 opacity-65">({b.bookCount} l.)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleBibleFavorite(b)}
                    title="Version favorite"
                    className="opacity-70 hover:opacity-100"
                  >
                    <Star
                      className={`h-3.5 w-3.5 ${
                        b.isFavorite ? 'fill-[#C49A45] text-[#C49A45]' : ''
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      removeBible(b.id).then(() => {
                        setBibleCache((prev) => {
                          const next = { ...prev };
                          delete next[b.id];
                          return next;
                        });
                        if (selectedBibleId === b.id) {
                          const other = bibles.find((x) => x.id !== b.id);
                          setSelectedBibleId(other?.id || '');
                        }
                        showToast(`« ${b.name} » retirée.`);
                      });
                    }}
                    title="Supprimer cette version"
                    className="opacity-50 hover:text-rose-600 hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Tabs + Quick Reference Jump */}
          <div className="flex flex-col gap-3 border-b border-[#E4DFD6] pb-3 dark:border-[#2A2F38] lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'read' as const, label: 'Lecture', icon: BookOpen },
                { id: 'compare' as const, label: 'Comparaison', icon: Columns2 },
                { id: 'search' as const, label: 'Recherche', icon: Search },
                {
                  id: 'notes' as const,
                  label: `Notes & signets (${bibleNotes.length})`,
                  icon: Bookmark,
                },
              ].map((t) => {
                const Icon = t.icon;
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                      active
                        ? 'bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316]'
                        : 'text-[#57524A] hover:bg-[#F1EDE5] dark:text-[#B8B2A9] dark:hover:bg-[#22272F]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleRefJump} className="flex w-full items-center gap-2 lg:w-auto">
              <input
                type="text"
                value={refQuery}
                onChange={(e) => setRefQuery(e.target.value)}
                placeholder="Aller à… ex: Jean 3:16, Ps 23"
                className="min-w-0 flex-1 rounded-lg border border-[#DDD6CA] bg-white px-3 py-1.5 text-xs text-[#1C1917] placeholder:text-[#9A9287] focus:border-[#1E3A5F] focus:outline-none dark:border-[#303640] dark:bg-[#191C21] dark:text-[#F2EFEA] lg:w-56 lg:flex-none"
              />
              <button
                type="submit"
                className="shrink-0 rounded-lg border border-[#DDD6CA] bg-white px-3 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#F5F1E9] dark:border-[#303640] dark:bg-[#191C21] dark:text-[#F2EFEA] dark:hover:bg-[#252A33]"
              >
                Ouvrir
              </button>
            </form>
          </div>

          {loadingBible ? (
            <div className="flex items-center justify-center gap-2 py-20 text-sm text-[#6B655D] dark:text-[#A39E96]">
              <Loader2 className="h-5 w-5 animate-spin text-[#1E3A5F] dark:text-[#7EA6D8]" />
              Chargement des Écritures…
            </div>
          ) : !activeBible ? (
            <div className="rounded-xl border border-[#E4DFD6] bg-white p-8 text-center text-sm text-[#6B655D] dark:border-[#2A2F38] dark:bg-[#191C21] dark:text-[#A39E96]">
              Sélectionnez ou réimportez un fichier JSON Bible pour lire ce texte hors-ligne.
            </div>
          ) : (
            <>
              {/* TAB: READ */}
              {tab === 'read' && (
                <div className="space-y-4">
                  {/* Book / Chapter / Verse controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#E4DFD6] bg-white p-3 dark:border-[#2A2F38] dark:bg-[#191C21]">
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={openNavTable}
                        className="app-accent-btn inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
                      >
                        <ListTree className="h-3.5 w-3.5" />
                        <span>Table</span>
                      </button>

                      <select
                        value={activeBook?.bookNumber || bookNumber}
                        onChange={(e) => goToChapter(Number(e.target.value), 1)}
                        className="max-w-full min-w-0 rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] px-2.5 py-2 text-xs font-medium text-[#1C1917] focus:border-[#1E3A5F] focus:outline-none dark:border-[#303640] dark:bg-[#111316] dark:text-[#F2EFEA] sm:text-sm"
                      >
                        <optgroup label="Ancien Testament">
                          {otBooks.map((bk) => (
                            <option key={bk.bookNumber} value={bk.bookNumber}>
                              {bk.longName}
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="Nouveau Testament">
                          {ntBooks.map((bk) => (
                            <option key={bk.bookNumber} value={bk.bookNumber}>
                              {bk.longName}
                            </option>
                          ))}
                        </optgroup>
                      </select>

                      <select
                        value={chapter}
                        onChange={(e) =>
                          goToChapter(activeBook?.bookNumber || bookNumber, Number(e.target.value))
                        }
                        className="rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] px-2.5 py-2 text-xs font-medium tabular-nums text-[#1C1917] focus:border-[#1E3A5F] focus:outline-none dark:border-[#303640] dark:bg-[#111316] dark:text-[#F2EFEA] sm:text-sm"
                      >
                        {Array.from(
                          { length: activeBook?.chapterCount || 1 },
                          (_, i) => i + 1
                        ).map((c) => (
                          <option key={c} value={c}>
                            Ch. {c}
                          </option>
                        ))}
                      </select>

                      <select
                        value={selStart ?? ''}
                        onChange={(e) => {
                          const vNum = Number(e.target.value);
                          if (vNum && activeBook) jumpToVerse(activeBook.bookNumber, chapter, vNum);
                        }}
                        aria-label="Aller au verset"
                        className="rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] px-2.5 py-2 text-xs font-medium tabular-nums text-[#1C1917] focus:border-[#1E3A5F] focus:outline-none dark:border-[#303640] dark:bg-[#111316] dark:text-[#F2EFEA] sm:text-sm"
                      >
                        <option value="">Verset…</option>
                        {chapterVerses.map((v) => (
                          <option key={v.verse} value={v.verse}>
                            v. {v.verse}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={handlePrevChapter}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#DDD6CA] px-3 py-1.5 text-xs font-medium hover:bg-[#F5F1E9] dark:border-[#303640] dark:hover:bg-[#252A33]"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        Préc.
                      </button>
                      <button
                        type="button"
                        onClick={handleNextChapter}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#DDD6CA] px-3 py-1.5 text-xs font-medium hover:bg-[#F5F1E9] dark:border-[#303640] dark:hover:bg-[#252A33]"
                      >
                        Suiv.
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Reading surface */}
                  <div className="mx-auto max-w-3xl overflow-hidden rounded-2xl border border-[#E4DFD6] bg-white px-4 py-6 shadow-xs dark:border-[#2A2F38] dark:bg-[#191C21] sm:px-10 sm:py-10">
                    <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2 border-b border-[#EFEAE0] pb-4 dark:border-[#262B33]">
                      <div className="min-w-0">
                        <p className="break-words text-[11px] uppercase tracking-[0.18em] text-[#8B6D3B] dark:text-[#C4A56E]">
                          {activeMeta?.name}
                          {activeMeta?.description ? ` · ${activeMeta.description}` : ''}
                        </p>
                        <h3 className="mt-1 break-words font-serif text-2xl font-semibold text-[#1C1917] dark:text-[#F2EFEA] sm:text-3xl">
                          {activeBook?.longName} {chapter}
                        </h3>
                      </div>
                      <span className="text-[11px] text-[#8A8277] dark:text-[#8E887E]">
                        Clic : sélectionner · Maj+Clic : plage
                      </span>
                    </div>

                    <div className="space-y-3" style={{ fontFamily: 'Lora, Georgia, serif' }}>
                      {chapterVerses.map((v) => {
                        const isSelected =
                          selectionRange !== null &&
                          v.verse >= selectionRange.start &&
                          v.verse <= selectionRange.end;
                        const ann = verseAnnotationMap.get(v.verse);
                        const hlClass = ann ? HIGHLIGHT_STYLES[ann.color].bg : '';

                        return (
                          <div key={v.verse} id={`verse-${v.verse}`}>
                            {v.heading && (
                              <h4 className="mb-2 mt-5 font-sans text-xs font-semibold uppercase tracking-[0.12em] text-[#8B6D3B] dark:text-[#C4A56E]">
                                {v.heading}
                              </h4>
                            )}
                            <p
                              onClick={(e) => handleVerseClick(v.verse, e.shiftKey)}
                              className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[17px] leading-[1.85] transition ${
                                isSelected
                                  ? 'bg-[#1E3A5F]/12 ring-1 ring-[#1E3A5F]/40 dark:bg-[#7EA6D8]/20 dark:ring-[#7EA6D8]/50'
                                  : hlClass || 'hover:bg-[#F7F3EC] dark:hover:bg-[#22272F]'
                              }`}
                            >
                              <sup className="mr-2 font-sans text-[11px] font-semibold text-[#8B6D3B] dark:text-[#C4A56E]">
                                {v.verse}
                              </sup>
                              <span className="text-[#1C1917] dark:text-[#EFEBE4]">{v.text}</span>
                              {ann?.note && (
                                <StickyNote className="ml-2 inline h-3.5 w-3.5 text-[#8B6D3B] dark:text-[#C4A56E]" />
                              )}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    <div className="mt-10 flex items-center justify-between border-t border-[#EFEAE0] pt-5 dark:border-[#262B33]">
                      <button
                        type="button"
                        onClick={handlePrevChapter}
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1E3A5F] hover:underline dark:text-[#7EA6D8]"
                      >
                        <ChevronLeft className="h-4 w-4" />
                        Chapitre précédent
                      </button>
                      <button
                        type="button"
                        onClick={handleNextChapter}
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1E3A5F] hover:underline dark:text-[#7EA6D8]"
                      >
                        Chapitre suivant
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB: COMPARE */}
              {tab === 'compare' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E4DFD6] bg-white p-4 dark:border-[#2A2F38] dark:bg-[#191C21]">
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={bookNumber}
                        onChange={(e) => goToChapter(Number(e.target.value), 1)}
                        className="rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] px-3 py-1.5 text-xs font-medium dark:border-[#303640] dark:bg-[#111316]"
                      >
                        {activeBible.books.map((bk) => (
                          <option key={bk.bookNumber} value={bk.bookNumber}>
                            {bk.longName}
                          </option>
                        ))}
                      </select>
                      <select
                        value={chapter}
                        onChange={(e) => goToChapter(bookNumber, Number(e.target.value))}
                        className="rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] px-3 py-1.5 text-xs font-medium dark:border-[#303640] dark:bg-[#111316]"
                      >
                        {Array.from(
                          { length: activeBook?.chapterCount || 1 },
                          (_, i) => i + 1
                        ).map((c) => (
                          <option key={c} value={c}>
                            Ch. {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-[#6B655D] dark:text-[#A39E96]">Versions (max 3) :</span>
                      {bibles.map((b) => {
                        const checked = compareIds.includes(b.id);
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => {
                              setCompareIds((prev) => {
                                if (prev.includes(b.id)) {
                                  return prev.length > 1 ? prev.filter((id) => id !== b.id) : prev;
                                }
                                if (prev.length >= 3) return [...prev.slice(1), b.id];
                                return [...prev, b.id];
                              });
                            }}
                            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 transition ${
                              checked
                                ? 'border-[#1E3A5F] bg-[#1E3A5F]/10 text-[#1E3A5F] dark:border-[#7EA6D8] dark:bg-[#7EA6D8]/20 dark:text-[#BFD7F5]'
                                : 'border-[#DDD6CA] text-[#6B655D] dark:border-[#303640] dark:text-[#9C968D]'
                            }`}
                          >
                            {checked && <Check className="h-3 w-3" />}
                            {b.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {bibles.length < 2 && (
                    <div className="rounded-xl border border-[#E4DFD6] bg-[#FBF6EC] p-4 text-xs text-[#6F5327] dark:border-[#3B3324] dark:bg-[#231F17] dark:text-[#DEC28F]">
                      Importez une deuxième version JSON pour comparer les traductions verset par verset côte à côte.
                    </div>
                  )}

                  {!Array.isArray(comparisonRows) && comparisonRows.columns.length > 0 && (
                    <div className="overflow-x-auto rounded-2xl border border-[#E4DFD6] bg-white dark:border-[#2A2F38] dark:bg-[#191C21]">
                      <table className="w-full min-w-[640px] border-collapse text-left">
                        <thead>
                          <tr className="border-b border-[#E4DFD6] bg-[#F7F3EC] dark:border-[#2A2F38] dark:bg-[#14171B]">
                            <th className="w-12 px-3 py-3 text-[11px] font-semibold uppercase text-[#8B6D3B] dark:text-[#C4A56E]">
                              V.
                            </th>
                            {comparisonRows.columns.map((col) => (
                              <th
                                key={col.id}
                                className="px-4 py-3 text-xs font-semibold text-[#1C1917] dark:text-[#F2EFEA]"
                              >
                                {col.name}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EFEAE0] dark:divide-[#242932]">
                          {comparisonRows.rows.map((row) => (
                            <tr
                              key={row.verse}
                              className={
                                selectionRange &&
                                row.verse >= selectionRange.start &&
                                row.verse <= selectionRange.end
                                  ? 'bg-[#1E3A5F]/6 dark:bg-[#7EA6D8]/10'
                                  : ''
                              }
                            >
                              <td className="px-3 py-3 align-top font-sans text-xs font-semibold text-[#8B6D3B] dark:text-[#C4A56E]">
                                {row.verse}
                              </td>
                              {row.texts.map((txt, idx) => (
                                <td
                                  key={idx}
                                  className="px-4 py-3 align-top text-sm leading-relaxed text-[#24211D] dark:text-[#EAE6DE]"
                                  style={{ fontFamily: 'Lora, Georgia, serif' }}
                                >
                                  {txt}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* TAB: SEARCH */}
              {tab === 'search' && (
                <div className="space-y-4">
                  <form
                    onSubmit={handleRunSearch}
                    className="flex flex-col gap-3 rounded-xl border border-[#E4DFD6] bg-white p-4 dark:border-[#2A2F38] dark:bg-[#191C21] sm:flex-row"
                  >
                    <div className="relative flex-1">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C8479]" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={`Rechercher un mot dans ${activeBible.name}…`}
                        className="w-full rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] py-2 pl-9 pr-3 text-sm focus:border-[#1E3A5F] focus:outline-none dark:border-[#303640] dark:bg-[#111316]"
                      />
                    </div>
                    <select
                      value={String(searchScope)}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v === 'all' || v === 'OT' || v === 'NT') setSearchScope(v);
                        else setSearchScope(Number(v));
                      }}
                      className="rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] px-3 py-2 text-xs font-medium dark:border-[#303640] dark:bg-[#111316]"
                    >
                      <option value="all">Toute la Bible</option>
                      <option value="OT">Ancien Testament</option>
                      <option value="NT">Nouveau Testament</option>
                      <optgroup label="Livre précis">
                        {activeBible.books.map((bk) => (
                          <option key={bk.bookNumber} value={String(bk.bookNumber)}>
                            {bk.longName}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                    <button
                      type="submit"
                      className="rounded-lg bg-[#1E3A5F] px-5 py-2 text-sm font-medium text-white hover:bg-[#172E4C] dark:bg-[#7EA6D8] dark:text-[#111316]"
                    >
                      Rechercher
                    </button>
                  </form>

                  {hasSearched && (
                    <div className="space-y-2">
                      <p className="text-xs text-[#6B655D] dark:text-[#A39E96]">
                        {searchHits.length === 0
                          ? 'Aucun verset trouvé pour cette recherche.'
                          : `${searchHits.length}${searchHits.length >= 100 ? '+' : ''} résultat(s) trouvé(s).`}
                      </p>
                      <div className="grid gap-2">
                        {searchHits.map((hit, idx) => (
                          <button
                            key={`${hit.bookNumber}-${hit.chapter}-${hit.verse}-${idx}`}
                            type="button"
                            onClick={() => {
                              goToChapter(hit.bookNumber, hit.chapter);
                              setSelStart(hit.verse);
                              setSelEnd(hit.verse);
                              setTab('read');
                              setTimeout(() => {
                                document.getElementById(`verse-${hit.verse}`)?.scrollIntoView({
                                  behavior: 'smooth',
                                  block: 'center',
                                });
                              }, 120);
                            }}
                            className="rounded-xl border border-[#E4DFD6] bg-white p-4 text-left transition hover:border-[#1E3A5F]/50 dark:border-[#2A2F38] dark:bg-[#191C21] dark:hover:border-[#7EA6D8]/50"
                          >
                            <p className="text-xs font-semibold text-[#1E3A5F] dark:text-[#7EA6D8]">
                              {hit.bookName} {hit.chapter}:{hit.verse}
                            </p>
                            <p
                              className="mt-1 text-sm leading-relaxed text-[#2C2823] dark:text-[#EAE6DE]"
                              style={{ fontFamily: 'Lora, Georgia, serif' }}
                            >
                              {renderHighlightedSnippet(hit.text, searchQuery)}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB: NOTES & BOOKMARKS */}
              {tab === 'notes' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: 'all' as const, label: 'Tout' },
                      { id: 'highlight' as const, label: 'Surlignages' },
                      { id: 'note' as const, label: 'Notes' },
                      { id: 'bookmark' as const, label: 'Signets' },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setNotesFilter(f.id)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                          notesFilter === f.id
                            ? 'border-[#1E3A5F] bg-[#1E3A5F]/10 text-[#1E3A5F] dark:border-[#7EA6D8] dark:bg-[#7EA6D8]/15 dark:text-[#BFD7F5]'
                            : 'border-[#E4DFD6] bg-white text-[#57524A] dark:border-[#2A2F38] dark:bg-[#191C21] dark:text-[#B8B2A9]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {filteredNotes.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#D6CFC3] bg-white p-10 text-center text-sm text-[#6B655D] dark:border-[#343B46] dark:bg-[#191C21] dark:text-[#A39E96]">
                      Aucun verset annoté ici. Cliquez sur un verset dans l’onglet Lecture pour le surligner, le marquer ou l’annoter.
                    </div>
                  ) : (
                    <div className="grid gap-3 md:grid-cols-2">
                      {filteredNotes.map((n) => (
                        <div
                          key={n.id}
                          className="rounded-xl border border-[#E4DFD6] bg-white p-4 dark:border-[#2A2F38] dark:bg-[#191C21]"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <button
                                type="button"
                                onClick={() => {
                                  if (bibles.some((b) => b.id === n.bibleId)) {
                                    setSelectedBibleId(n.bibleId);
                                  }
                                  goToChapter(n.bookNumber, n.chapter);
                                  setSelStart(n.verseStart);
                                  setSelEnd(n.verseEnd);
                                  setTab('read');
                                }}
                                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1E3A5F] hover:underline dark:text-[#7EA6D8]"
                              >
                                <span
                                  className={`h-2.5 w-2.5 rounded-full ${HIGHLIGHT_STYLES[n.color].dot}`}
                                />
                                {n.refLabel}
                              </button>
                              <p className="text-[11px] text-[#8A8277] dark:text-[#8E887E]">
                                {n.bibleName} ·{' '}
                                {n.type === 'bookmark'
                                  ? 'Signet'
                                  : n.type === 'highlight'
                                    ? 'Surlignage'
                                    : 'Note'}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeBibleNote(n.id)}
                              className="rounded p-1 text-[#8A8277] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30"
                              title="Supprimer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          {n.textSnapshot && (
                            <p
                              className="mt-2 line-clamp-3 text-xs italic leading-relaxed text-[#4E4942] dark:text-[#C4BEB5]"
                              style={{ fontFamily: 'Lora, Georgia, serif' }}
                            >
                              « {n.textSnapshot} »
                            </p>
                          )}
                          {n.note && (
                            <p className="mt-2 rounded-lg bg-[#F7F3EC] px-3 py-2 text-xs text-[#2C2823] dark:bg-[#111316] dark:text-[#EAE6DE]">
                              {n.note}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* Floating Verse Action Bar */}
      {selectedVersesText && activeBible && tab === 'read' && (
        <div className="fixed inset-x-3 bottom-20 z-40 flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-[#D7CFC2] bg-white/95 px-3 py-2.5 shadow-xl backdrop-blur dark:border-[#343B46] dark:bg-[#1C2027]/95 sm:inset-x-auto sm:left-1/2 sm:max-w-[95vw] sm:-translate-x-1/2 lg:bottom-6">
          <span className="mr-1 px-2 text-xs font-semibold text-[#1E3A5F] dark:text-[#7EA6D8]">
            {selectedVersesText.refLabel}
          </span>
          <button
            type="button"
            onClick={handleCopySelection}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs hover:bg-[#F3EFE7] dark:hover:bg-[#272D36]"
            title="Copier"
          >
            <Copy className="h-3.5 w-3.5" />
            Copier
          </button>
          {(['amber', 'sage', 'slate'] as HighlightColor[]).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => handleSaveHighlight('highlight', c)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs hover:bg-[#F3EFE7] dark:hover:bg-[#272D36]"
              title={`Surligner (${HIGHLIGHT_STYLES[c].label})`}
            >
              <span className={`h-3 w-3 rounded-full ${HIGHLIGHT_STYLES[c].dot}`} />
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleSaveHighlight('bookmark', 'amber')}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs hover:bg-[#F3EFE7] dark:hover:bg-[#272D36]"
            title="Ajouter un signet"
          >
            <Bookmark className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setNoteDraft('');
              setNoteModalOpen(true);
            }}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs hover:bg-[#F3EFE7] dark:hover:bg-[#272D36]"
          >
            <Highlighter className="h-3.5 w-3.5" />
            Noter
          </button>
          <div className="mx-1 h-4 w-px bg-[#E4DFD6] dark:bg-[#343B46]" />
          <button
            type="button"
            onClick={() =>
              onSendToPreaching({
                reference: selectedVersesText.refLabel,
                text: selectedVersesText.text,
                versionName: activeBible.name,
              })
            }
            className="inline-flex items-center gap-1 rounded-lg bg-[#1E3A5F]/10 px-2.5 py-1.5 text-xs font-medium text-[#1E3A5F] hover:bg-[#1E3A5F]/20 dark:bg-[#7EA6D8]/15 dark:text-[#AFCBF0]"
          >
            <Mic className="h-3.5 w-3.5" />
            Prêcher
          </button>
          <button
            type="button"
            onClick={() =>
              onSendToMeditation({
                reference: selectedVersesText.refLabel,
                text: selectedVersesText.text,
                versionName: activeBible.name,
              })
            }
            className="inline-flex items-center gap-1 rounded-lg bg-[#8B6D3B]/10 px-2.5 py-1.5 text-xs font-medium text-[#705529] hover:bg-[#8B6D3B]/20 dark:bg-[#C4A56E]/15 dark:text-[#DEC28F]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Méditer
          </button>
          <button
            type="button"
            onClick={() =>
              onSendToDialogue({
                reference: selectedVersesText.refLabel,
                text: selectedVersesText.text,
                versionName: activeBible.name,
              })
            }
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs hover:bg-[#F3EFE7] dark:hover:bg-[#272D36]"
            title="Envoyer vers Dialogue à deux voies"
          >
            <Feather className="h-3.5 w-3.5" />
          </button>
          {onSendToAffirmations && (
            <button
              type="button"
              onClick={() =>
                onSendToAffirmations({
                  reference: selectedVersesText.refLabel,
                  text: selectedVersesText.text,
                  versionName: activeBible.name,
                })
              }
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--app-accent-soft)] px-2.5 py-1.5 text-xs font-medium text-[var(--app-accent)] hover:opacity-90"
              title="Créer une déclaration"
            >
              <Flame className="h-3.5 w-3.5" />
              Déclarer
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setSelStart(null);
              setSelEnd(null);
            }}
            className="rounded-lg p-1.5 text-[#8A8277] hover:bg-[#F3EFE7] dark:hover:bg-[#272D36]"
            title="Fermer la sélection"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Note Modal */}
      {noteModalOpen && selectedVersesText && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[#E4DFD6] bg-white p-6 shadow-xl dark:border-[#2A2F38] dark:bg-[#191C21]">
            <h3 className="font-serif text-xl font-semibold text-[#1C1917] dark:text-[#F2EFEA]">
              Annoter {selectedVersesText.refLabel}
            </h3>
            <p className="mt-2 line-clamp-3 rounded-lg bg-[#F7F3EC] p-3 text-xs italic text-[#4E4942] dark:bg-[#111316] dark:text-[#C4BEB5]">
              « {selectedVersesText.text} »
            </p>
            <div className="mt-4 flex items-center gap-2">
              <span className="text-xs text-[#6B655D] dark:text-[#A39E96]">Couleur :</span>
              {(['amber', 'sage', 'slate'] as HighlightColor[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNoteColor(c)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs ${
                    noteColor === c
                      ? 'border-[#1E3A5F] bg-[#1E3A5F]/8 font-medium dark:border-[#7EA6D8]'
                      : 'border-[#E4DFD6] dark:border-[#2A2F38]'
                  }`}
                >
                  <span className={`h-2.5 w-2.5 rounded-full ${HIGHLIGHT_STYLES[c].dot}`} />
                  {HIGHLIGHT_STYLES[c].label}
                </button>
              ))}
            </div>
            <textarea
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              rows={4}
              placeholder="Note personnelle, observation, prière ou lien biblique…"
              className="mt-3 w-full rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] p-3 text-sm focus:border-[#1E3A5F] focus:outline-none dark:border-[#303640] dark:bg-[#111316]"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoteModalOpen(false)}
                className="rounded-lg border border-[#DDD6CA] px-4 py-2 text-xs font-medium dark:border-[#303640]"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => handleSaveHighlight('note', noteColor, noteDraft)}
                className="rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-medium text-white hover:bg-[#172E4C] dark:bg-[#7EA6D8] dark:text-[#111316]"
              >
                Enregistrer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3-Step Bible Navigation Modal (Livre -> Chapitre -> Verset) */}
      {navOpen && activeBible && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Table de navigation biblique"
          onClick={() => setNavOpen(false)}
        >
          <div
            className="flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink)] shadow-2xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--app-border)] px-4 py-3.5 sm:px-6">
              <div className="flex items-center gap-2">
                <ListTree className="h-4 w-4 text-[var(--app-accent)]" />
                <h2 className="font-serif text-xl font-medium">Table de navigation</h2>
              </div>
              <button
                type="button"
                onClick={() => setNavOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Step breadcrumbs */}
            {(() => {
              const targetBook =
                activeBible.books.find((b) => b.bookNumber === navBookNum) || activeBook;
              const targetVerses = targetBook
                ? activeBible.verses.filter(
                    (v) => v.bookNumber === targetBook.bookNumber && v.chapter === navChapter
                  )
                : [];
              return (
                <>
                  <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--app-border)] px-4 py-2.5 text-xs sm:px-6">
                    <button
                      type="button"
                      onClick={() => setNavStep('book')}
                      className={`rounded-md px-2.5 py-1.5 font-medium ${
                        navStep === 'book'
                          ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                          : 'text-[var(--app-ink-muted)]'
                      }`}
                    >
                      1. {targetBook ? targetBook.longName : 'Livre'}
                    </button>
                    <span className="text-[var(--app-ink-muted)]">/</span>
                    <button
                      type="button"
                      onClick={() => setNavStep('chapter')}
                      className={`rounded-md px-2.5 py-1.5 font-medium tabular-nums ${
                        navStep === 'chapter'
                          ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                          : 'text-[var(--app-ink-muted)]'
                      }`}
                    >
                      2. Chapitre {navChapter}
                    </button>
                    <span className="text-[var(--app-ink-muted)]">/</span>
                    <button
                      type="button"
                      onClick={() => setNavStep('verse')}
                      className={`rounded-md px-2.5 py-1.5 font-medium ${
                        navStep === 'verse'
                          ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                          : 'text-[var(--app-ink-muted)]'
                      }`}
                    >
                      3. Verset
                    </button>
                  </div>

                  <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
                    {navStep === 'book' && (
                      <div className="space-y-3">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setNavTestament('OT')}
                            className={`min-h-[38px] rounded-lg px-3.5 text-xs font-medium ${
                              navTestament === 'OT'
                                ? 'app-accent-btn'
                                : 'border border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink-muted)]'
                            }`}
                          >
                            Ancien Testament ({otBooks.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setNavTestament('NT')}
                            className={`min-h-[38px] rounded-lg px-3.5 text-xs font-medium ${
                              navTestament === 'NT'
                                ? 'app-accent-btn'
                                : 'border border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink-muted)]'
                            }`}
                          >
                            Nouveau Testament ({ntBooks.length})
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                          {(navTestament === 'OT' ? otBooks : ntBooks).map((bk) => (
                            <button
                              key={bk.bookNumber}
                              type="button"
                              onClick={() => {
                                setNavBookNum(bk.bookNumber);
                                setNavChapter(1);
                                setNavStep('chapter');
                              }}
                              className={`min-h-[42px] truncate rounded-lg border px-3 py-2 text-left text-xs font-medium transition ${
                                bk.bookNumber === navBookNum
                                  ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                                  : 'border-[var(--app-border)] bg-[var(--app-bg)] hover:border-[var(--app-border-strong)]'
                              }`}
                            >
                              {bk.longName}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {navStep === 'chapter' && targetBook && (
                      <div className="space-y-3">
                        <p className="text-xs text-[var(--app-ink-muted)]">
                          Chapitres de <strong className="text-[var(--app-ink)]">{targetBook.longName}</strong> :
                        </p>
                        <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-8">
                          {Array.from({ length: targetBook.chapterCount }, (_, i) => i + 1).map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => {
                                setNavChapter(c);
                                setNavStep('verse');
                              }}
                              className={`flex min-h-[42px] items-center justify-center rounded-lg border text-sm font-medium tabular-nums transition ${
                                c === navChapter
                                  ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                                  : 'border-[var(--app-border)] bg-[var(--app-bg)] hover:border-[var(--app-border-strong)]'
                              }`}
                            >
                              {c}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {navStep === 'verse' && targetBook && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs text-[var(--app-ink-muted)]">
                            Versets de{' '}
                            <strong className="text-[var(--app-ink)]">
                              {targetBook.longName} {navChapter}
                            </strong>{' '}
                            ({targetVerses.length}) :
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              goToChapter(targetBook.bookNumber, navChapter);
                              setNavOpen(false);
                            }}
                            className="text-xs font-medium text-[var(--app-accent)] hover:underline"
                          >
                            Ouvrir tout le chapitre
                          </button>
                        </div>
                        <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-10">
                          {targetVerses.map((v) => (
                            <button
                              key={v.verse}
                              type="button"
                              onClick={() => {
                                jumpToVerse(targetBook.bookNumber, navChapter, v.verse);
                                setNavOpen(false);
                              }}
                              className="flex min-h-[40px] items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] text-xs font-medium tabular-nums transition hover:border-[var(--app-accent)] hover:bg-[var(--app-accent-soft)] hover:text-[var(--app-accent)]"
                            >
                              {v.verse}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}

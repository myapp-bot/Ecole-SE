import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bold,
  BookA,
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  Columns2,
  Copy,
  ExternalLink,
  Feather,
  FileJson,
  Flame,
  Highlighter,
  Italic,
  Link2,
  Loader2,
  Mic,
  Minus,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Star,
  StickyNote,
  Tag,
  Trash2,
  Type,
  Underline,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { BibleAudioBar } from '../components/BibleAudioBar';
import { BibleStudySheet } from '../components/BibleStudySheet';
import { MySwordModulesPanel } from '../components/MySwordModulesPanel';
import { MySwordNavModal } from '../components/MySwordNavModal';
import { StrongDetailModal } from '../components/StrongDetailModal';
import { useLanguage } from '../context/LanguageContext';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  findOfflineThemeCrossRefs,
  findOfflineVerseCrossRefs,
  getOfflineThemeSuggestions,
} from '../lib/crossRefs';
import {
  BIBLE_DOWNLOAD_FOLDER_URL,
  BUNDLED_EASTON_ID,
  BUNDLED_EASTON_URL,
  importMySwordFromUrl,
  listMySwordModules,
} from '../lib/mysword';
import { apiUrl } from '../lib/api';
import {
  BUNDLED_BIBLE_URLS,
  deleteBibleData,
  fetchBundledBibleVersions,
  formatVerseRangeRef,
  hasStrongTags,
  loadBibleData,
  parseBibleJsonFileVersions,
  parseBibleReference,
  resolveBookNumberByName,
  saveBibleData,
  searchInBible,
  splitTextWithStrongs,
  type BibleSearchHit,
  type BibleSearchMode,
} from '../lib/bible';
import { generateDocId } from '../lib/constants';
import {
  BUNDLED_STRONGS_URL,
  clearStrongsLexicon,
  importStrongsFile,
  importStrongsFromUrl,
  loadAllStrongsEntries,
  loadStrongsMap,
  loadStrongsMeta,
  lookupStrong,
  searchStrongsEntries,
  type StrongsMeta,
} from '../lib/strongs';
import type {
  BibleVerseAnnotation,
  HighlightColor,
  ParsedBibleData,
  StrongLexiconEntry,
  VerseHandoff,
} from '../lib/types';

type BibleTab = 'read' | 'compare' | 'search' | 'study' | 'notes' | 'modules' | 'settings';

export interface BibleJumpTarget {
  bookNumber: number;
  chapter: number;
  verse?: number;
}

interface BibleViewProps {
  onSendToPreaching: (handoff: VerseHandoff) => void;
  onSendToMeditation: (handoff: VerseHandoff) => void;
  onSendToDialogue: (handoff: VerseHandoff) => void;
  onSendToAffirmations?: (handoff: VerseHandoff) => void;
  initialJump?: BibleJumpTarget | null;
  onConsumeInitialJump?: () => void;
  onBack?: () => void;
  registerBackHandler?: (handler: (() => boolean) | null) => void;
}

const HIGHLIGHT_COLORS: HighlightColor[] = [
  'amber',
  'sage',
  'slate',
  'rose',
  'lavender',
  'coral',
  'teal',
  'stone',
];

const HIGHLIGHT_STYLES: Record<HighlightColor, { bg: string; dot: string; label: string }> = {
  amber: {
    bg: 'bg-[#F5E7C4]/75 dark:bg-[#8B6D3B]/35',
    dot: 'bg-[#C49A45]',
    label: 'Or',
  },
  sage: {
    bg: 'bg-[#DCE8DC]/80 dark:bg-[#42664A]/35',
    dot: 'bg-[#5A8562]',
    label: 'Sauge',
  },
  slate: {
    bg: 'bg-[#DCE5F0]/80 dark:bg-[#1E3A5F]/45',
    dot: 'bg-[#3D6594]',
    label: 'Bleu',
  },
  rose: {
    bg: 'bg-[#F7DCE2]/80 dark:bg-[#8B3A52]/35',
    dot: 'bg-[#C95A76]',
    label: 'Rose',
  },
  lavender: {
    bg: 'bg-[#EAE0F5]/80 dark:bg-[#5E3E85]/35',
    dot: 'bg-[#8660B5]',
    label: 'Lavande',
  },
  coral: {
    bg: 'bg-[#FAE2D4]/80 dark:bg-[#9C4E2C]/35',
    dot: 'bg-[#D97043]',
    label: 'Corail',
  },
  teal: {
    bg: 'bg-[#D5ECE9]/80 dark:bg-[#1D7874]/35',
    dot: 'bg-[#269A94]',
    label: 'Turquoise',
  },
  stone: {
    bg: 'bg-[#E5E0D8]/85 dark:bg-[#4A453F]/45',
    dot: 'bg-[#7A736A]',
    label: 'Pierre',
  },
};

const QUICK_VERSE_TAGS = [
  'Foi',
  'Grâce',
  'Prière',
  'Paix',
  'Sagesse',
  'Amour',
  'Combat',
  'Guérison',
  'Famille',
  'Direction',
  'Louange',
  'Promesse',
];

interface ConcordanceEntry {
  reference: string;
  bookName: string;
  chapter: number;
  verse: number;
  excerpt: string;
  relevance: string;
}

interface ConcordanceResult {
  theme: string;
  definition: string;
  strongHint?: string;
  entries: ConcordanceEntry[];
  source?: 'offline' | 'ai';
}

type VerseTextColor = '' | 'terracotta' | 'gold' | 'sage' | 'blue' | 'rose';

interface VerseFormat {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: VerseTextColor;
  border?: boolean;
}

type BibleSearchScope =
  | 'all'
  | 'OT'
  | 'NT'
  | 'pentateuch'
  | 'poetry'
  | 'prophets'
  | 'gospels'
  | 'epistles'
  | number;

const VERSE_FORMAT_KEY = 'ese_bible_verse_formats_v1';

const VERSE_TEXT_COLORS: { id: VerseTextColor; label: string; dot: string; cls: string }[] = [
  { id: '', label: 'Défaut', dot: 'bg-[var(--app-ink)]', cls: 'text-[var(--app-ink)]' },
  { id: 'terracotta', label: 'Terre', dot: 'bg-[#9A4D0D]', cls: 'text-[#9A4D0D] dark:text-[#F0B078]' },
  { id: 'gold', label: 'Or', dot: 'bg-[#9A6B16]', cls: 'text-[#8A5F10] dark:text-[#E5C169]' },
  { id: 'sage', label: 'Sauge', dot: 'bg-[#2E6B47]', cls: 'text-[#285E3E] dark:text-[#84C99E]' },
  { id: 'blue', label: 'Bleu', dot: 'bg-[#275185]', cls: 'text-[#244B7A] dark:text-[#8AB4E8]' },
  { id: 'rose', label: 'Rose', dot: 'bg-[#9B3151]', cls: 'text-[#8D2A48] dark:text-[#E894AE]' },
];

const VERSE_COLOR_CLASS_MAP: Record<VerseTextColor, string> = VERSE_TEXT_COLORS.reduce(
  (acc, c) => {
    acc[c.id] = c.cls;
    return acc;
  },
  {} as Record<VerseTextColor, string>
);

function loadVerseFormats(): Record<string, VerseFormat> {
  try {
    const raw = localStorage.getItem(VERSE_FORMAT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, VerseFormat>) : {};
  } catch {
    return {};
  }
}

function saveVerseFormats(map: Record<string, VerseFormat>): void {
  try {
    localStorage.setItem(VERSE_FORMAT_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderHighlightedText(
  text: string,
  terms: string[],
  opts: { mode: BibleSearchMode; caseSensitive: boolean; accentSensitive: boolean }
) {
  const cleanTerms = terms.map((t) => t.trim()).filter((t) => t.length >= 2);
  if (cleanTerms.length === 0) return text;

  const normalizeChar = (ch: string) => {
    let out = opts.accentSensitive ? ch : ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (!opts.caseSensitive) out = out.toLowerCase();
    return out;
  };

  let normText = '';
  const offsets: { start: number; end: number }[] = [];
  let cursor = 0;
  for (const ch of text) {
    const nextCursor = cursor + ch.length;
    const normCh = normalizeChar(ch);
    for (let i = 0; i < normCh.length; i++) {
      offsets.push({ start: cursor, end: nextCursor });
    }
    normText += normCh;
    cursor = nextCursor;
  }

  const intervals: [number, number][] = [];
  const normTerms = cleanTerms.map((t) => {
    let out = opts.accentSensitive ? t : t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (!opts.caseSensitive) out = out.toLowerCase();
    return out;
  });

  for (const nt of normTerms) {
    if (!nt) continue;
    if (opts.mode === 'whole_word') {
      const re = new RegExp(`(^|[^\\p{L}\\p{N}_])(${escapeRegExp(nt)})(?=$|[^\\p{L}\\p{N}_])`, 'gu');
      let m: RegExpExecArray | null;
      while ((m = re.exec(normText)) !== null) {
        const sIdx = m.index + m[1].length;
        const eIdx = sIdx + m[2].length;
        if (sIdx < eIdx && offsets[sIdx] && offsets[eIdx - 1]) {
          intervals.push([offsets[sIdx].start, offsets[eIdx - 1].end]);
        }
        if (m.index === re.lastIndex) re.lastIndex++;
      }
    } else {
      let from = 0;
      while (from < normText.length) {
        const found = normText.indexOf(nt, from);
        if (found === -1) break;
        const eIdx = found + nt.length - 1;
        if (offsets[found] && offsets[eIdx]) {
          intervals.push([offsets[found].start, offsets[eIdx].end]);
        }
        from = found + Math.max(1, nt.length);
      }
    }
  }

  if (intervals.length === 0) return text;
  intervals.sort((a, b) => a[0] - b[0] || b[1] - a[1]);

  const merged: [number, number][] = [];
  for (const [s, e] of intervals) {
    const last = merged[merged.length - 1];
    if (last && s <= last[1]) {
      last[1] = Math.max(last[1], e);
    } else {
      merged.push([s, e]);
    }
  }

  const nodes: React.ReactNode[] = [];
  let pos = 0;
  merged.forEach(([s, e], i) => {
    if (s > pos) nodes.push(<span key={`t-${i}`}>{text.slice(pos, s)}</span>);
    nodes.push(
      <mark
        key={`m-${i}`}
        className="rounded bg-[#FDE68A] px-0.5 font-semibold text-[#1C1917] dark:bg-[#92400E]/75 dark:text-[#FEF3C7]"
      >
        {text.slice(s, e)}
      </mark>
    );
    pos = e;
  });
  if (pos < text.length) nodes.push(<span key="t-end">{text.slice(pos)}</span>);
  return nodes;
}

export function BibleView({
  onSendToPreaching,
  onSendToMeditation,
  onSendToDialogue,
  onSendToAffirmations,
  initialJump,
  onConsumeInitialJump,
  onBack,
  registerBackHandler,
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
  const { language: appLanguage, t } = useLanguage();
  const [modulesSubTab, setModulesSubTab] = useState<'dictionary' | 'commentary'>('dictionary');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const strongsInputRef = useRef<HTMLInputElement>(null);
  const topAnchorRef = useRef<HTMLDivElement>(null);
  const pendingJumpRef = useRef<BibleJumpTarget | null>(null);

  const [tab, setTab] = useState<BibleTab>('read');
  const [importing, setImporting] = useState(false);
  const [importingStrongs, setImportingStrongs] = useState(false);
  const [installingBundled, setInstallingBundled] = useState<
    'mgFr' | 'kjv' | 'strongs' | 'easton' | null
  >(null);
  const [hasBundledEaston, setHasBundledEaston] = useState(false);
  const [modulesRefreshKey, setModulesRefreshKey] = useState(0);
  const [loadingBible, setLoadingBible] = useState(false);

  const [selectedBibleId, setSelectedBibleId] = useState<string>('');
  const [bibleCache, setBibleCache] = useState<Record<string, ParsedBibleData>>({});

  const [bookNumber, setBookNumber] = useState<number>(10);
  const [chapter, setChapter] = useState<number>(1);
  const [selStart, setSelStart] = useState<number | null>(null);
  const [selEnd, setSelEnd] = useState<number | null>(null);

  // Reading preferences
  const [showStrongs, setShowStrongs] = useState<boolean>(true);
  const [fontSize, setFontSize] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('ese_bible_fontsize'));
      return Number.isFinite(saved) && saved >= 14 && saved <= 28 ? saved : 18;
    } catch {
      return 18;
    }
  });

  // Strong's lexicon state
  const [strongsMeta, setStrongsMeta] = useState<StrongsMeta | null>(() => loadStrongsMeta());
  const [strongsMap, setStrongsMap] = useState<Record<string, StrongLexiconEntry>>({});
  const [strongsEntries, setStrongsEntries] = useState<StrongLexiconEntry[]>([]);
  const [activeStrongRef, setActiveStrongRef] = useState<string | null>(null);
  const [strongsQuery, setStrongsQuery] = useState('');

  // MySword nav modal
  const [navOpen, setNavOpen] = useState(false);

  // Notes modal & verse tags
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteColor, setNoteColor] = useState<HighlightColor>('amber');
  const [noteTags, setNoteTags] = useState<string[]>([]);
  const [customTagInput, setCustomTagInput] = useState('');

  // Multi-verse selection & local verse formatting
  const [rangeMode, setRangeMode] = useState(false);
  const [formatOpen, setFormatOpen] = useState(false);
  const [verseFormats, setVerseFormats] = useState<Record<string, VerseFormat>>(() =>
    loadVerseFormats()
  );

  // Offline French Audio Reader
  const [audioOpen, setAudioOpen] = useState(false);
  const [speakingVerse, setSpeakingVerse] = useState<number | null>(null);

  // Compare
  const [compareIds, setCompareIds] = useState<string[]>([]);

  // Search + Advanced options + AI Concordance
  const [searchMode, setSearchMode] = useState<'local' | 'concordance'>('local');
  const [refQuery, setRefQuery] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchScope, setSearchScope] = useState<BibleSearchScope>('all');
  const [advSearchOpen, setAdvSearchOpen] = useState(false);
  const [searchModeType, setSearchModeType] = useState<BibleSearchMode>('contains');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [accentSensitive, setAccentSensitive] = useState(false);
  const [excludeWords, setExcludeWords] = useState('');
  const [maxResults, setMaxResults] = useState<120 | 300>(120);
  const [lastSearchOpts, setLastSearchOpts] = useState<{
    mode: BibleSearchMode;
    caseSensitive: boolean;
    accentSensitive: boolean;
  }>({ mode: 'contains', caseSensitive: false, accentSensitive: false });
  const [searchHits, setSearchHits] = useState<BibleSearchHit[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [concordanceLoading, setConcordanceLoading] = useState(false);
  const [concordanceResult, setConcordanceResult] = useState<ConcordanceResult | null>(null);
  const [concordanceError, setConcordanceError] = useState('');
  const [concordanceKind, setConcordanceKind] = useState<'theme' | 'verse'>('theme');
  const [concordanceHistory, setConcordanceHistory] = useState<
    Array<{ key: string; label: string; kind: 'theme' | 'verse'; result: ConcordanceResult }>
  >(() => {
    try {
      const raw = localStorage.getItem('ese_concordance_cache_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // Notes filter
  const [notesFilter, setNotesFilter] = useState<'all' | 'bookmark' | 'highlight' | 'note'>('all');
  const [tagFilter, setTagFilter] = useState<string>('');

  useEffect(() => {
    try {
      localStorage.setItem('ese_bible_fontsize', String(fontSize));
    } catch {
      // ignore
    }
  }, [fontSize]);

  // Register Android hardware back button handler inside BibleView
  useEffect(() => {
    if (!registerBackHandler) return;
    registerBackHandler(() => {
      if (navOpen) {
        setNavOpen(false);
        return true;
      }
      if (noteModalOpen) {
        setNoteModalOpen(false);
        return true;
      }
      if (activeStrongRef) {
        setActiveStrongRef(null);
        return true;
      }
      if (formatOpen) {
        setFormatOpen(false);
        return true;
      }
      if (audioOpen) {
        setAudioOpen(false);
        return true;
      }
      if (tab !== 'read') {
        setTab('read');
        return true;
      }
      if (selStart !== null) {
        setSelStart(null);
        setSelEnd(null);
        setRangeMode(false);
        return true;
      }
      return false;
    });
    return () => registerBackHandler(null);
  }, [
    registerBackHandler,
    navOpen,
    noteModalOpen,
    activeStrongRef,
    formatOpen,
    audioOpen,
    tab,
    selStart,
  ]);

  // Load Strong's lexicon on mount if previously imported
  useEffect(() => {
    if (!strongsMeta) return;
    loadStrongsMap().then(setStrongsMap).catch(() => {});
    loadAllStrongsEntries().then(setStrongsEntries).catch(() => {});
  }, [strongsMeta]);

  // Check whether the bundled Easton's dictionary is already installed
  useEffect(() => {
    listMySwordModules()
      .then((list) =>
        setHasBundledEaston(
          list.some(
            (m) =>
              m.id === BUNDLED_EASTON_ID || m.abbreviation.toLowerCase() === 'easton'
          )
        )
      )
      .catch(() => {});
  }, [modulesRefreshKey]);

  // Pick initial Bible automatically
  useEffect(() => {
    if (!selectedBibleId && bibles.length > 0) {
      const fav = bibles.find((b) => b.isFavorite) || bibles[0];
      setSelectedBibleId(fav.id);
      if (fav.lastBookNumber) setBookNumber(fav.lastBookNumber);
      if (fav.lastChapter) setChapter(fav.lastChapter);
    }
  }, [bibles, selectedBibleId]);

  // Apply external jump (e.g., from Reading Plans) without letting async Bible load overwrite it
  useEffect(() => {
    if (!initialJump) return;
    pendingJumpRef.current = initialJump;
    setBookNumber(initialJump.bookNumber);
    setChapter(initialJump.chapter);
    if (initialJump.verse) {
      setSelStart(initialJump.verse);
      setSelEnd(initialJump.verse);
      window.setTimeout(() => {
        document.getElementById(`verse-${initialJump.verse}`)?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }, 180);
    } else {
      setSelStart(null);
      setSelEnd(null);
      topAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    setTab('read');
    if (selectedBibleId) {
      updateBiblePosition(selectedBibleId, initialJump.bookNumber, initialJump.chapter).catch(() => {});
    }
    onConsumeInitialJump?.();
  }, [initialJump, onConsumeInitialJump, selectedBibleId, updateBiblePosition]);

  // Pre-select compare IDs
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
    if (!selectedBibleId || bibleCache[selectedBibleId]) return;
    setLoadingBible(true);
    ensureBibleLoaded(selectedBibleId)
      .then((data) => {
        if (!data) {
          showToast('Texte local introuvable. Réimportez le fichier JSON.');
          return;
        }
        const pending = pendingJumpRef.current || initialJump;
        if (pending) {
          const targetBook = data.books.find((bk) => bk.bookNumber === pending.bookNumber);
          if (targetBook) {
            setBookNumber(targetBook.bookNumber);
            setChapter(Math.max(1, Math.min(pending.chapter, targetBook.chapterCount)));
            updateBiblePosition(selectedBibleId, targetBook.bookNumber, Math.max(1, Math.min(pending.chapter, targetBook.chapterCount))).catch(() => {});
            if (pending.verse) {
              setSelStart(pending.verse);
              setSelEnd(pending.verse);
              window.setTimeout(() => {
                document.getElementById(`verse-${pending.verse}`)?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'center',
                });
              }, 160);
            }
          } else {
            showToast('Ce livre n’est pas présent dans la version biblique active.');
          }
          pendingJumpRef.current = null;
          return;
        }
        const meta = bibles.find((b) => b.id === selectedBibleId);
        const targetBook =
          data.books.find((bk) => bk.bookNumber === (meta?.lastBookNumber || 10)) ||
          data.books[0];
        if (targetBook) {
          setBookNumber(targetBook.bookNumber);
          setChapter(Math.max(1, Math.min(meta?.lastChapter || 1, targetBook.chapterCount)));
        }
      })
      .finally(() => setLoadingBible(false));
  }, [selectedBibleId, bibleCache, ensureBibleLoaded, bibles, initialJump, showToast, updateBiblePosition]);

  useEffect(() => {
    if (tab !== 'compare') return;
    compareIds.forEach((id) => {
      if (!bibleCache[id]) ensureBibleLoaded(id).catch(() => {});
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

  const chapterHasStrongs = useMemo(
    () => chapterVerses.some((v) => hasStrongTags(v.rawText)),
    [chapterVerses]
  );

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
    const map = new Map<number, BibleVerseAnnotation[]>();
    chapterAnnotations.forEach((a) => {
      for (let v = a.verseStart; v <= a.verseEnd; v++) {
        const list = map.get(v) || [];
        list.push(a);
        map.set(v, list);
      }
    });
    return map;
  }, [chapterAnnotations]);

  const hasBundledMgFr = useMemo(
    () =>
      bibles.some((b) => b.name === 'Baiboly Malagasy (MG)') &&
      bibles.some((b) => b.name === 'Bible Française (FR)'),
    [bibles]
  );

  const hasBundledKjv = useMemo(
    () => bibles.some((b) => b.name === 'KJV Strong’s'),
    [bibles]
  );

  const finishImportMany = async (versions: ParsedBibleData[], skipDuplicates = false) => {
    const existingNames = new Set(bibles.map((b) => b.name.trim().toLowerCase()));
    const toImport = skipDuplicates
      ? versions.filter((v) => !existingNames.has(v.name.trim().toLowerCase()))
      : versions;

    if (toImport.length === 0) {
      showToast('Ces versions bibliques sont déjà installées.');
      return;
    }

    let firstId = '';
    let firstData: ParsedBibleData | null = null;
    const newCacheEntries: Record<string, ParsedBibleData> = {};

    for (let i = 0; i < toImport.length; i++) {
      const parsed = toImport[i];
      const newId = generateDocId(`bible_${i}`);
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
            isFavorite: bibles.length === 0 && i === 0,
          },
          newId
        );
      } catch (err) {
        await deleteBibleData(newId).catch(() => {});
        throw err;
      }
      newCacheEntries[newId] = parsed;
      if (!firstId) {
        firstId = newId;
        firstData = parsed;
      }
    }

    setBibleCache((prev) => ({ ...prev, ...newCacheEntries }));
    if (firstId && firstData) {
      setSelectedBibleId(firstId);
      setBookNumber(firstData.books[0]?.bookNumber || 10);
      setChapter(1);
      setSelStart(null);
      setSelEnd(null);
      setTab('read');
    }

    if (toImport.length > 1) {
      const summary = toImport
        .map((v) => `${v.name} (${v.verses.length.toLocaleString('fr-FR')} v.)`)
        .join(' · ');
      showToast(`${toImport.length} versions séparées et importées : ${summary}`);
    } else if (firstData) {
      showToast(`« ${firstData.name} » importée (${firstData.verses.length.toLocaleString('fr-FR')} versets).`);
    }
  };

  const handleInstallBundled = async (kind: 'mgFr' | 'kjv' | 'strongs' | 'easton') => {
    setInstallingBundled(kind);
    try {
      if (kind === 'mgFr') {
        const versions = await fetchBundledBibleVersions(
          BUNDLED_BIBLE_URLS.mgFr,
          'Baiboly MG / FR'
        );
        await finishImportMany(versions, true);
      } else if (kind === 'kjv') {
        const versions = await fetchBundledBibleVersions(
          BUNDLED_BIBLE_URLS.kjvStrongs,
          'KJV Strong’s'
        );
        await finishImportMany(versions, true);
      } else if (kind === 'strongs') {
        const meta = await importStrongsFromUrl(
          BUNDLED_STRONGS_URL,
          'bible_strongs_lexicon.json'
        );
        setStrongsMeta(meta);
        const [map, entries] = await Promise.all([loadStrongsMap(), loadAllStrongsEntries()]);
        setStrongsMap(map);
        setStrongsEntries(entries);
        showToast(`Lexique Strong’s installé (${meta.count.toLocaleString('fr-FR')} entrées).`);
      } else {
        const meta = await importMySwordFromUrl(
          BUNDLED_EASTON_URL,
          'eastons.dct.mybible',
          {
            fixedId: BUNDLED_EASTON_ID,
            overrideTitle: 'Easton’s Illustrated Bible Dictionary',
            overrideAbbreviation: 'Easton',
          }
        );
        setHasBundledEaston(true);
        setModulesRefreshKey((k) => k + 1);
        showToast(
          `« ${meta.title} » installé (${meta.entryCount.toLocaleString('fr-FR')} entrées).`
        );
      }
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Erreur lors de l’installation de la ressource intégrée.'
      );
    } finally {
      setInstallingBundled(null);
    }
  };

  const handleBibleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true);
    try {
      const versions = await parseBibleJsonFileVersions(file);
      await finishImportMany(versions);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur lors de l’import Bible JSON.');
    } finally {
      setImporting(false);
    }
  };

  const handleStrongsFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportingStrongs(true);
    try {
      const meta = await importStrongsFile(file);
      setStrongsMeta(meta);
      const [map, entries] = await Promise.all([loadStrongsMap(), loadAllStrongsEntries()]);
      setStrongsMap(map);
      setStrongsEntries(entries);
      showToast(`Lexique Strong’s importé (${meta.count.toLocaleString('fr-FR')} entrées).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur lors de l’import Strong’s.');
    } finally {
      setImportingStrongs(false);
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
    topAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
      document.getElementById(`verse-${targetVerse}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 100);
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
      showToast('Référence non reconnue. Ex: Jean 3:16 ou Ps 23.');
      return;
    }
    jumpToVerse(parsed.bookNumber, parsed.chapter, parsed.verseStart || 1);
    setRefQuery('');
  };

  const clearSelection = () => {
    setSelStart(null);
    setSelEnd(null);
    setRangeMode(false);
    setFormatOpen(false);
  };

  const handleVerseClick = (vNum: number, shiftKey: boolean) => {
    if (selStart === null) {
      setSelStart(vNum);
      setSelEnd(vNum);
      return;
    }
    if (shiftKey || rangeMode) {
      setSelEnd(vNum);
      return;
    }
    if (selStart === vNum && selEnd === vNum) {
      clearSelection();
    } else {
      setSelStart(vNum);
      setSelEnd(vNum);
    }
  };

  const extendSelectionEnd = (delta: number) => {
    if (selStart === null || chapterVerses.length === 0) return;
    const maxV = chapterVerses[chapterVerses.length - 1].verse;
    const minV = chapterVerses[0].verse;
    const curStart = Math.min(selStart, selEnd ?? selStart);
    const curEnd = Math.max(selStart, selEnd ?? selStart);
    const nextEnd = Math.max(curStart, Math.min(maxV, curEnd + delta));
    setSelStart(Math.max(minV, curStart));
    setSelEnd(nextEnd);
  };

  const selectionRange = useMemo(() => {
    if (selStart === null) return null;
    const e = selEnd ?? selStart;
    return { start: Math.min(selStart, e), end: Math.max(selStart, e) };
  }, [selStart, selEnd]);

  const verseFormatKey = useCallback(
    (vNum: number) =>
      `${selectedBibleId}:${activeBook?.bookNumber ?? bookNumber}:${chapter}:${vNum}`,
    [selectedBibleId, activeBook, bookNumber, chapter]
  );

  const selectionFormat = useMemo<VerseFormat>(() => {
    if (!selectionRange) return {};
    return verseFormats[verseFormatKey(selectionRange.start)] || {};
  }, [selectionRange, verseFormats, verseFormatKey]);

  const applyFormatPatch = (patch: Partial<VerseFormat>) => {
    if (!selectionRange) return;
    setVerseFormats((prev) => {
      const next = { ...prev };
      for (let v = selectionRange.start; v <= selectionRange.end; v++) {
        const key = verseFormatKey(v);
        const merged: VerseFormat = { ...(next[key] || {}), ...patch };
        if (!merged.bold && !merged.italic && !merged.underline && !merged.color && !merged.border) {
          delete next[key];
        } else {
          next[key] = merged;
        }
      }
      saveVerseFormats(next);
      return next;
    });
  };

  const clearFormatForSelection = () => {
    if (!selectionRange) return;
    setVerseFormats((prev) => {
      const next = { ...prev };
      for (let v = selectionRange.start; v <= selectionRange.end; v++) {
        delete next[verseFormatKey(v)];
      }
      saveVerseFormats(next);
      return next;
    });
    showToast('Formatage réinitialisé.');
  };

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
      showToast('Passage copié.');
    } catch {
      showToast('Impossible de copier automatiquement.');
    }
  };

  const handleSaveHighlight = async (
    type: 'bookmark' | 'highlight' | 'note',
    color: HighlightColor,
    noteText = '',
    tags: string[] = []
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
        tags,
      });
      setNoteModalOpen(false);
      setNoteDraft('');
      setNoteTags([]);
      setCustomTagInput('');
      showToast(
        type === 'bookmark' ? 'Signet ajouté.' : type === 'highlight' ? 'Verset surligné.' : 'Note enregistrée.'
      );
    } catch {
      showToast('Impossible d’enregistrer cette annotation.');
    }
  };

  const toggleNoteTag = (tag: string) => {
    setNoteTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : prev.length < 12 ? [...prev, tag] : prev
    );
  };

  const handleAddCustomTag = () => {
    const clean = customTagInput.trim().slice(0, 32);
    if (!clean) return;
    setNoteTags((prev) =>
      prev.includes(clean) || prev.length >= 12 ? prev : [...prev, clean]
    );
    setCustomTagInput('');
  };

  const handleJumpByRefString = (refStr: string) => {
    if (!activeBible) return;
    const parsed = parseBibleReference(refStr, activeBible.books);
    if (parsed) {
      jumpToVerse(parsed.bookNumber, parsed.chapter, parsed.verseStart || 1);
      return;
    }
    // Fallback by canonical book name + numbers
    const m = refStr.match(/([1-3]?\s?[A-Za-zÀ-ÿ]+)\s+(\d+)(?::(\d+))?/);
    if (m) {
      const bn = resolveBookNumberByName(m[1]);
      jumpToVerse(bn, Number(m[2]) || 1, Number(m[3]) || 1);
    } else {
      showToast(`Référence non reconnue : ${refStr}`);
    }
  };

  const resolveOfflineConcordance = (
    queryText: string,
    kind: 'theme' | 'verse',
    fallbackRef?: { bookNumber: number; chapter: number; verse?: number }
  ): ConcordanceResult | null => {
    const activeVerses = selectedBibleId ? bibleCache[selectedBibleId]?.verses : undefined;
    let offline = null;
    if (kind === 'verse') {
      let target = fallbackRef;
      if (!target) {
        const m = queryText
          .trim()
          .match(/^([1-3]?\s?[A-Za-zÀ-ÿ\s]+?)\s+(\d+)(?:[:.,\s]+(\d+))?/);
        if (m) {
          const bn = resolveBookNumberByName(m[1].trim(), -1);
          if (bn < 1000) {
            target = {
              bookNumber: bn,
              chapter: Number(m[2]) || 1,
              verse: m[3] ? Number(m[3]) : undefined,
            };
          }
        }
      }
      if (target) {
        offline = findOfflineVerseCrossRefs(
          target.bookNumber,
          target.chapter,
          target.verse,
          activeVerses
        );
      }
      if (!offline) {
        offline = findOfflineThemeCrossRefs(queryText, activeVerses);
      }
    } else {
      offline = findOfflineThemeCrossRefs(queryText, activeVerses);
    }
    if (!offline) return null;
    return {
      theme: offline.theme,
      definition: offline.definition,
      strongHint: offline.strongHint,
      source: 'offline',
      entries: offline.entries.map((e) => ({
        reference: e.reference,
        bookName: e.bookName,
        chapter: e.chapter,
        verse: e.verse,
        excerpt: e.excerpt || 'Cliquez pour ouvrir ce passage dans votre Bible.',
        relevance: e.note,
      })),
    };
  };

  const runConcordanceLookup = async (
    queryText: string,
    kind: 'theme' | 'verse',
    verseText = '',
    forceAi = false
  ) => {
    const cleanQ = queryText.trim();
    if (!cleanQ) return;
    const histKey = `${kind}:${cleanQ.toLowerCase()}:${appLanguage === 'mg' ? 'mg' : 'fr'}`;
    if (!forceAi) {
      const cached = concordanceHistory.find((h) => h.key === histKey);
      if (cached) {
        setConcordanceResult(cached.result);
        setConcordanceError('');
        return;
      }
    }

    const offlineMatch = resolveOfflineConcordance(
      cleanQ,
      kind,
      kind === 'verse' && activeBook && selectionRange
        ? { bookNumber: activeBook.bookNumber, chapter, verse: selectionRange.start }
        : undefined
    );

    if (!forceAi && offlineMatch) {
      setConcordanceResult(offlineMatch);
      setConcordanceError('');
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return;
      }
    }

    setConcordanceLoading(true);
    setConcordanceError('');
    try {
      const res = await fetch(apiUrl('/api/ai/concordance'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: cleanQ,
          mode: kind,
          verseReference: kind === 'verse' ? cleanQ : undefined,
          verseText: kind === 'verse' ? verseText.slice(0, 1500) : undefined,
          language: appLanguage === 'mg' ? 'mg' : 'fr',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Erreur concordance IA.');
      const result: ConcordanceResult = { ...(data as ConcordanceResult), source: 'ai' };
      setConcordanceResult(result);
      setConcordanceHistory((prev) => {
        const next = [
          { key: histKey, label: cleanQ, kind, result },
          ...prev.filter((item) => item.key !== histKey),
        ].slice(0, 18);
        try {
          localStorage.setItem('ese_concordance_cache_v1', JSON.stringify(next));
        } catch {
          // ignore storage quota
        }
        return next;
      });
    } catch (err) {
      if (offlineMatch) {
        setConcordanceResult(offlineMatch);
        setConcordanceError('');
      } else {
        setConcordanceError(
          err instanceof Error
            ? err.message
            : 'Connexion requise pour la concordance IA (la base hors ligne et vos recherches enregistrées restent disponibles).'
        );
      }
    } finally {
      setConcordanceLoading(false);
    }
  };

  const handleOpenVerseLinks = () => {
    if (!selectedVersesText) return;
    setSearchMode('concordance');
    setConcordanceKind('verse');
    setSearchQuery(selectedVersesText.refLabel);
    setTab('search');
    runConcordanceLookup(selectedVersesText.refLabel, 'verse', selectedVersesText.text);
  };

  const handleRunSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    if (searchMode === 'concordance') {
      await runConcordanceLookup(
        searchQuery.trim(),
        concordanceKind,
        concordanceKind === 'verse' && selectedVersesText ? selectedVersesText.text : ''
      );
      return;
    }
    if (!activeBible) return;
    const opts = {
      mode: searchModeType,
      caseSensitive,
      accentSensitive,
      exclude: excludeWords,
    };
    setLastSearchOpts({
      mode: searchModeType,
      caseSensitive,
      accentSensitive,
    });
    setSearchHits(searchInBible(activeBible, searchQuery, searchScope, maxResults, opts));
    setHasSearched(true);
  };

  const activeAdvancedFilterCount =
    (searchModeType !== 'contains' ? 1 : 0) +
    (caseSensitive ? 1 : 0) +
    (accentSensitive ? 1 : 0) +
    (excludeWords.trim() ? 1 : 0) +
    (maxResults !== 120 ? 1 : 0);

  const comparisonRows = useMemo(() => {
    if (tab !== 'compare' || compareIds.length === 0) return null;
    const loadedBibles = compareIds
      .map((id) => ({ id, data: bibleCache[id] }))
      .filter((item): item is { id: string; data: ParsedBibleData } => Boolean(item.data));
    if (loadedBibles.length === 0) return null;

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

  const allUsedTags = useMemo(() => {
    const s = new Set<string>();
    bibleNotes.forEach((n) => (n.tags || []).forEach((t) => s.add(t)));
    return Array.from(s).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [bibleNotes]);

  const filteredNotes = useMemo(() => {
    return bibleNotes.filter((n) => {
      if (notesFilter !== 'all' && n.type !== notesFilter) return false;
      if (tagFilter && !(n.tags || []).includes(tagFilter)) return false;
      return true;
    });
  }, [bibleNotes, notesFilter, tagFilter]);

  const filteredStrongs = useMemo(
    () => searchStrongsEntries(strongsEntries, strongsQuery, 40),
    [strongsEntries, strongsQuery]
  );

  const activeStrongEntry = useMemo(
    () => (activeStrongRef ? lookupStrong(strongsMap, activeStrongRef) : null),
    [activeStrongRef, strongsMap]
  );

  const refBadgeLabel = activeBook
    ? `${activeBook.shortName.toUpperCase()} ${chapter}:${selStart || 1}`
    : 'LIVRE';

  return (
    <div ref={topAnchorRef} className="flex min-w-0 max-w-full flex-col space-y-2 pb-28 lg:pb-16">
      {/* Hidden file inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleBibleFileChange}
        className="hidden"
      />
      <input
        ref={strongsInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleStrongsFileChange}
        className="hidden"
      />

      {/* Empty state if no Bible yet */}
      {bibles.length === 0 ? (
        <div className="mx-auto w-full max-w-2xl space-y-6 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-6 text-center sm:p-10">
          <img
            src="/icon.svg"
            alt="Logo École du Saint-Esprit"
            className="mx-auto h-14 w-14 rounded-2xl shadow-sm"
          />
          <div>
            <h2 className="font-serif text-3xl font-semibold text-[var(--app-ink)]">
              Votre bibliothèque biblique
            </h2>
            <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[var(--app-ink-muted)] sm:text-sm">
              Importez vos fichiers JSON aux nouveaux formats officiels : <strong>Bible Malagasy (MG)</strong>,{' '}
              <strong>King James avec Strong’s (KJV)</strong> et <strong>Lexique Strong’s</strong>. Tout reste stocké localement hors ligne.
            </p>
          </div>

          {/* Bundled 1-click install */}
          <div className="mx-auto max-w-xl rounded-xl border border-[var(--app-accent)]/35 bg-[var(--app-surface-muted)]/70 p-4 text-center">
            <h3 className="font-serif text-lg font-semibold text-[var(--app-ink)]">
              {t.bible.bundledTitle}
            </h3>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[var(--app-ink-muted)]">
              {t.bible.bundledDesc}
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                disabled={installingBundled !== null || hasBundledMgFr}
                onClick={() => handleInstallBundled('mgFr')}
                className="app-accent-btn inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-semibold disabled:opacity-65"
              >
                {installingBundled === 'mgFr' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : hasBundledMgFr ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <BookOpen className="h-3.5 w-3.5" />
                )}
                <span>
                  {installingBundled === 'mgFr'
                    ? t.bible.installingLabel
                    : hasBundledMgFr
                      ? `MG & FR · ${t.bible.installedLabel}`
                      : t.bible.installMgFr}
                </span>
              </button>
              <button
                type="button"
                disabled={installingBundled !== null || hasBundledKjv}
                onClick={() => handleInstallBundled('kjv')}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--app-accent)]/40 bg-[var(--app-surface)] px-4 text-xs font-semibold text-[var(--app-ink)] hover:bg-[var(--app-accent-soft)] disabled:opacity-65"
              >
                {installingBundled === 'kjv' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : hasBundledKjv ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <BookOpen className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                )}
                <span>
                  {installingBundled === 'kjv'
                    ? t.bible.installingLabel
                    : hasBundledKjv
                      ? `KJV Strong’s · ${t.bible.installedLabel}`
                      : t.bible.installKjv}
                </span>
              </button>
              <button
                type="button"
                disabled={installingBundled !== null || Boolean(strongsMeta)}
                onClick={() => handleInstallBundled('strongs')}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--app-gold)]/50 bg-[var(--app-surface)] px-4 text-xs font-semibold text-[var(--app-ink)] hover:bg-[var(--app-surface-muted)] disabled:opacity-65"
              >
                {installingBundled === 'strongs' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : strongsMeta ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <FileJson className="h-3.5 w-3.5 text-[var(--app-gold)]" />
                )}
                <span>
                  {installingBundled === 'strongs'
                    ? t.bible.installingLabel
                    : strongsMeta
                      ? `Strong’s · ${t.bible.installedLabel}`
                      : t.bible.installStrongs}
                </span>
              </button>
              <button
                type="button"
                disabled={installingBundled !== null || hasBundledEaston}
                onClick={() => handleInstallBundled('easton')}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-4 text-xs font-semibold text-[var(--app-ink)] hover:border-[var(--app-accent)] disabled:opacity-65"
              >
                {installingBundled === 'easton' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : hasBundledEaston ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <BookA className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                )}
                <span>
                  {installingBundled === 'easton'
                    ? t.bible.installingLabel
                    : hasBundledEaston
                      ? `Easton · ${t.bible.installedLabel}`
                      : t.bible.installEaston}
                </span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-4 text-xs font-semibold text-[var(--app-ink)] hover:border-[var(--app-accent)] disabled:opacity-60"
            >
              {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              Importer Bible (MG / KJV)
            </button>
            <button
              type="button"
              disabled={importingStrongs}
              onClick={() => strongsInputRef.current?.click()}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-[var(--app-gold)]/50 bg-[var(--app-surface-muted)] px-4 text-xs font-semibold text-[var(--app-ink)] disabled:opacity-60"
            >
              {importingStrongs ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileJson className="h-4 w-4 text-[var(--app-gold)]" />}
              {strongsMeta ? `Lexique (${strongsMeta.count.toLocaleString('fr-FR')})` : 'Importer Lexique Strong’s'}
            </button>
          </div>

          <div className="mx-auto max-w-md rounded-xl border border-[var(--app-gold)]/40 bg-[var(--app-surface-muted)]/60 p-3.5 text-center">
            <p className="text-xs text-[var(--app-ink-muted)]">
              {t.common.downloadResourcesDesc}
            </p>
            <a
              href={BIBLE_DOWNLOAD_FOLDER_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2.5 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[var(--app-accent)]/40 bg-[var(--app-surface)] px-4 text-xs font-semibold text-[var(--app-accent)] hover:bg-[var(--app-accent-soft)]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {t.bible.downloadBiblesDrive}
            </a>
          </div>

          <div className="grid gap-3 pt-2 text-left text-[11px] text-[var(--app-ink-muted)] sm:grid-cols-2">
            <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3">
              <p className="font-semibold text-[var(--app-ink)]">Format Bible (MG ou KJV Strong’s)</p>
              <pre className="mt-1.5 overflow-x-auto font-mono text-[10px] leading-relaxed">
{`[
  {
    "version": "KJV",
    "reference": "Genèse 1:2",
    "text": "And the earth [{H776}]..."
  }
]`}
              </pre>
            </div>
            <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3">
              <p className="font-semibold text-[var(--app-ink)]">Format Lexique Strong’s</p>
              <pre className="mt-1.5 overflow-x-auto font-mono text-[10px] leading-relaxed">
{`[
  {
    "term": "alpha",
    "originalWord": "ἄλφα",
    "language": "Grec",
    "strongRef": "G1",
    "theologicalSignificance": "..."
  }
]`}
              </pre>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Compact Top Bar harmonized with active theme */}
          <div className="bible-themed-bar sticky top-14 z-10 flex h-12 w-full min-w-0 items-center justify-between gap-1.5 rounded-xl px-2 shadow-sm sm:top-16 sm:px-3">
            <div className="flex min-w-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (tab !== 'read') setTab('read');
                  else onBack?.();
                }}
                title={tab !== 'read' ? 'Retour à la lecture' : 'Retour à l’écran précédent'}
                aria-label={tab !== 'read' ? 'Retour à la lecture' : 'Retour'}
                className="bible-bar-btn flex h-8 shrink-0 cursor-pointer items-center gap-0.5 rounded-md px-2 text-[11px] font-semibold transition"
              >
                <ChevronLeft className="h-4 w-4" />
                <span className="hidden sm:inline">{tab !== 'read' ? 'Lecture' : 'Retour'}</span>
              </button>
              <select
                value={selectedBibleId}
                onChange={(e) => {
                  setSelectedBibleId(e.target.value);
                  setTab('read');
                }}
                aria-label="Version biblique"
                className="max-w-[106px] cursor-pointer truncate rounded bg-transparent py-1 pr-1 text-xs font-semibold text-inherit focus:outline-none sm:max-w-[170px] sm:text-sm"
              >
                {bibles.map((b) => (
                  <option key={b.id} value={b.id} className="bg-white text-[#1C1917]">
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                onClick={handlePrevChapter}
                aria-label="Chapitre précédent"
                className="bible-bar-arrow flex h-8 w-8 cursor-pointer items-center justify-center rounded-md transition"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setNavOpen(true)}
                className="bible-bar-btn min-w-[82px] cursor-pointer rounded-md px-2.5 py-1.5 text-center font-sans text-xs font-bold tracking-[0.03em] transition sm:min-w-[104px] sm:text-[13px]"
              >
                {refBadgeLabel}
              </button>
              <button
                type="button"
                onClick={handleNextChapter}
                aria-label="Chapitre suivant"
                className="bible-bar-arrow flex h-8 w-8 cursor-pointer items-center justify-center rounded-md transition"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Selected Verse Action Bar (zero-scroll 2-row mobile layout + formatting + multi-verse) */}
          {selectedVersesText && tab === 'read' && (
            <div className="space-y-2 rounded-xl border border-[var(--app-accent)]/35 bg-[var(--app-accent-soft)] p-2.5 text-xs shadow-xs">
              {/* Header row: reference + range controls + close */}
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate font-semibold text-[var(--app-ink)]">
                    {selectedVersesText.refLabel}
                  </span>
                  {selectedVersesText.list.length > 1 && (
                    <span className="shrink-0 rounded-full bg-[var(--app-accent)]/15 px-1.5 py-0.5 text-[10px] font-bold text-[var(--app-accent)]">
                      {selectedVersesText.list.length} v.
                    </span>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setRangeMode((v) => !v)}
                    title="Mode sélection multiple (touchez un autre verset)"
                    className={`inline-flex h-6 cursor-pointer items-center gap-1 rounded-md border px-2 text-[10.5px] font-semibold transition ${
                      rangeMode
                        ? 'border-[var(--app-accent)] bg-[var(--app-accent)] text-[var(--app-accent-fg)]'
                        : 'border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink)]'
                    }`}
                  >
                    Plage
                  </button>
                  <button
                    type="button"
                    onClick={() => extendSelectionEnd(-1)}
                    disabled={!selectionRange || selectionRange.end <= selectionRange.start}
                    title="Retirer le dernier verset"
                    aria-label="Retirer un verset de la sélection"
                    className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink)] disabled:opacity-40"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => extendSelectionEnd(1)}
                    disabled={
                      !selectionRange ||
                      chapterVerses.length === 0 ||
                      selectionRange.end >= chapterVerses[chapterVerses.length - 1].verse
                    }
                    title="Étendre au verset suivant"
                    aria-label="Ajouter le verset suivant à la sélection"
                    className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink)] disabled:opacity-40"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={clearSelection}
                    aria-label="Fermer la sélection"
                    className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--app-ink-muted)] hover:bg-[var(--app-surface)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {rangeMode && (
                <p className="rounded-lg bg-[var(--app-surface)]/70 px-2 py-1 text-[10.5px] font-medium text-[var(--app-accent)]">
                  Sélection multiple active : touchez un autre verset pour définir la fin de la plage.
                </p>
              )}

              {/* Row 1: 8 highlight colors in even grid (zero scrollbar) */}
              <div className="grid grid-cols-8 gap-1 justify-items-center">
                {HIGHLIGHT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => handleSaveHighlight('highlight', c)}
                    title={`Surligner (${HIGHLIGHT_STYLES[c].label})`}
                    aria-label={`Surligner en ${HIGHLIGHT_STYLES[c].label}`}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-black/15 bg-[var(--app-surface)] transition hover:scale-105 active:scale-95"
                  >
                    <span className={`h-4 w-4 rounded-full ${HIGHLIGHT_STYLES[c].dot}`} />
                  </button>
                ))}
              </div>

              {/* Row 2: Wrapped action buttons (zero clipping) */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSaveHighlight('bookmark', 'slate')}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] px-2 text-[11px] font-medium text-[var(--app-ink)]"
                >
                  <Bookmark className="h-3.5 w-3.5" />
                  <span>Signet</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNoteModalOpen(true)}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] px-2 text-[11px] font-medium text-[var(--app-ink)]"
                >
                  <StickyNote className="h-3.5 w-3.5" />
                  <span>Note & Tags</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFormatOpen((v) => !v)}
                  className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border px-2 text-[11px] font-medium ${
                    formatOpen
                      ? 'border-[var(--app-accent)] bg-[var(--app-accent)] text-[var(--app-accent-fg)]'
                      : 'border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink)]'
                  }`}
                >
                  <Type className="h-3.5 w-3.5" />
                  <span>Format</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('study')}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md bg-[#9A4D0D] px-2 text-[11px] font-semibold text-white"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Étude IA</span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenVerseLinks}
                  title="Trouver les passages liés à ce verset (concordance)"
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-[#9A4D0D]/40 bg-[#FCF7ED] px-2 text-[11px] font-semibold text-[#9A4D0D] dark:bg-[#2A2218] dark:text-[#F0C896]"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>Liés</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setModulesSubTab('commentary');
                    setTab('modules');
                  }}
                  title="Commentaires MySword pour ce verset"
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] px-2 text-[11px] font-medium text-[var(--app-ink)]"
                >
                  <BookA className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                  <span>Comm.</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopySelection}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] px-2 text-[11px] font-medium text-[var(--app-ink)]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copier</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    activeBible &&
                    onSendToPreaching({
                      reference: selectedVersesText.refLabel,
                      text: selectedVersesText.text,
                      versionName: activeBible.name,
                    })
                  }
                  title="Envoyer en Prédication"
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] px-2 text-[11px] font-medium text-[var(--app-ink)]"
                >
                  <Mic className="h-3.5 w-3.5" />
                  <span>Préd.</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    activeBible &&
                    onSendToMeditation({
                      reference: selectedVersesText.refLabel,
                      text: selectedVersesText.text,
                      versionName: activeBible.name,
                    })
                  }
                  title="Méditer ce verset"
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] px-2 text-[11px] font-medium text-[var(--app-ink)]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Méd.</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    activeBible &&
                    onSendToDialogue({
                      reference: selectedVersesText.refLabel,
                      text: selectedVersesText.text,
                      versionName: activeBible.name,
                    })
                  }
                  title="Dialogue"
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] px-2 text-[11px] font-medium text-[var(--app-ink)]"
                >
                  <Feather className="h-3.5 w-3.5" />
                  <span>Dial.</span>
                </button>
                {onSendToAffirmations && (
                  <button
                    type="button"
                    onClick={() =>
                      activeBible &&
                      onSendToAffirmations({
                        reference: selectedVersesText.refLabel,
                        text: selectedVersesText.text,
                        versionName: activeBible.name,
                      })
                    }
                    title="Déclarer"
                    className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] px-2 text-[11px] font-medium text-[var(--app-ink)]"
                  >
                    <Flame className="h-3.5 w-3.5" />
                    <span>Décl.</span>
                  </button>
                )}
              </div>

              {/* Inline Verse Formatting Panel */}
              {formatOpen && (
                <div className="space-y-2 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => applyFormatPatch({ bold: !selectionFormat.bold })}
                        className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border px-2 text-[11px] font-semibold ${
                          selectionFormat.bold
                            ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                            : 'border-[var(--app-border)] text-[var(--app-ink)]'
                        }`}
                      >
                        <Bold className="h-3.5 w-3.5" />
                        <span>Gras</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => applyFormatPatch({ italic: !selectionFormat.italic })}
                        className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border px-2 text-[11px] italic ${
                          selectionFormat.italic
                            ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] font-semibold text-[var(--app-accent)]'
                            : 'border-[var(--app-border)] text-[var(--app-ink)]'
                        }`}
                      >
                        <Italic className="h-3.5 w-3.5" />
                        <span>Italique</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => applyFormatPatch({ underline: !selectionFormat.underline })}
                        className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border px-2 text-[11px] underline ${
                          selectionFormat.underline
                            ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] font-semibold text-[var(--app-accent)]'
                            : 'border-[var(--app-border)] text-[var(--app-ink)]'
                        }`}
                      >
                        <Underline className="h-3.5 w-3.5" />
                        <span>Souligné</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => applyFormatPatch({ border: !selectionFormat.border })}
                        className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border px-2 text-[11px] ${
                          selectionFormat.border
                            ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] font-semibold text-[var(--app-accent)]'
                            : 'border-[var(--app-border)] text-[var(--app-ink)]'
                        }`}
                      >
                        <span>Citation</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={clearFormatForSelection}
                      className="cursor-pointer text-[10.5px] font-medium text-rose-600 hover:underline"
                    >
                      Réinitialiser
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10.5px] font-medium text-[var(--app-ink-muted)]">
                      Couleur du texte :
                    </span>
                    {VERSE_TEXT_COLORS.map((tc) => {
                      const active = (selectionFormat.color || '') === tc.id;
                      return (
                        <button
                          key={tc.id || 'default'}
                          type="button"
                          onClick={() => applyFormatPatch({ color: tc.id })}
                          className={`inline-flex h-6 cursor-pointer items-center gap-1 rounded-full border px-2 text-[10.5px] ${
                            active
                              ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] font-semibold text-[var(--app-ink)]'
                              : 'border-[var(--app-border)] text-[var(--app-ink-muted)]'
                          }`}
                        >
                          <span className={`h-2.5 w-2.5 rounded-full ${tc.dot}`} />
                          <span>{tc.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* MAIN CONTENT AREA */}
          {loadingBible ? (
            <div className="flex items-center justify-center gap-2 py-20 text-sm text-[var(--app-ink-muted)]">
              <Loader2 className="h-5 w-5 animate-spin text-[var(--app-accent)]" />
              <span>Chargement des Écritures…</span>
            </div>
          ) : !activeBible ? (
            <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-8 text-center text-sm text-[var(--app-ink-muted)]">
              Texte local manquant pour cette version. Ouvrez l’onglet Réglages pour réimporter.
            </div>
          ) : (
            <>
              {/* READ (MySword dense crisp verse-per-line view + offline French audio) */}
              {tab === 'read' && (
                <div className="space-y-2">
                  <BibleAudioBar
                    open={audioOpen}
                    onClose={() => setAudioOpen(false)}
                    bookName={activeBook?.longName || 'Genèse'}
                    chapter={chapter}
                    language={activeMeta?.language}
                    verses={chapterVerses}
                    startVerse={selStart}
                    onActiveVerseChange={setSpeakingVerse}
                    onChapterFinished={handleNextChapter}
                  />

                  <div className="overflow-hidden rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)]">
                    <div className="flex items-center justify-between gap-2 border-b border-[var(--app-border)] bg-[var(--app-surface-muted)]/60 px-3 py-2">
                      <div className="min-w-0">
                        <h2 className="truncate font-serif text-lg font-semibold text-[var(--app-ink)] sm:text-xl">
                          {activeBook?.longName} {chapter}
                        </h2>
                        <p className="truncate text-[10px] uppercase tracking-[0.1em] text-[var(--app-ink-muted)]">
                          {activeMeta?.name} · {chapterVerses.length} versets
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setAudioOpen((v) => !v)}
                          title="Lecture audio hors ligne (FR)"
                          className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border px-2 text-[10px] font-semibold ${
                            audioOpen
                              ? 'border-[var(--app-accent)] bg-[var(--app-accent)] text-[var(--app-accent-fg)]'
                              : 'border-[var(--app-border)] text-[var(--app-ink)]'
                          }`}
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Audio</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setTab('study')}
                          title="Étude biblique IA"
                          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md bg-[#9A4D0D] px-2 text-[10px] font-semibold text-white hover:bg-[#7F3F09]"
                        >
                          <Sparkles className="h-3 w-3" />
                          <span className="hidden sm:inline">Étude IA</span>
                        </button>
                        {chapterHasStrongs && (
                          <button
                            type="button"
                            onClick={() => setShowStrongs((v) => !v)}
                            className={`h-7 cursor-pointer rounded-md border px-2 text-[10px] font-semibold ${
                              showStrongs
                                ? 'border-[var(--app-accent)] bg-[var(--app-accent)] text-[var(--app-accent-fg)]'
                                : 'border-[var(--app-border)] text-[var(--app-ink-muted)]'
                            }`}
                          >
                            Strong’s
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setFontSize((s) => Math.max(14, s - 1))}
                          className="h-7 cursor-pointer rounded border border-[var(--app-border)] px-1.5 text-xs text-[var(--app-ink)]"
                        >
                          A-
                        </button>
                        <button
                          type="button"
                          onClick={() => setFontSize((s) => Math.min(28, s + 1))}
                          className="h-7 cursor-pointer rounded border border-[var(--app-border)] px-1.5 text-xs text-[var(--app-ink)]"
                        >
                          A+
                        </button>
                      </div>
                    </div>

                    <div className="px-1.5 py-1.5 sm:px-4 sm:py-2.5">
                      {chapterVerses.map((v) => {
                        const isSelected =
                          selectionRange !== null &&
                          v.verse >= selectionRange.start &&
                          v.verse <= selectionRange.end;
                        const isSpeaking = speakingVerse === v.verse;
                        const anns = verseAnnotationMap.get(v.verse) || [];
                        const primaryHl = anns.find((a) => a.type === 'highlight');
                        const hasNote = anns.some((a) => a.type === 'note' || Boolean(a.note));
                        const hasBm = anns.some((a) => a.type === 'bookmark');
                        const verseTags = Array.from(
                          new Set(anns.flatMap((a) => a.tags || []))
                        );
                        const hlStyle = primaryHl ? HIGHLIGHT_STYLES[primaryHl.color] : null;
                        const hlClass = hlStyle ? hlStyle.bg : '';
                        const vFmt = verseFormats[verseFormatKey(v.verse)];
                        const vColorClass = vFmt?.color
                          ? VERSE_COLOR_CLASS_MAP[vFmt.color]
                          : 'text-[var(--app-ink)]';
                        const vTextStyleClasses = [
                          vColorClass,
                          vFmt?.bold ? 'font-bold' : '',
                          vFmt?.italic ? 'italic' : '',
                          vFmt?.underline ? 'underline decoration-1 underline-offset-2' : '',
                        ]
                          .filter(Boolean)
                          .join(' ');
                        const tokens =
                          showStrongs && v.rawText ? splitTextWithStrongs(v.rawText) : null;

                        return (
                          <div
                            key={v.verse}
                            id={`verse-${v.verse}`}
                            onClick={(e) => handleVerseClick(v.verse, e.shiftKey)}
                            className={`cursor-pointer rounded px-1.5 py-1 transition-colors ${
                              vFmt?.border ? 'border-l-2 border-[#9A4D0D] pl-2.5' : ''
                            } ${
                              isSpeaking
                                ? 'bg-[#FDE68A]/70 ring-1 ring-[#D97706] dark:bg-[#92400E]/45 dark:ring-[#F59E0B]'
                                : isSelected
                                  ? 'bg-[#D6DCE2] dark:bg-[#2E3B4E]'
                                  : hlClass || 'hover:bg-[var(--app-surface-muted)]/55'
                            }`}
                            style={{ fontSize: `${fontSize}px`, lineHeight: 1.42 }}
                          >
                            <span className="mysword-verse-num mr-1.5 font-sans text-[0.86em] font-bold tabular-nums text-[var(--app-ink)]">
                              {v.verse}
                            </span>
                            <span className={vTextStyleClasses}>
                              {tokens
                                ? tokens.map((tok, i) =>
                                    tok.type === 'strong' ? (
                                      <button
                                        key={i}
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setActiveStrongRef(tok.value);
                                        }}
                                        className="ml-[1px] mr-[2px] cursor-pointer align-super font-mono text-[9.5px] font-medium leading-none text-[#1D7874] hover:underline dark:text-[#7AD1C0]"
                                      >
                                        {tok.value}
                                      </button>
                                    ) : (
                                      <span key={i}>{tok.value}</span>
                                    )
                                  )
                                : v.text}
                            </span>
                            {(hasBm || hasNote || verseTags.length > 0) && (
                              <span className="ml-1 inline-flex flex-wrap items-center gap-1 align-middle">
                                {hasBm && <Bookmark className="h-3 w-3 fill-current text-[#5B67F1]" />}
                                {hasNote && <StickyNote className="h-3 w-3 text-[#5B67F1]" />}
                                {verseTags.slice(0, 3).map((t) => (
                                  <span
                                    key={t}
                                    className="rounded-full bg-[var(--app-accent-soft)] px-1.5 py-0.5 font-sans text-[9.5px] font-semibold leading-none text-[var(--app-accent)]"
                                  >
                                    #{t}
                                  </span>
                                ))}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* COMPARE */}
              {tab === 'compare' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3 text-xs">
                    <span className="font-semibold text-[var(--app-ink)]">
                      Comparer {activeBook?.longName} {chapter} (max 3)
                    </span>
                    <div className="flex flex-wrap gap-1.5">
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
                                return prev.length >= 3 ? [...prev.slice(1), b.id] : [...prev, b.id];
                              });
                            }}
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 ${
                              checked
                                ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] font-semibold text-[var(--app-accent)]'
                                : 'border-[var(--app-border)] text-[var(--app-ink-muted)]'
                            }`}
                          >
                            {checked && <Check className="h-3 w-3" />}
                            {b.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {comparisonRows && comparisonRows.columns.length > 0 && (
                    <div className="overflow-x-auto rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)]">
                      <table className="w-full min-w-[520px] border-collapse text-left">
                        <thead>
                          <tr className="border-b border-[var(--app-border)] bg-[var(--app-surface-muted)]">
                            <th className="w-10 px-2.5 py-2 text-[11px] font-semibold text-[var(--app-gold)]">
                              V.
                            </th>
                            {comparisonRows.columns.map((col) => (
                              <th key={col.id} className="px-3 py-2 text-xs font-semibold text-[var(--app-ink)]">
                                {col.name}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--app-border)]">
                          {comparisonRows.rows.map((row) => (
                            <tr key={row.verse}>
                              <td className="px-2.5 py-2.5 align-top font-sans text-xs font-bold tabular-nums text-[var(--app-gold)]">
                                {row.verse}
                              </td>
                              {row.texts.map((txt, idx) => (
                                <td
                                  key={idx}
                                  className="px-3 py-2.5 align-top text-sm leading-relaxed text-[var(--app-ink)]"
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

              {/* SEARCH + AI CONCORDANCE */}
              {tab === 'search' && (
                <div className="space-y-3">
                  <div className="inline-flex rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-muted)] p-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setSearchMode('local')}
                      className={`cursor-pointer rounded-lg px-3 py-1.5 font-semibold ${
                        searchMode === 'local'
                          ? 'bg-[var(--app-surface)] text-[var(--app-ink)] shadow-xs'
                          : 'text-[var(--app-ink-muted)]'
                      }`}
                    >
                      Texte local (hors ligne)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSearchMode('concordance')}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 font-semibold ${
                        searchMode === 'concordance'
                          ? 'bg-[#9A4D0D] text-white shadow-xs'
                          : 'text-[var(--app-ink-muted)]'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Concordance IA
                    </button>
                  </div>

                  <form
                    onSubmit={handleRefJump}
                    className="flex items-center gap-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3"
                  >
                    <input
                      type="text"
                      value={refQuery}
                      onChange={(e) => setRefQuery(e.target.value)}
                      placeholder="Aller directement à : Jean 3:16, Ps 84:10…"
                      className="min-w-0 flex-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-xs text-[var(--app-ink)]"
                    />
                    <button
                      type="submit"
                      className="app-accent-btn shrink-0 cursor-pointer rounded-lg px-3.5 py-2 text-xs font-medium"
                    >
                      Ouvrir
                    </button>
                  </form>

                  <form
                    onSubmit={handleRunSearch}
                    className="space-y-2.5 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--app-ink-muted)]" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder={
                            searchMode === 'concordance'
                              ? 'Thème ou besoin (ex: paix dans l’épreuve, foi, pardon)…'
                              : 'Mot, expression ou n° Strong (ex: H776, grâce)…'
                          }
                          className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] py-2 pl-9 pr-3 text-xs text-[var(--app-ink)]"
                        />
                      </div>
                      {searchMode === 'local' && (
                        <select
                          value={String(searchScope)}
                          onChange={(e) => {
                            const v = e.target.value;
                            if (
                              v === 'all' ||
                              v === 'OT' ||
                              v === 'NT' ||
                              v === 'pentateuch' ||
                              v === 'poetry' ||
                              v === 'prophets' ||
                              v === 'gospels' ||
                              v === 'epistles'
                            ) {
                              setSearchScope(v);
                            } else {
                              setSearchScope(Number(v));
                            }
                          }}
                          className="rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-xs text-[var(--app-ink)]"
                        >
                          <option value="all">Toute la Bible</option>
                          <option value="OT">Ancien Testament</option>
                          <option value="NT">Nouveau Testament</option>
                          <option value="pentateuch">Pentateuque</option>
                          <option value="poetry">Livres poétiques</option>
                          <option value="prophets">Prophètes</option>
                          <option value="gospels">Évangiles</option>
                          <option value="epistles">Épîtres</option>
                          {activeBible.books.map((bk) => (
                            <option key={bk.bookNumber} value={String(bk.bookNumber)}>
                              {bk.longName}
                            </option>
                          ))}
                        </select>
                      )}
                      <div className="flex items-center gap-1.5">
                        {searchMode === 'local' && (
                          <button
                            type="button"
                            onClick={() => setAdvSearchOpen((v) => !v)}
                            className={`inline-flex h-[34px] shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-xs font-medium ${
                              advSearchOpen || activeAdvancedFilterCount > 0
                                ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                                : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink)]'
                            }`}
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            <span>Filtres</span>
                            {activeAdvancedFilterCount > 0 && (
                              <span className="rounded-full bg-[var(--app-accent)] px-1.5 py-0.5 text-[10px] leading-none font-bold text-[var(--app-accent-fg)]">
                                {activeAdvancedFilterCount}
                              </span>
                            )}
                          </button>
                        )}
                        <button
                          type="submit"
                          disabled={concordanceLoading}
                          className={`inline-flex h-[34px] flex-1 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-4 text-xs font-semibold sm:flex-none disabled:opacity-60 ${
                            searchMode === 'concordance'
                              ? 'bg-[#9A4D0D] text-white'
                              : 'app-accent-btn'
                          }`}
                        >
                          {concordanceLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          {searchMode === 'concordance' ? 'Explorer' : 'Rechercher'}
                        </button>
                      </div>
                    </div>

                    {/* Concordance Theme / Verse Switcher + Quick Themes + Offline History */}
                    {searchMode === 'concordance' && (
                      <div className="space-y-2.5 border-t border-[var(--app-border)] pt-2.5 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConcordanceKind('theme')}
                            className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                              concordanceKind === 'theme'
                                ? 'bg-[#9A4D0D] text-white'
                                : 'border border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink-muted)]'
                            }`}
                          >
                            Par thème / mot
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConcordanceKind('verse');
                              if (selectedVersesText) {
                                setSearchQuery(selectedVersesText.refLabel);
                              }
                            }}
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                              concordanceKind === 'verse'
                                ? 'bg-[#9A4D0D] text-white'
                                : 'border border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink-muted)]'
                            }`}
                          >
                            <Link2 className="h-3 w-3" />
                            Passages liés à un verset
                          </button>
                        </div>

                        {concordanceKind === 'theme' && (
                          <div className="space-y-1.5">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--app-ink-muted)]">
                              Thèmes instantanés (100 % hors ligne)
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {getOfflineThemeSuggestions().slice(0, 14).map((theme) => (
                                <button
                                  key={theme}
                                  type="button"
                                  onClick={() => {
                                    setSearchQuery(theme);
                                    const instant = resolveOfflineConcordance(theme, 'theme');
                                    if (instant) {
                                      setConcordanceResult(instant);
                                      setConcordanceError('');
                                    } else {
                                      runConcordanceLookup(theme, 'theme');
                                    }
                                  }}
                                  className="cursor-pointer rounded-md border border-[#E5C9A2] bg-[#FCF7ED] px-2.5 py-1 text-[11px] font-medium text-[#7A3F0B] hover:border-[#9A4D0D] dark:border-[#5D4830] dark:bg-[#2A2218] dark:text-[#F0C896]"
                                >
                                  {theme}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {concordanceHistory.length > 0 && (
                          <div className="space-y-1">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--app-ink-muted)]">
                              Concordances enregistrées hors ligne ({concordanceHistory.length})
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {concordanceHistory.slice(0, 8).map((h) => (
                                <button
                                  key={h.key}
                                  type="button"
                                  onClick={() => {
                                    setConcordanceKind(h.kind);
                                    setSearchQuery(h.label);
                                    setConcordanceResult(h.result);
                                    setConcordanceError('');
                                  }}
                                  className="cursor-pointer rounded-md border border-[var(--app-border)] bg-[var(--app-bg)] px-2 py-0.5 text-[10.5px] text-[var(--app-ink)] hover:border-[var(--app-accent)]"
                                >
                                  {h.kind === 'verse' ? '🔗 ' : ''}
                                  {h.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Advanced Search Panel */}
                    {searchMode === 'local' && advSearchOpen && (
                      <div className="space-y-2.5 border-t border-[var(--app-border)] pt-2.5 text-xs">
                        <div className="grid gap-2 sm:grid-cols-2">
                          <label className="space-y-1">
                            <span className="block text-[11px] font-semibold text-[var(--app-ink-muted)]">
                              Mode de recherche
                            </span>
                            <select
                              value={searchModeType}
                              onChange={(e) => setSearchModeType(e.target.value as BibleSearchMode)}
                              className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1.5 text-xs text-[var(--app-ink)]"
                            >
                              <option value="contains">Contient (standard)</option>
                              <option value="exact_phrase">Expression exacte</option>
                              <option value="whole_word">Mot entier</option>
                              <option value="all_words">Tous les mots (ET)</option>
                              <option value="any_word">N’importe quel mot (OU)</option>
                            </select>
                          </label>
                          <label className="space-y-1">
                            <span className="block text-[11px] font-semibold text-[var(--app-ink-muted)]">
                              Exclure ces mots
                            </span>
                            <input
                              type="text"
                              value={excludeWords}
                              onChange={(e) => setExcludeWords(e.target.value)}
                              placeholder="Ex: mort, guerre…"
                              className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1.5 text-xs text-[var(--app-ink)]"
                            />
                          </label>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-3">
                            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--app-ink)]">
                              <input
                                type="checkbox"
                                checked={caseSensitive}
                                onChange={(e) => setCaseSensitive(e.target.checked)}
                                className="h-3.5 w-3.5 accent-[var(--app-accent)]"
                              />
                              Sensible à la casse
                            </label>
                            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--app-ink)]">
                              <input
                                type="checkbox"
                                checked={accentSensitive}
                                onChange={(e) => setAccentSensitive(e.target.checked)}
                                className="h-3.5 w-3.5 accent-[var(--app-accent)]"
                              />
                              Sensible aux accents
                            </label>
                          </div>
                          <div className="flex items-center gap-2">
                            <select
                              value={String(maxResults)}
                              onChange={(e) => setMaxResults(Number(e.target.value) === 300 ? 300 : 120)}
                              aria-label="Nombre maximal de résultats"
                              className="rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2 py-1 text-[11px] text-[var(--app-ink)]"
                            >
                              <option value="120">Max 120</option>
                              <option value="300">Max 300</option>
                            </select>
                            {activeAdvancedFilterCount > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSearchModeType('contains');
                                  setCaseSensitive(false);
                                  setAccentSensitive(false);
                                  setExcludeWords('');
                                  setMaxResults(120);
                                }}
                                className="cursor-pointer text-[11px] font-medium text-rose-600 hover:underline"
                              >
                                Réinitialiser
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </form>

                  {searchMode === 'local' && hasSearched && (
                    <div className="space-y-2">
                      <p className="text-xs text-[var(--app-ink-muted)]">
                        {searchHits.length === 0
                          ? 'Aucun verset trouvé.'
                          : `${searchHits.length}${searchHits.length >= maxResults ? '+' : ''} résultat(s).`}
                      </p>
                      {searchHits.map((hit, idx) => (
                        <button
                          key={`${hit.bookNumber}-${hit.chapter}-${hit.verse}-${idx}`}
                          type="button"
                          onClick={() => jumpToVerse(hit.bookNumber, hit.chapter, hit.verse)}
                          className="block w-full cursor-pointer rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3 text-left hover:border-[var(--app-accent)]"
                        >
                          <p className="text-xs font-semibold text-[var(--app-accent)]">
                            {hit.bookName} {hit.chapter}:{hit.verse}
                          </p>
                          <p className="mt-1 text-sm leading-relaxed text-[var(--app-ink)]">
                            {renderHighlightedText(hit.text, hit.matchTerms || [], lastSearchOpts)}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchMode === 'concordance' && concordanceError && (
                    <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
                      {concordanceError}
                    </p>
                  )}

                  {searchMode === 'concordance' && concordanceResult && (
                    <div className="space-y-3">
                      <div className="rounded-2xl border border-[#E5C9A2] bg-[#FCF7ED] p-4 text-xs dark:border-[#5D4830] dark:bg-[#1E1913]">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-serif text-lg font-bold text-[#9A4D0D] dark:text-[#E5B076]">
                              {concordanceResult.theme}
                            </p>
                            <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#7A6144] dark:text-[#C5B096]">
                              {concordanceResult.source === 'offline'
                                ? 'Base hors ligne intégrée'
                                : 'Concordance approfondie'}
                            </p>
                          </div>
                          {concordanceResult.source === 'offline' && (
                            <button
                              type="button"
                              disabled={concordanceLoading}
                              onClick={() =>
                                runConcordanceLookup(
                                  searchQuery.trim() || concordanceResult.theme,
                                  concordanceKind,
                                  concordanceKind === 'verse' && selectedVersesText
                                    ? selectedVersesText.text
                                    : '',
                                  true
                                )
                              }
                              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-[#9A4D0D] px-2.5 py-1 text-[10.5px] font-semibold text-white hover:bg-[#7F3F09] disabled:opacity-50"
                            >
                              {concordanceLoading ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Sparkles className="h-3 w-3" />
                              )}
                              Approfondir
                            </button>
                          )}
                        </div>
                        <p className="mt-1.5 leading-relaxed text-[#2C2318] dark:text-[#F0E6D8]">
                          {concordanceResult.definition}
                        </p>
                        {concordanceResult.strongHint && (
                          <p className="mt-2 rounded-lg bg-[#9A4D0D]/10 px-2.5 py-1.5 text-[11px] font-medium text-[#7A3F0B] dark:text-[#F0C896]">
                            Indice Strong’s : {concordanceResult.strongHint}
                          </p>
                        )}
                      </div>

                      <div className="space-y-2">
                        {concordanceResult.entries.map((entry, idx) => (
                          <button
                            key={`${entry.reference}-${idx}`}
                            type="button"
                            onClick={() => {
                              const bn = resolveBookNumberByName(entry.bookName);
                              jumpToVerse(bn, entry.chapter, entry.verse);
                            }}
                            className="block w-full cursor-pointer rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3 text-left transition hover:border-[#9A4D0D]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-[#9A4D0D] dark:text-[#E5B076]">
                                {entry.reference}
                              </span>
                              <span className="text-[10px] font-medium text-[var(--app-accent)]">
                                Ouvrir →
                              </span>
                            </div>
                            <p className="mt-1 font-serif text-sm italic text-[var(--app-ink)]">
                              « {entry.excerpt} »
                            </p>
                            <p className="mt-1 text-[11px] text-[var(--app-ink-muted)]">
                              {entry.relevance}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* AI BIBLE STUDY (Ethan Bible style) */}
              {tab === 'study' && activeBook && (
                <div className="space-y-3">
                  <BibleStudySheet
                    reference={selectedVersesText?.refLabel || `${activeBook.longName} ${chapter}`}
                    passageText={
                      selectedVersesText?.text ||
                      chapterVerses.map((v) => `${v.verse} ${v.text}`).join(' ')
                    }
                    stepNumber={1}
                    onJumpReference={handleJumpByRefString}
                    onJumpTarget={(bookName, ch, vs) => {
                      const bn = resolveBookNumberByName(bookName, -1);
                      if (bn < 1000) {
                        jumpToVerse(bn, ch, vs);
                      } else {
                        handleJumpByRefString(`${bookName} ${ch}:${vs}`);
                      }
                    }}
                  />
                </div>
              )}

              {/* NOTES, BOOKMARKS & TAG FILTER */}
              {tab === 'notes' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {([
                      ['all', 'Tout'],
                      ['bookmark', 'Signets'],
                      ['highlight', 'Surlignages'],
                      ['note', 'Notes'],
                    ] as const).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setNotesFilter(id)}
                        className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium ${
                          notesFilter === id
                            ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                            : 'border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {allUsedTags.length > 0 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                      <Tag className="h-3.5 w-3.5 shrink-0 text-[var(--app-ink-muted)]" />
                      <button
                        type="button"
                        onClick={() => setTagFilter('')}
                        className={`shrink-0 cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] ${
                          !tagFilter
                            ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] font-semibold text-[var(--app-accent)]'
                            : 'border-[var(--app-border)] text-[var(--app-ink-muted)]'
                        }`}
                      >
                        Tous les tags
                      </button>
                      {allUsedTags.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setTagFilter(tagFilter === t ? '' : t)}
                          className={`shrink-0 cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] ${
                            tagFilter === t
                              ? 'border-[var(--app-gold)] bg-[var(--app-gold)]/15 font-semibold text-[var(--app-gold)]'
                              : 'border-[var(--app-border)] text-[var(--app-ink-muted)]'
                          }`}
                        >
                          #{t}
                        </button>
                      ))}
                    </div>
                  )}

                  {filteredNotes.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[var(--app-border)] bg-[var(--app-surface)] p-8 text-center text-xs text-[var(--app-ink-muted)]">
                      Cliquez sur un verset en mode Lecture pour l’annoter, le surligner ou y ajouter des tags.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {filteredNotes.map((n) => (
                        <article
                          key={n.id}
                          className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3.5 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                if (n.bibleId !== selectedBibleId) setSelectedBibleId(n.bibleId);
                                jumpToVerse(n.bookNumber, n.chapter, n.verseStart);
                              }}
                              className="inline-flex cursor-pointer items-center gap-1.5 text-left font-semibold text-[var(--app-accent)] hover:underline"
                            >
                              <span
                                className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                                  HIGHLIGHT_STYLES[n.color]?.dot || HIGHLIGHT_STYLES.amber.dot
                                }`}
                              />
                              <span>
                                {n.refLabel}{' '}
                                <span className="font-normal text-[var(--app-ink-muted)]">
                                  ({n.bibleName})
                                </span>
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => removeBibleNote(n.id)}
                              className="cursor-pointer text-[var(--app-ink-muted)] hover:text-rose-600"
                              aria-label="Supprimer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          {n.textSnapshot && (
                            <p className="mt-1.5 line-clamp-3 font-serif italic text-[var(--app-ink-muted)]">
                              « {n.textSnapshot} »
                            </p>
                          )}
                          {n.note && (
                            <p className="mt-2 rounded-lg bg-[var(--app-bg)] p-2 text-[var(--app-ink)]">
                              {n.note}
                            </p>
                          )}
                          {n.tags && n.tags.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1">
                              {n.tags.map((t) => (
                                <button
                                  key={t}
                                  type="button"
                                  onClick={() => setTagFilter(t)}
                                  className="cursor-pointer rounded-full bg-[var(--app-accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--app-accent)]"
                                >
                                  #{t}
                                </button>
                              ))}
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* MYSWORD MODULES (DICTIONARIES & COMMENTARIES) */}
              {tab === 'modules' && (
                <MySwordModulesPanel
                  bookNumber={activeBook?.bookNumber || bookNumber}
                  bookName={activeBook?.longName || 'Genèse'}
                  chapter={chapter}
                  selectedVerse={selStart}
                  defaultSubTab={modulesSubTab}
                  refreshKey={modulesRefreshKey}
                  onOpenBibleRef={(bNum, ch, vs) => {
                    if (!activeBible) {
                      showToast(
                        'Installez ou importez d’abord une version de la Bible pour ouvrir ce verset.'
                      );
                      return;
                    }
                    jumpToVerse(bNum, ch, vs);
                  }}
                  onModulesChanged={(list) =>
                    setHasBundledEaston(
                      list.some(
                        (m) =>
                          m.id === BUNDLED_EASTON_ID ||
                          m.abbreviation.toLowerCase() === 'easton'
                      )
                    )
                  }
                  onNotify={showToast}
                />
              )}

              {/* SETTINGS / IMPORT / STRONG'S LEXICON */}
              {tab === 'settings' && (
                <div className="space-y-4">
                  {/* Bundled 1-click resources */}
                  <div className="space-y-2.5 rounded-xl border border-[var(--app-accent)]/35 bg-[var(--app-surface)] p-4">
                    <div>
                      <h3 className="font-serif text-lg font-semibold text-[var(--app-ink)]">
                        {t.bible.bundledTitle}
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--app-ink-muted)]">
                        {t.bible.bundledDesc}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={installingBundled !== null || hasBundledMgFr}
                        onClick={() => handleInstallBundled('mgFr')}
                        className="app-accent-btn inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold disabled:opacity-65"
                      >
                        {installingBundled === 'mgFr' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : hasBundledMgFr ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <BookOpen className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {installingBundled === 'mgFr'
                            ? t.bible.installingLabel
                            : hasBundledMgFr
                              ? `MG & FR · ${t.bible.installedLabel}`
                              : t.bible.installMgFr}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={installingBundled !== null || hasBundledKjv}
                        onClick={() => handleInstallBundled('kjv')}
                        className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-accent)]/40 bg-[var(--app-surface-muted)] px-3.5 text-xs font-semibold text-[var(--app-ink)] hover:bg-[var(--app-accent-soft)] disabled:opacity-65"
                      >
                        {installingBundled === 'kjv' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : hasBundledKjv ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <BookOpen className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                        )}
                        <span>
                          {installingBundled === 'kjv'
                            ? t.bible.installingLabel
                            : hasBundledKjv
                              ? `KJV Strong’s · ${t.bible.installedLabel}`
                              : t.bible.installKjv}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={installingBundled !== null || Boolean(strongsMeta)}
                        onClick={() => handleInstallBundled('strongs')}
                        className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-gold)]/50 bg-[var(--app-surface-muted)] px-3.5 text-xs font-semibold text-[var(--app-ink)] disabled:opacity-65"
                      >
                        {installingBundled === 'strongs' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : strongsMeta ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <FileJson className="h-3.5 w-3.5 text-[var(--app-gold)]" />
                        )}
                        <span>
                          {installingBundled === 'strongs'
                            ? t.bible.installingLabel
                            : strongsMeta
                              ? `Strong’s · ${t.bible.installedLabel}`
                              : t.bible.installStrongs}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={installingBundled !== null || hasBundledEaston}
                        onClick={() => handleInstallBundled('easton')}
                        className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-muted)] px-3.5 text-xs font-semibold text-[var(--app-ink)] hover:border-[var(--app-accent)] disabled:opacity-65"
                      >
                        {installingBundled === 'easton' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : hasBundledEaston ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <BookA className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                        )}
                        <span>
                          {installingBundled === 'easton'
                            ? t.bible.installingLabel
                            : hasBundledEaston
                              ? `Easton · ${t.bible.installedLabel}`
                              : t.bible.installEaston}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Google Drive Download Link */}
                  <div className="flex flex-col gap-3 rounded-xl border border-[var(--app-gold)]/40 bg-[var(--app-surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <h3 className="font-serif text-lg font-semibold text-[var(--app-ink)]">
                        {t.common.downloadResources}
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--app-ink-muted)]">
                        {t.common.downloadResourcesDesc}
                      </p>
                    </div>
                    <a
                      href={BIBLE_DOWNLOAD_FOLDER_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="app-accent-btn inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-lg px-4 text-xs font-semibold"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      {t.common.openDrive}
                    </a>
                  </div>

                  <div className="space-y-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4">
                    <h3 className="font-serif text-xl font-semibold text-[var(--app-ink)]">
                      Versions importées (MG & KJV Strong’s)
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={importing}
                        onClick={() => fileInputRef.current?.click()}
                        className="app-accent-btn inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg px-3.5 text-xs font-medium disabled:opacity-60"
                      >
                        {importing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                        Importer Bible JSON
                      </button>
                      <button
                        type="button"
                        disabled={importingStrongs}
                        onClick={() => strongsInputRef.current?.click()}
                        className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-gold)]/50 bg-[var(--app-surface-muted)] px-3.5 text-xs font-medium text-[var(--app-ink)] disabled:opacity-60"
                      >
                        {importingStrongs ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BookOpen className="h-3.5 w-3.5 text-[var(--app-gold)]" />}
                        {strongsMeta ? 'Remplacer Lexique Strong’s' : 'Importer Lexique Strong’s'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setModulesSubTab('dictionary');
                          setTab('modules');
                        }}
                        className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-muted)] px-3.5 text-xs font-medium text-[var(--app-ink)] hover:border-[var(--app-accent)]"
                      >
                        <BookA className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                        {t.bible.modules}
                      </button>
                    </div>

                    <div className="divide-y divide-[var(--app-border)] rounded-lg border border-[var(--app-border)]">
                      {bibles.map((b) => (
                        <div key={b.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[var(--app-ink)]">{b.name}</p>
                            <p className="text-[11px] text-[var(--app-ink-muted)]">
                              {b.bookCount} livres · {b.verseCount.toLocaleString('fr-FR')} versets
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => toggleBibleFavorite(b)}
                              className="cursor-pointer p-1"
                              title="Favorite"
                            >
                              <Star
                                className={`h-4 w-4 ${
                                  b.isFavorite ? 'fill-[var(--app-gold)] text-[var(--app-gold)]' : 'text-[var(--app-ink-muted)]'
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
                                  showToast(`« ${b.name} » supprimée.`);
                                });
                              }}
                              className="cursor-pointer p-1 text-[var(--app-ink-muted)] hover:text-rose-600"
                              title="Supprimer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Strong's Lexicon Browser */}
                  <div className="space-y-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-serif text-xl font-semibold text-[var(--app-ink)]">
                          Lexique Strong’s (Hébreu / Grec)
                        </h3>
                        <p className="text-[11px] text-[var(--app-ink-muted)]">
                          {strongsMeta
                            ? `${strongsMeta.count.toLocaleString('fr-FR')} entrées · ${strongsMeta.fileName}`
                            : 'Aucun lexique importé pour le moment.'}
                        </p>
                      </div>
                      {strongsMeta && (
                        <button
                          type="button"
                          onClick={async () => {
                            await clearStrongsLexicon();
                            setStrongsMeta(null);
                            setStrongsMap({});
                            setStrongsEntries([]);
                            showToast('Lexique Strong’s retiré.');
                          }}
                          className="cursor-pointer text-xs text-rose-600 hover:underline"
                        >
                          Vider
                        </button>
                      )}
                    </div>

                    {strongsMeta && (
                      <>
                        <input
                          type="text"
                          value={strongsQuery}
                          onChange={(e) => setStrongsQuery(e.target.value)}
                          placeholder="Rechercher G1, H776, alpha, amour…"
                          className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-xs text-[var(--app-ink)]"
                        />
                        <div className="max-h-64 divide-y divide-[var(--app-border)] overflow-y-auto rounded-lg border border-[var(--app-border)]">
                          {filteredStrongs.map((entry) => (
                            <button
                              key={`${entry.strongRef}-${entry.term}`}
                              type="button"
                              onClick={() => setActiveStrongRef(entry.strongRef)}
                              className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-[var(--app-surface-muted)]"
                            >
                              <div className="min-w-0">
                                <span className="font-mono font-semibold text-[var(--app-accent)]">
                                  {entry.strongRef}
                                </span>{' '}
                                <span className="font-serif text-sm text-[var(--app-ink)]">
                                  {entry.originalWord}
                                </span>{' '}
                                <span className="text-[var(--app-ink-muted)]">{entry.term}</span>
                              </div>
                              <span className="shrink-0 text-[10px] text-[var(--app-gold)]">
                                {entry.language}
                              </span>
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {/* Compact Bottom Toolbar harmonized with active theme */}
          <div className="bible-themed-bar fixed bottom-[64px] left-3 right-3 z-20 mx-auto flex max-w-[1208px] items-center justify-around rounded-xl px-1 py-1 shadow-lg lg:sticky lg:bottom-2 lg:left-auto lg:right-auto lg:w-full">
            <button
              type="button"
              onClick={handlePrevChapter}
              title="Précédent"
              className="bible-bar-icon flex h-9 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--app-bar-accent-bg)] transition sm:w-9"
              style={{ color: 'var(--app-bar-fg)' }}
            >
              <ArrowLeft className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
            </button>
            <button
              type="button"
              onClick={handleNextChapter}
              title="Suivant"
              className="bible-bar-icon flex h-9 w-8 cursor-pointer items-center justify-center rounded-lg transition sm:w-9"
              style={{ color: 'var(--app-bar-fg)' }}
            >
              <ArrowRight className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
            </button>
            <button
              type="button"
              onClick={() => setTab('notes')}
              title="Signets & Notes"
              className={`bible-bar-icon flex h-9 w-8 cursor-pointer items-center justify-center rounded-lg transition sm:w-9 ${
                tab === 'notes' ? 'bible-bar-arrow' : 'opacity-85 hover:opacity-100'
              }`}
            >
              <Bookmark className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (selStart !== null && selectedVersesText) setNoteModalOpen(true);
                else setTab('notes');
              }}
              title="Annoter"
              className="bible-bar-icon flex h-9 w-8 cursor-pointer items-center justify-center rounded-lg opacity-85 transition hover:opacity-100 sm:w-9"
            >
              <Highlighter className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
            </button>
            <button
              type="button"
              onClick={() => setTab(tab === 'search' ? 'read' : 'search')}
              title="Recherche & Concordance IA"
              className={`bible-bar-icon flex h-9 w-8 cursor-pointer items-center justify-center rounded-lg transition sm:w-9 ${
                tab === 'search' ? 'bible-bar-arrow' : 'opacity-85 hover:opacity-100'
              }`}
            >
              <Search className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
            </button>
            <button
              type="button"
              onClick={() => setTab(tab === 'study' ? 'read' : 'study')}
              title="Étude biblique IA"
              className={`bible-bar-icon flex h-9 w-8 cursor-pointer items-center justify-center rounded-lg transition sm:w-9 ${
                tab === 'study' ? 'bible-bar-arrow' : 'text-[var(--app-gold)] opacity-95 hover:opacity-100'
              }`}
            >
              <Sparkles className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
            </button>
            <button
              type="button"
              onClick={() => setTab(tab === 'modules' ? 'read' : 'modules')}
              title="Dictionnaires & Commentaires MySword"
              className={`bible-bar-icon flex h-9 w-8 cursor-pointer items-center justify-center rounded-lg transition sm:w-9 ${
                tab === 'modules' ? 'bible-bar-arrow' : 'opacity-85 hover:opacity-100'
              }`}
            >
              <BookA className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
            </button>
            <button
              type="button"
              onClick={() => setTab(tab === 'settings' ? 'read' : 'settings')}
              title="Import & Strong’s"
              className={`bible-bar-icon flex h-9 w-8 cursor-pointer items-center justify-center rounded-lg transition sm:w-9 ${
                tab === 'settings' ? 'bible-bar-arrow' : 'opacity-85 hover:opacity-100'
              }`}
            >
              <Settings className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
            </button>
            <button
              type="button"
              onClick={() => setTab(tab === 'compare' ? 'read' : 'compare')}
              title="Comparaison"
              className={`bible-bar-icon flex h-9 w-8 cursor-pointer items-center justify-center rounded-lg transition sm:w-9 ${
                tab === 'compare' ? 'bible-bar-arrow' : 'opacity-85 hover:opacity-100'
              }`}
            >
              <Columns2 className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
            </button>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              title="Haut de page"
              className="bible-bar-icon flex h-9 w-8 cursor-pointer items-center justify-center rounded-lg opacity-85 transition hover:opacity-100 sm:w-9"
            >
              <ArrowUp className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
            </button>
          </div>
        </>
      )}

      {/* MySword 4-column Navigation Picker */}
      {activeBible && (
        <MySwordNavModal
          open={navOpen}
          books={activeBible.books}
          verses={activeBible.verses}
          initialBookNumber={activeBook?.bookNumber || bookNumber}
          initialChapter={chapter}
          initialVerse={selStart || 1}
          onSelect={(bn, ch, v) => jumpToVerse(bn, ch, v)}
          onOpenSettings={() => setTab('settings')}
          onClose={() => setNavOpen(false)}
        />
      )}

      {/* Strong's Lexicon Detail Modal */}
      <StrongDetailModal
        strongRef={activeStrongRef}
        entry={activeStrongEntry}
        hasLexicon={Boolean(strongsMeta)}
        onClose={() => setActiveStrongRef(null)}
        onImportLexicon={() => {
          setActiveStrongRef(null);
          strongsInputRef.current?.click();
        }}
      />

      {/* Quick Note Modal */}
      {noteModalOpen && selectedVersesText && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-3 sm:items-center"
          onClick={() => setNoteModalOpen(false)}
        >
          <div
            className="w-full max-w-md space-y-3 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl font-semibold text-[var(--app-ink)]">
                Note · {selectedVersesText.refLabel}
              </h3>
              <button
                type="button"
                onClick={() => setNoteModalOpen(false)}
                className="cursor-pointer text-[var(--app-ink-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="line-clamp-2 font-serif text-xs italic text-[var(--app-ink-muted)]">
              « {selectedVersesText.text} »
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              {HIGHLIGHT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNoteColor(c)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] ${
                    noteColor === c ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] font-semibold' : 'border-[var(--app-border)]'
                  }`}
                >
                  <span className={`h-2.5 w-2.5 rounded-full ${HIGHLIGHT_STYLES[c].dot}`} />
                  {HIGHLIGHT_STYLES[c].label}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--app-ink-muted)]">
                <Tag className="h-3 w-3" />
                Tags du verset
              </p>
              <div className="flex flex-wrap gap-1">
                {QUICK_VERSE_TAGS.map((tag) => {
                  const active = noteTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleNoteTag(tag)}
                      className={`cursor-pointer rounded-full border px-2 py-0.5 text-[10.5px] ${
                        active
                          ? 'border-[var(--app-accent)] bg-[var(--app-accent)] font-semibold text-[var(--app-accent-fg)]'
                          : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink-muted)]'
                      }`}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={customTagInput}
                  onChange={(e) => setCustomTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomTag();
                    }
                  }}
                  placeholder="Tag personnalisé…"
                  className="min-w-0 flex-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1.5 text-xs text-[var(--app-ink)]"
                />
                <button
                  type="button"
                  onClick={handleAddCustomTag}
                  className="cursor-pointer rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-muted)] px-3 py-1.5 text-xs font-medium text-[var(--app-ink)]"
                >
                  +
                </button>
              </div>
            </div>

            <textarea
              rows={3}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Votre méditation ou observation sur ce verset…"
              className="w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3 text-sm text-[var(--app-ink)] focus:border-[var(--app-accent)] focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoteModalOpen(false)}
                className="cursor-pointer rounded-lg border border-[var(--app-border)] px-3.5 py-2 text-xs font-medium"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => handleSaveHighlight('note', noteColor, noteDraft, noteTags)}
                className="app-accent-btn cursor-pointer rounded-lg px-4 py-2 text-xs font-medium"
              >
                Enregistrer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type MouseEvent,
  type TouchEvent,
} from 'react';
import {
  AlignJustify,
  AlignLeft,
  ArrowLeft,
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eraser,
  Eye,
  Highlighter,
  ImagePlus,
  Loader2,
  Maximize2,
  PanelRightClose,
  PanelRightOpen,
  ScrollText,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { AiContentActions } from '../components/AiContentActions';
import { NotebookLmPanel } from '../components/NotebookLmPanel';
import { NoteFullscreenPrintModal } from '../components/NoteFullscreenPrintModal';
import type { ExportableNoteDocument } from '../lib/noteExport';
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
import {
  bookAnalysisImageKey,
  compressImageFile,
  deleteVisualImage,
  loadVisualImage,
  saveVisualImage,
} from '../lib/visualMedia';
import { useLanguage } from '../context/LanguageContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useBackOverlay } from '../lib/backNavigation';
import { apiUrl } from '../lib/api';
import { BookAudioBar } from '../components/BookAudioBar';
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
  ParsedTocEntry,
  ReaderFont,
  ReaderTheme,
  VerseHandoff,
} from '../lib/types';

interface EpubReaderProps {
  book: BookMetadata;
  onClose: () => void;
  onSendToPreaching?: (payload: VerseHandoff) => void;
}

type SideTab = 'toc' | 'search' | 'notes' | 'ai';
type ReadingMode = 'paginated' | 'scroll';

const READER_MODE_KEY = 'ese_reader_mode_v2';
const READER_BRIGHTNESS_KEY = 'ese_reader_brightness_v1';
const READER_RULER_KEY = 'ese_reader_ruler_v1';
const COLUMN_GAP = 32;

const READER_THEMES: Record<
  ReaderTheme,
  { label: string; bg: string; text: string; border: string; swatch: string }
> = {
  alabaster: {
    label: 'Albâtre',
    bg: 'bg-[#FBF9F5]',
    text: 'text-[#1C1917]',
    border: 'border-[#E4DFD6]',
    swatch: '#FBF9F5',
  },
  sepia: {
    label: 'Sépia',
    bg: 'bg-[#F3E9D2]',
    text: 'text-[#3A2E1F]',
    border: 'border-[#DFCFAF]',
    swatch: '#F3E9D2',
  },
  night: {
    label: 'Nuit',
    bg: 'bg-[#121519]',
    text: 'text-[#E7E3DB]',
    border: 'border-[#252B34]',
    swatch: '#121519',
  },
};

const READER_FONTS: Record<ReaderFont, { label: string; css: string }> = {
  lora: { label: 'Lora', css: 'var(--font-reading)' },
  cormorant: { label: 'Cormorant', css: 'var(--font-serif)' },
  manrope: { label: 'Manrope', css: 'var(--font-sans)' },
};

function estimateReadingMinutes(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}

function findAnchorElement(root: HTMLElement, anchor: string): HTMLElement | null {
  if (!anchor) return null;
  const decoded = decodeURIComponent(anchor);
  try {
    const byId = root.querySelector(`[id="${CSS.escape(decoded)}"]`);
    if (byId instanceof HTMLElement) return byId;
    const byName = root.querySelector(`[name="${CSS.escape(decoded)}"]`);
    if (byName instanceof HTMLElement) return byName;
  } catch {
    // fallback iteration below
  }
  const all = root.querySelectorAll('[id], [name]');
  for (const node of all) {
    if (node instanceof HTMLElement) {
      if (node.getAttribute('id') === decoded || node.getAttribute('name') === decoded) {
        return node;
      }
    }
  }
  return null;
}

export function EpubReader({ book, onClose, onSendToPreaching }: EpubReaderProps) {
  const { t } = useLanguage();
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
  const [sideOpen, setSideOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [sideTab, setSideTab] = useState<SideTab>('toc');

  // HUD & Moon+Reader Pro controls
  const [hudVisible, setHudVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [audioOpen, setAudioOpen] = useState(false);
  const [printAnalysisDoc, setPrintAnalysisDoc] = useState<ExportableNoteDocument | null>(null);
  const [readingMode, setReadingMode] = useState<ReadingMode>(() => {
    try {
      return localStorage.getItem(READER_MODE_KEY) === 'scroll' ? 'scroll' : 'paginated';
    } catch {
      return 'paginated';
    }
  });
  const [brightness, setBrightness] = useState<number>(() => {
    try {
      const n = Number(localStorage.getItem(READER_BRIGHTNESS_KEY));
      return Number.isFinite(n) && n >= 40 && n <= 100 ? n : 100;
    } catch {
      return 100;
    }
  });
  const [focusRuler, setFocusRuler] = useState<boolean>(() => {
    try {
      return localStorage.getItem(READER_RULER_KEY) === '1';
    } catch {
      return false;
    }
  });

  // Pagination & Scroll state
  const [scrollRatio, setScrollRatio] = useState<number>(book.lastScrollRatio || 0);
  const [pageIndex, setPageIndex] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [clipBox, setClipBox] = useState<{ width: number; height: number }>({
    width: 640,
    height: 540,
  });

  const [readerTheme, setReaderTheme] = useState<ReaderTheme>(profile?.readerTheme || 'alabaster');
  const [readerFont, setReaderFont] = useState<ReaderFont>(profile?.readerFont || 'lora');
  const [fontSize, setFontSize] = useState<number>(profile?.readerFontSize || 18);

  const [annotations, setAnnotations] = useState<BookAnnotation[]>([]);
  const [analyses, setAnalyses] = useState<BookAnalysis[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Custom visual images attached to each analysis (IndexedDB offline)
  const [analysisImgUrls, setAnalysisImgUrls] = useState<Record<string, string>>({});
  const analysisImgUrlsRef = useRef<Record<string, string>>({});
  const [uploadingImgFor, setUploadingImgFor] = useState<string | null>(null);
  const [lightboxImg, setLightboxImg] = useState<{ src: string; caption: string } | null>(null);

  // Note / highlight creator
  const [selectedQuote, setSelectedQuote] = useState('');
  const [noteText, setNoteText] = useState('');
  const [notePreview, setNotePreview] = useState(false);
  const [hlColor, setHlColor] = useState<HighlightColor>('amber');
  const [bookFormat, setBookFormat] = useState<SupportedEbookFormat>(() =>
    loadBookFormat(book.id, book.category)
  );
  const [typoPrefs, updateTypoPrefs] = useTypographyPrefs();

  // Synchronize reader overlays with Android Back button
  useBackOverlay('reader-lightbox', Boolean(lightboxImg), 95, () => setLightboxImg(null));
  useBackOverlay('reader-settings', settingsOpen, 85, () => setSettingsOpen(false));
  useBackOverlay('reader-audio', audioOpen, 75, () => setAudioOpen(false));
  useBackOverlay(
    'reader-sidebar-mobile',
    sideOpen && typeof window !== 'undefined' && window.innerWidth < 1024,
    65,
    () => setSideOpen(false)
  );

  // AI analysis state
  const [aiKind, setAiKind] = useState<BookAnalysisKind>('infographic');
  const [compareIdx, setCompareIdx] = useState<number>(0);
  const [customQuestion, setCustomQuestion] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const pageClipRef = useRef<HTMLDivElement | null>(null);
  const columnTrackRef = useRef<HTMLDivElement | null>(null);
  const noteTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const fileInputsRef = useRef<Record<string, HTMLInputElement | null>>({});

  // Pending jumps applied right after chapter renders
  const pendingAnchorRef = useRef<string | null>(null);
  const pendingLastPageRef = useRef<boolean>(false);
  const restoreRatioOnMountRef = useRef<boolean>(true);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const swipeHandledRef = useRef(false);

  useEffect(() => {
    try {
      localStorage.setItem(READER_MODE_KEY, readingMode);
    } catch {
      // ignore
    }
  }, [readingMode]);

  useEffect(() => {
    try {
      localStorage.setItem(READER_BRIGHTNESS_KEY, String(brightness));
    } catch {
      // ignore
    }
  }, [brightness]);

  useEffect(() => {
    try {
      localStorage.setItem(READER_RULER_KEY, focusRuler ? '1' : '0');
    } catch {
      // ignore
    }
  }, [focusRuler]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    restoreRatioOnMountRef.current = true;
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
          setLoadError(
            err instanceof Error ? err.message : 'Erreur de lecture du livre électronique.'
          );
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

  // Measure horizontal page clip container with ResizeObserver
  useEffect(() => {
    if (readingMode !== 'paginated') return;
    const clip = pageClipRef.current;
    if (!clip) return;

    const updateSize = () => {
      const w = Math.max(240, Math.floor(clip.clientWidth));
      const h = Math.max(220, Math.floor(clip.clientHeight));
      setClipBox((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(clip);
    return () => ro.disconnect();
  }, [readingMode, loading, sideOpen, hudVisible, audioOpen, typoPrefs.contentWidth]);

  // Load any saved offline visual images attached to analyses
  useEffect(() => {
    let active = true;
    (async () => {
      const next: Record<string, string> = {};
      for (const a of analyses) {
        const stored = await loadVisualImage(bookAnalysisImageKey(a.id));
        if (!active) return;
        if (stored) {
          const existing = analysisImgUrlsRef.current[a.id];
          next[a.id] = existing || URL.createObjectURL(stored.blob);
        }
      }
      for (const [id, url] of Object.entries(analysisImgUrlsRef.current)) {
        if (!next[id]) URL.revokeObjectURL(url);
      }
      analysisImgUrlsRef.current = next;
      setAnalysisImgUrls(next);
    })();
    return () => {
      active = false;
    };
  }, [analyses]);

  useEffect(() => {
    return () => {
      for (const url of Object.values(analysisImgUrlsRef.current)) {
        URL.revokeObjectURL(url);
      }
      analysisImgUrlsRef.current = {};
    };
  }, []);

  const currentChapter = parsed?.chapters[chapterIndex] || null;

  const scheduleProgressSave = useCallback(
    (chIdx: number, ratio: number) => {
      if (!parsed) return;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        const pct = Math.round(((chIdx + Math.max(0.05, ratio)) / parsed.chapters.length) * 100);
        updateBookProgress(book.id, chIdx, ratio, Math.min(100, pct)).catch(() => {});
      }, 900);
    },
    [parsed, book.id, updateBookProgress]
  );

  // Measure horizontal totalPages & apply anchor / restored ratio / last page
  const recomputePaginatedLayout = useCallback(() => {
    if (readingMode !== 'paginated') return;
    const track = columnTrackRef.current;
    if (!track) return;

    const colW = Math.max(240, clipBox.width);
    const step = colW + COLUMN_GAP;
    const computedTotal = Math.max(1, Math.round((track.scrollWidth + COLUMN_GAP) / step));
    setTotalPages(computedTotal);

    if (pendingAnchorRef.current) {
      const anchor = pendingAnchorRef.current;
      pendingAnchorRef.current = null;
      const targetEl = findAnchorElement(track, anchor);
      if (targetEl) {
        const trackRect = track.getBoundingClientRect();
        const targetRect = targetEl.getBoundingClientRect();
        const relativeX = targetRect.left - trackRect.left + pageIndex * step;
        const targetPage = Math.max(0, Math.min(computedTotal - 1, Math.floor((relativeX + 8) / step)));
        setPageIndex(targetPage);
        setScrollRatio(computedTotal > 1 ? targetPage / (computedTotal - 1) : 0);
        return;
      }
    }

    if (pendingLastPageRef.current) {
      pendingLastPageRef.current = false;
      const last = Math.max(0, computedTotal - 1);
      setPageIndex(last);
      setScrollRatio(computedTotal > 1 ? 1 : 0);
      return;
    }

    if (restoreRatioOnMountRef.current && chapterIndex === book.lastChapterIndex) {
      restoreRatioOnMountRef.current = false;
      const savedRatio = book.lastScrollRatio || 0;
      if (savedRatio > 0.02) {
        const restored = Math.min(computedTotal - 1, Math.round(savedRatio * Math.max(0, computedTotal - 1)));
        setPageIndex(restored);
        setScrollRatio(savedRatio);
        return;
      }
    }

    setPageIndex((curr) => Math.min(curr, Math.max(0, computedTotal - 1)));
  }, [
    readingMode,
    clipBox.width,
    chapterIndex,
    book.lastChapterIndex,
    book.lastScrollRatio,
    pageIndex,
  ]);

  useEffect(() => {
    if (!parsed || !currentChapter) return;
    if (readingMode === 'paginated') {
      const raf1 = requestAnimationFrame(() => {
        const raf2 = requestAnimationFrame(() => {
          recomputePaginatedLayout();
        });
        return () => cancelAnimationFrame(raf2);
      });
      return () => cancelAnimationFrame(raf1);
    }

    // Scroll mode restoration & anchor jump
    const el = scrollRef.current;
    if (!el) return;
    const raf = requestAnimationFrame(() => {
      if (pendingAnchorRef.current) {
        const anchor = pendingAnchorRef.current;
        pendingAnchorRef.current = null;
        const target = findAnchorElement(el, anchor);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
      }
      if (restoreRatioOnMountRef.current && chapterIndex === book.lastChapterIndex && (book.lastScrollRatio || 0) > 0.02) {
        restoreRatioOnMountRef.current = false;
        el.scrollTop = (el.scrollHeight - el.clientHeight) * (book.lastScrollRatio || 0);
        setScrollRatio(book.lastScrollRatio || 0);
      } else {
        el.scrollTop = 0;
        setScrollRatio(0);
      }
      const stepH = Math.max(240, Math.round(el.clientHeight * 0.9));
      const maxS = Math.max(0, el.scrollHeight - el.clientHeight);
      const total = Math.max(1, Math.ceil(maxS / stepH) + 1);
      setTotalPages(total);
      setPageIndex(Math.min(total - 1, Math.max(0, Math.round(el.scrollTop / stepH))));
    });
    return () => cancelAnimationFrame(raf);
  }, [
    parsed,
    currentChapter,
    chapterIndex,
    readingMode,
    clipBox.width,
    clipBox.height,
    fontSize,
    readerFont,
    typoPrefs.lineHeight,
    typoPrefs.contentWidth,
    typoPrefs.textAlign,
    book.lastChapterIndex,
    book.lastScrollRatio,
    recomputePaginatedLayout,
  ]);

  const handleScroll = () => {
    if (readingMode !== 'scroll') return;
    const el = scrollRef.current;
    if (!el || !parsed) return;
    const denom = Math.max(1, el.scrollHeight - el.clientHeight);
    const ratio = Math.max(0, Math.min(1, el.scrollTop / denom));
    setScrollRatio(ratio);
    const stepH = Math.max(240, Math.round(el.clientHeight * 0.9));
    const total = Math.max(1, Math.ceil(denom / stepH) + 1);
    setTotalPages(total);
    setPageIndex(Math.min(total - 1, Math.max(0, Math.round(el.scrollTop / stepH))));
    scheduleProgressSave(chapterIndex, ratio);
  };

  const goToChapter = useCallback(
    (idx: number, anchor?: string, jumpToLastPage = false) => {
      if (!parsed) return;
      const safe = Math.max(0, Math.min(parsed.chapters.length - 1, idx));
      restoreRatioOnMountRef.current = false;
      pendingAnchorRef.current = anchor || null;
      pendingLastPageRef.current = jumpToLastPage;
      setChapterIndex(safe);
      setPageIndex(0);
      setScrollRatio(0);
      const pct = Math.round(((safe + 1) / parsed.chapters.length) * 100);
      updateBookProgress(book.id, safe, 0, Math.min(100, pct)).catch(() => {});
    },
    [parsed, book.id, updateBookProgress]
  );

  // Jump to an internal [data-epub-href] resolved path + #anchor
  const handleInternalHref = useCallback(
    (rawHref: string) => {
      if (!parsed) return;
      const trimmed = rawHref.trim();
      const hashPos = trimmed.indexOf('#');
      const pathPart = (hashPos >= 0 ? trimmed.slice(0, hashPos) : trimmed).toLowerCase();
      const anchor = hashPos >= 0 ? trimmed.slice(hashPos + 1) : '';

      let targetChapter = chapterIndex;
      if (pathPart) {
        const base = pathPart.split('/').pop() || pathPart;
        const matched = parsed.chapters.find(
          (c) =>
            c.href.toLowerCase() === pathPart ||
            c.href.toLowerCase().endsWith(`/${base}`) ||
            (c.href.toLowerCase().split('/').pop() || '') === base
        );
        if (matched) {
          targetChapter = matched.index;
        } else {
          // Also check toc entries matching href
          const tocHit = parsed.toc?.find(
            (tItem) =>
              tItem.href?.toLowerCase() === pathPart ||
              (tItem.href?.toLowerCase().split('/').pop() || '') === base
          );
          if (tocHit) targetChapter = tocHit.chapterIndex;
        }
      }

      if (targetChapter !== chapterIndex) {
        goToChapter(targetChapter, anchor || undefined, false);
      } else if (anchor) {
        if (readingMode === 'paginated' && columnTrackRef.current) {
          const track = columnTrackRef.current;
          const el = findAnchorElement(track, anchor);
          if (el) {
            const step = Math.max(240, clipBox.width) + COLUMN_GAP;
            const trackRect = track.getBoundingClientRect();
            const targetRect = el.getBoundingClientRect();
            const relX = targetRect.left - trackRect.left + pageIndex * step;
            const p = Math.max(0, Math.min(totalPages - 1, Math.floor((relX + 8) / step)));
            setPageIndex(p);
            const ratio = totalPages > 1 ? p / (totalPages - 1) : 0;
            setScrollRatio(ratio);
            scheduleProgressSave(chapterIndex, ratio);
          }
        } else if (scrollRef.current) {
          const el = findAnchorElement(scrollRef.current, anchor);
          el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    },
    [
      parsed,
      chapterIndex,
      goToChapter,
      readingMode,
      clipBox.width,
      pageIndex,
      totalPages,
      scheduleProgressSave,
    ]
  );

  const stepPage = useCallback(
    (direction: -1 | 1) => {
      if (!parsed) return;
      if (readingMode === 'paginated') {
        if (direction === 1) {
          if (pageIndex < totalPages - 1) {
            const nextP = pageIndex + 1;
            setPageIndex(nextP);
            const ratio = totalPages > 1 ? nextP / (totalPages - 1) : 0;
            setScrollRatio(ratio);
            scheduleProgressSave(chapterIndex, ratio);
          } else if (chapterIndex < parsed.chapters.length - 1) {
            goToChapter(chapterIndex + 1, undefined, false);
          }
        } else {
          if (pageIndex > 0) {
            const prevP = pageIndex - 1;
            setPageIndex(prevP);
            const ratio = totalPages > 1 ? prevP / (totalPages - 1) : 0;
            setScrollRatio(ratio);
            scheduleProgressSave(chapterIndex, ratio);
          } else if (chapterIndex > 0) {
            goToChapter(chapterIndex - 1, undefined, true);
          }
        }
        return;
      }

      // Scroll mode fallback
      const el = scrollRef.current;
      if (!el) return;
      const pageStep = Math.max(240, Math.round(el.clientHeight * 0.9));
      const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
      if (direction === 1) {
        if (el.scrollTop >= maxScroll - 12) {
          if (chapterIndex < parsed.chapters.length - 1) goToChapter(chapterIndex + 1);
        } else {
          el.scrollTo({ top: Math.min(maxScroll, el.scrollTop + pageStep), behavior: 'smooth' });
        }
      } else {
        if (el.scrollTop <= 12) {
          if (chapterIndex > 0) goToChapter(chapterIndex - 1);
        } else {
          el.scrollTo({ top: Math.max(0, el.scrollTop - pageStep), behavior: 'smooth' });
        }
      }
    },
    [
      parsed,
      readingMode,
      pageIndex,
      totalPages,
      chapterIndex,
      goToChapter,
      scheduleProgressSave,
    ]
  );

  // Keyboard navigation (ArrowLeft / ArrowRight / Escape)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Escape') {
        if (lightboxImg) setLightboxImg(null);
        else if (settingsOpen) setSettingsOpen(false);
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        stepPage(1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        stepPage(-1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stepPage, lightboxImg, settingsOpen]);

  // Horizontal touch swipe for paginated mode
  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (readingMode !== 'paginated' || e.touches.length !== 1) return;
    swipeHandledRef.current = false;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    if (readingMode !== 'paginated' || !touchStartRef.current || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      swipeHandledRef.current = true;
      stepPage(dx < 0 ? 1 : -1);
    }
  };

  // Click handling: internal EPUB links first, then left/right horizontal page tap zones, center = HUD toggle
  const handleReadingTap = (e: MouseEvent<HTMLDivElement>) => {
    if (swipeHandledRef.current) {
      swipeHandledRef.current = false;
      return;
    }
    const target = e.target as HTMLElement | null;
    const epubLink = target?.closest('[data-epub-href]') as HTMLElement | null;
    if (epubLink) {
      e.preventDefault();
      e.stopPropagation();
      const href = epubLink.getAttribute('data-epub-href');
      if (href) handleInternalHref(href);
      return;
    }
    if (target?.closest('a, button, input, select, textarea, label')) return;
    const sel = window.getSelection()?.toString().trim() || '';
    if (sel.length >= 2) return;
    const markEl = target?.closest('mark');
    if (markEl) {
      const markText = markEl.textContent?.trim() || '';
      if (markText.length >= 2) {
        setSelectedQuote(markText);
        return;
      }
    }
    if (settingsOpen) {
      setSettingsOpen(false);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const xRatio = (e.clientX - rect.left) / rect.width;
    if (xRatio < 0.28) {
      stepPage(-1);
    } else if (xRatio > 0.72) {
      stepPage(1);
    } else {
      setHudVisible((v) => !v);
    }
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
      note: `${t.reader.bookmarkBtn} · ${t.reader.pageLabel} ${pageIndex + 1}/${totalPages}`,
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

  const matchingHighlights = useMemo(() => {
    if (!currentChapter) return [];
    const q = selectedQuote.trim().toLowerCase();
    if (!q) return [];
    return annotations.filter((a) => {
      if (a.chapterIndex !== currentChapter.index || a.type !== 'highlight' || !a.quote) {
        return false;
      }
      const aq = a.quote.trim().toLowerCase();
      return aq === q || aq.includes(q) || q.includes(aq);
    });
  }, [annotations, currentChapter, selectedQuote]);

  const handleRemoveMatchingHighlight = async () => {
    if (matchingHighlights.length === 0) return;
    const ids = new Set(matchingHighlights.map((m) => m.id));
    for (const item of matchingHighlights) {
      await removeBookAnnotation(book.id, item.id);
    }
    setAnnotations((prev) => prev.filter((a) => !ids.has(a.id)));
    setSelectedQuote('');
    showToast('Surbrillance retirée.');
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

  const handleUploadAnalysisImage = async (analysisId: string, file: Blob | null) => {
    if (!file || !file.type.startsWith('image/')) return;
    setUploadingImgFor(analysisId);
    try {
      const compressed = await compressImageFile(file, 1400, 0.82);
      await saveVisualImage(bookAnalysisImageKey(analysisId), compressed);
      const url = URL.createObjectURL(compressed.blob);
      setAnalysisImgUrls((prev) => {
        if (prev[analysisId]) URL.revokeObjectURL(prev[analysisId]);
        const next = { ...prev, [analysisId]: url };
        analysisImgUrlsRef.current = next;
        return next;
      });
      showToast('Image visuelle enregistrée hors ligne.');
    } catch {
      showToast('Impossible de traiter cette image.');
    } finally {
      setUploadingImgFor(null);
    }
  };

  const handleDeleteAnalysisImage = async (analysisId: string) => {
    await deleteVisualImage(bookAnalysisImageKey(analysisId));
    setAnalysisImgUrls((prev) => {
      if (prev[analysisId]) URL.revokeObjectURL(prev[analysisId]);
      const next = { ...prev };
      delete next[analysisId];
      analysisImgUrlsRef.current = next;
      return next;
    });
    showToast('Image retirée.');
  };

  const handleCopyForNotebookLm = async (overrideText?: string, overrideTitle?: string) => {
    if (!currentChapter) return;
    const textBody = overrideText || currentChapter.text.slice(0, 14000);
    const title = overrideTitle || `${book.title} — ${currentChapter.title}`;
    const prompt = [
      `Source : ${title} (${book.author})`,
      '',
      'Consigne pour NotebookLM :',
      'Crée une infographie claire ou une carte mentale hiérarchisée (Problématique, Concept central, Applications & Fruits spirituels, Références bibliques clés) à partir du texte ci-dessous.',
      '',
      textBody,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(prompt);
      showToast('Texte prêt ! Collez-le dans NotebookLM puis importez l’image générée ici.');
    } catch {
      showToast('Impossible de copier automatiquement.');
    }
  };

  const formatAnalysisText = (a: BookAnalysis) => {
    const hasImg = Boolean(analysisImgUrls[a.id]);
    return [
      `Source : ${book.title} (${book.author})`,
      a.chapterTitle ? `Section : ${a.chapterTitle}` : '',
      '',
      'IDÉES DE L’AUTEUR',
      a.authorIdeas,
      '',
      'RÉFÉRENCES BIBLIQUES',
      a.bibleReferences,
      '',
      'PISTES & SYNTHÈSE',
      a.aiInsights,
      hasImg ? '\n[Visuel / infographie disponible dans la bibliothèque]' : '',
    ]
      .filter((s) => s !== undefined && s !== '')
      .join('\n');
  };

  const chapterHighlights = useMemo(
    () =>
      annotations
        .filter((a) => a.chapterIndex === chapterIndex && a.type === 'highlight' && a.quote)
        .map((a) => a.quote!),
    [annotations, chapterIndex]
  );

  // Content is strictly sanitized with DOMPurify during parsing (src/lib/epub.ts & src/lib/ebook.ts)
  const renderedHtml = useMemo(() => {
    if (!currentChapter) return '';
    return highlightTextInSanitizedHtml(currentChapter.html, chapterHighlights);
  }, [currentChapter, chapterHighlights]);

  const tocEntries: ParsedTocEntry[] = useMemo(() => {
    if (!parsed) return [];
    if (parsed.toc && parsed.toc.length > 0) return parsed.toc;
    return parsed.chapters.map((ch) => ({
      label: ch.title,
      chapterIndex: ch.index,
      href: ch.href,
      level: 0,
    }));
  }, [parsed]);

  const searchHits = useMemo(() => {
    if (!parsed) return [];
    return searchInBook(parsed.chapters, searchQuery);
  }, [parsed, searchQuery]);

  const overallPercent = parsed
    ? Math.min(
        100,
        Math.round(((chapterIndex + Math.max(0.05, scrollRatio)) / parsed.chapters.length) * 100)
      )
    : 0;

  const remainingMinutes = useMemo(() => {
    if (!currentChapter) return 1;
    const total = estimateReadingMinutes(currentChapter.text);
    return Math.max(1, Math.round(total * (1 - scrollRatio)));
  }, [currentChapter, scrollRatio]);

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
        throw new Error('Ce chapitre ne contient pas assez de texte pour une analyse.');
      }

      const compareChapter = aiKind === 'comparison' ? parsed.chapters[compareIdx] : undefined;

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
  const dimOpacity = Math.max(0, (100 - brightness) / 100) * 0.72;
  const maxContentWidth =
    typoPrefs.contentWidth === 'narrow'
      ? '620px'
      : typoPrefs.contentWidth === 'wide'
        ? '940px'
        : '740px';
  const lineHeightVal =
    LINE_HEIGHT_OPTIONS.find((l) => l.id === typoPrefs.lineHeight)?.value || 1.72;

  return (
    <div className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-[var(--app-bg)]">
      {/* Brightness dim overlay */}
      {dimOpacity > 0.01 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-30 bg-black transition-opacity"
          style={{ opacity: dimOpacity }}
        />
      )}

      {/* Optional Reading Focus Ruler */}
      {focusRuler && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-1/2 z-20 -translate-y-1/2 border-y border-[var(--app-gold)]/45 bg-[var(--app-gold)]/[0.06]"
          style={{ height: `${Math.round(fontSize * 2.5)}px` }}
        />
      )}

      {/* Top HUD bar */}
      {hudVisible && (
        <header className="relative z-40 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--app-border)] bg-[var(--app-surface)] px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-1.5 text-xs font-medium text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)] hover:text-[var(--app-ink)]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">{t.reader.libraryBack}</span>
            </button>
            <span className="text-[var(--app-border-strong)]">/</span>
            <p className="min-w-0 truncate font-serif text-sm font-semibold text-[var(--app-ink)] sm:text-base">
              {book.title}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setAudioOpen((v) => !v)}
              disabled={!currentChapter}
              title={t.reader.audioTitle}
              aria-label={t.reader.audioTitle}
              className={`flex h-9 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs font-semibold disabled:opacity-40 ${
                audioOpen
                  ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)]'
                  : 'text-[var(--app-ink)] hover:bg-[var(--app-surface-muted)]'
              }`}
            >
              <Volume2 className="h-4 w-4" />
              <span className="hidden sm:inline">{t.reader.audioBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen((v) => !v)}
              title="Apparence & mode de lecture"
              aria-label="Apparence et mode de lecture"
              className={`flex h-9 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-semibold ${
                settingsOpen
                  ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)]'
                  : 'text-[var(--app-ink)] hover:bg-[var(--app-surface-muted)]'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span>{t.reader.appearanceBtn}</span>
            </button>
            <button
              type="button"
              onClick={handleAddBookmark}
              disabled={!currentChapter}
              title={t.reader.bookmarkBtn}
              aria-label={t.reader.bookmarkBtn}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)] hover:text-[var(--app-ink)] disabled:opacity-40"
            >
              <Bookmark className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSideTab('ai');
                setSideOpen(true);
              }}
              className="hidden h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--app-accent)] px-3 text-xs font-medium text-[var(--app-accent-fg)] sm:inline-flex"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{t.reader.aiBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => setSideOpen((v) => !v)}
              aria-label={sideOpen ? 'Masquer le panneau' : 'Afficher le panneau'}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)] hover:text-[var(--app-ink)]"
            >
              {sideOpen ? (
                <PanelRightClose className="h-4 w-4" />
              ) : (
                <PanelRightOpen className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* Reader Appearance Popover */}
          {settingsOpen && (
            <div
              className="absolute top-14 right-3 z-50 w-[min(320px,calc(100vw-24px))] space-y-4 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 text-xs shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--app-ink-muted)]">
                  Thème de page
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(['alabaster', 'sepia', 'night'] as ReaderTheme[]).map((themeId) => {
                    const active = readerTheme === themeId;
                    return (
                      <button
                        key={themeId}
                        type="button"
                        onClick={() => handleSavePrefs(themeId, readerFont, fontSize)}
                        className={`flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border text-xs font-medium ${
                          active
                            ? 'border-[var(--app-accent)] ring-1 ring-[var(--app-accent)]'
                            : 'border-[var(--app-border)]'
                        }`}
                        style={{
                          backgroundColor: READER_THEMES[themeId].swatch,
                          color: themeId === 'night' ? '#F2EFEA' : '#1C1917',
                        }}
                      >
                        {READER_THEMES[themeId].label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--app-ink-muted)]">
                  Police & taille
                </p>
                <div className="flex items-center gap-2">
                  <select
                    value={readerFont}
                    onChange={(e) =>
                      handleSavePrefs(readerTheme, e.target.value as ReaderFont, fontSize)
                    }
                    aria-label="Police de lecture"
                    className="min-w-0 flex-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-2 text-xs text-[var(--app-ink)]"
                  >
                    {(Object.entries(READER_FONTS) as [ReaderFont, { label: string }][]).map(
                      ([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      )
                    )}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      handleSavePrefs(readerTheme, readerFont, Math.max(14, fontSize - 1))
                    }
                    className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] font-semibold text-[var(--app-ink)]"
                  >
                    A-
                  </button>
                  <span className="w-9 text-center font-medium tabular-nums text-[var(--app-ink)]">
                    {fontSize}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleSavePrefs(readerTheme, readerFont, Math.min(28, fontSize + 1))
                    }
                    className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] font-semibold text-[var(--app-ink)]"
                  >
                    A+
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[var(--app-ink-muted)]">
                    Interligne
                  </label>
                  <select
                    value={typoPrefs.lineHeight}
                    onChange={(e) =>
                      updateTypoPrefs({ lineHeight: e.target.value as TypoLineHeight })
                    }
                    className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2 py-1.5 text-xs text-[var(--app-ink)]"
                  >
                    {LINE_HEIGHT_OPTIONS.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[var(--app-ink-muted)]">
                    Largeur
                  </label>
                  <select
                    value={typoPrefs.contentWidth}
                    onChange={(e) =>
                      updateTypoPrefs({ contentWidth: e.target.value as TypoContentWidth })
                    }
                    className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2 py-1.5 text-xs text-[var(--app-ink)]"
                  >
                    {CONTENT_WIDTH_OPTIONS.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setReadingMode('paginated')}
                    className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-2.5 text-[11px] font-medium ${
                      readingMode === 'paginated'
                        ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)]'
                        : 'text-[var(--app-ink-muted)]'
                    }`}
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>{t.reader.paginatedMode}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReadingMode('scroll')}
                    className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-2.5 text-[11px] font-medium ${
                      readingMode === 'scroll'
                        ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)]'
                        : 'text-[var(--app-ink-muted)]'
                    }`}
                  >
                    <ScrollText className="h-3.5 w-3.5" />
                    <span>{t.reader.scrollMode}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    updateTypoPrefs({
                      textAlign: typoPrefs.textAlign === 'justify' ? 'left' : 'justify',
                    })
                  }
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 text-[11px] font-medium text-[var(--app-ink)]"
                >
                  {typoPrefs.textAlign === 'justify' ? (
                    <>
                      <AlignJustify className="h-3.5 w-3.5" />
                      <span>Justifié</span>
                    </>
                  ) : (
                    <>
                      <AlignLeft className="h-3.5 w-3.5" />
                      <span>Gauche</span>
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="inline-flex items-center gap-1 font-medium text-[var(--app-ink-muted)]">
                    <Sun className="h-3.5 w-3.5 text-[var(--app-gold)]" />
                    Luminosité
                  </span>
                  <span className="tabular-nums text-[var(--app-ink)]">{brightness}%</span>
                </div>
                <input
                  type="range"
                  min={40}
                  max={100}
                  value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                  aria-label="Luminosité de lecture"
                  className="w-full cursor-pointer accent-[var(--app-accent)]"
                />
              </div>

              <label className="flex min-h-[36px] cursor-pointer items-center justify-between gap-2 border-t border-[var(--app-border)] pt-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--app-ink)]">
                  <Eye className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                  Règle de concentration
                </span>
                <input
                  type="checkbox"
                  checked={focusRuler}
                  onChange={(e) => setFocusRuler(e.target.checked)}
                  className="h-4 w-4 cursor-pointer accent-[var(--app-accent)]"
                />
              </label>
            </div>
          )}
        </header>
      )}

      {/* Optional Book Audio Playback Bar */}
      <BookAudioBar
        open={audioOpen}
        onClose={() => setAudioOpen(false)}
        bookTitle={book.title}
        chapterTitle={currentChapter?.title || ''}
        chapterText={currentChapter?.text || ''}
        language={parsed?.language}
        onChapterFinished={() => {
          if (parsed && chapterIndex < parsed.chapters.length - 1) {
            goToChapter(chapterIndex + 1);
          }
        }}
      />

      {/* Main split body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Reading Area */}
        {loading ? (
          <div className={`flex flex-1 items-center justify-center gap-3 text-sm opacity-70 ${themeStyle.bg} ${themeStyle.text}`}>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Ouverture du livre…</span>
          </div>
        ) : loadError ? (
          <div className={`flex flex-1 items-center justify-center p-4 ${themeStyle.bg} ${themeStyle.text}`}>
            <div className="mx-auto max-w-lg rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-8 text-center">
              <BookOpen className="mx-auto mb-3 h-7 w-7 text-[var(--app-gold)]" />
              <p className="mb-5 text-sm leading-relaxed text-[var(--app-ink-muted)]">
                {loadError}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="app-accent-btn cursor-pointer rounded-lg px-4 py-2 text-xs font-medium"
              >
                {t.reader.libraryBack}
              </button>
            </div>
          </div>
        ) : currentChapter && readingMode === 'paginated' ? (
          /* FRAMED HORIZONTAL PAGINATED READER (Moon+Reader Pro style) */
          <div
            onMouseUp={handleTextSelect}
            onClick={handleReadingTap}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className={`group relative flex min-h-0 flex-1 flex-col overflow-hidden transition-colors select-text ${themeStyle.bg} ${themeStyle.text}`}
          >
            {/* Compact header strip inside reading frame */}
            <div className="mx-auto flex w-full shrink-0 items-center justify-between gap-3 px-5 pt-3 pb-1 text-[11px] opacity-60 sm:px-10" style={{ maxWidth: maxContentWidth }}>
              <span className="truncate font-medium">
                {EBOOK_FORMAT_META[bookFormat].label} · {currentChapter.title}
              </span>
              <span className="shrink-0 tabular-nums">
                {t.reader.pageLabel} {pageIndex + 1}/{totalPages} · ~{remainingMinutes} {t.reader.remainingMin}
              </span>
            </div>

            {/* Selected highlight bar */}
            {selectedQuote && (
              <div
                className="mx-auto w-full shrink-0 px-5 pb-2 sm:px-10"
                style={{ maxWidth: maxContentWidth }}
              >
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border ${themeStyle.border} bg-black/[0.04] px-3 py-2 text-xs`}
                >
                  <span className="max-w-xs truncate italic">
                    « {selectedQuote.slice(0, 75)}
                    {selectedQuote.length > 75 ? '…' : ''} »
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {matchingHighlights.length > 0 && (
                      <button
                        type="button"
                        onClick={handleRemoveMatchingHighlight}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-rose-700 hover:bg-rose-500/25 dark:text-rose-300"
                      >
                        <Eraser className="h-3.5 w-3.5" />
                        <span>Enlever surbrillance</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSideTab('notes');
                        setSideOpen(true);
                      }}
                      className="app-accent-btn inline-flex cursor-pointer items-center gap-1.5 rounded px-2.5 py-1"
                    >
                      <Highlighter className="h-3.5 w-3.5" />
                      <span>Surligner / Annoter</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Viewport clip box strictly bounded inside screen */}
            <div className="relative flex min-h-0 flex-1 items-center justify-center px-5 py-2 sm:px-10 sm:py-4">
              {/* Desktop hover Prev arrow */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  stepPage(-1);
                }}
                disabled={chapterIndex <= 0 && pageIndex <= 0}
                aria-label={t.reader.prev}
                className="absolute left-1.5 top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[var(--app-border)]/70 bg-[var(--app-surface)]/80 opacity-0 shadow-sm backdrop-blur-xs transition-opacity group-hover:opacity-90 disabled:pointer-events-none disabled:opacity-0 sm:flex"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>

              <div
                ref={pageClipRef}
                className="h-full w-full overflow-hidden"
                style={{ maxWidth: maxContentWidth }}
              >
                <div
                  ref={columnTrackRef}
                  className="reading-prose"
                  style={{
                    height: `${clipBox.height}px`,
                    width: `${clipBox.width}px`,
                    columnWidth: `${clipBox.width}px`,
                    columnGap: `${COLUMN_GAP}px`,
                    columnFill: 'auto',
                    fontFamily: READER_FONTS[readerFont].css,
                    fontSize: `${fontSize}px`,
                    lineHeight: lineHeightVal,
                    textAlign: typoPrefs.textAlign,
                    transform: `translateX(-${pageIndex * (clipBox.width + COLUMN_GAP)}px)`,
                    transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  <h1 className="mt-0 mb-5 font-serif text-2xl font-medium leading-tight sm:text-3xl">
                    {currentChapter.title}
                  </h1>
                  <div
                    // HTML is strictly sanitized with DOMPurify inside parseEbookBuffer()
                    dangerouslySetInnerHTML={{ __html: renderedHtml }}
                  />
                </div>
              </div>

              {/* Desktop hover Next arrow */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  stepPage(1);
                }}
                disabled={
                  Boolean(parsed) &&
                  chapterIndex >= parsed!.chapters.length - 1 &&
                  pageIndex >= totalPages - 1
                }
                aria-label={t.reader.next}
                className="absolute right-1.5 top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[var(--app-border)]/70 bg-[var(--app-surface)]/80 opacity-0 shadow-sm backdrop-blur-xs transition-opacity group-hover:opacity-90 disabled:pointer-events-none disabled:opacity-0 sm:flex"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>

            {/* Subtle frame bottom micro-bar when HUD is hidden */}
            {!hudVisible && (
              <div
                className="mx-auto flex w-full shrink-0 items-center justify-between px-5 pb-2.5 text-[10px] opacity-55 sm:px-10"
                style={{ maxWidth: maxContentWidth }}
              >
                <span className="truncate">{t.reader.tapHint}</span>
                <span className="shrink-0 tabular-nums">
                  {overallPercent}%
                </span>
              </div>
            )}
          </div>
        ) : currentChapter ? (
          /* CONTINUOUS VERTICAL SCROLL MODE (optional via Aa menu) */
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            onMouseUp={handleTextSelect}
            onClick={handleReadingTap}
            className={`flex-1 overflow-y-auto transition-colors ${themeStyle.bg} ${themeStyle.text}`}
          >
            <div
              className="mx-auto w-full max-w-full overflow-x-hidden px-5 py-7 sm:px-12 sm:py-10"
              style={{ maxWidth: maxContentWidth }}
            >
              {selectedQuote && (
                <div
                  className={`mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border ${themeStyle.border} bg-black/[0.04] p-3 text-xs`}
                >
                  <span className="max-w-sm truncate italic">
                    « {selectedQuote.slice(0, 90)}
                    {selectedQuote.length > 90 ? '…' : ''} »
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {matchingHighlights.length > 0 && (
                      <button
                        type="button"
                        onClick={handleRemoveMatchingHighlight}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-rose-700 hover:bg-rose-500/25 dark:text-rose-300"
                      >
                        <Eraser className="h-3.5 w-3.5" />
                        <span>Enlever surbrillance</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSideTab('notes');
                        setSideOpen(true);
                      }}
                      className="app-accent-btn inline-flex cursor-pointer items-center gap-1.5 rounded px-3 py-1.5"
                    >
                      <Highlighter className="h-3.5 w-3.5" />
                      <span>Surligner / Annoter</span>
                    </button>
                  </div>
                </div>
              )}

              <p className="mb-2 text-xs tabular-nums opacity-55">
                {EBOOK_FORMAT_META[bookFormat].label} · Section {chapterIndex + 1} /{' '}
                {parsed!.chapters.length} · ~{remainingMinutes} {t.reader.remainingMin}
              </p>
              <h1 className="mb-8 font-serif text-3xl font-medium leading-tight sm:text-4xl">
                {currentChapter.title}
              </h1>

              <div
                className="reading-prose max-w-full overflow-x-hidden break-words"
                style={{
                  fontFamily: READER_FONTS[readerFont].css,
                  fontSize: `${fontSize}px`,
                  lineHeight: lineHeightVal,
                  textAlign: typoPrefs.textAlign,
                }}
                // HTML has been strictly sanitized via DOMPurify inside parseEbookBuffer()
                dangerouslySetInnerHTML={{ __html: renderedHtml }}
              />

              <div
                className={`mt-14 flex items-center justify-between gap-4 border-t pt-6 pb-8 ${themeStyle.border}`}
              >
                <button
                  type="button"
                  onClick={() => goToChapter(chapterIndex - 1)}
                  disabled={chapterIndex <= 0}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 text-sm font-medium disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>{t.reader.prev}</span>
                </button>
                <span className="text-xs tabular-nums opacity-60">
                  {t.reader.pageLabel} {pageIndex + 1}/{totalPages} · {overallPercent}%
                </span>
                <button
                  type="button"
                  onClick={() => goToChapter(chapterIndex + 1)}
                  disabled={chapterIndex >= parsed!.chapters.length - 1}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 text-sm font-medium disabled:opacity-35"
                >
                  <span>{t.reader.next}</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Side panel */}
        {sideOpen && parsed && (
          <>
            <div
              className="fixed inset-0 top-14 z-40 bg-black/35 md:hidden"
              onClick={() => setSideOpen(false)}
            />
            <aside className="flex min-h-0 w-full max-w-[390px] shrink-0 flex-col border-l border-[var(--app-border)] bg-[var(--app-surface)] max-md:fixed max-md:inset-y-14 max-md:right-0 max-md:z-50 max-md:shadow-2xl">
              <div className="flex border-b border-[var(--app-border)] px-2">
                {(
                  [
                    ['toc', t.reader.chaptersTab],
                    ['search', t.reader.searchTab],
                    ['notes', t.reader.notesTab],
                    ['ai', t.reader.aiTab],
                  ] as [SideTab, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSideTab(id)}
                    className={`flex-1 cursor-pointer whitespace-nowrap border-b-2 py-3 text-xs font-medium transition-colors ${
                      sideTab === id
                        ? 'border-[var(--app-accent)] text-[var(--app-accent)]'
                        : 'border-transparent text-[var(--app-ink-muted)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-4">
                {sideTab === 'toc' && (
                  <div className="space-y-1">
                    {tocEntries.map((entry, idx) => {
                      const indent = Math.min(3, entry.level || 0);
                      const isActive = entry.chapterIndex === chapterIndex;
                      return (
                        <button
                          key={`${entry.chapterIndex}-${entry.anchor || ''}-${idx}`}
                          type="button"
                          onClick={() => {
                            goToChapter(entry.chapterIndex, entry.anchor);
                            if (window.innerWidth < 768) setSideOpen(false);
                          }}
                          style={{ paddingLeft: `${12 + indent * 14}px` }}
                          className={`w-full cursor-pointer rounded-lg py-2.5 pr-3 text-left text-xs leading-snug transition-colors ${
                            isActive
                              ? 'bg-[var(--app-accent-soft)] font-semibold text-[var(--app-accent)]'
                              : 'text-[var(--app-ink)]/85 hover:bg-[var(--app-surface-muted)]'
                          }`}
                        >
                          {indent === 0 && (
                            <span className="mr-1.5 tabular-nums opacity-55">
                              {entry.chapterIndex + 1}.
                            </span>
                          )}
                          {entry.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {sideTab === 'search' && (
                  <div className="space-y-3">
                    <div className="relative">
                      <Search className="absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--app-ink-muted)]" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Rechercher dans le livre…"
                        className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] py-2 pr-3 pl-9 text-xs text-[var(--app-ink)]"
                      />
                    </div>
                    {searchQuery.trim().length >= 2 && searchHits.length === 0 && (
                      <p className="py-4 text-center text-xs text-[var(--app-ink-muted)]">
                        Aucune occurrence trouvée.
                      </p>
                    )}
                    <div className="space-y-2">
                      {searchHits.map((hit) => (
                        <button
                          key={hit.chapterIndex}
                          type="button"
                          onClick={() => {
                            goToChapter(hit.chapterIndex);
                            if (window.innerWidth < 768) setSideOpen(false);
                          }}
                          className="w-full cursor-pointer rounded-lg border border-[var(--app-border)] p-3 text-left hover:border-[var(--app-accent)]"
                        >
                          <p className="text-xs font-medium text-[var(--app-ink)]">
                            {hit.chapterTitle} ({hit.count})
                          </p>
                          <p className="mt-1 text-[11px] leading-relaxed text-[var(--app-ink-muted)]">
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
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <select
                          value={hlColor}
                          onChange={(e) => setHlColor(e.target.value as HighlightColor)}
                          className="rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2 py-1 text-xs text-[var(--app-ink)]"
                        >
                          <option value="amber">Ambre</option>
                          <option value="sage">Sauge</option>
                          <option value="slate">Ardoise</option>
                        </select>
                        <div className="flex items-center gap-1.5">
                          {matchingHighlights.length > 0 && (
                            <button
                              type="button"
                              onClick={handleRemoveMatchingHighlight}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-500/40 px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                            >
                              <Eraser className="h-3.5 w-3.5" />
                              <span>Enlever surbrillance</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              handleSaveHighlight();
                              setNotePreview(false);
                            }}
                            disabled={!selectedQuote.trim() && !noteText.trim()}
                            className="app-accent-btn cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-40"
                          >
                            {t.common.save}
                          </button>
                        </div>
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
                                {ann.type === 'bookmark' ? `${t.reader.bookmarkBtn} · ` : ''}
                                {ann.chapterTitle}
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await removeBookAnnotation(book.id, ann.id);
                                  setAnnotations((prev) => prev.filter((a) => a.id !== ann.id));
                                }}
                                aria-label={t.common.deleteLabel}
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
                    <NotebookLmPanel
                      bookId={book.id}
                      bookTitle={book.title}
                      onOpenLightbox={(src, caption) => setLightboxImg({ src, caption })}
                      onNotify={showToast}
                    />
                    <div className="space-y-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3.5">
                      <p className="text-[11px] leading-relaxed text-[var(--app-ink-muted)]">
                        Étude structurée et visuelle. Utilisez{' '}
                        <strong>Copier pour NotebookLM</strong> puis importez votre infographie ou
                        carte mentale ci-dessous.
                      </p>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--app-ink)]">
                          Type d’analyse
                        </label>
                        <select
                          value={aiKind}
                          onChange={(e) => setAiKind(e.target.value as BookAnalysisKind)}
                          className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-2 text-xs text-[var(--app-ink)]"
                        >
                          {(
                            Object.entries(ANALYSIS_KIND_LABELS) as [BookAnalysisKind, string][]
                          ).map(([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </div>

                      {aiKind === 'comparison' && (
                        <div>
                          <label className="mb-1 block text-xs font-medium text-[var(--app-ink)]">
                            Comparer avec
                          </label>
                          <select
                            value={compareIdx}
                            onChange={(e) => setCompareIdx(Number(e.target.value))}
                            className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-2 text-xs text-[var(--app-ink)]"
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
                        className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-2 text-xs text-[var(--app-ink)]"
                      />

                      <button
                        type="button"
                        onClick={handleRunAiAnalysis}
                        disabled={aiBusy}
                        className="app-accent-btn inline-flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg text-xs font-semibold disabled:opacity-60"
                      >
                        {aiBusy ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>Analyse en cours…</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>Lancer l’analyse</span>
                          </>
                        )}
                      </button>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => handleCopyForNotebookLm()}
                          className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[var(--app-accent)] hover:underline"
                        >
                          <Copy className="h-3 w-3" />
                          <span>Copier pour NotebookLM</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleTurnIntoGoal}
                          className="cursor-pointer text-[11px] font-medium text-[var(--app-gold)] hover:underline"
                        >
                          Convertir en objectif
                        </button>
                      </div>
                    </div>

                    {aiError && (
                      <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">{aiError}</p>
                    )}

                    {analyses.length > 0 && (
                      <div className="flex items-center justify-between">
                        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--app-ink-muted)]">
                          {analyses.length} analyse{analyses.length > 1 ? 's' : ''} enregistrée
                          {analyses.length > 1 ? 's' : ''}
                        </p>
                        <TypographyPopoverButton compact />
                      </div>
                    )}

                    {analyses.map((a) => {
                      const imgUrl = analysisImgUrls[a.id];
                      const isVisualKind = a.kind === 'infographic' || a.kind === 'mindmap';
                      return (
                        <article
                          key={a.id}
                          onPaste={(e) => {
                            const items = Array.from(e.clipboardData?.items || []);
                            const imgItem = items.find((i) => i.type.startsWith('image/'));
                            if (imgItem) {
                              e.preventDefault();
                              handleUploadAnalysisImage(a.id, imgItem.getAsFile());
                            }
                          }}
                          className="space-y-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-serif text-base font-semibold text-[var(--app-ink)]">
                                {ANALYSIS_KIND_LABELS[a.kind]}
                              </p>
                              {a.chapterTitle && (
                                <p className="truncate text-[11px] text-[var(--app-ink-muted)]">
                                  {a.chapterTitle}
                                </p>
                              )}
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setPrintAnalysisDoc({
                                    title: ANALYSIS_KIND_LABELS[a.kind],
                                    subtitle: `${book.title}${a.chapterTitle ? ` · ${a.chapterTitle}` : ''}`,
                                    categoryLabel: 'Analyse livre',
                                    dateLabel: typeof a.createdAt === 'string' ? a.createdAt.slice(0, 10) : undefined,
                                    sections: [
                                      ...(a.authorIdeas
                                        ? [{ heading: 'Idées de l’auteur', content: a.authorIdeas }]
                                        : []),
                                      ...(a.bibleReferences
                                        ? [{ heading: 'Références bibliques', content: a.bibleReferences }]
                                        : []),
                                      ...(a.aiInsights
                                        ? [{ heading: 'Analyse & pistes', content: a.aiInsights }]
                                        : []),
                                    ],
                                  })
                                }
                                title="Plein écran / PDF / Image"
                                className="cursor-pointer rounded p-1 text-[var(--app-ink-muted)] hover:text-[var(--app-accent)]"
                              >
                                <Maximize2 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await removeBookAnalysis(book.id, a.id);
                                  await deleteVisualImage(bookAnalysisImageKey(a.id));
                                  setAnalyses((prev) => prev.filter((item) => item.id !== a.id));
                                }}
                                aria-label={t.common.deleteLabel}
                                className="cursor-pointer p-1 text-[var(--app-ink-muted)] hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <div
                            className={`space-y-2 rounded-xl border ${
                              imgUrl
                                ? 'border-[var(--app-border)] bg-[var(--app-bg)]/60 p-2'
                                : 'border-dashed border-[var(--app-border)] bg-[var(--app-bg)]/50 p-3'
                            }`}
                          >
                            <input
                              ref={(el) => {
                                fileInputsRef.current[a.id] = el;
                              }}
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e: ChangeEvent<HTMLInputElement>) => {
                                const file = e.target.files?.[0] || null;
                                e.target.value = '';
                                handleUploadAnalysisImage(a.id, file);
                              }}
                            />
                            {imgUrl ? (
                              <div className="space-y-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLightboxImg({
                                      src: imgUrl,
                                      caption: `${ANALYSIS_KIND_LABELS[a.kind]} · ${a.chapterTitle || book.title}`,
                                    })
                                  }
                                  className="block w-full cursor-zoom-in overflow-hidden rounded-lg bg-white"
                                >
                                  <img
                                    src={imgUrl}
                                    alt={ANALYSIS_KIND_LABELS[a.kind]}
                                    className="max-h-64 w-full object-contain"
                                  />
                                </button>
                                <div className="flex items-center justify-between gap-2 px-1 text-[11px]">
                                  <button
                                    type="button"
                                    disabled={uploadingImgFor === a.id}
                                    onClick={() => fileInputsRef.current[a.id]?.click()}
                                    className="cursor-pointer font-medium text-[var(--app-accent)] hover:underline"
                                  >
                                    Remplacer l’image
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteAnalysisImage(a.id)}
                                    className="cursor-pointer text-[var(--app-ink-muted)] hover:text-red-600"
                                  >
                                    Retirer
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[11px] text-[var(--app-ink-muted)]">
                                  {isVisualKind
                                    ? 'Visuel infographie / carte mentale (import ou coller)'
                                    : 'Image de synthèse optionnelle'}
                                </span>
                                <button
                                  type="button"
                                  disabled={uploadingImgFor === a.id}
                                  onClick={() => fileInputsRef.current[a.id]?.click()}
                                  className="inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 text-[11px] font-semibold text-[var(--app-ink)] hover:border-[var(--app-accent)]"
                                >
                                  {uploadingImgFor === a.id ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <ImagePlus className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                                  )}
                                  <span>Ajouter image</span>
                                </button>
                              </div>
                            )}
                          </div>

                          <div
                            className={
                              isVisualKind
                                ? 'rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)]/55 p-3'
                                : ''
                            }
                          >
                            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--app-gold)]">
                              Idées de l’auteur
                            </p>
                            <MarkdownText text={a.authorIdeas} compact autoStructure />
                          </div>

                          <div
                            className={
                              isVisualKind
                                ? 'rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)]/55 p-3'
                                : 'border-t border-[var(--app-border)] pt-2.5'
                            }
                          >
                            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--app-accent)]">
                              Références bibliques
                            </p>
                            <MarkdownText text={a.bibleReferences} compact autoStructure />
                          </div>

                          <div
                            className={
                              isVisualKind
                                ? 'rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)]/55 p-3'
                                : 'border-t border-[var(--app-border)] pt-2.5'
                            }
                          >
                            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--app-ink-muted)]">
                              Analyse & pistes proposées
                            </p>
                            <MarkdownText text={a.aiInsights} compact autoStructure />
                          </div>

                          <AiContentActions
                            compact
                            title={`${ANALYSIS_KIND_LABELS[a.kind]} — ${a.chapterTitle || book.title}`}
                            sourceLabel={book.title}
                            content={formatAnalysisText(a)}
                            onBeforeSend={(target) => {
                              if (target === 'preaching' && onSendToPreaching) {
                                // Handled via universal handoff bus too; close reader cleanly
                              }
                              onClose();
                            }}
                            extraActions={
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyForNotebookLm(
                                    `${a.authorIdeas}\n\n${a.bibleReferences}\n\n${a.aiInsights}`,
                                    `${book.title} — ${ANALYSIS_KIND_LABELS[a.kind]}`
                                  )
                                }
                                className="inline-flex min-h-[30px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 text-[11px] font-medium text-[var(--app-ink)]"
                              >
                                <Copy className="h-3 w-3" />
                                <span>NotebookLM</span>
                              </button>
                            }
                          />
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            </aside>
          </>
        )}
      </div>

      {/* Bottom Scrubber & Page HUD */}
      {hudVisible && parsed && (
        <footer className="relative z-40 flex h-12 shrink-0 items-center gap-2.5 border-t border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs sm:px-5">
          <button
            type="button"
            onClick={() => stepPage(-1)}
            disabled={chapterIndex <= 0 && pageIndex <= 0}
            aria-label={t.reader.prev}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--app-ink)] hover:bg-[var(--app-surface-muted)] disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <input
            type="range"
            min={0}
            max={Math.max(0, parsed.chapters.length - 1)}
            value={chapterIndex}
            onChange={(e) => goToChapter(Number(e.target.value))}
            aria-label="Aller à une section du livre"
            className="min-w-0 flex-1 cursor-pointer accent-[var(--app-accent)]"
          />

          <span className="shrink-0 text-[11px] font-medium tabular-nums text-[var(--app-ink-muted)]">
            {chapterIndex + 1}/{parsed.chapters.length} · P.{pageIndex + 1}/{totalPages} ·{' '}
            {overallPercent}%
          </span>

          <button
            type="button"
            onClick={() => stepPage(1)}
            disabled={chapterIndex >= parsed.chapters.length - 1 && pageIndex >= totalPages - 1}
            aria-label={t.reader.next}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--app-ink)] hover:bg-[var(--app-surface-muted)] disabled:opacity-35"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </footer>
      )}

      {/* Visual Image Lightbox */}
      {lightboxImg && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/88 p-4"
          onClick={() => setLightboxImg(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImg(null)}
            aria-label="Fermer l’aperçu"
            className="absolute top-4 right-4 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxImg.src}
            alt={lightboxImg.caption}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[82vh] max-w-[94vw] rounded-xl bg-white object-contain p-1 shadow-2xl"
          />
          <p className="mt-3 text-center text-xs font-medium text-white/85">
            {lightboxImg.caption}
          </p>
        </div>
      )}

      <NoteFullscreenPrintModal
        open={Boolean(printAnalysisDoc)}
        onClose={() => setPrintAnalysisDoc(null)}
        doc={printAnalysisDoc}
      />
    </div>
  );
}

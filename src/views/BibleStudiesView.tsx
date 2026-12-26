import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookMarked,
  BookOpen,
  BookOpenCheck,
  Compass,
  Copy,
  Download,
  ExternalLink,
  Feather,
  Flame,
  HeartHandshake,
  Layers,
  Link2,
  Loader2,
  Maximize2,
  Mic,
  Plus,
  Search,
  Sparkles,
  Tag,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { AiContentActions } from '../components/AiContentActions';
import { BibleStudySheet, type BibleStudyData } from '../components/BibleStudySheet';
import { BibleVersePickerModal } from '../components/BibleVersePickerModal';
import {
  FormattedNoteToolbar,
  TypographyPopoverButton,
} from '../components/FormattedNoteToolbar';
import { MarkdownText } from '../components/MarkdownText';
import { NoteFullscreenPrintModal } from '../components/NoteFullscreenPrintModal';
import { useLanguage } from '../context/LanguageContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useBackOverlay } from '../lib/backNavigation';
import { loadBibleData } from '../lib/bible';
import { EXTRAS_UPDATED_EVENT } from '../lib/extrasEvents';
import {
  createEmptyBibleStudy,
  exportBibleStudyMarkdown,
  loadBibleStudies,
  parseBibleReferenceString,
  saveBibleStudies,
  type BibleStudyNotebook,
  type BibleStudyStatus,
  type CollectedStudySource,
  type StudySourceSection,
} from '../lib/bibleStudies';
import {
  findOfflineThemeCrossRefs,
  findOfflineVerseCrossRefs,
  getOfflineThemeSuggestions,
} from '../lib/crossRefs';
import {
  listMySwordModules,
  loadMySwordEntries,
  lookupCommentsForChapter,
  searchDictEntries,
  type MySwordCommentEntry,
  type MySwordDictEntry,
  type MySwordModuleMeta,
} from '../lib/mysword';
import { formatVerseInsertSnippet } from '../lib/handoff';
import type { ExportableNoteDocument } from '../lib/noteExport';
import { loadAllStrongsEntries, searchStrongsEntries } from '../lib/strongs';
import type { ParsedBibleData, StrongLexiconEntry, VerseHandoff } from '../lib/types';

interface BibleStudiesViewProps {
  pendingVerse?: VerseHandoff | null;
  onConsumePendingVerse?: () => void;
  onSendToPreaching?: (payload: VerseHandoff) => void;
  onOpenBibleRef?: (bookNumber: number, chapter: number, verse?: number) => void;
}

type StudyWorkspaceTab = 'inductive' | 'crossRefs' | 'sources' | 'ai';

interface AppSourceCandidate {
  id: string;
  section: StudySourceSection;
  sectionLabel: string;
  title: string;
  reference?: string;
  excerpt: string;
  date?: string;
}

export function BibleStudiesView({
  pendingVerse,
  onConsumePendingVerse,
  onSendToPreaching,
  onOpenBibleRef,
}: BibleStudiesViewProps) {
  const { t, language } = useLanguage();
  const {
    bibles,
    bibleNotes,
    sermons,
    sermonNotes,
    books,
    dialogues,
    divineInstructions,
    prayers,
    testimonies,
    gratitude,
    meditations,
    affirmations,
    goals,
    loadBookAnnotations,
    loadBookAnalyses,
    saveGoal,
    showToast,
  } = useWorkspace();

  const [studies, setStudies] = useState<BibleStudyNotebook[]>(() => loadBibleStudies());
  const [selectedId, setSelectedId] = useState<string | null>(() => loadBibleStudies()[0]?.id || null);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  const [searchListQuery, setSearchListQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | BibleStudyStatus>('all');
  const [workspaceTab, setWorkspaceTab] = useState<StudyWorkspaceTab>('inductive');

  const [pickerTarget, setPickerTarget] = useState<
    'header' | 'observation' | 'interpretation' | 'application' | 'prayer' | 'freeNotes' | null
  >(null);
  const [printStudyOpen, setPrintStudyOpen] = useState(false);

  useBackOverlay('studies-verse-picker', pickerTarget !== null, 80, () => setPickerTarget(null));
  useBackOverlay('studies-mobile-detail', mobileShowDetail, 45, () => setMobileShowDetail(false));
  const [tagDraft, setTagDraft] = useState('');
  const [notesPreview, setNotesPreview] = useState(false);
  const [fieldPreviews, setFieldPreviews] = useState<Record<string, boolean>>({});
  const freeNotesRef = useRef<HTMLTextAreaElement | null>(null);
  const observationRef = useRef<HTMLTextAreaElement | null>(null);
  const interpretationRef = useRef<HTMLTextAreaElement | null>(null);
  const applicationRef = useRef<HTMLTextAreaElement | null>(null);
  const prayerRef = useRef<HTMLTextAreaElement | null>(null);

  const toggleFieldPreview = (key: string) =>
    setFieldPreviews((prev) => ({ ...prev, [key]: !prev[key] }));

  const insertSnippetIntoField = (
    field: 'observation' | 'interpretation' | 'application' | 'prayer' | 'freeNotes',
    snippet: string
  ) => {
    if (!selectedStudy || !snippet) return;
    const refMap = {
      observation: observationRef,
      interpretation: interpretationRef,
      application: applicationRef,
      prayer: prayerRef,
      freeNotes: freeNotesRef,
    };
    const current = selectedStudy[field] || '';
    const el = refMap[field].current;
    if (el && typeof el.selectionStart === 'number') {
      const s = el.selectionStart;
      const e = el.selectionEnd ?? s;
      const before = current.slice(0, s);
      const after = current.slice(e);
      const sepBefore = before && !before.endsWith('\n') && !before.endsWith(' ') ? '\n' : '';
      const sepAfter = after && !after.startsWith('\n') && !after.startsWith(' ') ? '\n' : '';
      updateSelected({ [field]: `${before}${sepBefore}${snippet}${sepAfter}${after}` });
    } else {
      const sep = current && !current.endsWith('\n') ? '\n\n' : '';
      updateSelected({ [field]: `${current}${sep}${snippet}` });
    }
    showToast('Verset cliquable inséré.');
  };

  // Offline Bible data for verse text lookup & enriched cross-references
  const [primaryBible, setPrimaryBible] = useState<ParsedBibleData | null>(null);
  const [crossThemeQuery, setCrossThemeQuery] = useState('');

  // MySword + Strong's search inside References & Dico tab
  const [mySwordModules, setMySwordModules] = useState<MySwordModuleMeta[]>([]);
  const [dictQuery, setDictQuery] = useState('');
  const [dictHits, setDictHits] = useState<Array<{ moduleTitle: string; word: string; data: string }>>([]);
  const [commentHits, setCommentHits] = useState<Array<{ moduleTitle: string; verseRange: string; data: string }>>([]);
  const [strongHits, setStrongHits] = useState<StrongLexiconEntry[]>([]);
  const [searchingLexicon, setSearchingLexicon] = useState(false);

  // App-wide source collector state (lazy-loaded book notes & analyses)
  const [bookExtraSources, setBookExtraSources] = useState<AppSourceCandidate[]>([]);
  const [loadingBookSources, setLoadingBookSources] = useState(false);
  const [sourceSectionFilter, setSourceSectionFilter] = useState<'all' | StudySourceSection>('all');
  const [sourceSearchQuery, setSourceSearchQuery] = useState('');

  // AI study bridge so user can copy structured AI output into the notebook
  const [latestAiStudy, setLatestAiStudy] = useState<BibleStudyData | null>(null);

  const selectedStudy = useMemo(
    () => studies.find((s) => s.id === selectedId) || null,
    [studies, selectedId]
  );

  const persistStudies = useCallback((next: BibleStudyNotebook[]) => {
    setStudies(next);
    saveBibleStudies(next);
  }, []);

  useEffect(() => {
    const syncStudies = () => setStudies(loadBibleStudies());
    window.addEventListener(EXTRAS_UPDATED_EVENT, syncStudies);
    return () => window.removeEventListener(EXTRAS_UPDATED_EVENT, syncStudies);
  }, []);

  const updateSelected = useCallback(
    (patch: Partial<BibleStudyNotebook>) => {
      if (!selectedId) return;
      const now = new Date().toISOString();
      setStudies((prev) => {
        const next = prev
          .map((s) => (s.id === selectedId ? { ...s, ...patch, updatedAt: now } : s))
          .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
        saveBibleStudies(next);
        return next;
      });
    },
    [selectedId]
  );

  // Receive content/verse handoffs from AI results, Bible, or Library
  useEffect(() => {
    if (!pendingVerse) return;
    const parsedRef = parseBibleReferenceString(pendingVerse.reference);
    const looksLikeAiNote =
      pendingVerse.text.length > 550 ||
      Boolean(pendingVerse.versionName?.toLowerCase().includes('ia')) ||
      pendingVerse.text.includes('##') ||
      pendingVerse.text.includes('IDÉES DE L’AUTEUR');
    const nb = createEmptyBibleStudy({
      title: pendingVerse.reference.slice(0, 140),
      reference: parsedRef ? pendingVerse.reference : '',
      theme: pendingVerse.versionName || '',
      passageText: looksLikeAiNote ? '' : pendingVerse.text,
      freeNotes: looksLikeAiNote ? pendingVerse.text : '',
      bookNumber: parsedRef?.bookNumber,
      chapter: parsedRef?.chapter,
      verseStart: parsedRef?.verseStart,
      verseEnd: parsedRef?.verseEnd,
      collectedSources: looksLikeAiNote
        ? [
            {
              id: `handoff_${Date.now()}`,
              section: 'bookAnalysis',
              sectionLabel: pendingVerse.versionName || 'Analyse IA',
              title: pendingVerse.reference,
              reference: pendingVerse.versionName,
              excerpt: pendingVerse.text.slice(0, 800),
              addedAt: new Date().toISOString(),
            },
          ]
        : [],
    });
    setStudies((prev) => {
      const next = [nb, ...prev];
      saveBibleStudies(next);
      return next;
    });
    setSelectedId(nb.id);
    setWorkspaceTab('inductive');
    setMobileShowDetail(true);
    showToast(
      language === 'mg'
        ? `Nampidirina tao amin’ny Fandalinana Baiboly (${pendingVerse.reference}).`
        : `Nouvelle étude créée depuis « ${pendingVerse.reference} ».`
    );
    onConsumePendingVerse?.();
  }, [pendingVerse, onConsumePendingVerse, showToast, language]);

  // Load favorite/first local Bible for text resolution & cross-refs
  useEffect(() => {
    if (bibles.length === 0) {
      setPrimaryBible(null);
      return;
    }
    const fav = bibles.find((b) => b.isFavorite) || bibles[0];
    let active = true;
    loadBibleData(fav.id)
      .then((data) => {
        if (active) setPrimaryBible(data);
      })
      .catch(() => {
        if (active) setPrimaryBible(null);
      });
    return () => {
      active = false;
    };
  }, [bibles]);

  // Load MySword module headers
  useEffect(() => {
    let active = true;
    listMySwordModules()
      .then((mods) => {
        if (active) setMySwordModules(mods);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Load book annotations & analyses when user opens Collecter tab
  useEffect(() => {
    if (workspaceTab !== 'sources' || books.length === 0) return;
    let active = true;
    setLoadingBookSources(true);
    (async () => {
      const collected: AppSourceCandidate[] = [];
      for (const bk of books.slice(0, 25)) {
        try {
          const [anns, anls] = await Promise.all([
            loadBookAnnotations(bk.id),
            loadBookAnalyses(bk.id),
          ]);
          for (const a of anns) {
            const excerpt = [a.quote ? `« ${a.quote} »` : '', a.note || ''].filter(Boolean).join(' — ');
            if (!excerpt.trim()) continue;
            collected.push({
              id: `bookann_${a.id}`,
              section: 'bookNote',
              sectionLabel: language === 'mg' ? 'Naoty boky' : 'Note de livre',
              title: `${bk.title} · ${a.chapterTitle}`,
              reference: bk.author,
              excerpt: excerpt.slice(0, 500),
            });
          }
          for (const an of anls) {
            const excerpt = [an.authorIdeas, an.bibleReferences, an.aiInsights]
              .filter(Boolean)
              .join('\n');
            if (!excerpt.trim()) continue;
            collected.push({
              id: `bookanl_${an.id}`,
              section: 'bookAnalysis',
              sectionLabel: language === 'mg' ? 'Fanadihadiana boky' : 'Analyse de livre',
              title: `${bk.title}${an.chapterTitle ? ` · ${an.chapterTitle}` : ''}`,
              reference: bk.author,
              excerpt: excerpt.slice(0, 600),
            });
          }
        } catch {
          // ignore book read failures
        }
      }
      if (active) {
        setBookExtraSources(collected);
        setLoadingBookSources(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [workspaceTab, books, loadBookAnnotations, loadBookAnalyses, language]);

  // Automatic MySword commentary lookup whenever selected reference changes
  useEffect(() => {
    if (workspaceTab !== 'crossRefs' || !selectedStudy?.reference) {
      setCommentHits([]);
      return;
    }
    const parsedRef = parseBibleReferenceString(selectedStudy.reference);
    if (!parsedRef) {
      setCommentHits([]);
      return;
    }
    const cmtMods = mySwordModules.filter((m) => m.kind === 'commentary' && !m.hasImages);
    if (cmtMods.length === 0) {
      setCommentHits([]);
      return;
    }
    let active = true;
    (async () => {
      const results: Array<{ moduleTitle: string; verseRange: string; data: string }> = [];
      for (const mod of cmtMods.slice(0, 4)) {
        try {
          const entries = await loadMySwordEntries<MySwordCommentEntry[]>(mod.id);
          if (!entries || !active) continue;
          const matches = lookupCommentsForChapter(entries, parsedRef.bookNumber, parsedRef.chapter);
          for (const m of matches) {
            if (
              parsedRef.verseStart &&
              (m.toVerse < parsedRef.verseStart || m.fromVerse > (parsedRef.verseEnd || parsedRef.verseStart))
            ) {
              continue;
            }
            const cleanText = m.data.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
            if (!cleanText) continue;
            results.push({
              moduleTitle: mod.abbreviation || mod.title,
              verseRange:
                m.fromVerse === 0
                  ? `${parsedRef.bookName} ${parsedRef.chapter}`
                  : m.toVerse > m.fromVerse
                    ? `v.${m.fromVerse}-${m.toVerse}`
                    : `v.${m.fromVerse}`,
              data: cleanText.slice(0, 650),
            });
            if (results.length >= 12) break;
          }
        } catch {
          // ignore
        }
      }
      if (active) setCommentHits(results);
    })();
    return () => {
      active = false;
    };
  }, [workspaceTab, selectedStudy?.reference, mySwordModules]);

  const handleSearchLexicons = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? dictQuery).trim();
    if (q.length < 2) return;
    setSearchingLexicon(true);
    try {
      const dictMods = mySwordModules.filter((m) => m.kind === 'dictionary');
      const dHits: Array<{ moduleTitle: string; word: string; data: string }> = [];
      for (const mod of dictMods.slice(0, 4)) {
        const entries = await loadMySwordEntries<MySwordDictEntry[]>(mod.id);
        if (!entries) continue;
        const found = searchDictEntries(entries, q, 6);
        for (const f of found) {
          dHits.push({
            moduleTitle: mod.abbreviation || mod.title,
            word: f.word,
            data: f.data.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 450),
          });
        }
      }
      setDictHits(dHits.slice(0, 14));

      const strongs = await loadAllStrongsEntries().catch(() => []);
      setStrongHits(strongs.length > 0 ? searchStrongsEntries(strongs, q, 10) : []);
    } finally {
      setSearchingLexicon(false);
    }
  };

  const handleCreateStudy = () => {
    const created = createEmptyBibleStudy({
      title: language === 'mg' ? 'Fandalinana vaovao' : 'Nouvelle étude biblique',
      status: 'in_progress',
    });
    persistStudies([created, ...studies]);
    setSelectedId(created.id);
    setWorkspaceTab('inductive');
    setMobileShowDetail(true);
  };

  const handleDeleteStudy = (id: string) => {
    const next = studies.filter((s) => s.id !== id);
    persistStudies(next);
    if (selectedId === id) {
      setSelectedId(next[0]?.id || null);
      setMobileShowDetail(false);
    }
    showToast(language === 'mg' ? 'Fandalinana voafafa.' : 'Étude supprimée.');
  };

  const handleLoadPassageFromBible = () => {
    if (!selectedStudy) return;
    if (!primaryBible) {
      showToast('Importez d’abord une Bible locale dans la section Bible.');
      return;
    }
    const parsedRef = parseBibleReferenceString(selectedStudy.reference);
    if (!parsedRef) {
      showToast('Format attendu : ex. Jean 3:16 ou Psaume 23:1-6');
      return;
    }
    const matched = primaryBible.verses.filter(
      (v) =>
        v.bookNumber === parsedRef.bookNumber &&
        v.chapter === parsedRef.chapter &&
        (!parsedRef.verseStart ||
          (v.verse >= parsedRef.verseStart && v.verse <= (parsedRef.verseEnd || parsedRef.verseStart)))
    );
    if (matched.length === 0) {
      showToast(`Aucun verset trouvé pour « ${selectedStudy.reference} ».`);
      return;
    }
    const text = matched
      .map((v) => (matched.length > 1 ? `${v.verse} ${v.text}` : v.text))
      .join('\n');
    updateSelected({
      passageText: text,
      bookNumber: parsedRef.bookNumber,
      chapter: parsedRef.chapter,
      verseStart: parsedRef.verseStart,
      verseEnd: parsedRef.verseEnd,
    });
    showToast(`Passage chargé (${primaryBible.name}).`);
  };

  const handleAddTag = () => {
    if (!selectedStudy) return;
    const clean = tagDraft.trim();
    if (!clean) return;
    if (!selectedStudy.tags.includes(clean)) {
      updateSelected({ tags: [...selectedStudy.tags, clean] });
    }
    setTagDraft('');
  };

  // All cross-section records aggregated cleanly in real time
  const appSourceCandidates = useMemo<AppSourceCandidate[]>(() => {
    const out: AppSourceCandidate[] = [];
    for (const n of bibleNotes) {
      out.push({
        id: `bn_${n.id}`,
        section: 'bibleNote',
        sectionLabel: language === 'mg' ? 'Naoty Baiboly' : 'Note Bible',
        title: n.refLabel,
        reference: n.bibleName,
        excerpt: [n.textSnapshot, n.note || ''].filter(Boolean).join('\n— '),
      });
    }
    for (const s of sermons) {
      const body = [s.centralIdea, s.introduction, s.development, s.applications].filter(Boolean).join('\n');
      out.push({
        id: `serm_${s.id}`,
        section: 'sermon',
        sectionLabel: language === 'mg' ? 'Toriteny' : 'Prédication',
        title: s.title,
        reference: s.scriptureRef,
        date: s.date,
        excerpt: (body || s.scriptureText || '').slice(0, 600),
      });
    }
    for (const sn of sermonNotes) {
      let structuredBlock = '';
      if (sn.structuredPoints) {
        try {
          const pts = JSON.parse(sn.structuredPoints);
          if (Array.isArray(pts)) {
            structuredBlock = pts
              .map((p: { title?: string; verseRef?: string; content?: string }) =>
                [p.title, p.verseRef ? `(${p.verseRef})` : '', p.content].filter(Boolean).join(' ')
              )
              .filter(Boolean)
              .join('\n');
          }
        } catch {
          // ignore
        }
      }
      out.push({
        id: `sn_${sn.id}`,
        section: 'sermonNote',
        sectionLabel: language === 'mg' ? 'Naoty toriteny' : 'Note de sermon',
        title: sn.title,
        reference: [sn.speaker, sn.scriptureRef].filter(Boolean).join(' · '),
        date: sn.date,
        excerpt: [
          sn.centralIdea,
          sn.introduction,
          structuredBlock,
          sn.illustrations,
          sn.applications,
          sn.conclusion,
          sn.notes,
          sn.personalWord,
          sn.aiSummary,
        ]
          .filter(Boolean)
          .join('\n')
          .slice(0, 750),
      });
    }
    for (const d of dialogues) {
      out.push({
        id: `dlg_${d.id}`,
        section: 'dialogue',
        sectionLabel: language === 'mg' ? 'Resaka roa tonta' : 'Dialogue',
        title: d.title,
        reference: d.scriptureRef,
        date: d.date,
        excerpt: [d.impressions, d.understanding, d.principles, d.actions].filter(Boolean).join('\n').slice(0, 600),
      });
    }
    for (const ins of divineInstructions) {
      out.push({
        id: `ins_${ins.id}`,
        section: 'divineInstruction',
        sectionLabel: language === 'mg' ? 'Toromarika azo' : 'Instruction divine',
        title: ins.title,
        reference: ins.scriptureRef,
        date: ins.date,
        excerpt: [ins.instruction, ins.confirmation, ins.obedienceSteps]
          .filter(Boolean)
          .join('\n')
          .slice(0, 650),
      });
    }
    for (const p of prayers) {
      out.push({
        id: `pr_${p.id}`,
        section: 'prayer',
        sectionLabel: language === 'mg' ? 'Vavaka' : 'Prière',
        title: p.title,
        reference: p.category,
        excerpt: p.description || p.title,
      });
    }
    for (const tm of testimonies) {
      out.push({
        id: `tm_${tm.id}`,
        section: 'testimony',
        sectionLabel: language === 'mg' ? 'Vavolombelona' : 'Témoignage',
        title: tm.title,
        reference: tm.scriptureRef,
        date: tm.date,
        excerpt: tm.content.slice(0, 600),
      });
    }
    for (const g of gratitude) {
      out.push({
        id: `gr_${g.id}`,
        section: 'gratitude',
        sectionLabel: language === 'mg' ? 'Fisaorana' : 'Gratitude',
        title: `Gratitude · ${g.date}`,
        date: g.date,
        excerpt: [g.thanks, g.blessings, g.lessonsLearned].filter(Boolean).join(' · ').slice(0, 500),
      });
    }
    for (const m of meditations) {
      out.push({
        id: `med_${m.id}`,
        section: 'meditation',
        sectionLabel: language === 'mg' ? 'Fisaintsainana' : 'Méditation',
        title: m.title,
        reference: m.scriptureRef,
        excerpt: [m.intention, m.scriptureText, m.aiGuide].filter(Boolean).join('\n').slice(0, 600),
      });
    }
    for (const a of affirmations) {
      out.push({
        id: `aff_${a.id}`,
        section: 'affirmation',
        sectionLabel: language === 'mg' ? 'Fanambarana' : 'Déclaration',
        title: a.title,
        reference: a.scriptureRef,
        excerpt: [a.statement, a.visualization].filter(Boolean).join('\n').slice(0, 500),
      });
    }
    for (const gl of goals) {
      out.push({
        id: `goal_${gl.id}`,
        section: 'goal',
        sectionLabel: language === 'mg' ? 'Tanjona' : 'Objectif',
        title: gl.title,
        reference: gl.deadline,
        excerpt: gl.description || `${gl.currentValue}/${gl.targetValue} ${gl.unit || ''}`,
      });
    }
    return [...out, ...bookExtraSources];
  }, [
    bibleNotes,
    sermons,
    sermonNotes,
    dialogues,
    divineInstructions,
    prayers,
    testimonies,
    gratitude,
    meditations,
    affirmations,
    goals,
    bookExtraSources,
    language,
  ]);

  const filteredSources = useMemo(() => {
    const q = sourceSearchQuery.trim().toLowerCase();
    return appSourceCandidates.filter((item) => {
      if (sourceSectionFilter !== 'all' && item.section !== sourceSectionFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.excerpt.toLowerCase().includes(q) ||
        (item.reference || '').toLowerCase().includes(q)
      );
    });
  }, [appSourceCandidates, sourceSectionFilter, sourceSearchQuery]);

  const handleAttachSource = (item: AppSourceCandidate) => {
    if (!selectedStudy) return;
    if (selectedStudy.collectedSources.some((s) => s.id === item.id)) {
      showToast('Élément déjà rattaché à cette étude.');
      return;
    }
    const entry: CollectedStudySource = {
      ...item,
      addedAt: new Date().toISOString(),
    };
    updateSelected({
      collectedSources: [entry, ...selectedStudy.collectedSources],
    });
    showToast(`Rattaché : ${item.title}`);
  };

  const handleInsertSourceText = (
    item: AppSourceCandidate,
    field: 'observation' | 'interpretation' | 'application' | 'freeNotes'
  ) => {
    if (!selectedStudy) return;
    const block = `**${item.sectionLabel} — ${item.title}**${item.reference ? ` (${item.reference})` : ''}\n${item.excerpt}`;
    const existing = selectedStudy[field].trim();
    updateSelected({
      [field]: existing ? `${existing}\n\n${block}` : block,
    });
    handleAttachSource(item);
    setWorkspaceTab('inductive');
  };

  const handleImportAiIntoStudy = () => {
    if (!selectedStudy || !latestAiStudy) return;
    const obsAdd = [
      latestAiStudy.summary,
      latestAiStudy.who.length > 0 ? `Personnages : ${latestAiStudy.who.join(', ')}` : '',
      latestAiStudy.where.length > 0 ? `Lieux : ${latestAiStudy.where.join(', ')}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');
    const interpAdd = [
      latestAiStudy.deepStudy,
      latestAiStudy.teachings?.map((x) => `- **${x.title}** : ${x.explanation}`).join('\n') || '',
    ]
      .filter(Boolean)
      .join('\n\n');
    const appAdd = [
      latestAiStudy.application,
      latestAiStudy.liveIt?.map((l) => `- ${l}`).join('\n') || '',
    ]
      .filter(Boolean)
      .join('\n');

    updateSelected({
      observation: selectedStudy.observation.trim()
        ? `${selectedStudy.observation.trim()}\n\n${obsAdd}`
        : obsAdd,
      interpretation: selectedStudy.interpretation.trim()
        ? `${selectedStudy.interpretation.trim()}\n\n${interpAdd}`
        : interpAdd,
      application: selectedStudy.application.trim()
        ? `${selectedStudy.application.trim()}\n\n${appAdd}`
        : appAdd,
      prayer: selectedStudy.prayer.trim()
        ? `${selectedStudy.prayer.trim()}\n\n${latestAiStudy.prayer}`
        : latestAiStudy.prayer,
    });
    setWorkspaceTab('inductive');
    showToast('Synthèse IA copiée dans votre étude inductive.');
  };

  const handleSendToPreaching = () => {
    if (!selectedStudy || !onSendToPreaching) return;
    const body = exportBibleStudyMarkdown(selectedStudy);
    onSendToPreaching({
      reference: selectedStudy.reference || selectedStudy.title || 'Étude biblique',
      text: body,
      versionName: selectedStudy.theme || 'Études bibliques',
    });
  };

  const handleExportMd = async () => {
    if (!selectedStudy) return;
    const md = exportBibleStudyMarkdown(selectedStudy);
    try {
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(selectedStudy.title || 'etude-biblique').replace(/[^a-z0-9-_]+/gi, '-').toLowerCase()}.md`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Étude exportée en Markdown.');
    } catch {
      await navigator.clipboard.writeText(md).catch(() => {});
      showToast('Étude copiée dans le presse-papiers.');
    }
  };

  const handleCreateGoal = async () => {
    if (!selectedStudy) return;
    try {
      await saveGoal({
        title: selectedStudy.title || `Étudier ${selectedStudy.reference || 'la Parole'}`,
        category: 'bible',
        description: selectedStudy.reference
          ? `Approfondir ${selectedStudy.reference} et mettre en pratique les applications.`
          : 'Approfondir et vivre cette étude biblique.',
        targetValue: 4,
        currentValue: 1,
        unit: 'étapes',
        deadline: '',
        reminderTime: '',
        status: 'active',
      });
      showToast('Objectif spirituel créé.');
    } catch {
      showToast('Impossible de créer l’objectif.');
    }
  };

  const offlineVerseRefs = useMemo(() => {
    if (!selectedStudy?.reference) return null;
    const parsedRef = parseBibleReferenceString(selectedStudy.reference);
    if (!parsedRef) return null;
    return findOfflineVerseCrossRefs(
      parsedRef.bookNumber,
      parsedRef.chapter,
      parsedRef.verseStart,
      primaryBible?.verses
    );
  }, [selectedStudy?.reference, primaryBible?.verses]);

  const offlineThemeRefs = useMemo(() => {
    const q = crossThemeQuery.trim() || selectedStudy?.theme.trim() || '';
    if (!q) return null;
    return findOfflineThemeCrossRefs(q, primaryBible?.verses);
  }, [crossThemeQuery, selectedStudy?.theme, primaryBible?.verses]);

  const filteredStudies = useMemo(() => {
    const q = searchListQuery.trim().toLowerCase();
    return studies.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.reference.toLowerCase().includes(q) ||
        s.theme.toLowerCase().includes(q) ||
        s.tags.some((tg) => tg.toLowerCase().includes(q))
      );
    });
  }, [studies, searchListQuery, statusFilter]);

  const statusLabels: Record<BibleStudyStatus, string> = {
    draft: t.bibleStudies.statusDraft,
    in_progress: t.bibleStudies.statusInProgress,
    completed: t.bibleStudies.statusCompleted,
    ready: t.bibleStudies.statusReady,
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Header Banner */}
      <div className="app-surface flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5 sm:p-7">
        <div className="min-w-0 max-w-2xl space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--app-gold)]">
            {t.bibleStudies.eyebrow}
          </p>
          <h1 className="font-serif text-3xl text-[var(--app-ink)] sm:text-4xl">
            {t.bibleStudies.title}
          </h1>
          <p className="text-sm leading-relaxed text-[var(--app-ink-muted)]">
            {t.bibleStudies.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={handleCreateStudy}
          className="app-accent-btn inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-semibold shadow-sm"
        >
          <Plus className="h-4 w-4" />
          <span>{t.bibleStudies.newStudy}</span>
        </button>
      </div>

      {/* Master-Detail Workspace */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left List (Master) */}
        <aside
          className={`space-y-3 lg:col-span-4 ${
            mobileShowDetail ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="app-surface space-y-3 rounded-2xl p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--app-ink-muted)]" />
              <input
                type="text"
                value={searchListQuery}
                onChange={(e) => setSearchListQuery(e.target.value)}
                placeholder={t.bibleStudies.searchPlaceholder}
                className="min-h-[40px] w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] py-2 pr-3 pl-9 text-xs text-[var(--app-ink)]"
              />
            </div>

            <div className="flex flex-wrap gap-1">
              {(['all', 'draft', 'in_progress', 'completed', 'ready'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                    statusFilter === st
                      ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)]'
                      : 'bg-[var(--app-surface-muted)] text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]'
                  }`}
                >
                  {st === 'all' ? `${t.common.all} (${studies.length})` : statusLabels[st]}
                </button>
              ))}
            </div>

            {filteredStudies.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--app-border)] p-6 text-center">
                <BookOpenCheck className="mx-auto mb-2 h-6 w-6 text-[var(--app-gold)]" />
                <p className="text-xs font-semibold text-[var(--app-ink)]">
                  {t.bibleStudies.emptyTitle}
                </p>
                <p className="mt-1 text-[11px] text-[var(--app-ink-muted)]">
                  {t.bibleStudies.emptyDesc}
                </p>
              </div>
            ) : (
              <div className="max-h-[560px] space-y-2 overflow-y-auto pr-0.5">
                {filteredStudies.map((s) => {
                  const active = s.id === selectedId;
                  return (
                    <div
                      key={s.id}
                      onClick={() => {
                        setSelectedId(s.id);
                        setMobileShowDetail(true);
                      }}
                      className={`group cursor-pointer rounded-xl border p-3.5 transition ${
                        active
                          ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)]/55'
                          : 'border-[var(--app-border)] bg-[var(--app-bg)] hover:border-[var(--app-border-strong)]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="line-clamp-2 font-serif text-base font-semibold text-[var(--app-ink)]">
                          {s.title || (language === 'mg' ? 'Fandalinana tsy misy lohateny' : 'Étude sans titre')}
                        </p>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteStudy(s.id);
                          }}
                          aria-label={t.common.deleteLabel}
                          className="shrink-0 cursor-pointer rounded p-1 text-[var(--app-ink-muted)] hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--app-ink-muted)]">
                        {s.reference && (
                          <span className="font-semibold text-[var(--app-accent)]">
                            {s.reference}
                          </span>
                        )}
                        <span className="rounded bg-[var(--app-surface)] px-1.5 py-0.5 text-[10px]">
                          {statusLabels[s.status]}
                        </span>
                        {s.collectedSources.length > 0 && (
                          <span className="tabular-nums">
                            {s.collectedSources.length} source{s.collectedSources.length > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Right Workspace (Detail) */}
        <section
          className={`min-w-0 lg:col-span-8 ${
            !mobileShowDetail && studies.length > 0 ? 'hidden lg:block' : 'block'
          }`}
        >
          {!selectedStudy ? (
            <div className="app-surface flex flex-col items-center justify-center rounded-2xl p-10 text-center">
              <BookOpenCheck className="mb-3 h-8 w-8 text-[var(--app-gold)]" />
              <h2 className="font-serif text-2xl text-[var(--app-ink)]">
                {t.bibleStudies.emptyTitle}
              </h2>
              <p className="mt-2 max-w-md text-sm text-[var(--app-ink-muted)]">
                {t.bibleStudies.emptyDesc}
              </p>
              <button
                type="button"
                onClick={handleCreateStudy}
                className="app-accent-btn mt-5 inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl px-5 text-xs font-semibold"
              >
                <Plus className="h-4 w-4" />
                <span>{t.bibleStudies.newStudy}</span>
              </button>
            </div>
          ) : (
            <div className="app-surface space-y-5 rounded-2xl p-4 sm:p-6">
              {/* Top Mobile Back + Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--app-border)] pb-3">
                <button
                  type="button"
                  onClick={() => setMobileShowDetail(false)}
                  className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] px-2.5 text-xs font-medium text-[var(--app-ink)] lg:hidden"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>{t.common.back}</span>
                </button>

                <div className="flex flex-wrap items-center gap-2 ml-auto">
                  <select
                    value={selectedStudy.status}
                    onChange={(e) =>
                      updateSelected({ status: e.target.value as BibleStudyStatus })
                    }
                    className="min-h-[36px] rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 text-xs font-medium text-[var(--app-ink)]"
                  >
                    <option value="draft">{statusLabels.draft}</option>
                    <option value="in_progress">{statusLabels.in_progress}</option>
                    <option value="completed">{statusLabels.completed}</option>
                    <option value="ready">{statusLabels.ready}</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleCreateGoal}
                    className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs font-medium text-[var(--app-ink)] hover:border-[var(--app-accent)]"
                  >
                    <Target className="h-3.5 w-3.5 text-[var(--app-gold)]" />
                    <span className="hidden sm:inline">{t.nav.goals}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintStudyOpen(true)}
                    title="Visualisation plein écran / Impression PDF / Image"
                    className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs font-medium text-[var(--app-ink)] hover:border-[var(--app-accent)]"
                  >
                    <Maximize2 className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                    <span className="hidden sm:inline">Plein écran / PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportMd}
                    className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs font-medium text-[var(--app-ink)] hover:border-[var(--app-accent)]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{t.bibleStudies.exportMarkdown}</span>
                  </button>
                  {onSendToPreaching && (
                    <button
                      type="button"
                      onClick={handleSendToPreaching}
                      className="app-accent-btn inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-semibold"
                    >
                      <Mic className="h-3.5 w-3.5" />
                      <span>{t.bibleStudies.sendToPreaching}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Study Title, Passage & Tags Header */}
              <div className="space-y-3">
                <input
                  type="text"
                  value={selectedStudy.title}
                  onChange={(e) => updateSelected({ title: e.target.value })}
                  placeholder={t.bibleStudies.studyTitlePlaceholder}
                  className="w-full border-b border-[var(--app-border)] bg-transparent pb-2 font-serif text-2xl font-semibold text-[var(--app-ink)] placeholder:opacity-45 focus:border-[var(--app-accent)] focus:outline-none"
                />

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--app-ink-muted)]">
                      {t.bibleStudies.referenceLabel}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={selectedStudy.reference}
                        onChange={(e) => {
                          const ref = e.target.value;
                          const parsedRef = parseBibleReferenceString(ref);
                          updateSelected({
                            reference: ref,
                            bookNumber: parsedRef?.bookNumber,
                            chapter: parsedRef?.chapter,
                            verseStart: parsedRef?.verseStart,
                            verseEnd: parsedRef?.verseEnd,
                          });
                        }}
                        placeholder="Ex : Galates 5:22-25 · Jaona 3:16"
                        className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs text-[var(--app-ink)]"
                      />
                      <button
                        type="button"
                        onClick={() => setPickerTarget('header')}
                        title={t.bibleStudies.pickVerse}
                        className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs font-medium text-[var(--app-accent)] hover:border-[var(--app-accent)]"
                      >
                        <BookMarked className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">{t.bibleStudies.pickVerse}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleLoadPassageFromBible}
                        title={t.bibleStudies.loadPassageBtn}
                        className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 text-xs font-medium text-[var(--app-ink)] hover:border-[var(--app-accent)]"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--app-ink-muted)]">
                      Thème & étiquettes
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={selectedStudy.theme}
                        onChange={(e) => updateSelected({ theme: e.target.value })}
                        placeholder="Ex : Saint-Esprit, Grâce, Prière…"
                        className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs text-[var(--app-ink)]"
                      />
                      {onOpenBibleRef && selectedStudy.bookNumber && selectedStudy.chapter && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenBibleRef(
                              selectedStudy.bookNumber!,
                              selectedStudy.chapter!,
                              selectedStudy.verseStart
                            )
                          }
                          title="Ouvrir dans la Bible"
                          className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs font-medium text-[var(--app-ink)] hover:border-[var(--app-accent)]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>{t.nav.bible}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Tags strip */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedStudy.tags.map((tg) => (
                    <span
                      key={tg}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--app-border)] bg-[var(--app-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--app-ink)]"
                    >
                      <Tag className="h-2.5 w-2.5 text-[var(--app-gold)]" />
                      {tg}
                      <button
                        type="button"
                        onClick={() =>
                          updateSelected({ tags: selectedStudy.tags.filter((x) => x !== tg) })
                        }
                        className="cursor-pointer text-[var(--app-ink-muted)] hover:text-red-500"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                  <div className="inline-flex items-center gap-1">
                    <input
                      type="text"
                      value={tagDraft}
                      onChange={(e) => setTagDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddTag();
                        }
                      }}
                      placeholder="+ tag…"
                      className="h-7 w-24 rounded-md border border-[var(--app-border)] bg-[var(--app-bg)] px-2 text-[11px] text-[var(--app-ink)]"
                    />
                  </div>
                </div>

                {/* Passage display / editable text */}
                <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3">
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--app-gold)]">
                    {t.bibleStudies.passageLabel}
                  </label>
                  <textarea
                    rows={selectedStudy.passageText ? 4 : 2}
                    value={selectedStudy.passageText}
                    onChange={(e) => updateSelected({ passageText: e.target.value })}
                    placeholder="Cliquez sur « Choisir dans la Bible » ou collez le texte biblique à étudier…"
                    className="w-full resize-y bg-transparent font-serif text-sm leading-relaxed text-[var(--app-ink)] placeholder:opacity-50 focus:outline-none"
                  />
                </div>
              </div>

              {/* Workspace Tabs */}
              <div className="flex flex-wrap gap-1 border-b border-[var(--app-border)] pb-1">
                {(
                  [
                    ['inductive', t.bibleStudies.tabInductive, BookOpenCheck],
                    ['crossRefs', t.bibleStudies.tabCrossRefs, Link2],
                    ['sources', `${t.bibleStudies.tabSources} (${selectedStudy.collectedSources.length})`, Layers],
                    ['ai', t.bibleStudies.tabAi, Sparkles],
                  ] as [StudyWorkspaceTab, string, typeof BookOpenCheck][]
                ).map(([id, label, Icon]) => {
                  const active = workspaceTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setWorkspaceTab(id)}
                      className={`inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-t-xl border-b-2 px-3.5 text-xs font-semibold transition ${
                        active
                          ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)]/45 text-[var(--app-accent)]'
                          : 'border-transparent text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              {/* TAB 1: INDUCTIVE STUDY WORKSPACE */}
              {workspaceTab === 'inductive' && (
                <div className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-2">
                    {(
                      [
                        {
                          key: 'observation' as const,
                          label: t.bibleStudies.observationLabel,
                          placeholder: t.bibleStudies.observationPlaceholder,
                          rows: 5,
                          ref: observationRef,
                        },
                        {
                          key: 'interpretation' as const,
                          label: t.bibleStudies.interpretationLabel,
                          placeholder: t.bibleStudies.interpretationPlaceholder,
                          rows: 5,
                          ref: interpretationRef,
                        },
                        {
                          key: 'application' as const,
                          label: t.bibleStudies.applicationLabel,
                          placeholder: t.bibleStudies.applicationPlaceholder,
                          rows: 4,
                          ref: applicationRef,
                        },
                        {
                          key: 'prayer' as const,
                          label: t.bibleStudies.prayerLabel,
                          placeholder: t.bibleStudies.prayerPlaceholder,
                          rows: 4,
                          ref: prayerRef,
                        },
                      ] as const
                    ).map((f) => (
                      <div key={f.key} className="space-y-1">
                        <label className="text-xs font-semibold text-[var(--app-ink)]">
                          {f.label}
                        </label>
                        <div>
                          <FormattedNoteToolbar
                            compact
                            value={selectedStudy[f.key]}
                            onChange={(val) => updateSelected({ [f.key]: val })}
                            textareaRef={f.ref}
                            previewMode={Boolean(fieldPreviews[f.key])}
                            onTogglePreview={() => toggleFieldPreview(f.key)}
                            onInsertVerse={() => setPickerTarget(f.key)}
                          />
                          {fieldPreviews[f.key] ? (
                            <div className="min-h-[100px] rounded-b-xl border border-t-0 border-[var(--app-border)] bg-[var(--app-bg)] p-3 text-xs">
                              <MarkdownText text={selectedStudy[f.key]} />
                            </div>
                          ) : (
                            <textarea
                              ref={f.ref}
                              rows={f.rows}
                              value={selectedStudy[f.key]}
                              onChange={(e) => updateSelected({ [f.key]: e.target.value })}
                              placeholder={f.placeholder}
                              className="w-full rounded-b-xl border border-t-0 border-[var(--app-border)] bg-[var(--app-bg)] p-3 text-xs leading-relaxed text-[var(--app-ink)] focus:border-[var(--app-accent)] focus:outline-none"
                            />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Rich Free Notes with Markdown Toolbar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-[var(--app-ink)]">
                        {t.bibleStudies.notesLabel}
                      </label>
                      <TypographyPopoverButton compact />
                    </div>
                    <FormattedNoteToolbar
                      compact
                      value={selectedStudy.freeNotes}
                      onChange={(val) => updateSelected({ freeNotes: val })}
                      textareaRef={freeNotesRef}
                      previewMode={notesPreview}
                      onTogglePreview={() => setNotesPreview((v) => !v)}
                      onInsertVerse={() => setPickerTarget('freeNotes')}
                    />
                    {notesPreview ? (
                      <div className="min-h-[120px] rounded-b-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-4">
                        <MarkdownText text={selectedStudy.freeNotes} />
                      </div>
                    ) : (
                      <textarea
                        ref={freeNotesRef}
                        rows={6}
                        value={selectedStudy.freeNotes}
                        onChange={(e) => updateSelected({ freeNotes: e.target.value })}
                        placeholder={t.bibleStudies.notesPlaceholder}
                        className="w-full rounded-b-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3 text-xs leading-relaxed text-[var(--app-ink)] focus:border-[var(--app-accent)] focus:outline-none"
                      />
                    )}
                  </div>

                  {/* Attached Sources Quick Preview */}
                  {selectedStudy.collectedSources.length > 0 && (
                    <div className="space-y-2 border-t border-[var(--app-border)] pt-4">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--app-gold)]">
                        Éléments liés depuis vos sections ({selectedStudy.collectedSources.length})
                      </p>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {selectedStudy.collectedSources.map((src) => (
                          <div
                            key={src.id}
                            className="rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3 text-xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="rounded bg-[var(--app-accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--app-accent)]">
                                {src.sectionLabel}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateSelected({
                                    collectedSources: selectedStudy.collectedSources.filter(
                                      (x) => x.id !== src.id
                                    ),
                                  })
                                }
                                aria-label={t.common.deleteLabel}
                                className="cursor-pointer text-[var(--app-ink-muted)] hover:text-red-500"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <p className="mt-1.5 font-semibold text-[var(--app-ink)]">{src.title}</p>
                            {src.reference && (
                              <p className="text-[11px] text-[var(--app-gold)]">{src.reference}</p>
                            )}
                            <p className="mt-1 line-clamp-3 text-[11px] leading-relaxed text-[var(--app-ink-muted)]">
                              {src.excerpt}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: OFFLINE CROSS-REFS, MYSWORD COMMENTARIES & DICTIONARIES, STRONG'S */}
              {workspaceTab === 'crossRefs' && (
                <div className="space-y-5">
                  {/* Offline Cross-References */}
                  <div className="space-y-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--app-ink)]">
                        <Link2 className="h-4 w-4 text-[var(--app-accent)]" />
                        Références croisées bibliques hors ligne
                      </p>
                      <input
                        type="text"
                        value={crossThemeQuery}
                        onChange={(e) => setCrossThemeQuery(e.target.value)}
                        placeholder="Thème (grâce, foi, prière…)"
                        className="h-8 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 text-xs text-[var(--app-ink)]"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {getOfflineThemeSuggestions()
                        .slice(0, 10)
                        .map((thm) => (
                          <button
                            key={thm}
                            type="button"
                            onClick={() => setCrossThemeQuery(thm)}
                            className="cursor-pointer rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2 py-1 text-[11px] text-[var(--app-ink)] hover:border-[var(--app-accent)]"
                          >
                            {thm}
                          </button>
                        ))}
                    </div>

                    {[offlineVerseRefs, offlineThemeRefs]
                      .filter(Boolean)
                      .map((res, idx) => (
                        <div key={idx} className="space-y-2 border-t border-[var(--app-border)] pt-3">
                          <p className="text-xs font-bold text-[var(--app-accent)]">{res!.theme}</p>
                          <p className="text-[11px] text-[var(--app-ink-muted)]">{res!.definition}</p>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {res!.entries.map((entry, eIdx) => (
                              <div
                                key={eIdx}
                                className="rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] p-2.5 text-xs"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenBibleRef?.(entry.bookNumber, entry.chapter, entry.verse)
                                    }
                                    className="cursor-pointer font-semibold text-[var(--app-accent)] hover:underline"
                                  >
                                    {entry.reference}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const line = `- **${entry.reference}** : ${entry.excerpt || entry.note}`;
                                      updateSelected({
                                        freeNotes: selectedStudy.freeNotes.trim()
                                          ? `${selectedStudy.freeNotes.trim()}\n${line}`
                                          : line,
                                      });
                                      showToast(`${entry.reference} ajouté aux notes.`);
                                    }}
                                    className="cursor-pointer text-[10px] font-medium text-[var(--app-gold)] hover:underline"
                                  >
                                    + Notes
                                  </button>
                                </div>
                                <p className="mt-1 text-[11px] text-[var(--app-ink-muted)]">
                                  {entry.excerpt || entry.note}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                  </div>

                  {/* Installed MySword Commentaries for current passage */}
                  {commentHits.length > 0 && (
                    <div className="space-y-2.5 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-4">
                      <p className="text-xs font-semibold text-[var(--app-ink)]">
                        Commentaires MySword pour {selectedStudy.reference}
                      </p>
                      <div className="space-y-2">
                        {commentHits.map((hit, i) => (
                          <div
                            key={i}
                            className="rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] p-3 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[var(--app-gold)]">
                                {hit.moduleTitle} · {hit.verseRange}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const txt = `**${hit.moduleTitle} (${hit.verseRange}) :** ${hit.data}`;
                                  updateSelected({
                                    interpretation: selectedStudy.interpretation.trim()
                                      ? `${selectedStudy.interpretation.trim()}\n\n${txt}`
                                      : txt,
                                  });
                                  showToast('Extrait ajouté à Interprétation.');
                                }}
                                className="cursor-pointer text-[10px] font-semibold text-[var(--app-accent)] hover:underline"
                              >
                                + Interprétation
                              </button>
                            </div>
                            <p className="mt-1 leading-relaxed text-[var(--app-ink-muted)]">
                              {hit.data}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* MySword Dictionary & Strong's Lexicon Search */}
                  <div className="space-y-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-4">
                    <p className="text-xs font-semibold text-[var(--app-ink)]">
                      Dictionnaires MySword & Lexique Strong’s (hors ligne)
                    </p>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleSearchLexicons();
                      }}
                      className="flex gap-2"
                    >
                      <input
                        type="text"
                        value={dictQuery}
                        onChange={(e) => setDictQuery(e.target.value)}
                        placeholder="Mot clé ou référence Strong (ex : agape, G26, grâce, Abraham)…"
                        className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs text-[var(--app-ink)]"
                      />
                      <button
                        type="submit"
                        disabled={searchingLexicon}
                        className="app-accent-btn inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
                      >
                        {searchingLexicon ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Search className="h-3.5 w-3.5" />
                        )}
                        <span>{t.common.search}</span>
                      </button>
                    </form>

                    {strongHits.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-gold)]">
                          Strong’s ({strongHits.length})
                        </p>
                        {strongHits.map((st) => (
                          <div
                            key={st.strongRef}
                            className="rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] p-3 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[var(--app-ink)]">
                                {st.strongRef} · {st.originalWord} ({st.transliteration}) — {st.term}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const txt = `- **${st.strongRef} (${st.originalWord})** : ${st.definition}`;
                                  updateSelected({
                                    observation: selectedStudy.observation.trim()
                                      ? `${selectedStudy.observation.trim()}\n${txt}`
                                      : txt,
                                  });
                                  showToast(`${st.strongRef} inséré dans Observation.`);
                                }}
                                className="cursor-pointer text-[10px] font-semibold text-[var(--app-accent)] hover:underline"
                              >
                                + Observation
                              </button>
                            </div>
                            <p className="mt-1 text-[11px] text-[var(--app-ink-muted)]">
                              {st.definition}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {dictHits.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-accent)]">
                          Dictionnaires ({dictHits.length})
                        </p>
                        {dictHits.map((d, idx) => (
                          <div
                            key={idx}
                            className="rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] p-3 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[var(--app-ink)]">
                                [{d.moduleTitle}] {d.word}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const txt = `- **${d.word} (${d.moduleTitle})** : ${d.data}`;
                                  updateSelected({
                                    interpretation: selectedStudy.interpretation.trim()
                                      ? `${selectedStudy.interpretation.trim()}\n${txt}`
                                      : txt,
                                  });
                                  showToast(`${d.word} inséré dans Interprétation.`);
                                }}
                                className="cursor-pointer text-[10px] font-semibold text-[var(--app-accent)] hover:underline"
                              >
                                + Interprétation
                              </button>
                            </div>
                            <p className="mt-1 text-[11px] text-[var(--app-ink-muted)]">{d.data}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: COLLECT FROM ALL APP SECTIONS */}
              {workspaceTab === 'sources' && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-4">
                    <p className="text-xs font-semibold text-[var(--app-ink)]">
                      {t.bibleStudies.collectSourcesTitle}
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--app-ink-muted)]">
                      {t.bibleStudies.collectSourcesDesc}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <div className="relative min-w-[200px] flex-1">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--app-ink-muted)]" />
                        <input
                          type="text"
                          value={sourceSearchQuery}
                          onChange={(e) => setSourceSearchQuery(e.target.value)}
                          placeholder="Filtrer vos notes, sermons, livres, prières…"
                          className="min-h-[38px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] py-1.5 pr-3 pl-8 text-xs text-[var(--app-ink)]"
                        />
                      </div>
                      <select
                        value={sourceSectionFilter}
                        onChange={(e) =>
                          setSourceSectionFilter(e.target.value as 'all' | StudySourceSection)
                        }
                        className="min-h-[38px] rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs text-[var(--app-ink)]"
                      >
                        <option value="all">Toutes les sections ({appSourceCandidates.length})</option>
                        <option value="bibleNote">{t.nav.bible} · Notes</option>
                        <option value="sermon">{t.nav.preaching}</option>
                        <option value="sermonNote">{t.nav.sermonNotes}</option>
                        <option value="bookNote">{t.nav.library} · Notes</option>
                        <option value="bookAnalysis">{t.nav.library} · Analyses IA</option>
                        <option value="dialogue">Dialogue à deux voies</option>
                        <option value="divineInstruction">
                          {language === 'mg' ? 'Toromarika & Teny azo' : 'Instructions divines'}
                        </option>
                        <option value="prayer">Prières &amp; Intercession</option>
                        <option value="testimony">Témoignages</option>
                        <option value="gratitude">Gratitude</option>
                        <option value="meditation">{t.nav.meditation}</option>
                        <option value="affirmation">{t.nav.affirmations}</option>
                        <option value="goal">{t.nav.goals}</option>
                      </select>
                    </div>
                  </div>

                  {loadingBookSources && (
                    <div className="flex items-center gap-2 text-xs text-[var(--app-ink-muted)]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Chargement des notes et analyses de la bibliothèque…</span>
                    </div>
                  )}

                  {filteredSources.length === 0 ? (
                    <p className="py-8 text-center text-xs text-[var(--app-ink-muted)]">
                      Aucun élément trouvé dans vos sections pour ce filtre.
                    </p>
                  ) : (
                    <div className="max-h-[480px] space-y-2.5 overflow-y-auto pr-1">
                      {filteredSources.slice(0, 60).map((item) => {
                        const isAttached = selectedStudy.collectedSources.some(
                          (s) => s.id === item.id
                        );
                        return (
                          <div
                            key={item.id}
                            className="rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2">
                                <span className="shrink-0 rounded bg-[var(--app-accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--app-accent)]">
                                  {item.sectionLabel}
                                </span>
                                <p className="truncate font-semibold text-[var(--app-ink)]">
                                  {item.title}
                                </p>
                              </div>
                              {item.reference && (
                                <span className="text-[11px] font-medium text-[var(--app-gold)]">
                                  {item.reference}
                                </span>
                              )}
                            </div>
                            <p className="mt-1.5 line-clamp-3 whitespace-pre-line text-[11px] leading-relaxed text-[var(--app-ink-muted)]">
                              {item.excerpt}
                            </p>
                            <div className="mt-2.5 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleAttachSource(item)}
                                disabled={isAttached}
                                className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 text-[11px] font-medium text-[var(--app-ink)] disabled:opacity-50"
                              >
                                <Link2 className="h-3 w-3" />
                                <span>{isAttached ? 'Attaché' : 'Attacher'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleInsertSourceText(item, 'observation')}
                                className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg bg-[var(--app-accent-soft)] px-2.5 text-[11px] font-semibold text-[var(--app-accent)]"
                              >
                                <BookOpen className="h-3 w-3" />
                                <span>+ Observation</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleInsertSourceText(item, 'interpretation')}
                                className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg bg-[var(--app-surface)] px-2.5 text-[11px] font-medium text-[var(--app-ink)]"
                              >
                                <Compass className="h-3 w-3" />
                                <span>+ Interprétation</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleInsertSourceText(item, 'application')}
                                className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg bg-[var(--app-surface)] px-2.5 text-[11px] font-medium text-[var(--app-ink)]"
                              >
                                <Flame className="h-3 w-3" />
                                <span>+ Application</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleInsertSourceText(item, 'freeNotes')}
                                className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg bg-[var(--app-surface)] px-2.5 text-[11px] font-medium text-[var(--app-ink)]"
                              >
                                <Feather className="h-3 w-3" />
                                <span>+ Notes</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: AI BIBLE STUDY ASSISTANT */}
              {workspaceTab === 'ai' && (
                <div className="space-y-4">
                  {selectedStudy.reference.trim() ? (
                    <>
                      {latestAiStudy && (
                        <div className="space-y-2.5 rounded-xl border border-[var(--app-accent)]/35 bg-[var(--app-accent-soft)]/45 p-3 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-medium text-[var(--app-ink)]">
                              Étude IA prête pour « {selectedStudy.reference} »
                            </span>
                            <button
                              type="button"
                              onClick={handleImportAiIntoStudy}
                              className="app-accent-btn inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-semibold"
                            >
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copier la synthèse dans mon carnet</span>
                            </button>
                          </div>
                          <AiContentActions
                            compact
                            title={selectedStudy.title || selectedStudy.reference}
                            sourceLabel="Études bibliques"
                            content={exportBibleStudyMarkdown(selectedStudy)}
                            excludeTargets={['bibleStudies']}
                          />
                        </div>
                      )}
                      <BibleStudySheet
                        reference={selectedStudy.reference}
                        passageText={selectedStudy.passageText}
                        planTheme={selectedStudy.theme}
                        defaultMode="deep"
                        onJumpTarget={(_, ch, v) => {
                          if (onOpenBibleRef && selectedStudy.bookNumber) {
                            onOpenBibleRef(selectedStudy.bookNumber, ch, v);
                          }
                        }}
                        onStudyLoaded={(st) => setLatestAiStudy(st)}
                      />
                    </>
                  ) : (
                    <div className="rounded-xl border border-dashed border-[var(--app-border)] p-8 text-center text-xs text-[var(--app-ink-muted)]">
                      <HeartHandshake className="mx-auto mb-2 h-6 w-6 text-[var(--app-gold)]" />
                      Indiquez ou sélectionnez d’abord un passage biblique ci-dessus (ex : Jean 15:1-8)
                      pour générer l’étude approfondie.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      <BibleVersePickerModal
        open={pickerTarget !== null}
        onClose={() => setPickerTarget(null)}
        allowRange
        onSelect={(handoff) => {
          if (!selectedStudy) return;
          if (pickerTarget && pickerTarget !== 'header') {
            insertSnippetIntoField(pickerTarget, formatVerseInsertSnippet(handoff));
            setPickerTarget(null);
            return;
          }
          const parsedRef = parseBibleReferenceString(handoff.reference);
          updateSelected({
            reference: handoff.reference,
            passageText: handoff.insertMode === 'ref_only' ? '' : handoff.text,
            bookNumber: handoff.bookNumber ?? parsedRef?.bookNumber,
            chapter: handoff.chapter ?? parsedRef?.chapter,
            verseStart: handoff.verseStart ?? parsedRef?.verseStart,
            verseEnd: handoff.verseEnd ?? parsedRef?.verseEnd,
            title: selectedStudy.title.trim() || handoff.reference,
          });
          setPickerTarget(null);
        }}
      />

      <NoteFullscreenPrintModal
        open={printStudyOpen && Boolean(selectedStudy)}
        onClose={() => setPrintStudyOpen(false)}
        doc={
          selectedStudy
            ? {
                title: selectedStudy.title || selectedStudy.reference || 'Étude biblique',
                subtitle: selectedStudy.theme || 'Carnet d’étude inductive',
                categoryLabel: 'Étude biblique',
                dateLabel:
                  typeof (selectedStudy.updatedAt || selectedStudy.createdAt) === 'string'
                    ? String(selectedStudy.updatedAt || selectedStudy.createdAt).slice(0, 10)
                    : undefined,
                metadata: [
                  ...(selectedStudy.reference ? [{ label: 'Référence', value: selectedStudy.reference }] : []),
                  ...(selectedStudy.tags && selectedStudy.tags.length > 0
                    ? [{ label: 'Mots-clés', value: selectedStudy.tags.join(', ') }]
                    : []),
                ],
                sections: [
                  ...(selectedStudy.passageText
                    ? [{ heading: 'Passage biblique', content: selectedStudy.passageText, isQuote: true }]
                    : []),
                  ...(selectedStudy.observation
                    ? [{ heading: t.bibleStudies.observationLabel, content: selectedStudy.observation }]
                    : []),
                  ...(selectedStudy.interpretation
                    ? [{ heading: t.bibleStudies.interpretationLabel, content: selectedStudy.interpretation }]
                    : []),
                  ...(selectedStudy.application
                    ? [{ heading: t.bibleStudies.applicationLabel, content: selectedStudy.application }]
                    : []),
                  ...(selectedStudy.prayer
                    ? [{ heading: t.bibleStudies.prayerLabel, content: selectedStudy.prayer }]
                    : []),
                  ...(selectedStudy.freeNotes
                    ? [{ heading: t.bibleStudies.notesLabel, content: selectedStudy.freeNotes }]
                    : []),
                ],
              }
            : null
        }
      />
    </div>
  );
}

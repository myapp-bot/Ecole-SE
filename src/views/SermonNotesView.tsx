import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Clock,
  Download,
  Flag,
  Layers,
  Lightbulb,
  Loader2,
  Maximize2,
  Mic,
  Pause,
  Play,
  Plus,
  Save,
  Search,
  Send,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { AbLoopBar } from '../components/AbLoopBar';
import { AiContentActions } from '../components/AiContentActions';
import { BibleVersePickerModal } from '../components/BibleVersePickerModal';
import { CategorySelect } from '../components/CategorySelect';
import { NoteFullscreenPrintModal } from '../components/NoteFullscreenPrintModal';
import type { ExportableNoteDocument } from '../lib/noteExport';
import {
  FormattedNoteToolbar,
  TypographyPopoverButton,
} from '../components/FormattedNoteToolbar';
import { MarkdownText } from '../components/MarkdownText';
import { useLanguage } from '../context/LanguageContext';
import { useSectionCategories } from '../lib/customCategories';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiUrl, formatClientAiError } from '../lib/api';
import { useBackOverlay } from '../lib/backNavigation';
import {
  applyNaturalPlayback,
  AudioGainBooster,
  AudioRecorderController,
  deleteAudioBlob,
  formatDb,
  loadAudioBlob,
  saveAudioBlob,
} from '../lib/audio';
import {
  formatBytes,
  formatDuration,
  formatFrenchDate,
  generateDocId,
  SERMON_NOTE_CATEGORIES,
  todayIso,
} from '../lib/constants';
import { dispatchOpenBibleRef, dispatchSermonTransfer, formatVerseInsertSnippet } from '../lib/handoff';
import type { SermonNote, SermonNoteType, SermonPoint, VerseHandoff } from '../lib/types';

interface SermonNotesViewProps {
  pendingVerse?: VerseHandoff | null;
  onConsumePendingVerse?: () => void;
}

const BITRATE_OPTIONS = [
  { bps: 32000, label: 'Ultra-éco 32 kbps', estPerHour: '≈ 14 Mo/h' },
  { bps: 64000, label: 'Éco 64 kbps', estPerHour: '≈ 28 Mo/h' },
  { bps: 96000, label: 'Équilibré 96 kbps', estPerHour: '≈ 42 Mo/h' },
  { bps: 128000, label: 'Voix naturelle 128 kbps', estPerHour: '≈ 56 Mo/h' },
  { bps: 192000, label: 'Studio 192 kbps', estPerHour: '≈ 85 Mo/h' },
];

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2];

function parseMarkerSec(marker: string): number {
  const m = marker.match(/^\[?(\d{1,2}):(\d{2})(?::(\d{2}))?\]?/);
  if (!m) return 0;
  if (m[3] !== undefined) {
    return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  }
  return Number(m[1]) * 60 + Number(m[2]);
}

function parsePoints(raw?: string): SermonPoint[] {
  if (!raw?.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function emptyPoint(): SermonPoint {
  return {
    id: generateDocId('pt'),
    title: '',
    verseRef: '',
    verseText: '',
    content: '',
    illustrationType: 'bible',
    illustration: '',
  };
}

function emptyNote(): Omit<SermonNote, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> {
  return {
    title: '',
    speaker: '',
    church: '',
    series: '',
    category: SERMON_NOTE_CATEGORIES[0],
    date: todayIso(),
    scriptureRef: '',
    tags: '',
    noteType: 'classic',
    notes: '',
    centralIdea: '',
    introduction: '',
    structuredPoints: '[]',
    illustrations: '',
    applications: '',
    conclusion: '',
    personalWord: '',
    aiSummary: '',
    hasAudio: false,
    audioDurationSec: 0,
    audioSizeBytes: 0,
    audioMimeType: '',
    markers: [],
  };
}

export function SermonNotesView({ pendingVerse, onConsumePendingVerse }: SermonNotesViewProps = {}) {
  const { language } = useLanguage();
  const { sermonNotes, saveSermonNote, updateSermonNoteAiSummary, removeSermonNote, showToast } =
    useWorkspace();
  const {
    categories: noteCategories,
    customCategories: customNoteCategories,
    hiddenDefaults: hiddenNoteCategories,
    labelOverrides: noteCategoryOverrides,
    addCategory: addNoteCategory,
    renameCategory: renameNoteCategory,
    removeCategory: removeNoteCategory,
    restoreDefaults: restoreNoteCategories,
  } = useSectionCategories('sermonNotes', SERMON_NOTE_CATEGORIES);

  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchText, setSearchText] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState(emptyNote);
  const [printOpen, setPrintOpen] = useState(false);
  const [points, setPoints] = useState<SermonPoint[]>([]);
  const [saving, setSaving] = useState(false);
  const [versePickerOpen, setVersePickerOpen] = useState(false);
  const [versePickerPointId, setVersePickerPointId] = useState<string | null>(null);
  const [notesPreview, setNotesPreview] = useState(false);
  const notesRef = useRef<HTMLTextAreaElement | null>(null);

  useBackOverlay('sermon-notes-verse-picker', versePickerOpen, 80, () => {
    setVersePickerOpen(false);
    setVersePickerPointId(null);
  });

  useEffect(() => {
    if (!pendingVerse) return;
    setSelectedId(null);
    setPoints([]);
    setDraft({
      ...emptyNote(),
      title: pendingVerse.reference.slice(0, 160),
      scriptureRef: pendingVerse.reference.slice(0, 160),
      notes: pendingVerse.versionName
        ? `${pendingVerse.text}\n\n— Source : ${pendingVerse.versionName}`
        : pendingVerse.text,
    });
    showToast(`Contenu importé dans Notes de sermon (${pendingVerse.reference}).`);
    onConsumePendingVerse?.();
  }, [pendingVerse, onConsumePendingVerse, showToast]);

  // Audio recording
  const recorderRef = useRef<AudioRecorderController | null>(null);
  const importAudioRef = useRef<HTMLInputElement>(null);
  const [bitrateBps, setBitrateBps] = useState(128000);
  const [noiseClean, setNoiseClean] = useState(false);
  const [recState, setRecState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [recElapsed, setRecElapsed] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [recGainDb, setRecGainDb] = useState(0);
  const [markerLabel, setMarkerLabel] = useState('');
  const [markerManualTime, setMarkerManualTime] = useState('');

  const savedSpeakers = useMemo(() => {
    const set = new Set<string>();
    for (const n of sermonNotes) {
      const v = (n.speaker || '').trim();
      if (v) set.add(v);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [sermonNotes]);

  const savedChurches = useMemo(() => {
    const set = new Set<string>();
    for (const n of sermonNotes) {
      const v = (n.church || '').trim();
      if (v) set.add(v);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [sermonNotes]);

  // Audio playback
  const audioElRef = useRef<HTMLAudioElement>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [playGainDb, setPlayGainDb] = useState(0);

  // AI Summary
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    if (recState !== 'recording') return;
    const t = setInterval(() => {
      if (recorderRef.current) {
        setRecElapsed(Math.floor(recorderRef.current.getElapsedSec()));
      }
    }, 500);
    return () => clearInterval(t);
  }, [recState]);

  useEffect(() => {
    return () => {
      recorderRef.current?.cleanup();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  useEffect(() => {
    applyNaturalPlayback(audioElRef.current, playbackSpeed);
  }, [playbackSpeed, audioUrl]);

  useEffect(() => {
    recorderRef.current?.setGainDb(recGainDb);
  }, [recGainDb]);

  useEffect(() => {
    if (audioElRef.current) {
      AudioGainBooster.setElementGainDb(audioElRef.current, playGainDb);
    }
  }, [playGainDb, audioUrl]);

  const replaceAudioUrl = (nextBlob: Blob | null) => {
    setAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextBlob ? URL.createObjectURL(nextBlob) : null;
    });
  };

  const openNote = async (n: SermonNote) => {
    setSelectedId(n.id);
    setPendingBlob(null);
    setPoints(parsePoints(n.structuredPoints));
    setDraft({
      title: n.title,
      speaker: n.speaker || '',
      church: n.church || '',
      series: n.series || '',
      category: n.category || SERMON_NOTE_CATEGORIES[0],
      date: n.date || todayIso(),
      scriptureRef: n.scriptureRef || '',
      tags: n.tags || '',
      noteType: n.noteType || 'classic',
      notes: n.notes || '',
      centralIdea: n.centralIdea || '',
      introduction: n.introduction || '',
      structuredPoints: n.structuredPoints || '[]',
      illustrations: n.illustrations || '',
      applications: n.applications || '',
      conclusion: n.conclusion || '',
      personalWord: n.personalWord || '',
      aiSummary: n.aiSummary || '',
      hasAudio: n.hasAudio,
      audioDurationSec: n.audioDurationSec || 0,
      audioSizeBytes: n.audioSizeBytes || 0,
      audioMimeType: n.audioMimeType || '',
      markers: n.markers || [],
    });

    if (n.hasAudio) {
      try {
        const rec = await loadAudioBlob(`sermon_audio_${n.id}`);
        replaceAudioUrl(rec ? rec.blob : null);
      } catch {
        replaceAudioUrl(null);
      }
    } else {
      replaceAudioUrl(null);
    }
  };

  const handleNew = () => {
    setSelectedId(null);
    setPendingBlob(null);
    setPoints([]);
    replaceAudioUrl(null);
    setDraft(emptyNote());
  };

  const updatePoint = (id: string, patch: Partial<SermonPoint>) => {
    setPoints((prev) => prev.map((pt) => (pt.id === id ? { ...pt, ...patch } : pt)));
  };

  const handleSwitchNoteType = (nextType: SermonNoteType) => {
    setDraft((prev) => ({ ...prev, noteType: nextType }));
  };

  const handleTransferToPreaching = () => {
    const hasAnyContent = Boolean(
      draft.title.trim() ||
        draft.centralIdea?.trim() ||
        draft.introduction?.trim() ||
        draft.notes?.trim() ||
        points.length > 0
    );
    if (!hasAnyContent) {
      showToast('Ajoutez d’abord un titre ou quelques notes avant de transférer.');
      return;
    }
    const devSections = [draft.notes?.trim(), draft.aiSummary?.trim()].filter(Boolean).join('\n\n');
    const pulpitSections = [
      draft.speaker
        ? `Inspiré des notes de : ${draft.speaker}${draft.church ? ` (${draft.church})` : ''}`
        : '',
      draft.personalWord?.trim() ? `Parole personnelle reçue :\n${draft.personalWord.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    dispatchSermonTransfer({
      title: draft.title.trim() || draft.scriptureRef?.trim() || 'Prédication issue de mes notes',
      speaker: draft.speaker,
      church: draft.church,
      series: draft.series,
      scriptureRef: draft.scriptureRef,
      centralIdea: draft.centralIdea,
      introduction: draft.introduction,
      development: devSections,
      structuredPoints: JSON.stringify(points),
      illustrations: draft.illustrations,
      applications: draft.applications,
      conclusion: draft.conclusion,
      pulpitNotes: pulpitSections,
    });
    showToast('Note transférée dans l’atelier de Prédication.');
  };

  const handleStartRec = async () => {
    try {
      const ctrl = new AudioRecorderController();
      recorderRef.current = ctrl;
      setRecElapsed(0);
      await ctrl.start(bitrateBps, (lvl) => setMicLevel(lvl), recGainDb, { noiseClean });
      setRecState('recording');
    } catch {
      showToast('Accès au microphone refusé ou indisponible.');
      setRecState('idle');
    }
  };

  const handlePauseResume = () => {
    if (!recorderRef.current) return;
    if (recState === 'recording') {
      recorderRef.current.pause();
      setRecState('paused');
    } else if (recState === 'paused') {
      recorderRef.current.resume();
      setRecState('recording');
    }
  };

  const handleStopRec = async () => {
    if (!recorderRef.current) return;
    try {
      const result = await recorderRef.current.stop();
      setRecState('idle');
      setMicLevel(0);
      setPendingBlob(result.blob);
      replaceAudioUrl(result.blob);
      setDraft((prev) => ({
        ...prev,
        hasAudio: true,
        audioDurationSec: result.durationSec,
        audioSizeBytes: result.blob.size,
        audioMimeType: result.mimeType,
      }));
      showToast(
        `Audio enregistré (${formatDuration(result.durationSec)} · ${formatBytes(result.blob.size)}). Pensez à enregistrer la note.`
      );
    } catch {
      setRecState('idle');
      showToast('Erreur lors de l’arrêt de l’enregistrement.');
    }
  };

  const handleAddMarker = () => {
    let timeSec = 0;
    if (markerManualTime.trim()) {
      timeSec = parseMarkerSec(markerManualTime.trim());
    } else if (recState !== 'idle') {
      timeSec = recElapsed;
    } else if (audioElRef.current) {
      timeSec = Math.floor(audioElRef.current.currentTime || 0);
    }
    const stamp = formatDuration(timeSec);
    const text = markerLabel.trim() || 'Moment clé';
    const entry = `[${stamp}] ${text}`.slice(0, 160);
    setDraft((prev) => ({
      ...prev,
      markers: [...(prev.markers || []), entry].slice(0, 30),
    }));
    setMarkerLabel('');
    setMarkerManualTime('');
    showToast(`Repère ajouté à ${stamp}.`);
  };

  const handleRemoveMarker = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      markers: (prev.markers || []).filter((_, i) => i !== idx),
    }));
  };

  const handleClearMarkers = () => {
    setDraft((prev) => ({ ...prev, markers: [] }));
    showToast('Repères effacés.');
  };

  const handleImportAudio = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPendingBlob(file);
    replaceAudioUrl(file);
    // Estimate duration via temp audio element
    const url = URL.createObjectURL(file);
    const temp = new Audio(url);
    temp.onloadedmetadata = () => {
      const dur = Number.isFinite(temp.duration) ? Math.round(temp.duration) : 0;
      setDraft((prev) => ({
        ...prev,
        hasAudio: true,
        audioDurationSec: dur,
        audioSizeBytes: file.size,
        audioMimeType: file.type || 'audio/mpeg',
      }));
      URL.revokeObjectURL(url);
    };
    temp.onerror = () => {
      setDraft((prev) => ({
        ...prev,
        hasAudio: true,
        audioSizeBytes: file.size,
        audioMimeType: file.type || 'audio/mpeg',
      }));
      URL.revokeObjectURL(url);
    };
    showToast('Audio importé. Pensez à enregistrer la note.');
  };

  const handleSave = async () => {
    if (!draft.title.trim()) {
      showToast('Veuillez saisir un titre pour cette note.');
      return;
    }
    setSaving(true);
    try {
      const idToUse = selectedId || generateDocId('sn');
      if (pendingBlob) {
        await saveAudioBlob(`sermon_audio_${idToUse}`, pendingBlob, draft.title.trim());
      }
      const payload = { ...draft, structuredPoints: JSON.stringify(points) };
      const id = await saveSermonNote(payload, selectedId || undefined);
      // If newly created and we saved under a pre-generated ID, move/copy blob if IDs differ
      if (pendingBlob && !selectedId && id !== idToUse) {
        await saveAudioBlob(`sermon_audio_${id}`, pendingBlob, draft.title.trim());
        await deleteAudioBlob(`sermon_audio_${idToUse}`).catch(() => {});
      }
      setDraft(payload);
      setPendingBlob(null);
      setSelectedId(id);
      showToast('Note de sermon enregistrée.');
    } catch {
      showToast('Impossible d’enregistrer cette note.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveAudio = async () => {
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
    }
    setPendingBlob(null);
    replaceAudioUrl(null);
    if (selectedId) {
      await deleteAudioBlob(`sermon_audio_${selectedId}`).catch(() => {});
    }
    setDraft((prev) => ({
      ...prev,
      hasAudio: false,
      audioDurationSec: 0,
      audioSizeBytes: 0,
      audioMimeType: '',
      markers: [],
    }));
    showToast('Audio et repères associés retirés.');
  };

  const handleDownloadAudio = () => {
    if (!audioUrl) return;
    const a = document.createElement('a');
    a.href = audioUrl;
    const ext = (draft.audioMimeType || '').includes('mp4')
      ? 'm4a'
      : (draft.audioMimeType || '').includes('ogg')
        ? 'ogg'
        : 'webm';
    a.download = `${(draft.title || 'sermon').toLowerCase().replace(/[^a-z0-9]+/gi, '-')}.${ext}`;
    a.click();
  };

  const handleAiSummary = async () => {
    const structuredText = [
      draft.centralIdea ? `Idée centrale : ${draft.centralIdea}` : '',
      draft.introduction ? `Introduction :\n${draft.introduction}` : '',
      points.length > 0
        ? points
            .map((p, idx) =>
              [
                `Point ${idx + 1} : ${p.title}${p.verseRef ? ` (${p.verseRef})` : ''}`,
                p.content,
                p.illustration ? `Illustration : ${p.illustration}` : '',
              ]
                .filter(Boolean)
                .join('\n')
            )
            .join('\n\n')
        : '',
      draft.illustrations ? `Illustrations :\n${draft.illustrations}` : '',
      draft.applications ? `Applications :\n${draft.applications}` : '',
      draft.conclusion ? `Conclusion :\n${draft.conclusion}` : '',
      draft.notes,
      draft.personalWord ? `Parole personnelle reçue :\n${draft.personalWord}` : '',
    ]
      .filter(Boolean)
      .join('\n\n')
      .trim();

    if (structuredText.length < 15) {
      showToast('Ajoutez quelques lignes de notes avant de demander une synthèse.');
      return;
    }
    setAiLoading(true);
    try {
      const res = await fetch(apiUrl('/api/ai/sermon-note-summary'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: draft.title.trim() || 'Sermon écouté',
          speaker: draft.speaker,
          scriptureRef: draft.scriptureRef,
          notes: structuredText,
        }),
      });
      const data = (await res.json()) as { summary?: string; error?: string };
      if (!res.ok || !data.summary) {
        throw new Error(data.error || 'Erreur de réponse IA.');
      }
      setDraft((prev) => ({ ...prev, aiSummary: data.summary }));
      if (selectedId) {
        await updateSermonNoteAiSummary(selectedId, data.summary);
      }
      showToast('Synthèse IA générée.');
    } catch (err) {
      showToast(formatClientAiError(err, language));
    } finally {
      setAiLoading(false);
    }
  };

  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return sermonNotes.filter((n) => {
      if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        (n.speaker || '').toLowerCase().includes(q) ||
        (n.church || '').toLowerCase().includes(q) ||
        (n.tags || '').toLowerCase().includes(q) ||
        (n.scriptureRef || '').toLowerCase().includes(q)
      );
    });
  }, [sermonNotes, categoryFilter, searchText]);

  const estSizeBytes = Math.round((recElapsed * bitrateBps) / 8);

  return (
    <div className="min-w-0 max-w-full space-y-6 overflow-x-clip">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <p className="font-sans text-xs uppercase tracking-[0.18em] text-[var(--app-gold)]">
            Écoute & mémorisation
          </p>
          <h2 className="mt-1 font-serif text-3xl font-semibold text-[var(--app-ink)]">
            Notes de sermon & audio
          </h2>
          <p className="mt-1 text-sm text-[var(--app-ink-muted)]">
            Enregistrez les prédications, placez des repères horodatés et consignez les paroles reçues.
          </p>
        </div>
        <button
          type="button"
          onClick={handleNew}
          className="inline-flex cursor-pointer items-center gap-1.5 self-start rounded-lg bg-[var(--app-accent)] px-4 py-2 text-xs font-medium text-[var(--app-accent-fg)] hover:opacity-90"
        >
          <Plus className="h-3.5 w-3.5" />
          Nouvelle prise de notes
        </button>
      </div>

      <div className="grid min-w-0 gap-5 lg:grid-cols-12">
        {/* Left: Categorized list */}
        <aside className="min-w-0 space-y-3 lg:col-span-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--app-ink-muted)]" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Titre, orateur, église, tag…"
              className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] py-2 pl-8 pr-3 text-xs text-[var(--app-ink)] focus:border-[var(--app-accent)] focus:outline-none"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2 text-xs text-[var(--app-ink)]"
          >
            <option value="all">Toutes les catégories ({sermonNotes.length})</option>
            {noteCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="max-h-[560px] space-y-2 overflow-y-auto pr-1">
            {filtered.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--app-border-strong)] bg-[var(--app-surface)] p-6 text-center text-xs text-[var(--app-ink-muted)]">
                Aucune note trouvée.
              </div>
            ) : (
              filtered.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => openNote(n)}
                  className={`w-full cursor-pointer rounded-xl border p-3.5 text-left transition ${
                    selectedId === n.id
                      ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)]'
                      : 'border-[var(--app-border)] bg-[var(--app-surface)] hover:border-[var(--app-border-strong)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate font-serif text-base font-semibold text-[var(--app-ink)]">
                      {n.title}
                    </p>
                    <div className="flex shrink-0 items-center gap-1">
                      {n.noteType === 'structured' && (
                        <span className="rounded bg-[var(--app-accent-soft)] px-1.5 py-0.5 text-[9.5px] font-semibold text-[var(--app-accent)]">
                          Structurée
                        </span>
                      )}
                      {n.hasAudio && (
                        <Volume2 className="mt-0.5 h-3.5 w-3.5 text-[var(--app-gold)]" />
                      )}
                    </div>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-[var(--app-ink-muted)]">
                    {[n.speaker, n.category].filter(Boolean).join(' · ')}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--app-ink-muted)]">
                    <span>{formatFrenchDate(n.date)}</span>
                    {n.hasAudio && (
                      <span className="tabular-nums">
                        {formatDuration(n.audioDurationSec)} · {formatBytes(n.audioSizeBytes)}
                      </span>
                    )}
                  </div>
                </button>
              ))
            )}
          </div>
        </aside>

        {/* Right: Audio Recorder + Note Editor */}
        <section className="min-w-0 space-y-5 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-6 lg:col-span-8">
          {/* Title & Save */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--app-border)] pb-3">
            <input
              type="text"
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              placeholder="Titre du sermon écouté…"
              className="w-full min-w-0 flex-1 bg-transparent font-serif text-xl font-semibold focus:outline-none sm:text-2xl"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPrintOpen(true)}
                title="Plein écran / PDF / Image"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-2 text-xs font-medium text-[var(--app-ink)] hover:border-[var(--app-accent)]"
              >
                <Maximize2 className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                <span className="hidden sm:inline">PDF / Image</span>
              </button>
              <button
                type="button"
                onClick={handleTransferToPreaching}
                title="Transférer cette note directement dans l’atelier de Prédication"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-gold)]/45 bg-[var(--app-surface-muted)] px-3 py-2 text-xs font-medium text-[var(--app-gold)] hover:opacity-90"
              >
                <Send className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Transférer → Prédication</span>
                <span className="sm:hidden">Prédication</span>
              </button>
              {selectedId && (
                <button
                  type="button"
                  onClick={async () => {
                    await removeSermonNote(selectedId);
                    handleNew();
                    showToast('Note supprimée.');
                  }}
                  className="rounded-lg border border-[#DDD6CA] p-2 text-rose-600 hover:bg-rose-50 dark:border-[#303640] dark:hover:bg-rose-950/30"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-medium text-white hover:bg-[#172E4C] disabled:opacity-60 dark:bg-[#7EA6D8] dark:text-[#111316]"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                Enregistrer
              </button>
            </div>
          </div>

          {/* Compressed Audio Studio */}
          <div className="space-y-3 rounded-xl border border-[#E4DFD6] bg-[#F8F5EE] p-4 dark:border-[#2A2F38] dark:bg-[#13161B]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1C1917] dark:text-[#F2EFEA]">
                <Mic className="h-4 w-4 text-[#8B6D3B] dark:text-[#C4A56E]" />
                Enregistrement audio compressé (Opus mono local)
              </p>
              <select
                value={bitrateBps}
                disabled={recState !== 'idle'}
                onChange={(e) => setBitrateBps(Number(e.target.value))}
                className="rounded-lg border border-[#DDD6CA] bg-white px-2.5 py-1 text-[11px] dark:border-[#303640] dark:bg-[#191C21]"
              >
                {BITRATE_OPTIONS.map((b) => (
                  <option key={b.bps} value={b.bps}>
                    {b.label} ({b.estPerHour})
                  </option>
                ))}
              </select>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--app-ink-muted)]">
                <input
                  type="checkbox"
                  checked={noiseClean}
                  disabled={recState !== 'idle'}
                  onChange={(e) => setNoiseClean(e.target.checked)}
                  className="accent-[var(--app-accent)]"
                />
                Réduction de bruit (lieu bruyant)
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {recState === 'idle' ? (
                <>
                  <button
                    type="button"
                    onClick={handleStartRec}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B3A3A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#752E2E]"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    Enregistrer le sermon
                  </button>
                  <input
                    ref={importAudioRef}
                    type="file"
                    accept="audio/*"
                    onChange={handleImportAudio}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => importAudioRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6CA] bg-white px-3 py-2 text-xs font-medium hover:bg-[#F3EFE7] dark:border-[#303640] dark:bg-[#191C21]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Importer audio
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handlePauseResume}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6CA] bg-white px-3 py-2 text-xs font-medium dark:border-[#303640] dark:bg-[#191C21]"
                  >
                    {recState === 'recording' ? (
                      <>
                        <Pause className="h-3.5 w-3.5" /> Pause
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" /> Reprendre
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleStopRec}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1C1917] px-3.5 py-2 text-xs font-medium text-white dark:bg-[#F2EFEA] dark:text-[#111316]"
                  >
                    <Square className="h-3.5 w-3.5" />
                    Terminer
                  </button>
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums text-[#8B3A3A] dark:text-rose-400">
                    <Clock className="h-3.5 w-3.5" />
                    {formatDuration(recElapsed)} · {formatBytes(estSizeBytes)}
                  </span>
                  <div className="h-2 w-24 overflow-hidden rounded-full bg-[#E4DFD6] dark:bg-[#2A2F38]">
                    <div
                      className="h-full bg-[#8B6D3B] transition-all duration-75 dark:bg-[#C4A56E]"
                      style={{ width: `${Math.round(micLevel * 100)}%` }}
                    />
                  </div>
                </>
              )}
            </div>

            {/* Recording Gain (dB) */}
            <label className="flex flex-wrap items-center gap-2.5 text-[11px] text-[#6B655D] dark:text-[#A39E96]">
              <span className="shrink-0 font-medium">Gain micro</span>
              <input
                type="range"
                min={-12}
                max={18}
                step={1}
                value={recGainDb}
                onChange={(e) => setRecGainDb(Number(e.target.value))}
                className="min-w-[120px] flex-1 accent-[var(--app-accent)]"
              />
              <span className="w-12 text-right font-mono font-semibold tabular-nums text-[#1C1917] dark:text-[#F2EFEA]">
                {formatDb(recGainDb)}
              </span>
              {recGainDb !== 0 && (
                <button
                  type="button"
                  onClick={() => setRecGainDb(0)}
                  className="rounded border border-[#DDD6CA] px-1.5 py-0.5 text-[10px] hover:bg-white dark:border-[#303640] dark:hover:bg-[#191C21]"
                >
                  0 dB
                </button>
              )}
            </label>

            {/* Playback player */}
            {audioUrl && (
              <div className="space-y-2 border-t border-[#E4DFD6] pt-3 dark:border-[#2A2F38]">
                <audio ref={audioElRef} controls src={audioUrl} className="w-full" />
                <AbLoopBar mediaRef={audioElRef} srcKey={audioUrl} />
                <label className="flex flex-wrap items-center gap-2.5 text-[11px] text-[#6B655D] dark:text-[#A39E96]">
                  <Volume2 className="h-3.5 w-3.5 shrink-0" />
                  <span className="shrink-0 font-medium">Gain lecture</span>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={1}
                    value={playGainDb}
                    onChange={(e) => setPlayGainDb(Number(e.target.value))}
                    className="min-w-[120px] flex-1 accent-[var(--app-gold)]"
                  />
                  <span className="w-12 text-right font-mono font-semibold tabular-nums text-[#1C1917] dark:text-[#F2EFEA]">
                    {formatDb(playGainDb)}
                  </span>
                  {playGainDb !== 0 && (
                    <button
                      type="button"
                      onClick={() => setPlayGainDb(0)}
                      className="rounded border border-[#DDD6CA] px-1.5 py-0.5 text-[10px] hover:bg-white dark:border-[#303640] dark:hover:bg-[#191C21]"
                    >
                      0 dB
                    </button>
                  )}
                </label>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1">
                    <span className="text-[#6B655D] dark:text-[#A39E96]">Vitesse :</span>
                    {SPEED_OPTIONS.map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => setPlaybackSpeed(sp)}
                        className={`rounded px-2 py-0.5 ${
                          playbackSpeed === sp
                            ? 'bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316]'
                            : 'bg-white text-[#57524A] dark:bg-[#191C21] dark:text-[#B8B2A9]'
                        }`}
                      >
                        {sp}×
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[#7A746B]">
                      {formatDuration(draft.audioDurationSec)} · {formatBytes(draft.audioSizeBytes)}
                    </span>
                    <button
                      type="button"
                      onClick={handleDownloadAudio}
                      className="inline-flex items-center gap-1 rounded border border-[#DDD6CA] bg-white px-2 py-0.5 hover:bg-[#F3EFE7] dark:border-[#303640] dark:bg-[#191C21]"
                    >
                      <Download className="h-3 w-3" />
                      Exporter
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveAudio}
                      className="text-rose-600 hover:underline"
                    >
                      Retirer
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Timestamped Markers (always visible so users can manage markers even before loading audio) */}
            <div className="space-y-2 border-t border-[var(--app-border)] pt-3">
              <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--app-ink)]">
                  <Flag className="h-3.5 w-3.5 text-[var(--app-gold)]" />
                  Repères audio ({draft.markers?.length || 0})
                </span>
                {!audioUrl && recState === 'idle' && (
                  <span className="text-[var(--app-ink-muted)]">
                    Saisissez un horodatage (ex: 12:30) ou chargez un audio
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={markerManualTime}
                  onChange={(e) => setMarkerManualTime(e.target.value)}
                  placeholder={recState !== 'idle' ? formatDuration(recElapsed) : 'mm:ss'}
                  aria-label="Horodatage du repère"
                  className="w-20 shrink-0 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--app-ink)] focus:border-[var(--app-accent)] focus:outline-none"
                />
                <input
                  type="text"
                  value={markerLabel}
                  onChange={(e) => setMarkerLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddMarker();
                    }
                  }}
                  placeholder="Libellé du repère (ex: Citation forte, prière…)"
                  className="min-w-0 flex-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1.5 text-xs text-[var(--app-ink)] focus:border-[var(--app-accent)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddMarker}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[var(--app-gold)]/45 bg-[var(--app-surface)] px-3 py-1.5 text-xs font-medium text-[var(--app-gold)] hover:bg-[var(--app-surface-muted)]"
                >
                  <Flag className="h-3 w-3" />
                  Poser repère
                </button>
              </div>
            </div>

            {draft.markers && draft.markers.length > 0 && (
              <div className="space-y-1.5 border-t border-[#E4DFD6] pt-2.5 dark:border-[#2A2F38]">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#7A746B]">
                  <span>
                    Repères ({draft.markers.length})
                    {!audioUrl && recState === 'idle' ? ' — aucun audio associé' : ''}
                  </span>
                  <button
                    type="button"
                    onClick={handleClearMarkers}
                    className="text-rose-600 hover:underline dark:text-rose-400"
                  >
                    Effacer les repères
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {draft.markers.map((m, idx) => (
                    <span
                      key={`${m}-${idx}`}
                      className="inline-flex max-w-full items-center gap-1 rounded-md border border-[#E4DFD6] bg-white pl-2 pr-1 py-0.5 text-[11px] dark:border-[#303640] dark:bg-[#191C21]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          const sec = parseMarkerSec(m);
                          if (audioElRef.current && audioUrl) {
                            audioElRef.current.currentTime = sec;
                            audioElRef.current.play().catch(() => {});
                          }
                        }}
                        className={`truncate text-left ${
                          audioUrl ? 'hover:text-[#1E3A5F] dark:hover:text-[#7EA6D8]' : 'cursor-default opacity-70'
                        }`}
                        title={audioUrl ? 'Aller à ce moment de l’audio' : 'Aucun audio chargé'}
                      >
                        {m}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveMarker(idx)}
                        aria-label="Supprimer ce repère"
                        className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-[#8A8277] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Categorization fields */}
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            <div className="min-w-0 text-xs">
              <span className="text-[var(--app-ink-muted)]">Orateur / Prédicateur</span>
              <input
                type="text"
                list="ese-saved-speakers"
                value={draft.speaker || ''}
                onChange={(e) => setDraft({ ...draft, speaker: e.target.value })}
                placeholder="Saisir ou choisir…"
                className="mt-1 w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1.5 text-xs text-[var(--app-ink)]"
              />
              <datalist id="ese-saved-speakers">
                {savedSpeakers.map((sp) => (
                  <option key={sp} value={sp} />
                ))}
              </datalist>
              {savedSpeakers.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {savedSpeakers.slice(0, 6).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setDraft({ ...draft, speaker: sp })}
                      className={`cursor-pointer rounded border px-1.5 py-0.5 text-[10px] ${
                        draft.speaker === sp
                          ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)] font-medium'
                          : 'border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)]'
                      }`}
                    >
                      {sp}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="min-w-0 text-xs">
              <span className="text-[var(--app-ink-muted)]">Église / Événement</span>
              <input
                type="text"
                list="ese-saved-churches"
                value={draft.church || ''}
                onChange={(e) => setDraft({ ...draft, church: e.target.value })}
                placeholder="Saisir ou choisir…"
                className="mt-1 w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1.5 text-xs text-[var(--app-ink)]"
              />
              <datalist id="ese-saved-churches">
                {savedChurches.map((ch) => (
                  <option key={ch} value={ch} />
                ))}
              </datalist>
              {savedChurches.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {savedChurches.slice(0, 6).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => setDraft({ ...draft, church: ch })}
                      className={`cursor-pointer rounded border px-1.5 py-0.5 text-[10px] ${
                        draft.church === ch
                          ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)] font-medium'
                          : 'border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)]'
                      }`}
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="text-xs">
              <span className="text-[#6B655D] dark:text-[#A39E96]">Catégorie</span>
              <CategorySelect
                className="mt-1"
                value={draft.category}
                onChange={(next) => setDraft({ ...draft, category: next })}
                categories={noteCategories}
                customCategories={customNoteCategories}
                onAddCategory={addNoteCategory}
                onRenameCategory={renameNoteCategory}
                onRemoveCustomCategory={removeNoteCategory}
                onRestoreDefaults={restoreNoteCategories}
                hasHiddenDefaults={hiddenNoteCategories.length > 0}
                labelOverrides={noteCategoryOverrides}
                selectClassName="min-h-[38px] min-w-0 flex-1 rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] px-2.5 py-1.5 text-xs dark:border-[#303640] dark:bg-[#111316]"
              />
            </div>
            <label className="text-xs">
              <span className="text-[#6B655D] dark:text-[#A39E96]">Date</span>
              <input
                type="date"
                value={draft.date}
                onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] px-2.5 py-1.5 text-xs dark:border-[#303640] dark:bg-[#111316]"
              />
            </label>
            <div className="text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B655D] dark:text-[#A39E96]">Référence biblique</span>
                <div className="flex items-center gap-2">
                  {draft.scriptureRef?.trim() && (
                    <button
                      type="button"
                      onClick={() => dispatchOpenBibleRef({ reference: draft.scriptureRef!.split('·')[0].trim() })}
                      className="inline-flex cursor-pointer items-center gap-1 font-medium text-[var(--app-gold)] hover:underline"
                    >
                      Ouvrir
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setVersePickerOpen(true)}
                    className="inline-flex cursor-pointer items-center gap-1 font-medium text-[var(--app-accent)] hover:underline"
                  >
                    <BookOpen className="h-3 w-3" />
                    Verset
                  </button>
                </div>
              </div>
              <input
                type="text"
                value={draft.scriptureRef || ''}
                onChange={(e) => setDraft({ ...draft, scriptureRef: e.target.value })}
                placeholder="Ex: Romains 8:1-17"
                className="mt-1 w-full rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] px-2.5 py-1.5 text-xs dark:border-[#303640] dark:bg-[#111316]"
              />
            </div>
            <label className="text-xs">
              <span className="text-[#6B655D] dark:text-[#A39E96]">Tags (séparés par virgules)</span>
              <input
                type="text"
                value={draft.tags || ''}
                onChange={(e) => setDraft({ ...draft, tags: e.target.value })}
                placeholder="foi, grâce, famille…"
                className="mt-1 w-full rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] px-2.5 py-1.5 text-xs dark:border-[#303640] dark:bg-[#111316]"
              />
            </label>
          </div>

          {/* Mode de prise de notes (Classique vs Structurée compatible Prédication) */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--app-ink)]">
                <Layers className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                Type de prise de notes
              </p>
              <p className="text-[11px] text-[var(--app-ink-muted)]">
                {draft.noteType === 'structured'
                  ? 'Structure complète (idée centrale, points, illustrations, applications) prête pour Prédication.'
                  : 'Prise de notes libre et rapide pendant l’écoute du message.'}
              </p>
            </div>
            <div className="inline-flex overflow-hidden rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => handleSwitchNoteType('classic')}
                className={`cursor-pointer rounded-md px-3 py-1.5 font-medium transition ${
                  (draft.noteType || 'classic') === 'classic'
                    ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)]'
                    : 'text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]'
                }`}
              >
                Classique
              </button>
              <button
                type="button"
                onClick={() => handleSwitchNoteType('structured')}
                className={`cursor-pointer rounded-md px-3 py-1.5 font-medium transition ${
                  draft.noteType === 'structured'
                    ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)]'
                    : 'text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]'
                }`}
              >
                Structurée · Prédication
              </button>
            </div>
          </div>

          {draft.noteType === 'structured' && (
            <div className="space-y-4 rounded-xl border border-[var(--app-accent)]/30 bg-[var(--app-bg)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--app-accent)]">
                  Plan structuré du message
                </span>
                <button
                  type="button"
                  onClick={handleTransferToPreaching}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[var(--app-accent)] px-3 py-1.5 text-[11px] font-semibold text-[var(--app-accent-fg)] hover:opacity-90"
                >
                  <Send className="h-3 w-3" />
                  Transférer vers Prédication
                </button>
              </div>

              <label className="block text-xs">
                <span className="text-[var(--app-ink-muted)]">Idée centrale retenue</span>
                <input
                  type="text"
                  value={draft.centralIdea || ''}
                  onChange={(e) => setDraft({ ...draft, centralIdea: e.target.value })}
                  placeholder="La vérité principale du message en une phrase…"
                  className="mt-1 w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2 text-sm text-[var(--app-ink)]"
                />
              </label>

              <label className="block text-xs">
                <span className="text-[var(--app-ink-muted)]">Introduction / Accroche</span>
                <textarea
                  rows={2}
                  value={draft.introduction || ''}
                  onChange={(e) => setDraft({ ...draft, introduction: e.target.value })}
                  placeholder="Question posée, contexte du passage ou anecdote d’ouverture…"
                  className="mt-1 w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] p-2.5 text-sm leading-relaxed text-[var(--app-ink)]"
                />
              </label>

              {/* Structured Points Builder matching PreachingView */}
              <div className="space-y-2.5 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--app-ink)]">
                    Points principaux ({points.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setPoints((prev) => [...prev, emptyPoint()])}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[var(--app-accent)] px-2.5 py-1 text-[11px] font-medium text-[var(--app-accent-fg)]"
                  >
                    <Plus className="h-3 w-3" />
                    Ajouter un point
                  </button>
                </div>

                {points.length === 0 ? (
                  <p className="py-2 text-center text-xs italic text-[var(--app-ink-muted)]">
                    Ajoutez les grands points du message avec leurs versets et illustrations.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {points.map((pt, idx) => (
                      <div
                        key={pt.id}
                        className="space-y-2 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--app-gold)]">
                            Point {idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPoints((prev) => prev.filter((item) => item.id !== pt.id))}
                            className="cursor-pointer rounded p-1 text-[var(--app-ink-muted)] hover:text-rose-600"
                            aria-label="Supprimer ce point"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <input
                          type="text"
                          value={pt.title}
                          onChange={(e) => updatePoint(pt.id, { title: e.target.value })}
                          placeholder="Titre du point…"
                          className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-1.5 text-sm font-medium text-[var(--app-ink)]"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={pt.verseRef || ''}
                            onChange={(e) => updatePoint(pt.id, { verseRef: e.target.value })}
                            placeholder="Verset d’appui (ex: Romains 8:28)"
                            className="min-w-0 flex-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1 text-xs text-[var(--app-ink)]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setVersePickerPointId(pt.id);
                              setVersePickerOpen(true);
                            }}
                            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-muted)] px-2.5 py-1 text-xs font-medium text-[var(--app-accent)]"
                          >
                            <BookOpen className="h-3 w-3" />
                            Verset
                          </button>
                        </div>
                        {pt.verseText && (
                          <textarea
                            rows={2}
                            value={pt.verseText}
                            onChange={(e) => updatePoint(pt.id, { verseText: e.target.value })}
                            className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1.5 font-serif text-xs italic text-[var(--app-ink)]"
                          />
                        )}
                        <textarea
                          rows={2}
                          value={pt.content || ''}
                          onChange={(e) => updatePoint(pt.id, { content: e.target.value })}
                          placeholder="Explication et développement…"
                          className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1.5 text-xs leading-relaxed text-[var(--app-ink)]"
                        />
                        <div className="space-y-1.5 rounded-lg border border-dashed border-[var(--app-gold)]/40 bg-[var(--app-surface-muted)]/60 p-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--app-gold)]">
                              <Lightbulb className="h-3 w-3" />
                              Illustration
                            </span>
                            <div className="inline-flex overflow-hidden rounded-md border border-[var(--app-border)] text-[10px]">
                              {(['bible', 'quotidien'] as const).map((tp) => (
                                <button
                                  key={tp}
                                  type="button"
                                  onClick={() => updatePoint(pt.id, { illustrationType: tp })}
                                  className={`cursor-pointer px-2 py-0.5 font-medium ${
                                    pt.illustrationType === tp
                                      ? 'bg-[var(--app-gold)] text-white'
                                      : 'bg-[var(--app-surface)] text-[var(--app-ink-muted)]'
                                  }`}
                                >
                                  {tp === 'bible' ? 'Biblique' : 'Quotidien'}
                                </button>
                              ))}
                            </div>
                          </div>
                          <textarea
                            rows={2}
                            value={pt.illustration || ''}
                            onChange={(e) => updatePoint(pt.id, { illustration: e.target.value })}
                            placeholder="Illustration entendue pour ce point…"
                            className="w-full rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1 text-xs text-[var(--app-ink)]"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs">
                  <span className="text-[var(--app-ink-muted)]">Illustrations transversales</span>
                  <textarea
                    rows={3}
                    value={draft.illustrations || ''}
                    onChange={(e) => setDraft({ ...draft, illustrations: e.target.value })}
                    placeholder="Témoignages, métaphores, exemples…"
                    className="mt-1 w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] p-2.5 text-xs leading-relaxed text-[var(--app-ink)]"
                  />
                </label>
                <label className="block text-xs">
                  <span className="text-[var(--app-ink-muted)]">Applications pratiques</span>
                  <textarea
                    rows={3}
                    value={draft.applications || ''}
                    onChange={(e) => setDraft({ ...draft, applications: e.target.value })}
                    placeholder="Actions concrètes, défis hebdomadaires…"
                    className="mt-1 w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] p-2.5 text-xs leading-relaxed text-[var(--app-ink)]"
                  />
                </label>
              </div>

              <label className="block text-xs">
                <span className="text-[var(--app-ink-muted)]">Conclusion & appel final</span>
                <textarea
                  rows={2}
                  value={draft.conclusion || ''}
                  onChange={(e) => setDraft({ ...draft, conclusion: e.target.value })}
                  placeholder="Résumé final, prière ou appel lancé…"
                  className="mt-1 w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] p-2.5 text-xs leading-relaxed text-[var(--app-ink)]"
                />
              </label>
            </div>
          )}

          {/* Notes Area */}
          <div className="space-y-1 text-xs">
            <span className="block text-[var(--app-ink-muted)]">
              {draft.noteType === 'structured'
                ? 'Notes libres complémentaires (optionnel)'
                : 'Notes prises pendant l’écoute (formatage personnalisable)'}
            </span>
            <div>
              <FormattedNoteToolbar
                value={draft.notes || ''}
                onChange={(next) => setDraft({ ...draft, notes: next })}
                textareaRef={notesRef}
                previewMode={notesPreview}
                onTogglePreview={() => setNotesPreview((v) => !v)}
                onInsertVerse={() => setVersePickerOpen(true)}
              />
              {notesPreview ? (
                <div className="min-h-[180px] rounded-b-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-4">
                  {draft.notes?.trim() ? (
                    <MarkdownText text={draft.notes} />
                  ) : (
                    <p className="text-xs italic text-[var(--app-ink-muted)]">
                      Aucune note à prévisualiser.
                    </p>
                  )}
                </div>
              ) : (
                <textarea
                  ref={notesRef}
                  rows={draft.noteType === 'structured' ? 4 : 9}
                  value={draft.notes || ''}
                  onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                  placeholder="Notez les idées clés, les passages lus, ce qui touche votre cœur et les questions à approfondir…"
                  className="w-full rounded-b-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3 text-sm leading-relaxed text-[var(--app-ink)] focus:border-[var(--app-accent)] focus:outline-none"
                />
              )}
            </div>
          </div>

          {/* Personal Word / Prophecy Received */}
          <div className="space-y-1.5 rounded-xl border border-[var(--app-gold)]/40 bg-[var(--app-surface-muted)] p-3.5 sm:p-4">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--app-gold)]">
              <Sparkles className="h-3.5 w-3.5" />
              Parole personnelle reçue / Prophétie
            </p>
            <p className="text-[11px] text-[var(--app-ink-muted)]">
              Notez ici toute parole particulière, exhortation prophétique ou conviction reçue pour votre vie pendant ce moment.
            </p>
            <textarea
              rows={3}
              value={draft.personalWord || ''}
              onChange={(e) => setDraft({ ...draft, personalWord: e.target.value })}
              placeholder="Écrivez la parole reçue, le verset confirmateur ou la date d’accomplissement attendue…"
              className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] p-3 font-serif text-sm italic leading-relaxed text-[var(--app-ink)] focus:border-[var(--app-gold)] focus:outline-none"
            />
          </div>

          {/* AI Summary */}
          <div className="space-y-3 border-t border-[var(--app-border)] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleAiSummary}
                disabled={aiLoading}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-gold)]/40 bg-[var(--app-surface-muted)] px-3.5 py-2 text-xs font-medium text-[var(--app-ink)] hover:opacity-90 disabled:opacity-60"
              >
                {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-[var(--app-gold)]" />}
                Synthétiser mes notes avec l’IA
              </button>
              {draft.aiSummary && <TypographyPopoverButton compact />}
            </div>

            {draft.aiSummary && (
              <div className="space-y-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-4 sm:p-5">
                <MarkdownText text={draft.aiSummary} />
                <AiContentActions
                  compact
                  title={draft.title.trim() || draft.scriptureRef || 'Synthèse de sermon IA'}
                  sourceLabel="Notes de sermon IA"
                  content={draft.aiSummary}
                  excludeTargets={['sermonNotes']}
                  extraActions={
                    <button
                      type="button"
                      onClick={() => {
                        setDraft((prev) => ({
                          ...prev,
                          notes: prev.notes
                            ? `${prev.notes}\n\n${prev.aiSummary}`
                            : prev.aiSummary || '',
                        }));
                        showToast('Synthèse insérée dans vos notes.');
                      }}
                      className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 text-[11px] font-medium text-[var(--app-ink)] hover:border-[var(--app-accent)]"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Insérer dans Notes</span>
                    </button>
                  }
                />
              </div>
            )}
          </div>
        </section>
      </div>
      <BibleVersePickerModal
        open={versePickerOpen}
        onClose={() => {
          setVersePickerOpen(false);
          setVersePickerPointId(null);
        }}
        title={
          versePickerPointId
            ? 'Choisir un verset d’appui pour ce point'
            : 'Insérer un verset dans vos notes'
        }
        onSelect={(h) => {
          if (versePickerPointId) {
            updatePoint(versePickerPointId, {
              verseRef: h.reference,
              verseText: h.text,
            });
            setVersePickerPointId(null);
          } else {
            const snippet = formatVerseInsertSnippet(h);
            setDraft((prev) => ({
              ...prev,
              scriptureRef: prev.scriptureRef ? `${prev.scriptureRef} · ${h.reference}` : h.reference,
              notes: prev.notes ? `${prev.notes}\n\n${snippet}` : snippet,
            }));
          }
        }}
      />
      <NoteFullscreenPrintModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        doc={{
          title: draft.title || 'Note de sermon',
          subtitle: [draft.speaker, draft.church].filter(Boolean).join(' · ') || 'Écoute de sermon',
          categoryLabel: 'Note de sermon',
          dateLabel: draft.date ? formatFrenchDate(draft.date) : undefined,
          metadata: [
            ...(draft.scriptureRef ? [{ label: 'Référence', value: draft.scriptureRef }] : []),
            ...(draft.series ? [{ label: 'Série', value: draft.series }] : []),
            ...(draft.tags ? [{ label: 'Mots-clés', value: draft.tags }] : []),
          ],
          sections: [
            ...(draft.notes ? [{ heading: 'Notes', content: draft.notes }] : []),
            ...(draft.centralIdea ? [{ heading: 'Idée centrale', content: draft.centralIdea }] : []),
            ...(draft.introduction ? [{ heading: 'Introduction', content: draft.introduction }] : []),
            ...(() => {
              const pts = parsePoints(draft.structuredPoints);
              return pts.length > 0
                ? [
                    {
                      heading: 'Points retenus',
                      content: pts
                        .map(
                          (p, i) =>
                            `### ${i + 1}. ${p.title || 'Point'}${p.verseRef ? ` (${p.verseRef})` : ''}\n${p.verseText ? `> ${p.verseText}\n` : ''}${p.content || ''}${p.illustration ? `\n\n*Illustration :* ${p.illustration}` : ''}`
                        )
                        .join('\n\n'),
                    },
                  ]
                : [];
            })(),
            ...(draft.illustrations ? [{ heading: 'Illustrations', content: draft.illustrations }] : []),
            ...(draft.applications ? [{ heading: 'Applications', content: draft.applications }] : []),
            ...(draft.conclusion ? [{ heading: 'Conclusion', content: draft.conclusion }] : []),
            ...(draft.personalWord ? [{ heading: 'Parole personnelle', content: draft.personalWord }] : []),
            ...(draft.aiSummary ? [{ heading: 'Résumé', content: draft.aiSummary }] : []),
          ],
        }}
      />
    </div>
  );
}

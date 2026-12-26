import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Edit3,
  Eye,
  Link2,
  ListMusic,
  Maximize2,
  Mic,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Square,
  Star,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { useBackOverlay } from '../lib/backNavigation';
import { AFFIRMATION_CATEGORIES, formatDuration, todayIso } from '../lib/constants';
import {
  AmbientSoundEngine,
  AudioGainBooster,
  AudioRecorderController,
  deleteAudioBlob,
  formatDb,
  loadAudioBlob,
  saveAudioBlob,
} from '../lib/audio';
import { affirmationVoiceKey } from '../lib/affirmationPlaylists';
import { useSectionCategories } from '../lib/customCategories';
import { AbLoopBar } from '../components/AbLoopBar';
import { AffirmationPlaylistsPanel } from '../components/AffirmationPlaylistsPanel';
import { BibleVersePickerModal } from '../components/BibleVersePickerModal';
import { CategorySelect } from '../components/CategorySelect';
import {
  GoalFocusTimer,
  loadGoalSessions,
  saveGoalSessions,
  type GoalFocusSession,
} from '../components/GoalFocusTimer';
import { NoteFullscreenPrintModal } from '../components/NoteFullscreenPrintModal';
import { VisualImageControl } from '../components/VisualImageControl';
import type { ExportableNoteDocument } from '../lib/noteExport';
import {
  declarationImageKey,
  deleteVisualImage,
  loadVisualImage,
  saveVisualImage,
  type CompressedImageResult,
} from '../lib/visualMedia';
import type {
  Affirmation,
  AmbientSoundId,
  AppSection,
  VerseHandoff,
} from '../lib/types';

interface AffirmationsViewProps {
  pendingVerse?: VerseHandoff | null;
  onConsumePendingVerse?: () => void;
  onNavigateSection: (section: AppSection) => void;
}

type DeclarationFilter = 'all' | 'withVisualization' | 'favorites';

function ProgressRing({
  current,
  target,
  size = 56,
  stroke = 4,
}: {
  current: number;
  target: number;
  size?: number;
  stroke?: number;
}) {
  const safeTarget = Math.max(1, target);
  const ratio = Math.min(1, current / safeTarget);
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - ratio);
  const done = current >= safeTarget;
  return (
    <svg width={size} height={size} className="shrink-0 -rotate-90" aria-hidden="true">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--app-border)"
        strokeWidth={stroke}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={done ? 'var(--app-gold)' : 'var(--app-accent)'}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={circ}
        strokeDashoffset={offset}
        className="transition-[stroke-dashoffset] duration-300"
      />
    </svg>
  );
}

const VISUAL_SOUNDS: { id: AmbientSoundId; label: string }[] = [
  { id: 'none', label: 'Silence' },
  { id: 'rain', label: 'Pluie douce' },
  { id: 'forest', label: 'Vent léger' },
  { id: 'pad', label: 'Accord' },
  { id: 'ocean', label: 'Vagues' },
];

const BREATH_PHASES = [
  { label: 'Inspirez doucement', durationMs: 4000 },
  { label: 'Retenez en paix', durationMs: 2500 },
  { label: 'Expirez lentement', durationMs: 4500 },
  { label: 'Demeurez dans le silence', durationMs: 2000 },
];

export function AffirmationsView({
  pendingVerse,
  onConsumePendingVerse,
  onNavigateSection,
}: AffirmationsViewProps) {
  const {
    affirmations,
    goals,
    prayers,
    meditations,
    sermons,
    saveAffirmation,
    incrementAffirmation,
    resetAffirmationToday,
    toggleAffirmationFavorite,
    removeAffirmation,
    showToast,
  } = useWorkspace();

  const {
    categories: declarationCategories,
    customCategories: customDeclarationCategories,
    hiddenDefaults: hiddenDeclarationCategories,
    labelOverrides: declarationCategoryOverrides,
    addCategory: addDeclarationCategory,
    renameCategory: renameDeclarationCategory,
    removeCategory: removeDeclarationCategory,
    restoreDefaults: restoreDeclarationCategories,
  } = useSectionCategories('declarations', AFFIRMATION_CATEGORIES);

  const [mainTab, setMainTab] = useState<'declarations' | 'playlists' | 'pomodoro'>('declarations');
  const [filter, setFilter] = useState<DeclarationFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [voiceMap, setVoiceMap] = useState<Record<string, boolean>>({});
  const [focusSessions, setFocusSessions] = useState<GoalFocusSession[]>(() => loadGoalSessions());
  const [printDoc, setPrintDoc] = useState<ExportableNoteDocument | null>(null);

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [statement, setStatement] = useState('');
  const [visualization, setVisualization] = useState('');
  const [category, setCategory] = useState(AFFIRMATION_CATEGORIES[0]);
  const [scriptureRef, setScriptureRef] = useState('');
  const [scriptureText, setScriptureText] = useState('');
  const [dailyTarget, setDailyTarget] = useState(3);
  const [linkedGoalId, setLinkedGoalId] = useState('');
  const [linkedPrayerId, setLinkedPrayerId] = useState('');
  const [linkedMeditationId, setLinkedMeditationId] = useState('');
  const [linkedSermonId, setLinkedSermonId] = useState('');
  const [saving, setSaving] = useState(false);

  // Voice recording inside modal
  const recorderRef = useRef<AudioRecorderController | null>(null);
  const modalAudioRef = useRef<HTMLAudioElement | null>(null);
  const [recState, setRecState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [recElapsed, setRecElapsed] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [recGainDb, setRecGainDb] = useState(0);
  const [playGainDb, setPlayGainDb] = useState(0);
  const [modalVoiceUrl, setModalVoiceUrl] = useState<string | null>(null);
  const [pendingVoiceBlob, setPendingVoiceBlob] = useState<Blob | null>(null);
  const [markedVoiceRemoved, setMarkedVoiceRemoved] = useState(false);

  // Representative visualization image inside modal & cards (IndexedDB)
  const [imageMap, setImageMap] = useState<Record<string, string>>({});
  const imageMapRef = useRef<Record<string, string>>({});
  const [modalImageUrl, setModalImageUrl] = useState<string | null>(null);
  const [modalImageSizeBytes, setModalImageSizeBytes] = useState<number>(0);
  const [pendingImage, setPendingImage] = useState<CompressedImageResult | null>(null);
  const [markedImageRemoved, setMarkedImageRemoved] = useState(false);

  const [pickerOpen, setPickerOpen] = useState(false);

  // Visualization overlay state
  const [visualId, setVisualId] = useState<string | null>(null);
  const [visualSound, setVisualSound] = useState<AmbientSoundId>('none');
  const [breathIdx, setBreathIdx] = useState(0);
  const [visualVoiceUrl, setVisualVoiceUrl] = useState<string | null>(null);
  const [visualVoicePlaying, setVisualVoicePlaying] = useState(false);
  const visualAudioRef = useRef<HTMLAudioElement | null>(null);
  const soundEngineRef = useRef<AmbientSoundEngine | null>(null);

  const visualItem = useMemo(
    () => (visualId ? affirmations.find((a) => a.id === visualId) || null : null),
    [visualId, affirmations]
  );

  useBackOverlay('affirmations-picker', pickerOpen, 85, () => setPickerOpen(false));
  useBackOverlay('affirmations-modal', modalOpen, 70, () => setModalOpen(false));
  useBackOverlay('affirmations-visual', Boolean(visualItem), 90, () => setVisualId(null));

  // Detect which affirmations have offline voice recordings
  useEffect(() => {
    let active = true;
    const scan = async () => {
      const next: Record<string, boolean> = {};
      await Promise.all(
        affirmations.map(async (a) => {
          const rec = await loadAudioBlob(affirmationVoiceKey(a.id)).catch(() => null);
          if (rec) next[a.id] = true;
        })
      );
      if (active) setVoiceMap(next);
    };
    scan();
    return () => {
      active = false;
    };
  }, [affirmations]);

  // Load compressed visual thumbnails for declaration cards
  useEffect(() => {
    let active = true;
    const scanImages = async () => {
      const next: Record<string, string> = {};
      await Promise.all(
        affirmations.map(async (a) => {
          const rec = await loadVisualImage(declarationImageKey(a.id)).catch(() => null);
          if (rec) next[a.id] = URL.createObjectURL(rec.blob);
        })
      );
      if (!active) {
        Object.values(next).forEach((u) => URL.revokeObjectURL(u));
        return;
      }
      Object.values(imageMapRef.current).forEach((u) => URL.revokeObjectURL(u));
      imageMapRef.current = next;
      setImageMap(next);
    };
    scanImages();
    return () => {
      active = false;
    };
  }, [affirmations]);

  useEffect(() => {
    return () => {
      Object.values(imageMapRef.current).forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  // Recording elapsed tick
  useEffect(() => {
    if (recState !== 'recording') return;
    const t = setInterval(() => {
      if (recorderRef.current) setRecElapsed(Math.floor(recorderRef.current.getElapsedSec()));
    }, 500);
    return () => clearInterval(t);
  }, [recState]);

  useEffect(() => {
    recorderRef.current?.setGainDb(recGainDb);
  }, [recGainDb]);

  useEffect(() => {
    if (modalAudioRef.current) AudioGainBooster.setElementGainDb(modalAudioRef.current, playGainDb);
    if (visualAudioRef.current) AudioGainBooster.setElementGainDb(visualAudioRef.current, playGainDb);
  }, [playGainDb, modalVoiceUrl, visualVoiceUrl]);

  useEffect(() => {
    return () => {
      recorderRef.current?.cleanup();
      if (modalVoiceUrl) URL.revokeObjectURL(modalVoiceUrl);
    };
  }, [modalVoiceUrl]);

  useEffect(() => {
    if (!visualItem) {
      setVisualVoicePlaying(false);
      setVisualVoiceUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }
    let active = true;
    loadAudioBlob(affirmationVoiceKey(visualItem.id))
      .then((rec) => {
        if (!active) return;
        setVisualVoiceUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return rec ? URL.createObjectURL(rec.blob) : null;
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [visualItem]);

  // Handle incoming verse handoff from Bible
  useEffect(() => {
    if (!pendingVerse) return;
    setEditingId(null);
    setTitle(`Déclaration · ${pendingVerse.reference}`);
    setStatement(pendingVerse.text);
    setVisualization('');
    setCategory(AFFIRMATION_CATEGORIES[0]);
    const refWithVersion =
      pendingVerse.versionName &&
      !pendingVerse.reference.toLowerCase().includes(pendingVerse.versionName.toLowerCase())
        ? `${pendingVerse.reference} (${pendingVerse.versionName})`
        : pendingVerse.reference;
    setScriptureRef(refWithVersion);
    setScriptureText(pendingVerse.text);
    setDailyTarget(3);
    setLinkedGoalId('');
    setLinkedPrayerId('');
    setLinkedMeditationId('');
    setLinkedSermonId('');
    setModalOpen(true);
    onConsumePendingVerse?.();
  }, [pendingVerse, onConsumePendingVerse]);

  // Guided breathing cadence + ambient sound during Visualization mode
  useEffect(() => {
    if (!visualItem) {
      soundEngineRef.current?.stop();
      return;
    }
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const cycle = (idx: number) => {
      if (!active) return;
      setBreathIdx(idx);
      timer = setTimeout(() => cycle((idx + 1) % BREATH_PHASES.length), BREATH_PHASES[idx].durationMs);
    };
    cycle(0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [visualItem]);

  useEffect(() => {
    if (!visualItem) return;
    if (visualSound === 'none') {
      soundEngineRef.current?.stop();
      return;
    }
    if (!soundEngineRef.current) {
      soundEngineRef.current = new AmbientSoundEngine();
    }
    soundEngineRef.current.start(visualSound, 0.28);
  }, [visualSound, visualItem]);

  useEffect(() => {
    return () => {
      soundEngineRef.current?.dispose();
      soundEngineRef.current = null;
    };
  }, []);

  const today = todayIso();

  const stats = useMemo(() => {
    let todayReps = 0;
    let maxStreak = 0;
    let completedToday = 0;
    for (const a of affirmations) {
      const c = a.todayDate === today ? a.todayCount : 0;
      todayReps += c;
      if (a.streakDays > maxStreak) maxStreak = a.streakDays;
      if (c >= Math.max(1, a.dailyTarget)) completedToday += 1;
    }
    return {
      total: affirmations.length,
      todayReps,
      maxStreak,
      completedToday,
    };
  }, [affirmations, today]);

  const filtered = useMemo(() => {
    return affirmations.filter((a) => {
      if (filter === 'favorites' && !a.isFavorite) return false;
      if (filter === 'withVisualization' && !a.visualization?.trim() && a.kind !== 'visualization') {
        return false;
      }
      if (categoryFilter !== 'all' && a.category !== categoryFilter) return false;
      return true;
    });
  }, [affirmations, filter, categoryFilter]);

  const resetModalVoice = () => {
    recorderRef.current?.cleanup();
    setRecState('idle');
    setRecElapsed(0);
    setMicLevel(0);
    setPendingVoiceBlob(null);
    setMarkedVoiceRemoved(false);
    setModalVoiceUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setPendingImage(null);
    setMarkedImageRemoved(false);
    setModalImageSizeBytes(0);
    setModalImageUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  };

  const openCreate = () => {
    resetModalVoice();
    setEditingId(null);
    setTitle('');
    setStatement('');
    setVisualization('');
    setCategory(declarationCategories[0] || AFFIRMATION_CATEGORIES[0]);
    setScriptureRef('');
    setScriptureText('');
    setDailyTarget(3);
    setLinkedGoalId('');
    setLinkedPrayerId('');
    setLinkedMeditationId('');
    setLinkedSermonId('');
    setModalOpen(true);
  };

  const openEdit = async (item: Affirmation) => {
    resetModalVoice();
    setEditingId(item.id);
    setTitle(item.title);
    setStatement(item.statement);
    setVisualization(item.visualization || '');
    setCategory(item.category);
    setScriptureRef(item.scriptureRef || '');
    setScriptureText(item.scriptureText || '');
    setDailyTarget(item.dailyTarget || 3);
    setLinkedGoalId(item.linkedGoalId || '');
    setLinkedPrayerId(item.linkedPrayerId || '');
    setLinkedMeditationId(item.linkedMeditationId || '');
    setLinkedSermonId(item.linkedSermonId || '');
    setModalOpen(true);

    const rec = await loadAudioBlob(affirmationVoiceKey(item.id)).catch(() => null);
    if (rec) {
      setModalVoiceUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(rec.blob);
      });
    }
    const imgRec = await loadVisualImage(declarationImageKey(item.id)).catch(() => null);
    if (imgRec) {
      setModalImageSizeBytes(imgRec.sizeBytes);
      setModalImageUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(imgRec.blob);
      });
    }
  };

  const handleStartVoiceRec = async () => {
    try {
      const ctrl = new AudioRecorderController();
      recorderRef.current = ctrl;
      setRecElapsed(0);
      await ctrl.start(128000, (lvl) => setMicLevel(lvl), recGainDb);
      setRecState('recording');
    } catch {
      showToast('Accès au microphone refusé ou indisponible.');
      setRecState('idle');
    }
  };

  const handlePauseResumeVoiceRec = () => {
    if (!recorderRef.current) return;
    if (recState === 'recording') {
      recorderRef.current.pause();
      setRecState('paused');
    } else if (recState === 'paused') {
      recorderRef.current.resume();
      setRecState('recording');
    }
  };

  const handleStopVoiceRec = async () => {
    if (!recorderRef.current) return;
    try {
      const result = await recorderRef.current.stop();
      setRecState('idle');
      setMicLevel(0);
      setPendingVoiceBlob(result.blob);
      setMarkedVoiceRemoved(false);
      setModalVoiceUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(result.blob);
      });
      showToast(`Voix enregistrée (${formatDuration(result.durationSec)}). Pensez à enregistrer.`);
    } catch {
      setRecState('idle');
    }
  };

  const handleRemoveModalVoice = () => {
    setPendingVoiceBlob(null);
    setMarkedVoiceRemoved(true);
    setModalVoiceUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  };

  const handleCloseModal = () => {
    resetModalVoice();
    setModalOpen(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !statement.trim()) {
      showToast('Veuillez saisir un titre et le texte de votre déclaration.');
      return;
    }
    setSaving(true);
    try {
      const existing = editingId ? affirmations.find((a) => a.id === editingId) : undefined;
      const savedId = await saveAffirmation(
        {
          title: title.trim(),
          statement: statement.trim(),
          visualization: visualization.trim() || undefined,
          kind: existing?.kind || 'declaration',
          category,
          scriptureRef: scriptureRef.trim() || undefined,
          scriptureText: scriptureText.trim() || undefined,
          dailyTarget: Math.max(1, Math.min(200, Number(dailyTarget) || 3)),
          todayDate: existing?.todayDate || today,
          todayCount: existing?.todayDate === today ? existing.todayCount : 0,
          totalCount: existing?.totalCount || 0,
          streakDays: existing?.streakDays || 0,
          lastPracticedDate: existing?.lastPracticedDate,
          isFavorite: existing?.isFavorite || false,
          linkedGoalId: linkedGoalId || undefined,
          linkedPrayerId: linkedPrayerId || undefined,
          linkedMeditationId: linkedMeditationId || undefined,
          linkedSermonId: linkedSermonId || undefined,
        },
        editingId || undefined
      );
      if (pendingVoiceBlob) {
        await saveAudioBlob(affirmationVoiceKey(savedId), pendingVoiceBlob, title.trim());
        setVoiceMap((prev) => ({ ...prev, [savedId]: true }));
      } else if (markedVoiceRemoved && editingId) {
        await deleteAudioBlob(affirmationVoiceKey(editingId)).catch(() => {});
        setVoiceMap((prev) => {
          const next = { ...prev };
          delete next[editingId];
          return next;
        });
      }
      if (pendingImage) {
        await saveVisualImage(declarationImageKey(savedId), pendingImage);
        const freshUrl = URL.createObjectURL(pendingImage.blob);
        setImageMap((prev) => {
          const next = { ...prev };
          if (next[savedId]) URL.revokeObjectURL(next[savedId]);
          next[savedId] = freshUrl;
          imageMapRef.current = next;
          return next;
        });
      } else if (markedImageRemoved && editingId) {
        await deleteVisualImage(declarationImageKey(editingId)).catch(() => {});
        setImageMap((prev) => {
          const next = { ...prev };
          if (next[editingId]) URL.revokeObjectURL(next[editingId]);
          delete next[editingId];
          imageMapRef.current = next;
          return next;
        });
      }
      resetModalVoice();
      setModalOpen(false);
      showToast(editingId ? 'Déclaration mise à jour.' : 'Déclaration ajoutée.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (visualId === id) setVisualId(null);
    await deleteVisualImage(declarationImageKey(id)).catch(() => {});
    await removeAffirmation(id);
    setVoiceMap((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setImageMap((prev) => {
      const next = { ...prev };
      if (next[id]) URL.revokeObjectURL(next[id]);
      delete next[id];
      imageMapRef.current = next;
      return next;
    });
    showToast('Déclaration supprimée.');
  };

  const handleCloseVisual = () => {
    soundEngineRef.current?.stop();
    if (visualAudioRef.current) {
      visualAudioRef.current.pause();
      visualAudioRef.current.currentTime = 0;
    }
    setVisualVoicePlaying(false);
    setVisualSound('none');
    setVisualId(null);
  };

  const handleToggleVisualVoice = () => {
    if (!visualAudioRef.current || !visualVoiceUrl) return;
    if (visualVoicePlaying) {
      visualAudioRef.current.pause();
      setVisualVoicePlaying(false);
    } else {
      AudioGainBooster.setElementGainDb(visualAudioRef.current, playGainDb);
      visualAudioRef.current.play().catch(() => {});
      setVisualVoicePlaying(true);
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-[0.14em] uppercase text-[var(--app-gold)]">
            Proclamation & intériorité
          </p>
          <h1 className="mt-1 font-serif text-3xl font-medium tracking-tight text-[var(--app-ink)] sm:text-4xl">
            Déclarations & Visualisation
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[var(--app-ink-muted)]">
            Ancrez votre cœur dans la Parole par vos déclarations de foi, avec un champ de visualisation intérieure intégré et un compteur quotidien relié à vos objectifs, prières et méditations.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="app-accent-btn inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition hover:opacity-95"
        >
          <Plus className="h-4 w-4" />
          Nouvelle déclaration
        </button>
      </div>

      {/* KPI summary strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="app-surface rounded-xl p-4">
          <div className="text-[11px] font-medium tracking-wider uppercase text-[var(--app-ink-muted)]">
            Collection
          </div>
          <div className="mt-1.5 font-serif text-3xl font-medium tabular-nums text-[var(--app-ink)]">
            {stats.total}
          </div>
        </div>
        <div className="app-surface rounded-xl p-4">
          <div className="text-[11px] font-medium tracking-wider uppercase text-[var(--app-ink-muted)]">
            Répétitions du jour
          </div>
          <div className="mt-1.5 font-serif text-3xl font-medium tabular-nums text-[var(--app-accent)]">
            {stats.todayReps}
          </div>
        </div>
        <div className="app-surface rounded-xl p-4">
          <div className="text-[11px] font-medium tracking-wider uppercase text-[var(--app-ink-muted)]">
            Atteintes aujourd’hui
          </div>
          <div className="mt-1.5 font-serif text-3xl font-medium tabular-nums text-[var(--app-gold)]">
            {stats.completedToday}
          </div>
        </div>
        <div className="app-surface rounded-xl p-4">
          <div className="text-[11px] font-medium tracking-wider uppercase text-[var(--app-ink-muted)]">
            Meilleure série
          </div>
          <div className="mt-1.5 font-serif text-3xl font-medium tabular-nums text-[var(--app-ink)]">
            {stats.maxStreak} <span className="font-sans text-xs font-normal text-[var(--app-ink-muted)]">j</span>
          </div>
        </div>
      </div>

      {/* Main Tab Switcher */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--app-border)] pb-3">
        <button
          type="button"
          onClick={() => setMainTab('declarations')}
          className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg px-4 text-xs font-medium transition ${
            mainTab === 'declarations'
              ? 'app-accent-btn'
              : 'border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)]'
          }`}
        >
          <Eye className="h-3.5 w-3.5" />
          Déclarations ({affirmations.length})
        </button>
        <button
          type="button"
          onClick={() => setMainTab('playlists')}
          className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg px-4 text-xs font-medium transition ${
            mainTab === 'playlists'
              ? 'app-accent-btn'
              : 'border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)]'
          }`}
        >
          <ListMusic className="h-3.5 w-3.5" />
          Playlists & audio
        </button>
        <button
          type="button"
          onClick={() => setMainTab('pomodoro')}
          className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg px-4 text-xs font-medium transition ${
            mainTab === 'pomodoro'
              ? 'app-accent-btn'
              : 'border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)]'
          }`}
        >
          <Timer className="h-3.5 w-3.5" />
          Pomodoro & Ambiance
        </button>
      </div>

      {mainTab === 'playlists' ? (
        <AffirmationPlaylistsPanel
          affirmations={affirmations}
          voiceMap={voiceMap}
          onIncrementAffirmation={(id) => incrementAffirmation(id)}
          showToast={showToast}
        />
      ) : mainTab === 'pomodoro' ? (
        <GoalFocusTimer
          goals={goals}
          sessions={focusSessions}
          onSessionCompleted={(session) => {
            setFocusSessions((prev) => {
              const next = [session, ...prev];
              saveGoalSessions(next);
              return next;
            });
            showToast(`Session terminée (${session.durationMinutes} min).`);
          }}
          onDeleteSession={(id) => {
            setFocusSessions((prev) => {
              const next = prev.filter((s) => s.id !== id);
              saveGoalSessions(next);
              return next;
            });
          }}
        />
      ) : (
        <>
          {/* Filters */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="no-scrollbar flex items-center gap-1 overflow-x-auto pb-0.5">
              {(
                [
                  { id: 'all', label: 'Tout' },
                  { id: 'withVisualization', label: 'Avec visualisation' },
                  { id: 'favorites', label: 'Favoris' },
                ] as { id: DeclarationFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`min-h-[38px] shrink-0 rounded-lg px-3 text-xs font-medium transition ${
                    filter === tab.id
                      ? 'app-accent-btn'
                      : 'border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="min-h-[38px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs text-[var(--app-ink)] sm:w-52"
            >
              <option value="all">Toutes les catégories</option>
              {declarationCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

      {/* Cards grid */}
      {filtered.length === 0 ? (
        <div className="app-surface flex flex-col items-center justify-center rounded-2xl px-6 py-14 text-center">
          <Eye className="mb-3 h-9 w-9 text-[var(--app-gold)] opacity-80" />
          <p className="font-serif text-2xl font-medium text-[var(--app-ink)]">
            Votre espace de déclaration est prêt
          </p>
          <p className="mt-2 max-w-md text-sm text-[var(--app-ink-muted)]">
            Créez une déclaration fondée sur la Parole, ajoutez-y une visualisation intérieure si vous le souhaitez, et répétez-la chaque jour avec sérénité.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="app-accent-btn mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-lg px-5 text-sm font-medium"
          >
            <Plus className="h-4 w-4" />
            Ajouter ma première déclaration
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((item) => {
            const countToday = item.todayDate === today ? item.todayCount : 0;
            const target = Math.max(1, item.dailyTarget || 1);
            const reached = countToday >= target;
            const goal = item.linkedGoalId ? goals.find((g) => g.id === item.linkedGoalId) : undefined;
            const prayer = item.linkedPrayerId ? prayers.find((p) => p.id === item.linkedPrayerId) : undefined;
            const med = item.linkedMeditationId ? meditations.find((m) => m.id === item.linkedMeditationId) : undefined;
            const sermon = item.linkedSermonId ? sermons.find((s) => s.id === item.linkedSermonId) : undefined;
            const hasLinks = Boolean(goal || prayer || med || sermon);

            return (
              <article
                key={item.id}
                className="app-surface flex min-w-0 flex-col justify-between rounded-2xl p-5 transition hover:border-[var(--app-border-strong)]"
              >
                <div className="min-w-0 space-y-3">
                  {/* Top metadata line */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-[11px] font-medium tracking-wide uppercase text-[var(--app-gold)]">
                        {item.category}
                      </div>
                      <h2 className="mt-1 break-words font-serif text-xl font-medium leading-snug text-[var(--app-ink)]">
                        {item.title}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleAffirmationFavorite(item)}
                      aria-label="Favori"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)]"
                    >
                      <Star
                        className={`h-4 w-4 ${
                          item.isFavorite ? 'fill-[var(--app-gold)] text-[var(--app-gold)]' : ''
                        }`}
                      />
                    </button>
                  </div>

                  {/* Statement quote */}
                  <p className="break-words font-serif text-base leading-relaxed text-[var(--app-ink)] opacity-90">
                    « {item.statement} »
                  </p>

                  {imageMap[item.id] && (
                    <div className="overflow-hidden rounded-xl border border-[var(--app-border)]">
                      <img
                        src={imageMap[item.id]}
                        alt=""
                        className="h-28 w-full object-cover"
                      />
                    </div>
                  )}

                  {item.visualization?.trim() && (
                    <div className="rounded-lg border border-[var(--app-gold)]/25 bg-[var(--app-bg)] px-3 py-2 text-xs leading-relaxed text-[var(--app-ink-muted)]">
                      <span className="mr-1 font-medium text-[var(--app-gold)]">Visualisation :</span>
                      <span className="break-words italic">{item.visualization}</span>
                    </div>
                  )}

                  {item.scriptureRef && (
                    <div className="text-xs font-medium text-[var(--app-accent)]">
                      {item.scriptureRef}
                    </div>
                  )}

                  {voiceMap[item.id] && (
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--app-gold)]">
                      <Mic className="h-3 w-3" />
                      Ma voix enregistrée
                    </div>
                  )}

                  {/* Linked resources */}
                  {hasLinks && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--app-border)] pt-2.5 text-[11px] text-[var(--app-ink-muted)]">
                      <Link2 className="h-3 w-3 shrink-0" />
                      {goal && (
                        <button
                          type="button"
                          onClick={() => onNavigateSection('goals')}
                          className="truncate underline decoration-dotted underline-offset-2 hover:text-[var(--app-accent)]"
                        >
                          Objectif : {goal.title}
                        </button>
                      )}
                      {prayer && (
                        <button
                          type="button"
                          onClick={() => onNavigateSection('prayers')}
                          className="truncate underline decoration-dotted underline-offset-2 hover:text-[var(--app-accent)]"
                        >
                          Prière : {prayer.title}
                        </button>
                      )}
                      {med && (
                        <button
                          type="button"
                          onClick={() => onNavigateSection('meditation')}
                          className="truncate underline decoration-dotted underline-offset-2 hover:text-[var(--app-accent)]"
                        >
                          Méditation : {med.title}
                        </button>
                      )}
                      {sermon && (
                        <button
                          type="button"
                          onClick={() => onNavigateSection('preaching')}
                          className="truncate underline decoration-dotted underline-offset-2 hover:text-[var(--app-accent)]"
                        >
                          Sermon : {sermon.title}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Bottom Counter & Controls */}
                <div className="mt-5 space-y-3 border-t border-[var(--app-border)] pt-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="relative flex h-14 w-14 items-center justify-center">
                        <ProgressRing current={countToday} target={target} size={56} stroke={4} />
                        <span className="absolute text-xs font-semibold tabular-nums text-[var(--app-ink)]">
                          {countToday}/{target}
                        </span>
                      </div>
                      <div className="text-xs text-[var(--app-ink-muted)] tabular-nums">
                        <div className={reached ? 'font-medium text-[var(--app-gold)]' : 'text-[var(--app-ink)]'}>
                          {reached ? 'Objectif atteint' : 'En cours aujourd’hui'}
                        </div>
                        <div className="mt-0.5">
                          Total : {item.totalCount || 0} · Série : {item.streakDays || 0} j
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => incrementAffirmation(item.id)}
                      className="app-accent-btn flex h-12 min-w-[56px] shrink-0 items-center justify-center rounded-xl px-3.5 text-sm font-semibold tabular-nums transition active:scale-95"
                    >
                      +1
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setVisualId(item.id)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs font-medium text-[var(--app-ink)] hover:border-[var(--app-accent)]"
                    >
                      <Eye className="h-3.5 w-3.5 text-[var(--app-gold)]" />
                      Visualiser
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setPrintDoc({
                            title: item.title,
                            subtitle: `Déclaration · ${item.category}`,
                            categoryLabel: 'Déclaration',
                            metadata: item.scriptureRef
                              ? [{ label: 'Référence', value: item.scriptureRef }]
                              : undefined,
                            sections: [
                              { heading: 'Proclamation', content: `« ${item.statement} »`, isQuote: true },
                              ...(item.scriptureText
                                ? [{ heading: 'Verset d’ancrage', content: item.scriptureText }]
                                : []),
                              ...(item.visualization?.trim()
                                ? [{ heading: 'Visualisation intérieure', content: item.visualization }]
                                : []),
                            ],
                          })
                        }
                        title="Plein écran / PDF / Image"
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)] hover:text-[var(--app-accent)]"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => resetAffirmationToday(item.id)}
                        title="Remettre le compteur du jour à zéro"
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        title="Modifier"
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        title="Supprimer"
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[var(--app-ink-muted)] hover:bg-red-500/10 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
        </>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={handleCloseModal}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink)] shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--app-border)] px-5 py-3.5">
              <h2 className="font-serif text-xl font-medium">
                {editingId ? 'Modifier la déclaration' : 'Nouvelle déclaration'}
              </h2>
              <button
                type="button"
                onClick={handleCloseModal}
                className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              <div className="space-y-4">
              <div className="min-w-0">
                <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                  Catégorie
                </label>
                <CategorySelect
                  value={category}
                  onChange={setCategory}
                  categories={declarationCategories}
                  customCategories={customDeclarationCategories}
                  onAddCategory={addDeclarationCategory}
                  onRenameCategory={renameDeclarationCategory}
                  onRemoveCustomCategory={removeDeclarationCategory}
                  onRestoreDefaults={restoreDeclarationCategories}
                  hasHiddenDefaults={hiddenDeclarationCategories.length > 0}
                  labelOverrides={declarationCategoryOverrides}
                  selectClassName="min-h-[42px] min-w-0 flex-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-sm text-[var(--app-ink)]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                  Titre
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex. Paix dans les décisions"
                  className="min-h-[42px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-sm"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-[var(--app-ink-muted)]">
                    Déclaration de foi
                  </label>
                  <button
                    type="button"
                    onClick={() => setPickerOpen(true)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--app-accent)] hover:underline"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Insérer un verset
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={statement}
                  onChange={(e) => setStatement(e.target.value)}
                  placeholder="Écrivez votre déclaration au présent avec calme et clarté…"
                  className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2.5 text-sm leading-relaxed"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                  Visualisation intérieure (optionnel)
                </label>
                <textarea
                  rows={3}
                  value={visualization}
                  onChange={(e) => setVisualization(e.target.value)}
                  maxLength={2000}
                  placeholder="Décrivez la scène de paix, de victoire ou de fruit spirituel que vous contemplez pendant cette déclaration…"
                  className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2.5 text-sm leading-relaxed"
                />
              </div>

              <VisualImageControl
                compact
                imageUrl={modalImageUrl}
                imageSizeBytes={modalImageSizeBytes}
                suggestedPrompt={[visualization, title, scriptureRef]
                  .filter(Boolean)
                  .join(' — ')}
                aspectRatio="16:9"
                label="Image de visualisation (compressée, locale)"
                onNotify={showToast}
                onImageReady={(compressed, previewUrl) => {
                  setPendingImage(compressed);
                  setMarkedImageRemoved(false);
                  setModalImageSizeBytes(compressed.sizeBytes);
                  setModalImageUrl((prev) => {
                    if (prev) URL.revokeObjectURL(prev);
                    return previewUrl;
                  });
                }}
                onImageRemove={() => {
                  setPendingImage(null);
                  setMarkedImageRemoved(true);
                  setModalImageSizeBytes(0);
                  setModalImageUrl((prev) => {
                    if (prev) URL.revokeObjectURL(prev);
                    return null;
                  });
                }}
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                    Référence biblique (optionnel)
                  </label>
                  <input
                    type="text"
                    value={scriptureRef}
                    onChange={(e) => setScriptureRef(e.target.value)}
                    placeholder="Ex. Philippiens 4:6-7"
                    className="min-h-[42px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                    Objectif / jour
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={dailyTarget}
                    onChange={(e) => setDailyTarget(Math.max(1, Number(e.target.value) || 1))}
                    className="min-h-[42px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-sm tabular-nums"
                  />
                </div>
              </div>

              {/* Resource Links */}
              <div className="space-y-2.5 border-t border-[var(--app-border)] pt-3">
                <p className="text-xs font-medium tracking-wide uppercase text-[var(--app-ink-muted)]">
                  Lier à vos autres ressources (optionnel)
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <select
                    value={linkedGoalId}
                    onChange={(e) => setLinkedGoalId(e.target.value)}
                    className="min-h-[40px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 text-xs"
                  >
                    <option value="">Aucun objectif lié</option>
                    {goals.map((g) => (
                      <option key={g.id} value={g.id}>
                        Objectif : {g.title}
                      </option>
                    ))}
                  </select>
                  <select
                    value={linkedPrayerId}
                    onChange={(e) => setLinkedPrayerId(e.target.value)}
                    className="min-h-[40px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 text-xs"
                  >
                    <option value="">Aucune prière liée</option>
                    {prayers.map((p) => (
                      <option key={p.id} value={p.id}>
                        Prière : {p.title}
                      </option>
                    ))}
                  </select>
                  <select
                    value={linkedMeditationId}
                    onChange={(e) => setLinkedMeditationId(e.target.value)}
                    className="min-h-[40px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 text-xs"
                  >
                    <option value="">Aucune méditation liée</option>
                    {meditations.map((m) => (
                      <option key={m.id} value={m.id}>
                        Méditation : {m.title}
                      </option>
                    ))}
                  </select>
                  <select
                    value={linkedSermonId}
                    onChange={(e) => setLinkedSermonId(e.target.value)}
                    className="min-h-[40px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 text-xs"
                  >
                    <option value="">Aucune prédication liée</option>
                    {sermons.map((s) => (
                      <option key={s.id} value={s.id}>
                        Prédication : {s.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {/* Personal Voice Recorder (Offline + Pause/Resume + Gain dB) */}
              <div className="space-y-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3.5">
                <p className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-[var(--app-gold)]">
                  <Mic className="h-3.5 w-3.5" />
                  Enregistrer ma voix (hors ligne)
                </p>

                <div className="flex flex-wrap items-center gap-2">
                  {recState === 'idle' ? (
                    <button
                      type="button"
                      onClick={handleStartVoiceRec}
                      className="app-accent-btn inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-medium"
                    >
                      <Mic className="h-3.5 w-3.5" />
                      {modalVoiceUrl ? 'Réenregistrer' : 'Démarrer'}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={handlePauseResumeVoiceRec}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs font-medium"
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
                        onClick={handleStopVoiceRec}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#8B3A3A] px-3.5 text-xs font-medium text-white"
                      >
                        <Square className="h-3.5 w-3.5" />
                        Terminer ({formatDuration(recElapsed)})
                      </button>
                      <div className="h-2 w-20 overflow-hidden rounded-full bg-[var(--app-border)]">
                        <div
                          className="h-full bg-[var(--app-gold)] transition-all duration-75"
                          style={{ width: `${Math.round(micLevel * 100)}%` }}
                        />
                      </div>
                    </>
                  )}
                </div>

                <label className="flex items-center gap-2.5 text-[11px] text-[var(--app-ink-muted)]">
                  <span className="w-20 shrink-0">Gain micro</span>
                  <input
                    type="range"
                    min={-12}
                    max={18}
                    step={1}
                    value={recGainDb}
                    onChange={(e) => setRecGainDb(Number(e.target.value))}
                    className="flex-1 accent-[var(--app-accent)]"
                  />
                  <span className="w-12 text-right font-mono tabular-nums text-[var(--app-ink)]">
                    {formatDb(recGainDb)}
                  </span>
                </label>

                {modalVoiceUrl && (
                  <div className="space-y-2 border-t border-[var(--app-border)] pt-2.5">
                    <audio ref={modalAudioRef} controls src={modalVoiceUrl} className="w-full" />
                    <AbLoopBar mediaRef={modalAudioRef} srcKey={modalVoiceUrl} compact />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <label className="flex flex-1 items-center gap-2 text-[var(--app-ink-muted)]">
                        <span className="shrink-0">Gain lecture</span>
                        <input
                          type="range"
                          min={-12}
                          max={12}
                          step={1}
                          value={playGainDb}
                          onChange={(e) => setPlayGainDb(Number(e.target.value))}
                          className="min-w-[80px] flex-1 accent-[var(--app-gold)]"
                        />
                        <span className="w-11 text-right font-mono tabular-nums text-[var(--app-ink)]">
                          {formatDb(playGainDb)}
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={handleRemoveModalVoice}
                        className="text-rose-600 hover:underline dark:text-rose-400"
                      >
                        Retirer
                      </button>
                    </div>
                  </div>
                )}
              </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--app-border)] bg-[var(--app-surface-muted)] px-5 py-3">
              <button
                type="button"
                onClick={handleCloseModal}
                className="min-h-[42px] rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-4 text-sm text-[var(--app-ink-muted)]"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={saving}
                className="app-accent-btn inline-flex min-h-[42px] items-center gap-1.5 rounded-lg px-5 text-sm font-medium disabled:opacity-60"
              >
                <Check className="h-4 w-4" />
                {saving ? 'Enregistrement…' : 'Enregistrer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Full-Screen Visualization Mode */}
      {visualItem && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-between overflow-y-auto px-5 py-8 text-center"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, var(--app-accent-soft) 0%, var(--app-bg) 68%)',
          }}
        >
          {imageMap[visualItem.id] && (
            <>
              <img
                src={imageMap[visualItem.id]}
                alt=""
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-25"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none fixed inset-0"
                style={{
                  background:
                    'radial-gradient(circle at 50% 42%, transparent 0%, var(--app-bg) 82%)',
                }}
              />
            </>
          )}
          {/* Top bar */}
          <div className="relative z-10 flex w-full max-w-2xl items-center justify-between gap-2">
            <div className="text-left">
              <div className="text-[11px] font-medium tracking-[0.14em] uppercase text-[var(--app-gold)]">
                Déclaration · {visualItem.category}
              </div>
              <div className="font-serif text-lg text-[var(--app-ink)]">{visualItem.title}</div>
            </div>
            <button
              type="button"
              onClick={handleCloseVisual}
              aria-label="Quitter la visualisation"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink)]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Center halo + declaration */}
          <div className="relative z-10 my-8 flex w-full max-w-2xl flex-col items-center justify-center py-6">
            <div
              className="breathe-halo pointer-events-none h-56 w-56 rounded-full sm:h-72 sm:w-72"
              style={{
                background:
                  'radial-gradient(circle, var(--app-accent-soft) 0%, transparent 72%)',
              }}
            />
            <div className="relative -mt-48 flex flex-col items-center px-3 sm:-mt-56">
              <p className="text-xs font-medium tracking-[0.16em] uppercase text-[var(--app-ink-muted)]">
                {BREATH_PHASES[breathIdx].label}
              </p>
              <p className="mt-5 max-w-xl break-words font-serif text-2xl font-medium leading-relaxed text-[var(--app-ink)] sm:text-4xl sm:leading-snug">
                « {visualItem.statement} »
              </p>
              {visualItem.visualization?.trim() && (
                <p className="mt-5 max-w-lg break-words rounded-xl border border-[var(--app-gold)]/25 bg-[var(--app-surface)]/75 px-4 py-3 text-sm italic leading-relaxed text-[var(--app-ink-muted)] backdrop-blur-xs">
                  {visualItem.visualization}
                </p>
              )}
              {visualItem.scriptureRef && (
                <p className="mt-4 text-sm font-medium text-[var(--app-gold)]">
                  {visualItem.scriptureRef}
                </p>
              )}
            </div>
          </div>

          {/* Bottom thumb counter + ambient audio */}
          <div className="relative z-10 flex w-full max-w-2xl flex-col items-center gap-5">
            <div className="relative flex h-24 w-24 items-center justify-center">
              <ProgressRing
                current={visualItem.todayDate === today ? visualItem.todayCount : 0}
                target={Math.max(1, visualItem.dailyTarget)}
                size={96}
                stroke={5}
              />
              <button
                type="button"
                onClick={() => incrementAffirmation(visualItem.id)}
                className="app-accent-btn absolute flex h-20 w-20 flex-col items-center justify-center rounded-full text-lg font-semibold tabular-nums shadow-lg transition active:scale-95"
              >
                <span>+1</span>
                <span className="text-[11px] font-normal opacity-85">
                  {visualItem.todayDate === today ? visualItem.todayCount : 0}/{visualItem.dailyTarget}
                </span>
              </button>
            </div>

            {visualVoiceUrl && (
              <div className="w-full max-w-md space-y-2.5">
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <audio
                    ref={visualAudioRef}
                    src={visualVoiceUrl}
                    onEnded={() => setVisualVoicePlaying(false)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={handleToggleVisualVoice}
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border border-[var(--app-gold)]/50 bg-[var(--app-surface)] px-4 text-xs font-medium text-[var(--app-ink)]"
                  >
                    {visualVoicePlaying ? (
                      <>
                        <Pause className="h-3.5 w-3.5 text-[var(--app-gold)]" />
                        Arrêter ma voix
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 text-[var(--app-gold)]" />
                        Lire ma voix
                      </>
                    )}
                  </button>
                  <label className="flex items-center gap-2 text-[11px] text-[var(--app-ink-muted)]">
                    <span>Gain</span>
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      step={1}
                      value={playGainDb}
                      onChange={(e) => setPlayGainDb(Number(e.target.value))}
                      className="w-20 accent-[var(--app-gold)]"
                    />
                    <span className="w-10 text-right font-mono tabular-nums text-[var(--app-ink)]">
                      {formatDb(playGainDb)}
                    </span>
                  </label>
                </div>
                <AbLoopBar mediaRef={visualAudioRef} srcKey={visualVoiceUrl} compact />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <span className="mr-1 inline-flex items-center text-[var(--app-ink-muted)]">
                {visualSound === 'none' ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </span>
              {VISUAL_SOUNDS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setVisualSound(s.id)}
                  className={`min-h-[36px] rounded-full px-3 text-xs transition ${
                    visualSound === s.id
                      ? 'app-accent-btn'
                      : 'border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Universal Bible verse picker */}
      <BibleVersePickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Choisir un verset pour cette déclaration"
        onSelect={(handoff) => {
          const refWithVersion =
            handoff.versionName &&
            !handoff.reference.toLowerCase().includes(handoff.versionName.toLowerCase())
              ? `${handoff.reference} (${handoff.versionName})`
              : handoff.reference;
          setScriptureRef(refWithVersion);
          setScriptureText(handoff.insertMode === 'ref_only' ? '' : handoff.text);
          if (!statement.trim() && handoff.text.trim()) setStatement(handoff.text);
          if (!title.trim()) setTitle(`Déclaration · ${refWithVersion}`);
        }}
      />

      <NoteFullscreenPrintModal
        open={Boolean(printDoc)}
        onClose={() => setPrintDoc(null)}
        doc={printDoc}
      />
    </div>
  );
}

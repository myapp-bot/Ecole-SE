import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Loader2,
  Maximize2,
  Mic,
  Music,
  Pause,
  Play,
  Plus,
  Repeat,
  Save,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { AbLoopBar } from '../components/AbLoopBar';
import { AiContentActions } from '../components/AiContentActions';
import { BibleVersePickerModal } from '../components/BibleVersePickerModal';
import { TypographyPopoverButton } from '../components/FormattedNoteToolbar';
import { MarkdownText } from '../components/MarkdownText';
import { NoteFullscreenPrintModal } from '../components/NoteFullscreenPrintModal';
import { VisualImageControl } from '../components/VisualImageControl';
import type { ExportableNoteDocument } from '../lib/noteExport';
import { useWorkspace } from '../context/WorkspaceContext';
import { useBackOverlay } from '../lib/backNavigation';
import {
  deleteVisualImage,
  loadVisualImage,
  meditationImageKey,
  saveVisualImage,
  type CompressedImageResult,
} from '../lib/visualMedia';
import { apiUrl } from '../lib/api';
import {
  AmbientSoundEngine,
  AudioGainBooster,
  AudioRecorderController,
  deleteAudioBlob,
  formatDb,
  loadAudioBlob,
  saveAudioBlob,
} from '../lib/audio';
import {
  AMBIENT_SOUNDS,
  formatBytes,
  formatDuration,
  generateDocId,
} from '../lib/constants';
import type { AmbientSoundId, MeditationSession, VerseHandoff } from '../lib/types';

interface MeditationViewProps {
  pendingVerse?: VerseHandoff | null;
  onConsumePendingVerse?: () => void;
}

const LOOP_OPTIONS = [
  { id: '1', label: '1×' },
  { id: '3', label: '3×' },
  { id: '5', label: '5×' },
  { id: 'inf', label: '∞ Boucle' },
];

const PAUSE_OPTIONS = [0, 3, 5, 10, 30];

const BREATH_MODES = [
  { id: 'off', label: 'Désactivé', phases: [] as { name: string; sec: number }[] },
  {
    id: 'box',
    label: 'Carrée 4-4-4-4',
    phases: [
      { name: 'Inspirez', sec: 4 },
      { name: 'Retenez', sec: 4 },
      { name: 'Expirez', sec: 4 },
      { name: 'Silence', sec: 4 },
    ],
  },
  {
    id: 'calm',
    label: 'Apaisement 4-7-8',
    phases: [
      { name: 'Inspirez', sec: 4 },
      { name: 'Retenez', sec: 7 },
      { name: 'Expirez', sec: 8 },
    ],
  },
];

function emptySession(): Omit<MeditationSession, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> {
  return {
    title: '',
    scriptureRef: '',
    scriptureText: '',
    intention: '',
    durationMin: 10,
    bgTrack: 'pad',
    customAudioName: '',
    loopMode: 'inf',
    pauseBetweenSec: 5,
    hasVoice: false,
    voiceDurationSec: 0,
    voiceSizeBytes: 0,
    voiceMimeType: '',
    aiGuide: '',
  };
}

export function MeditationView({ pendingVerse, onConsumePendingVerse }: MeditationViewProps) {
  const { meditations, saveMeditation, updateMeditationAiGuide, removeMeditation, showToast } =
    useWorkspace();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState(emptySession);
  const [printOpen, setPrintOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [versePickerOpen, setVersePickerOpen] = useState(false);

  useBackOverlay('meditation-verse-picker', versePickerOpen, 80, () => setVersePickerOpen(false));

  // Ambient sound engine
  const engineRef = useRef<AmbientSoundEngine | null>(null);
  const customBgAudioRef = useRef<HTMLAudioElement>(null);
  const customBgInputRef = useRef<HTMLInputElement>(null);
  const [customBgBlob, setCustomBgBlob] = useState<Blob | null>(null);
  const [customBgUrl, setCustomBgUrl] = useState<string | null>(null);
  const [bgPlaying, setBgPlaying] = useState(false);
  const [bgVolume, setBgVolume] = useState(0.35);

  // Voice recording + loop playback
  const recorderRef = useRef<AudioRecorderController | null>(null);
  const voiceAudioRef = useRef<HTMLAudioElement>(null);
  const pauseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pendingVoiceBlob, setPendingVoiceBlob] = useState<Blob | null>(null);
  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);
  const [voiceVolume, setVoiceVolume] = useState(0.9);
  const [recGainDb, setRecGainDb] = useState(0);
  const [playGainDb, setPlayGainDb] = useState(0);
  const [recState, setRecState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [recElapsed, setRecElapsed] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [voicePlaying, setVoicePlaying] = useState(false);
  const [loopCountDone, setLoopCountDone] = useState(0);
  const [waitingPause, setWaitingPause] = useState(false);

  // Timer + Breathing
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerSecLeft, setTimerSecLeft] = useState(10 * 60);
  const [breathId, setBreathId] = useState<'off' | 'box' | 'calm'>('off');
  const [breathTick, setBreathTick] = useState(0);

  // Representative meditation image (compressed WebP in IndexedDB)
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageSizeBytes, setImageSizeBytes] = useState<number>(0);
  const [pendingImage, setPendingImage] = useState<CompressedImageResult | null>(null);
  const [markedImageRemoved, setMarkedImageRemoved] = useState(false);

  // Init engine
  useEffect(() => {
    engineRef.current = new AmbientSoundEngine();
    return () => {
      engineRef.current?.dispose();
      recorderRef.current?.cleanup();
      if (pauseTimeoutRef.current) clearTimeout(pauseTimeoutRef.current);
    };
  }, []);

  // Cleanup URLs
  useEffect(() => {
    return () => {
      if (voiceUrl) URL.revokeObjectURL(voiceUrl);
    };
  }, [voiceUrl]);

  useEffect(() => {
    return () => {
      if (customBgUrl) URL.revokeObjectURL(customBgUrl);
    };
  }, [customBgUrl]);

  useEffect(() => {
    return () => {
      if (imageUrl) URL.revokeObjectURL(imageUrl);
    };
  }, [imageUrl]);

  // Apply Bible handoff
  useEffect(() => {
    if (!pendingVerse) return;
    setSelectedId(null);
    setDraft({
      ...emptySession(),
      title: `Méditer ${pendingVerse.reference}`,
      scriptureRef: `${pendingVerse.reference}${pendingVerse.versionName ? ` (${pendingVerse.versionName})` : ''}`,
      scriptureText: pendingVerse.text,
    });
    showToast(`Passage ${pendingVerse.reference} prêt pour votre méditation.`);
    onConsumePendingVerse?.();
  }, [pendingVerse, onConsumePendingVerse, showToast]);

  // Update ambient volume smoothly
  useEffect(() => {
    engineRef.current?.setVolume(bgVolume);
    if (customBgAudioRef.current) {
      customBgAudioRef.current.volume = bgVolume;
    }
  }, [bgVolume]);

  useEffect(() => {
    if (voiceAudioRef.current) {
      voiceAudioRef.current.volume = voiceVolume;
    }
  }, [voiceVolume, voiceUrl]);

  useEffect(() => {
    recorderRef.current?.setGainDb(recGainDb);
  }, [recGainDb]);

  useEffect(() => {
    if (voiceAudioRef.current) {
      AudioGainBooster.setElementGainDb(voiceAudioRef.current, playGainDb);
    }
  }, [playGainDb, voiceUrl]);

  // Recording elapsed tick
  useEffect(() => {
    if (recState !== 'recording') return;
    const t = setInterval(() => {
      if (recorderRef.current) setRecElapsed(Math.floor(recorderRef.current.getElapsedSec()));
    }, 500);
    return () => clearInterval(t);
  }, [recState]);

  // Timer tick
  useEffect(() => {
    if (!timerRunning) return;
    const t = setInterval(() => {
      setTimerSecLeft((s) => {
        if (s <= 1) {
          setTimerRunning(false);
          stopAllPlayback();
          showToast('Votre temps de méditation est arrivé à sa fin. Paix à vous.');
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerRunning]);

  // Breathing guide tick
  useEffect(() => {
    if (breathId === 'off' || !timerRunning) return;
    const t = setInterval(() => setBreathTick((k) => k + 1), 1000);
    return () => clearInterval(t);
  }, [breathId, timerRunning]);

  const stopAmbient = () => {
    engineRef.current?.stop();
    if (customBgAudioRef.current) {
      customBgAudioRef.current.pause();
    }
    setBgPlaying(false);
  };

  const startAmbient = (track: AmbientSoundId) => {
    if (track === 'none') {
      stopAmbient();
      return;
    }
    if (track === 'custom') {
      engineRef.current?.stop();
      if (customBgUrl && customBgAudioRef.current) {
        customBgAudioRef.current.volume = bgVolume;
        customBgAudioRef.current.play().catch(() => {});
        setBgPlaying(true);
      } else {
        setBgPlaying(false);
      }
      return;
    }
    if (customBgAudioRef.current) customBgAudioRef.current.pause();
    engineRef.current?.start(track, bgVolume);
    setBgPlaying(true);
  };

  const stopVoice = () => {
    if (pauseTimeoutRef.current) {
      clearTimeout(pauseTimeoutRef.current);
      pauseTimeoutRef.current = null;
    }
    if (voiceAudioRef.current) {
      voiceAudioRef.current.pause();
      voiceAudioRef.current.currentTime = 0;
    }
    setVoicePlaying(false);
    setWaitingPause(false);
  };

  const stopAllPlayback = () => {
    stopAmbient();
    stopVoice();
  };

  const handleToggleAmbient = () => {
    if (bgPlaying) {
      stopAmbient();
    } else {
      startAmbient(draft.bgTrack);
    }
  };

  const handleSelectTrack = (track: AmbientSoundId) => {
    setDraft((prev) => ({ ...prev, bgTrack: track }));
    if (bgPlaying) {
      startAmbient(track);
    }
  };

  const handleCustomBgUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCustomBgBlob(file);
    setCustomBgUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    setDraft((prev) => ({ ...prev, bgTrack: 'custom', customAudioName: file.name }));
    showToast(`Musique de fond « ${file.name} » chargée.`);
  };

  // Voice Recording
  const handleStartRec = async () => {
    try {
      stopVoice();
      const ctrl = new AudioRecorderController();
      recorderRef.current = ctrl;
      setRecElapsed(0);
      await ctrl.start(128000, (lvl) => setMicLevel(lvl), recGainDb);
      setRecState('recording');
    } catch {
      showToast('Accès au microphone refusé.');
      setRecState('idle');
    }
  };

  const handlePauseResumeRec = () => {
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
      setPendingVoiceBlob(result.blob);
      setVoiceUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(result.blob);
      });
      setDraft((prev) => ({
        ...prev,
        hasVoice: true,
        voiceDurationSec: result.durationSec,
        voiceSizeBytes: result.blob.size,
        voiceMimeType: result.mimeType,
      }));
      showToast(`Voix enregistrée (${formatDuration(result.durationSec)}).`);
    } catch {
      setRecState('idle');
    }
  };

  const handleVoicePlayToggle = () => {
    if (!voiceUrl || !voiceAudioRef.current) return;
    if (voicePlaying || waitingPause) {
      stopVoice();
      return;
    }
    setLoopCountDone(0);
    voiceAudioRef.current.volume = voiceVolume;
    voiceAudioRef.current.currentTime = 0;
    voiceAudioRef.current.play().catch(() => {});
    setVoicePlaying(true);
  };

  const handleVoiceEnded = () => {
    const done = loopCountDone + 1;
    setLoopCountDone(done);
    const maxLoops = draft.loopMode === 'inf' ? Infinity : Number(draft.loopMode) || 1;
    if (done >= maxLoops) {
      setVoicePlaying(false);
      setWaitingPause(false);
      return;
    }
    const pauseMs = Math.max(0, (draft.pauseBetweenSec || 0) * 1000);
    if (pauseMs > 0) {
      setWaitingPause(true);
      pauseTimeoutRef.current = setTimeout(() => {
        setWaitingPause(false);
        if (voiceAudioRef.current) {
          voiceAudioRef.current.currentTime = 0;
          voiceAudioRef.current.play().catch(() => {});
        }
      }, pauseMs);
    } else {
      if (voiceAudioRef.current) {
        voiceAudioRef.current.currentTime = 0;
        voiceAudioRef.current.play().catch(() => {});
      }
    }
  };

  const openSession = async (m: MeditationSession) => {
    stopAllPlayback();
    setTimerRunning(false);
    setSelectedId(m.id);
    setPendingVoiceBlob(null);
    setCustomBgBlob(null);
    setDraft({
      title: m.title,
      scriptureRef: m.scriptureRef || '',
      scriptureText: m.scriptureText || '',
      intention: m.intention || '',
      durationMin: m.durationMin || 10,
      bgTrack: m.bgTrack || 'pad',
      customAudioName: m.customAudioName || '',
      loopMode: m.loopMode || 'inf',
      pauseBetweenSec: m.pauseBetweenSec ?? 5,
      hasVoice: m.hasVoice,
      voiceDurationSec: m.voiceDurationSec || 0,
      voiceSizeBytes: m.voiceSizeBytes || 0,
      voiceMimeType: m.voiceMimeType || '',
      aiGuide: m.aiGuide || '',
    });
    setTimerSecLeft((m.durationMin || 10) * 60);

    if (m.hasVoice) {
      const rec = await loadAudioBlob(`meditation_voice_${m.id}`).catch(() => null);
      setVoiceUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return rec ? URL.createObjectURL(rec.blob) : null;
      });
    } else {
      setVoiceUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    }

    if (m.bgTrack === 'custom') {
      const bg = await loadAudioBlob(`meditation_bg_${m.id}`).catch(() => null);
      setCustomBgUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return bg ? URL.createObjectURL(bg.blob) : null;
      });
    }

    setPendingImage(null);
    setMarkedImageRemoved(false);
    const imgRec = await loadVisualImage(meditationImageKey(m.id)).catch(() => null);
    setImageUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return imgRec ? URL.createObjectURL(imgRec.blob) : null;
    });
    setImageSizeBytes(imgRec?.sizeBytes || 0);
  };

  const handleSave = async () => {
    if (!draft.title.trim()) {
      showToast('Donnez un titre à cette session de méditation.');
      return;
    }
    setSaving(true);
    try {
      const tempId = selectedId || generateDocId('med');
      if (pendingVoiceBlob) {
        await saveAudioBlob(`meditation_voice_${tempId}`, pendingVoiceBlob, draft.title.trim());
      }
      if (customBgBlob) {
        await saveAudioBlob(`meditation_bg_${tempId}`, customBgBlob, draft.customAudioName);
      }
      if (pendingImage) {
        await saveVisualImage(meditationImageKey(tempId), pendingImage);
      }
      const id = await saveMeditation(draft, selectedId || undefined);
      if (!selectedId && id !== tempId) {
        if (pendingVoiceBlob) {
          await saveAudioBlob(`meditation_voice_${id}`, pendingVoiceBlob, draft.title.trim());
          await deleteAudioBlob(`meditation_voice_${tempId}`).catch(() => {});
        }
        if (customBgBlob) {
          await saveAudioBlob(`meditation_bg_${id}`, customBgBlob, draft.customAudioName);
          await deleteAudioBlob(`meditation_bg_${tempId}`).catch(() => {});
        }
        if (pendingImage) {
          await saveVisualImage(meditationImageKey(id), pendingImage);
          await deleteVisualImage(meditationImageKey(tempId)).catch(() => {});
        }
      } else if (markedImageRemoved && id) {
        await deleteVisualImage(meditationImageKey(id)).catch(() => {});
      }
      setPendingVoiceBlob(null);
      setCustomBgBlob(null);
      setPendingImage(null);
      setMarkedImageRemoved(false);
      setSelectedId(id);
      showToast('Session de méditation enregistrée.');
    } catch {
      showToast('Impossible d’enregistrer cette session.');
    } finally {
      setSaving(false);
    }
  };

  const handleAiGuide = async () => {
    if (!draft.title.trim() && !draft.scriptureRef?.trim()) {
      showToast('Indiquez un titre ou un passage biblique.');
      return;
    }
    setAiLoading(true);
    try {
      const res = await fetch(apiUrl('/api/ai/meditation-guide'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: draft.title.trim() || draft.scriptureRef || 'Méditation',
          scriptureRef: draft.scriptureRef,
          scriptureText: draft.scriptureText,
          intention: draft.intention,
          durationMin: draft.durationMin,
        }),
      });
      const data = (await res.json()) as { guide?: string; error?: string };
      if (!res.ok || !data.guide) throw new Error(data.error || 'Erreur IA');
      setDraft((prev) => ({ ...prev, aiGuide: data.guide }));
      if (selectedId) await updateMeditationAiGuide(selectedId, data.guide);
      showToast('Guide de méditation prêt.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur lors de la génération.');
    } finally {
      setAiLoading(false);
    }
  };

  // Current breathing phase label
  const activeBreath = BREATH_MODES.find((b) => b.id === breathId)!;
  let breathLabel = '';
  let breathProgress = 0;
  if (activeBreath.phases.length > 0 && timerRunning) {
    const cycleLen = activeBreath.phases.reduce((acc, p) => acc + p.sec, 0);
    let pos = breathTick % cycleLen;
    for (const p of activeBreath.phases) {
      if (pos < p.sec) {
        breathLabel = `${p.name} (${p.sec - pos}s)`;
        breathProgress = p.name === 'Inspirez' ? (pos + 1) / p.sec : p.name === 'Expirez' ? 1 - (pos + 1) / p.sec : 0.9;
        break;
      }
      pos -= p.sec;
    }
  }

  return (
    <div className="min-w-0 max-w-full space-y-5 overflow-x-clip">
      {/* Hidden audio elements */}
      {voiceUrl && (
        <audio ref={voiceAudioRef} src={voiceUrl} onEnded={handleVoiceEnded} className="hidden" />
      )}
      {customBgUrl && (
        <audio ref={customBgAudioRef} src={customBgUrl} loop className="hidden" />
      )}

      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <p className="font-sans text-xs uppercase tracking-[0.18em] text-[var(--app-gold)]">
            Silence & contemplation
          </p>
          <h2 className="mt-1 font-serif text-3xl font-semibold text-[var(--app-ink)]">
            Méditation profonde
          </h2>
          <p className="mt-1 text-sm text-[var(--app-ink-muted)]">
            Créez un espace paisible avec fond sonore hors-ligne ou votre musique, enregistrez votre voix et réécoutez en boucle.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              stopAllPlayback();
              setTimerRunning(false);
              setSelectedId(null);
              setPendingVoiceBlob(null);
              setDraft(emptySession());
              setTimerSecLeft(10 * 60);
              setVoiceUrl((prev) => {
                if (prev) URL.revokeObjectURL(prev);
                return null;
              });
              setPendingImage(null);
              setMarkedImageRemoved(false);
              setImageSizeBytes(0);
              setImageUrl((prev) => {
                if (prev) URL.revokeObjectURL(prev);
                return null;
              });
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3.5 py-2 text-xs font-medium text-[var(--app-ink)]"
          >
            <Plus className="h-3.5 w-3.5" />
            Nouvelle session
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--app-accent)] px-4 py-2 text-xs font-medium text-[var(--app-accent-fg)] hover:opacity-90 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Enregistrer
          </button>
        </div>
      </div>

      <div className="grid min-w-0 gap-5 lg:grid-cols-12">
        {/* Saved Sessions */}
        <aside className="min-w-0 space-y-2 lg:col-span-3">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--app-ink-muted)]">
            Mes sessions ({meditations.length})
          </p>
          {meditations.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--app-border-strong)] bg-[var(--app-surface)] p-5 text-center text-xs text-[var(--app-ink-muted)]">
              Enregistrez vos méditations favorites pour les retrouver et les réécouter facilement.
            </div>
          ) : (
            meditations.map((m) => (
              <div
                key={m.id}
                className={`flex min-w-0 items-start justify-between gap-2 rounded-xl border p-3 transition ${
                  selectedId === m.id
                    ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)]'
                    : 'border-[var(--app-border)] bg-[var(--app-surface)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => openSession(m)}
                  className="min-w-0 flex-1 cursor-pointer text-left"
                >
                  <p className="truncate font-serif text-base font-semibold text-[var(--app-ink)]">{m.title}</p>
                  <p className="truncate text-[11px] text-[#8B6D3B] dark:text-[#C4A56E]">
                    {m.scriptureRef || `${m.durationMin} min`}
                    {m.hasVoice ? ` · Voix ${formatDuration(m.voiceDurationSec)}` : ''}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteVisualImage(meditationImageKey(m.id)).catch(() => {});
                    await removeMeditation(m.id);
                    if (selectedId === m.id) {
                      setSelectedId(null);
                      setPendingImage(null);
                      setImageSizeBytes(0);
                      setImageUrl((prev) => {
                        if (prev) URL.revokeObjectURL(prev);
                        return null;
                      });
                    }
                    showToast('Session supprimée.');
                  }}
                  className="p-1 text-[#8A8277] hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </aside>

        {/* Main Studio */}
        <div className="min-w-0 max-w-full space-y-5 lg:col-span-9">
          {/* Focus & Timer Sanctuary Card */}
          <div className="relative overflow-hidden rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-6">
            {imageUrl && (
              <>
                <img
                  src={imageUrl}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20"
                />
                <div className="pointer-events-none absolute inset-0 bg-[var(--app-surface)]/80" />
              </>
            )}
            <div className="relative grid min-w-0 gap-5 md:grid-cols-12 md:items-center">
              <div className="min-w-0 space-y-3 md:col-span-7">
                <input
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  placeholder="Titre de ce moment (ex: Demeurer dans la paix)"
                  className="w-full min-w-0 bg-transparent font-serif text-xl font-semibold text-[var(--app-ink)] focus:outline-none sm:text-2xl"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={draft.scriptureRef || ''}
                    onChange={(e) => setDraft({ ...draft, scriptureRef: e.target.value })}
                    placeholder="Passage biblique (ex: Psaume 23:1-3)"
                    className="min-w-0 flex-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-1.5 text-xs text-[var(--app-ink)]"
                  />
                  <button
                    type="button"
                    onClick={() => setVersePickerOpen(true)}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--app-accent)] hover:border-[var(--app-accent)]"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Verset
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintOpen(true)}
                    title="Plein écran / PDF / Image"
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--app-ink)] hover:border-[var(--app-accent)]"
                  >
                    <Maximize2 className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                    <span className="hidden sm:inline">PDF</span>
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={draft.scriptureText || ''}
                  onChange={(e) => setDraft({ ...draft, scriptureText: e.target.value })}
                  placeholder="Texte biblique ou pensée centrale à méditer lentement…"
                  className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)]/95 p-3 text-sm italic leading-relaxed text-[var(--app-ink)]"
                  style={{ fontFamily: 'Lora, Georgia, serif' }}
                />
              </div>

              {/* Timer & Breathing Orb */}
              <div className="flex min-w-0 flex-col items-center justify-center rounded-2xl bg-[var(--app-surface-muted)] p-4 text-center backdrop-blur-xs sm:p-6 md:col-span-5">
                <div
                  className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-[var(--app-gold)]/40 bg-[var(--app-surface)] shadow-inner transition-transform duration-1000 sm:h-28 sm:w-28"
                  style={{
                    transform:
                      breathLabel && timerRunning
                        ? `scale(${0.92 + breathProgress * 0.2})`
                        : 'scale(1)',
                  }}
                >
                  <div>
                    <p className="font-mono text-2xl font-semibold tabular-nums text-[#1C1917] dark:text-[#F2EFEA]">
                      {formatDuration(timerSecLeft)}
                    </p>
                    {breathLabel && (
                      <p className="mt-0.5 text-[10px] font-medium text-[#8B6D3B] dark:text-[#C4A56E]">
                        {breathLabel}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  {[5, 10, 15, 20, 30].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setDraft((prev) => ({ ...prev, durationMin: m }));
                        setTimerSecLeft(m * 60);
                        setTimerRunning(false);
                      }}
                      className={`rounded-md px-2 py-1 text-[11px] font-medium ${
                        draft.durationMin === m
                          ? 'bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316]'
                          : 'bg-white text-[#6B655D] dark:bg-[#1F242C] dark:text-[#A39E96]'
                      }`}
                    >
                      {m}m
                    </button>
                  ))}
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!timerRunning) {
                        if (timerSecLeft === 0) setTimerSecLeft(draft.durationMin * 60);
                        if (draft.bgTrack !== 'none' && !bgPlaying) startAmbient(draft.bgTrack);
                        setTimerRunning(true);
                      } else {
                        setTimerRunning(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B6D3B] px-4 py-2 text-xs font-medium text-white hover:bg-[#755A2F] dark:bg-[#C4A56E] dark:text-[#171410]"
                  >
                    {timerRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    {timerRunning ? 'Pause' : 'Commencer'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTimerRunning(false);
                      stopAllPlayback();
                      setTimerSecLeft(draft.durationMin * 60);
                    }}
                    className="rounded-lg border border-[#DDD6CA] bg-white p-2 dark:border-[#303640] dark:bg-[#1F242C]"
                    title="Tout arrêter"
                  >
                    <Square className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
                  <span className="text-[var(--app-ink-muted)]">Respiration :</span>
                  <select
                    value={breathId}
                    onChange={(e) => setBreathId(e.target.value as 'off' | 'box' | 'calm')}
                    className="max-w-full rounded border border-[var(--app-border)] bg-[var(--app-surface)] px-2 py-0.5 text-[11px] text-[var(--app-ink)]"
                  >
                    {BREATH_MODES.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Representative Meditation Image (Import compressed or AI) */}
          <VisualImageControl
            imageUrl={imageUrl}
            imageSizeBytes={imageSizeBytes}
            suggestedPrompt={[draft.title, draft.scriptureRef, draft.intention]
              .filter(Boolean)
              .join(' — ')}
            aspectRatio="16:9"
            label="Image de contemplation (méditation)"
            onNotify={showToast}
            onImageReady={async (compressed, previewUrl) => {
              setPendingImage(compressed);
              setMarkedImageRemoved(false);
              setImageSizeBytes(compressed.sizeBytes);
              setImageUrl((prev) => {
                if (prev) URL.revokeObjectURL(prev);
                return previewUrl;
              });
              if (selectedId) {
                await saveVisualImage(meditationImageKey(selectedId), compressed).catch(() => {});
                setPendingImage(null);
              }
            }}
            onImageRemove={async () => {
              setPendingImage(null);
              setMarkedImageRemoved(true);
              setImageSizeBytes(0);
              setImageUrl((prev) => {
                if (prev) URL.revokeObjectURL(prev);
                return null;
              });
              if (selectedId) {
                await deleteVisualImage(meditationImageKey(selectedId)).catch(() => {});
              }
              showToast('Image retirée.');
            }}
          />

          {/* Two-column Audio Mixer: Ambient Music + Voice Loop */}
          <div className="grid min-w-0 gap-5 md:grid-cols-2">
            {/* Ambient Sound Mixer */}
            <div className="min-w-0 space-y-4 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--app-ink)]">
                  <Music className="h-4 w-4 text-[var(--app-gold)]" />
                  Musique / Ambiance de fond
                </p>
                <button
                  type="button"
                  onClick={handleToggleAmbient}
                  disabled={draft.bgTrack === 'none' || (draft.bgTrack === 'custom' && !customBgUrl)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DDD6CA] px-2.5 py-1 text-xs font-medium disabled:opacity-40 dark:border-[#303640]"
                >
                  {bgPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  {bgPlaying ? 'Stop' : 'Écouter'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {AMBIENT_SOUNDS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSelectTrack(s.id)}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      draft.bgTrack === s.id
                        ? 'border-[#8B6D3B] bg-[#FBF6EC] dark:border-[#C4A56E] dark:bg-[#231F17]'
                        : 'border-[#E4DFD6] hover:bg-[#F7F3EC] dark:border-[#2A2F38] dark:hover:bg-[#22272F]'
                    }`}
                  >
                    <p className="text-xs font-semibold">{s.label}</p>
                    <p className="mt-0.5 text-[10px] text-[#7A746B] dark:text-[#969087]">
                      {s.description}
                    </p>
                  </button>
                ))}
              </div>

              <input
                ref={customBgInputRef}
                type="file"
                accept="audio/*"
                onChange={handleCustomBgUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => customBgInputRef.current?.click()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#CFC7B9] px-3 py-2 text-xs font-medium hover:bg-[#F7F3EC] dark:border-[#343B46] dark:hover:bg-[#22272F]"
              >
                <Upload className="h-3.5 w-3.5" />
                {draft.customAudioName ? `Fichier : ${draft.customAudioName}` : 'Importer ma musique (MP3, M4A, WAV)'}
              </button>

              <label className="flex items-center gap-3 text-xs">
                <Volume2 className="h-4 w-4 shrink-0 text-[#7A746B]" />
                <span className="w-24 text-[#6B655D] dark:text-[#A39E96]">
                  Volume fond
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={bgVolume}
                  onChange={(e) => setBgVolume(Number(e.target.value))}
                  className="flex-1"
                />
                <span className="w-9 text-right tabular-nums text-[#7A746B]">
                  {Math.round(bgVolume * 100)}%
                </span>
              </label>
            </div>

            {/* Voice Recorder & Loop Player */}
            <div className="min-w-0 space-y-4 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-5">
              <p className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--app-ink)]">
                <Mic className="h-4 w-4 text-[var(--app-accent)]" />
                Ma voix en boucle
              </p>

              <div className="flex flex-wrap items-center gap-2">
                {recState === 'idle' ? (
                  <button
                    type="button"
                    onClick={handleStartRec}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#172E4C] dark:bg-[#7EA6D8] dark:text-[#111316]"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    Enregistrer ma voix
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handlePauseResumeRec}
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
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B3A3A] px-3.5 py-2 text-xs font-medium text-white"
                    >
                      <Square className="h-3.5 w-3.5" />
                      Terminer ({formatDuration(recElapsed)})
                    </button>
                    {recState === 'paused' && (
                      <span className="text-[11px] font-medium text-[var(--app-gold)]">En pause</span>
                    )}
                    <div className="h-2 w-24 overflow-hidden rounded-full bg-[#E4DFD6] dark:bg-[#2A2F38]">
                      <div
                        className="h-full bg-[#1E3A5F] transition-all duration-75 dark:bg-[#7EA6D8]"
                        style={{ width: `${Math.round(micLevel * 100)}%` }}
                      />
                    </div>
                  </>
                )}

                {voiceUrl && recState === 'idle' && (
                  <button
                    type="button"
                    onClick={handleVoicePlayToggle}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E3A5F] px-3.5 py-2 text-xs font-medium text-[#1E3A5F] hover:bg-[#1E3A5F]/8 dark:border-[#7EA6D8] dark:text-[#7EA6D8]"
                  >
                    {voicePlaying || waitingPause ? (
                      <>
                        <Pause className="h-3.5 w-3.5" />
                        {waitingPause ? 'Silence…' : 'Arrêter'}
                      </>
                    ) : (
                      <>
                        <Repeat className="h-3.5 w-3.5" />
                        Lire en boucle
                      </>
                    )}
                  </button>
                )}
              </div>

              {voiceUrl && (
                <div className="space-y-2">
                  <p className="text-[11px] text-[#7A746B]">
                    Enregistrement : {formatDuration(draft.voiceDurationSec)} ·{' '}
                    {formatBytes(draft.voiceSizeBytes)}
                    {(voicePlaying || loopCountDone > 0) &&
                      ` · Lecture ${loopCountDone + (voicePlaying ? 1 : 0)}/${
                        draft.loopMode === 'inf' ? '∞' : draft.loopMode
                      }`}
                  </p>
                  <AbLoopBar mediaRef={voiceAudioRef} srcKey={voiceUrl} compact />
                </div>
              )}

              <div className="space-y-2 border-t border-[#EFEAE0] pt-3 dark:border-[#262B33]">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="mr-1 text-[#6B655D] dark:text-[#A39E96]">Répétitions :</span>
                  {LOOP_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, loopMode: opt.id }))}
                      className={`rounded-md border px-2.5 py-1 text-[11px] ${
                        draft.loopMode === opt.id
                          ? 'border-[#1E3A5F] bg-[#1E3A5F]/10 font-semibold text-[#1E3A5F] dark:border-[#7EA6D8] dark:text-[#AFCBF0]'
                          : 'border-[#E4DFD6] dark:border-[#2A2F38]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="mr-1 text-[#6B655D] dark:text-[#A39E96]">Pause entre boucles :</span>
                  {PAUSE_OPTIONS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, pauseBetweenSec: sec }))}
                      className={`rounded-md border px-2 py-0.5 text-[11px] ${
                        draft.pauseBetweenSec === sec
                          ? 'border-[#8B6D3B] bg-[#FBF6EC] font-semibold text-[#6F5327] dark:border-[#C4A56E] dark:bg-[#231F17] dark:text-[#DEC28F]'
                          : 'border-[#E4DFD6] dark:border-[#2A2F38]'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>

                <label className="flex min-w-0 flex-wrap items-center gap-2 pt-1 text-xs">
                  <Volume2 className="h-4 w-4 shrink-0 text-[var(--app-ink-muted)]" />
                  <span className="shrink-0 text-[var(--app-ink-muted)]">
                    Volume voix
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={voiceVolume}
                    onChange={(e) => setVoiceVolume(Number(e.target.value))}
                    className="min-w-[80px] flex-1 accent-[var(--app-accent)]"
                  />
                  <span className="w-9 shrink-0 text-right tabular-nums text-[var(--app-ink-muted)]">
                    {Math.round(voiceVolume * 100)}%
                  </span>
                </label>

                <label className="flex items-center gap-3 text-xs">
                  <Mic className="h-4 w-4 shrink-0 text-[#7A746B]" />
                  <span className="w-24 text-[#6B655D] dark:text-[#A39E96]">
                    Gain micro
                  </span>
                  <input
                    type="range"
                    min={-12}
                    max={18}
                    step={1}
                    value={recGainDb}
                    onChange={(e) => setRecGainDb(Number(e.target.value))}
                    className="flex-1 accent-[var(--app-accent)]"
                  />
                  <span className="w-12 text-right font-mono tabular-nums text-[#7A746B]">
                    {formatDb(recGainDb)}
                  </span>
                </label>

                <label className="flex items-center gap-3 text-xs">
                  <Volume2 className="h-4 w-4 shrink-0 text-[var(--app-gold)]" />
                  <span className="w-24 text-[#6B655D] dark:text-[#A39E96]">
                    Gain voix
                  </span>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={1}
                    value={playGainDb}
                    onChange={(e) => setPlayGainDb(Number(e.target.value))}
                    className="flex-1 accent-[var(--app-gold)]"
                  />
                  <span className="w-12 text-right font-mono tabular-nums text-[#7A746B]">
                    {formatDb(playGainDb)}
                  </span>
                </label>
              </div>
            </div>
          </div>

          {/* Optional AI Meditation Guide */}
          <div className="space-y-3 rounded-2xl border border-[#E4DFD6] bg-white p-5 dark:border-[#2A2F38] dark:bg-[#191C21]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex-1">
                <input
                  type="text"
                  value={draft.intention || ''}
                  onChange={(e) => setDraft({ ...draft, intention: e.target.value })}
                  placeholder="Intention du cœur (facultatif : paix, discernement, reconnaissance…)"
                  className="w-full rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] px-3 py-2 text-xs dark:border-[#303640] dark:bg-[#111316]"
                />
              </div>
              <button
                type="button"
                onClick={handleAiGuide}
                disabled={aiLoading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#8B6D3B]/40 bg-[#FBF6EC] px-3.5 py-2 text-xs font-medium text-[#6F5327] hover:bg-[#F3E8CE] disabled:opacity-60 dark:border-[#C4A56E]/35 dark:bg-[#231F17] dark:text-[#DEC28F]"
              >
                {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                Guide de méditation IA
              </button>
            </div>
            {draft.aiGuide && (
              <div className="space-y-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--app-gold)]">
                    Guide de méditation
                  </span>
                  <TypographyPopoverButton compact />
                </div>
                <MarkdownText text={draft.aiGuide} />
                <AiContentActions
                  compact
                  title={draft.title.trim() || draft.scriptureRef || 'Guide de méditation IA'}
                  sourceLabel="Méditation IA"
                  content={draft.aiGuide}
                  excludeTargets={['meditation']}
                />
              </div>
            )}
          </div>
        </div>
      </div>
      <BibleVersePickerModal
        open={versePickerOpen}
        onClose={() => setVersePickerOpen(false)}
        title="Choisir un verset à méditer"
        onSelect={(h) =>
          setDraft((prev) => ({
            ...prev,
            scriptureRef: h.reference,
            scriptureText: h.insertMode === 'ref_only' ? '' : h.text,
            title: prev.title.trim() ? prev.title : `Méditation · ${h.reference}`,
          }))
        }
      />

      <NoteFullscreenPrintModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        doc={{
          title: draft.title || draft.scriptureRef || 'Méditation',
          subtitle: `Méditation · ${draft.durationMin || 15} min`,
          categoryLabel: 'Méditation',
          metadata: draft.scriptureRef ? [{ label: 'Référence', value: draft.scriptureRef }] : undefined,
          sections: [
            ...(draft.scriptureText
              ? [{ heading: 'Passage biblique', content: draft.scriptureText, isQuote: true }]
              : []),
            ...(draft.intention ? [{ heading: 'Intention / Réflexion', content: draft.intention }] : []),
            ...(draft.aiGuide ? [{ heading: 'Guide de méditation', content: draft.aiGuide }] : []),
          ],
        }}
      />
    </div>
  );
}

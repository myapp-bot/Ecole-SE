import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Download,
  Flag,
  Loader2,
  Mic,
  Pause,
  Play,
  Plus,
  Save,
  Search,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { MarkdownText } from '../components/MarkdownText';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  AudioRecorderController,
  deleteAudioBlob,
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
import type { SermonNote } from '../lib/types';

const BITRATE_OPTIONS = [
  { bps: 24000, label: 'Éco 24 kbps', estPerHour: '≈ 10 Mo/h' },
  { bps: 32000, label: 'Voix claire 32 kbps', estPerHour: '≈ 14 Mo/h' },
  { bps: 64000, label: 'Haute clarté 64 kbps', estPerHour: '≈ 28 Mo/h' },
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
    notes: '',
    aiSummary: '',
    hasAudio: false,
    audioDurationSec: 0,
    audioSizeBytes: 0,
    audioMimeType: '',
    markers: [],
  };
}

export function SermonNotesView() {
  const { sermonNotes, saveSermonNote, updateSermonNoteAiSummary, removeSermonNote, showToast } =
    useWorkspace();

  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchText, setSearchText] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState(emptyNote);
  const [saving, setSaving] = useState(false);

  // Audio recording
  const recorderRef = useRef<AudioRecorderController | null>(null);
  const importAudioRef = useRef<HTMLInputElement>(null);
  const [bitrateBps, setBitrateBps] = useState(32000);
  const [recState, setRecState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [recElapsed, setRecElapsed] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [markerLabel, setMarkerLabel] = useState('');

  // Audio playback
  const audioElRef = useRef<HTMLAudioElement>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);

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
    if (audioElRef.current) {
      audioElRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, audioUrl]);

  const replaceAudioUrl = (nextBlob: Blob | null) => {
    setAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextBlob ? URL.createObjectURL(nextBlob) : null;
    });
  };

  const openNote = async (n: SermonNote) => {
    setSelectedId(n.id);
    setPendingBlob(null);
    setDraft({
      title: n.title,
      speaker: n.speaker || '',
      church: n.church || '',
      series: n.series || '',
      category: n.category || SERMON_NOTE_CATEGORIES[0],
      date: n.date || todayIso(),
      scriptureRef: n.scriptureRef || '',
      tags: n.tags || '',
      notes: n.notes || '',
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
    replaceAudioUrl(null);
    setDraft(emptyNote());
  };

  const handleStartRec = async () => {
    try {
      const ctrl = new AudioRecorderController();
      recorderRef.current = ctrl;
      setRecElapsed(0);
      await ctrl.start(bitrateBps, (lvl) => setMicLevel(lvl));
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
    const timeSec =
      recState !== 'idle'
        ? recElapsed
        : Math.floor(audioElRef.current?.currentTime || 0);
    const stamp = formatDuration(timeSec);
    const text = markerLabel.trim() || 'Moment clé';
    const entry = `[${stamp}] ${text}`.slice(0, 160);
    setDraft((prev) => ({
      ...prev,
      markers: [...(prev.markers || []), entry].slice(0, 30),
    }));
    setMarkerLabel('');
    showToast(`Repère ajouté à ${stamp}.`);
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
      const id = await saveSermonNote(draft, selectedId || undefined);
      // If newly created and we saved under a pre-generated ID, move/copy blob if IDs differ
      if (pendingBlob && !selectedId && id !== idToUse) {
        await saveAudioBlob(`sermon_audio_${id}`, pendingBlob, draft.title.trim());
        await deleteAudioBlob(`sermon_audio_${idToUse}`).catch(() => {});
      }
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
    }));
    showToast('Audio retiré.');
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
    if ((draft.notes || '').trim().length < 15) {
      showToast('Ajoutez quelques lignes de notes avant de demander une synthèse.');
      return;
    }
    setAiLoading(true);
    try {
      const res = await fetch('/api/ai/sermon-note-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: draft.title.trim() || 'Sermon écouté',
          speaker: draft.speaker,
          scriptureRef: draft.scriptureRef,
          notes: draft.notes,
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
      showToast(err instanceof Error ? err.message : 'Erreur lors de la synthèse IA.');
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
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="font-sans text-xs uppercase tracking-[0.18em] text-[#8B6D3B] dark:text-[#C4A56E]">
            Écoute & mémorisation
          </p>
          <h2 className="mt-1 font-serif text-3xl font-semibold text-[#1C1917] dark:text-[#F2EFEA]">
            Notes de sermons & audio
          </h2>
          <p className="mt-1 text-sm text-[#6B655D] dark:text-[#A39E96]">
            Enregistrez les prédications en audio compressé haute clarté (Opus mono local), placez des repères horodatés et classez vos notes.
          </p>
        </div>
        <button
          type="button"
          onClick={handleNew}
          className="inline-flex items-center gap-1.5 self-start rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-medium text-white hover:bg-[#172E4C] dark:bg-[#7EA6D8] dark:text-[#111316]"
        >
          <Plus className="h-3.5 w-3.5" />
          Nouvelle prise de notes
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Categorized list */}
        <aside className="space-y-3 lg:col-span-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8C8479]" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Titre, orateur, église, tag…"
              className="w-full rounded-lg border border-[#DDD6CA] bg-white py-2 pl-8 pr-3 text-xs focus:border-[#1E3A5F] focus:outline-none dark:border-[#303640] dark:bg-[#191C21]"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full rounded-lg border border-[#DDD6CA] bg-white px-3 py-2 text-xs dark:border-[#303640] dark:bg-[#191C21]"
          >
            <option value="all">Toutes les catégories ({sermonNotes.length})</option>
            {SERMON_NOTE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="max-h-[560px] space-y-2 overflow-y-auto pr-1">
            {filtered.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D6CFC3] bg-white p-6 text-center text-xs text-[#7A746B] dark:border-[#343B46] dark:bg-[#191C21]">
                Aucune note trouvée.
              </div>
            ) : (
              filtered.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => openNote(n)}
                  className={`w-full rounded-xl border p-3.5 text-left transition ${
                    selectedId === n.id
                      ? 'border-[#1E3A5F] bg-[#1E3A5F]/6 dark:border-[#7EA6D8] dark:bg-[#7EA6D8]/12'
                      : 'border-[#E4DFD6] bg-white hover:border-[#C9C1B4] dark:border-[#2A2F38] dark:bg-[#191C21]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate font-serif text-base font-semibold text-[#1C1917] dark:text-[#F2EFEA]">
                      {n.title}
                    </p>
                    {n.hasAudio && (
                      <Volume2 className="mt-1 h-3.5 w-3.5 shrink-0 text-[#8B6D3B] dark:text-[#C4A56E]" />
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-[#6B655D] dark:text-[#A39E96]">
                    {[n.speaker, n.category].filter(Boolean).join(' · ')}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#8A8277]">
                    <span>{formatFrenchDate(n.date)}</span>
                    {n.hasAudio && (
                      <span>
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
        <section className="space-y-5 rounded-2xl border border-[#E4DFD6] bg-white p-5 dark:border-[#2A2F38] dark:bg-[#191C21] sm:p-6 lg:col-span-8">
          {/* Title & Save */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEAE0] pb-3 dark:border-[#262B33]">
            <input
              type="text"
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              placeholder="Titre du sermon écouté…"
              className="min-w-[200px] flex-1 bg-transparent font-serif text-2xl font-semibold focus:outline-none"
            />
            <div className="flex items-center gap-2">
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
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-medium text-white hover:bg-[#172E4C] disabled:opacity-60 dark:bg-[#7EA6D8] dark:text-[#111316]"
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

            {/* Playback player */}
            {audioUrl && (
              <div className="space-y-2 border-t border-[#E4DFD6] pt-3 dark:border-[#2A2F38]">
                <audio ref={audioElRef} controls src={audioUrl} className="w-full" />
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

            {/* Timestamped Markers */}
            <div className="flex flex-wrap items-center gap-2 border-t border-[#E4DFD6] pt-3 dark:border-[#2A2F38]">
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
                className="flex-1 rounded-lg border border-[#DDD6CA] bg-white px-2.5 py-1.5 text-xs focus:border-[#1E3A5F] focus:outline-none dark:border-[#303640] dark:bg-[#191C21]"
              />
              <button
                type="button"
                onClick={handleAddMarker}
                className="inline-flex items-center gap-1 rounded-lg border border-[#8B6D3B]/40 bg-white px-3 py-1.5 text-xs font-medium text-[#6F5327] hover:bg-[#FBF6EC] dark:border-[#C4A56E]/35 dark:bg-[#191C21] dark:text-[#DEC28F]"
              >
                <Flag className="h-3 w-3" />
                Poser repère
              </button>
            </div>

            {draft.markers && draft.markers.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {draft.markers.map((m, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      const sec = parseMarkerSec(m);
                      if (audioElRef.current) {
                        audioElRef.current.currentTime = sec;
                        audioElRef.current.play().catch(() => {});
                      }
                    }}
                    className="rounded-md border border-[#E4DFD6] bg-white px-2 py-1 text-[11px] hover:border-[#1E3A5F] dark:border-[#303640] dark:bg-[#191C21]"
                    title="Aller à ce moment de l'audio"
                  >
                    {m}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Categorization fields */}
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            <label className="text-xs">
              <span className="text-[#6B655D] dark:text-[#A39E96]">Orateur / Prédicateur</span>
              <input
                type="text"
                value={draft.speaker || ''}
                onChange={(e) => setDraft({ ...draft, speaker: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] px-2.5 py-1.5 text-xs dark:border-[#303640] dark:bg-[#111316]"
              />
            </label>
            <label className="text-xs">
              <span className="text-[#6B655D] dark:text-[#A39E96]">Église / Événement</span>
              <input
                type="text"
                value={draft.church || ''}
                onChange={(e) => setDraft({ ...draft, church: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] px-2.5 py-1.5 text-xs dark:border-[#303640] dark:bg-[#111316]"
              />
            </label>
            <label className="text-xs">
              <span className="text-[#6B655D] dark:text-[#A39E96]">Catégorie</span>
              <select
                value={draft.category}
                onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] px-2.5 py-1.5 text-xs dark:border-[#303640] dark:bg-[#111316]"
              >
                {SERMON_NOTE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs">
              <span className="text-[#6B655D] dark:text-[#A39E96]">Date</span>
              <input
                type="date"
                value={draft.date}
                onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] px-2.5 py-1.5 text-xs dark:border-[#303640] dark:bg-[#111316]"
              />
            </label>
            <label className="text-xs">
              <span className="text-[#6B655D] dark:text-[#A39E96]">Référence biblique</span>
              <input
                type="text"
                value={draft.scriptureRef || ''}
                onChange={(e) => setDraft({ ...draft, scriptureRef: e.target.value })}
                placeholder="Ex: Romains 8:1-17"
                className="mt-1 w-full rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] px-2.5 py-1.5 text-xs dark:border-[#303640] dark:bg-[#111316]"
              />
            </label>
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

          {/* Notes Area */}
          <label className="block text-xs">
            <span className="text-[#6B655D] dark:text-[#A39E96]">Notes prises pendant l’écoute</span>
            <textarea
              rows={9}
              value={draft.notes || ''}
              onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
              placeholder="Notez les idées clés, les passages lus, ce qui touche votre cœur et les questions à approfondir…"
              className="mt-1 w-full rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] p-3 text-sm leading-relaxed focus:border-[#1E3A5F] focus:outline-none dark:border-[#303640] dark:bg-[#111316]"
            />
          </label>

          {/* AI Summary */}
          <div className="space-y-3 border-t border-[#EFEAE0] pt-4 dark:border-[#262B33]">
            <button
              type="button"
              onClick={handleAiSummary}
              disabled={aiLoading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#8B6D3B]/40 bg-[#FBF6EC] px-3.5 py-2 text-xs font-medium text-[#6F5327] hover:bg-[#F3E8CE] disabled:opacity-60 dark:border-[#C4A56E]/35 dark:bg-[#231F17] dark:text-[#DEC28F]"
            >
              {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              Synthétiser mes notes avec l’IA
            </button>

            {draft.aiSummary && (
              <div className="rounded-xl border border-[#E6DAC2] bg-[#FBF8F1] p-4 text-xs leading-relaxed dark:border-[#3A3327] dark:bg-[#1C1813]">
                <MarkdownText text={draft.aiSummary} />
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

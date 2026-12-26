import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ListMusic,
  Pause,
  Play,
  Plus,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { AbLoopBar, type AudioRepeatMode } from './AbLoopBar';
import {
  affirmationVoiceKey,
  generatePlaylistId,
  loadAffirmationPlaylists,
  saveAffirmationPlaylists,
  type AffirmationPlaylist,
} from '../lib/affirmationPlaylists';
import {
  AmbientSoundEngine,
  AudioGainBooster,
  formatDb,
  loadAudioBlob,
} from '../lib/audio';
import { useBackOverlay } from '../lib/backNavigation';
import { EXTRAS_UPDATED_EVENT } from '../lib/extrasEvents';
import type { Affirmation, AmbientSoundId } from '../lib/types';

interface AffirmationPlaylistsPanelProps {
  affirmations: Affirmation[];
  voiceMap: Record<string, boolean>;
  onIncrementAffirmation: (id: string) => void;
  showToast: (msg: string) => void;
}

const PAUSE_OPTIONS = [0, 2, 4, 6, 10];
const SPEED_OPTIONS = [0.85, 1, 1.15, 1.25];
const AMBIENT_OPTIONS: { id: AmbientSoundId; label: string }[] = [
  { id: 'none', label: 'Silence' },
  { id: 'rain', label: 'Pluie douce' },
  { id: 'forest', label: 'Vent léger' },
  { id: 'pad', label: 'Accord' },
  { id: 'ocean', label: 'Vagues' },
];

export function AffirmationPlaylistsPanel({
  affirmations,
  voiceMap,
  onIncrementAffirmation,
  showToast,
}: AffirmationPlaylistsPanelProps) {
  const [playlists, setPlaylists] = useState<AffirmationPlaylist[]>(() =>
    loadAffirmationPlaylists()
  );
  const [editing, setEditing] = useState<AffirmationPlaylist | null>(null);

  useEffect(() => {
    const sync = () => setPlaylists(loadAffirmationPlaylists());
    window.addEventListener(EXTRAS_UPDATED_EVENT, sync);
    return () => window.removeEventListener(EXTRAS_UPDATED_EVENT, sync);
  }, []);

  useBackOverlay('affirmation-playlist-edit', Boolean(editing), 75, () => setEditing(null));

  // Continuous Player state
  const [activePlaylist, setActivePlaylist] = useState<AffirmationPlaylist | null>(null);
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [queueIndex, setQueueIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isWaitingGap, setIsWaitingGap] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [playGainDb, setPlayGainDb] = useState(0);
  const [ambientVol, setAmbientVol] = useState(0.22);
  const [repeatMode, setRepeatMode] = useState<AudioRepeatMode>('all');

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const gapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ambientRef = useRef<AmbientSoundEngine | null>(null);
  const activePlaylistRef = useRef<AffirmationPlaylist | null>(null);
  const queueIdsRef = useRef<string[]>([]);
  const queueIdxRef = useRef(0);
  const playingRef = useRef(false);
  const repeatModeRef = useRef<AudioRepeatMode>('all');

  activePlaylistRef.current = activePlaylist;
  queueIdsRef.current = queueIds;
  queueIdxRef.current = queueIndex;
  playingRef.current = isPlaying;
  repeatModeRef.current = repeatMode;

  useEffect(() => {
    saveAffirmationPlaylists(playlists);
  }, [playlists]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = playbackSpeed;
  }, [playbackSpeed]);

  useEffect(() => {
    if (audioRef.current) AudioGainBooster.setElementGainDb(audioRef.current, playGainDb);
  }, [playGainDb]);

  useEffect(() => {
    ambientRef.current?.setVolume(ambientVol);
  }, [ambientVol]);

  const clearTimersAndAudio = () => {
    if (gapTimerRef.current) {
      clearTimeout(gapTimerRef.current);
      gapTimerRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setIsWaitingGap(false);
  };

  useEffect(() => {
    return () => {
      clearTimersAndAudio();
      ambientRef.current?.dispose();
    };
  }, []);

  const stopPlayer = () => {
    playingRef.current = false;
    setIsPlaying(false);
    clearTimersAndAudio();
    ambientRef.current?.stop();
    setActivePlaylist(null);
  };

  const advanceTo = (nextIdx: number) => {
    const pl = activePlaylistRef.current;
    const ids = queueIdsRef.current;
    if (!pl || ids.length === 0) {
      stopPlayer();
      return;
    }
    let idx = nextIdx;
    if (idx >= ids.length) {
      if (repeatModeRef.current === 'all' || (pl.loop && repeatModeRef.current !== 'none')) {
        idx = 0;
      } else {
        setIsPlaying(false);
        playingRef.current = false;
        clearTimersAndAudio();
        ambientRef.current?.stop();
        showToast('Playlist terminée.');
        return;
      }
    } else if (idx < 0) {
      idx = ids.length - 1;
    }
    setQueueIndex(idx);
    queueIdxRef.current = idx;
    playItemAt(idx);
  };

  const scheduleNextAfterGap = (fallbackDelaySec = 0) => {
    if (!playingRef.current) return;
    const pl = activePlaylistRef.current;
    if (!pl) return;
    const waitMs = Math.max(0, (pl.pauseSec + fallbackDelaySec) * 1000);
    setIsWaitingGap(true);
    if (gapTimerRef.current) clearTimeout(gapTimerRef.current);
    gapTimerRef.current = setTimeout(() => {
      setIsWaitingGap(false);
      if (playingRef.current) {
        if (repeatModeRef.current === 'one') {
          playItemAt(queueIdxRef.current);
        } else {
          advanceTo(queueIdxRef.current + 1);
        }
      }
    }, Math.max(400, waitMs));
  };

  const playItemAt = async (idx: number) => {
    clearTimersAndAudio();
    const ids = queueIdsRef.current;
    const itemId = ids[idx];
    if (!itemId) return;
    onIncrementAffirmation(itemId);

    try {
      const rec = await loadAudioBlob(affirmationVoiceKey(itemId));
      if (!playingRef.current || queueIdxRef.current !== idx) return;
      if (rec && audioRef.current) {
        const url = URL.createObjectURL(rec.blob);
        audioUrlRef.current = url;
        audioRef.current.src = url;
        audioRef.current.playbackRate = playbackSpeed;
        AudioGainBooster.setElementGainDb(audioRef.current, playGainDb);
        await audioRef.current.play();
      } else {
        // No recorded voice: give calm silent reading time (min 5s)
        scheduleNextAfterGap(5);
      }
    } catch {
      scheduleNextAfterGap(4);
    }
  };

  const startPlaylist = (pl: AffirmationPlaylist) => {
    const validIds = pl.affirmationIds.filter((id) => affirmations.some((a) => a.id === id));
    if (validIds.length === 0) {
      showToast('Ajoutez au moins une déclaration à cette playlist.');
      return;
    }
    const ordered = pl.shuffle
      ? [...validIds].sort(() => Math.random() - 0.5)
      : validIds;
    setActivePlaylist(pl);
    activePlaylistRef.current = pl;
    setQueueIds(ordered);
    queueIdsRef.current = ordered;
    setQueueIndex(0);
    queueIdxRef.current = 0;
    setIsPlaying(true);
    playingRef.current = true;
    setRepeatMode(pl.loop ? 'all' : 'none');

    if (pl.ambientTrack && pl.ambientTrack !== 'none') {
      if (!ambientRef.current) ambientRef.current = new AmbientSoundEngine();
      ambientRef.current.start(pl.ambientTrack, ambientVol);
    } else {
      ambientRef.current?.stop();
    }

    playItemAt(0);
  };

  const togglePlayPause = () => {
    if (!activePlaylist) return;
    if (isPlaying) {
      playingRef.current = false;
      setIsPlaying(false);
      if (gapTimerRef.current) {
        clearTimeout(gapTimerRef.current);
        gapTimerRef.current = null;
      }
      audioRef.current?.pause();
      ambientRef.current?.stop();
    } else {
      playingRef.current = true;
      setIsPlaying(true);
      if (activePlaylist.ambientTrack !== 'none') {
        if (!ambientRef.current) ambientRef.current = new AmbientSoundEngine();
        ambientRef.current.start(activePlaylist.ambientTrack, ambientVol);
      }
      if (audioRef.current && audioRef.current.src && !audioRef.current.ended) {
        audioRef.current.play().catch(() => scheduleNextAfterGap(4));
      } else {
        playItemAt(queueIndex);
      }
    }
  };

  const createNewPlaylist = () => {
    setEditing({
      id: generatePlaylistId(),
      name: '',
      description: '',
      affirmationIds: [],
      pauseSec: 4,
      loop: true,
      shuffle: false,
      ambientTrack: 'none',
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSavePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name.trim()) {
      showToast('Donnez un nom à votre playlist.');
      return;
    }
    const next: AffirmationPlaylist = {
      ...editing,
      name: editing.name.trim(),
      description: editing.description?.trim() || undefined,
      updatedAt: new Date().toISOString(),
    };
    setPlaylists((prev) => {
      const exists = prev.some((p) => p.id === next.id);
      return exists ? prev.map((p) => (p.id === next.id ? next : p)) : [next, ...prev];
    });
    setEditing(null);
    showToast('Playlist enregistrée hors ligne.');
  };

  const handleDeletePlaylist = (id: string) => {
    if (activePlaylist?.id === id) stopPlayer();
    setPlaylists((prev) => prev.filter((p) => p.id !== id));
    showToast('Playlist supprimée.');
  };

  const toggleItemInDraft = (affId: string) => {
    if (!editing) return;
    setEditing((prev) => {
      if (!prev) return prev;
      const exists = prev.affirmationIds.includes(affId);
      return {
        ...prev,
        affirmationIds: exists
          ? prev.affirmationIds.filter((id) => id !== affId)
          : [...prev.affirmationIds, affId],
      };
    });
  };

  const moveItemInDraft = (idx: number, dir: -1 | 1) => {
    if (!editing) return;
    const next = [...editing.affirmationIds];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setEditing({ ...editing, affirmationIds: next });
  };

  const activeItem = activePlaylist
    ? affirmations.find((a) => a.id === queueIds[queueIndex]) || null
    : null;

  return (
    <div className="space-y-5">
      <audio
        ref={audioRef}
        onEnded={() => scheduleNextAfterGap(0)}
        onError={() => scheduleNextAfterGap(4)}
        className="hidden"
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-[var(--app-ink)]">
            Playlists audio de déclarations (100 % hors ligne)
          </p>
          <p className="text-xs text-[var(--app-ink-muted)]">
            Enchaînez vos déclarations enregistrées avec pauses silencieuses, ambiance douce, boucle et gain (dB).
          </p>
        </div>
        <button
          type="button"
          onClick={createNewPlaylist}
          className="app-accent-btn inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-lg px-4 text-xs font-medium"
        >
          <Plus className="h-4 w-4" />
          Nouvelle playlist
        </button>
      </div>

      {/* Playlists grid */}
      {playlists.length === 0 ? (
        <div className="app-surface flex flex-col items-center justify-center rounded-2xl px-6 py-12 text-center">
          <ListMusic className="mb-3 h-8 w-8 text-[var(--app-gold)] opacity-80" />
          <p className="font-serif text-xl text-[var(--app-ink)]">Aucune playlist créée</p>
          <p className="mt-1.5 max-w-md text-xs text-[var(--app-ink-muted)]">
            Créez une liste (ex. « Déclarations du matin », « Paix avant de dormir ») pour écouter votre propre voix en continu.
          </p>
          <button
            type="button"
            onClick={createNewPlaylist}
            className="app-accent-btn mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-lg px-4 text-xs font-medium"
          >
            <Plus className="h-4 w-4" />
            Créer ma première playlist
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {playlists.map((pl) => {
            const validCount = pl.affirmationIds.filter((id) =>
              affirmations.some((a) => a.id === id)
            ).length;
            const voiceCount = pl.affirmationIds.filter((id) => voiceMap[id]).length;
            const isActive = activePlaylist?.id === pl.id;
            return (
              <div
                key={pl.id}
                className={`app-surface flex flex-col justify-between rounded-2xl p-5 transition ${
                  isActive ? 'border-[var(--app-accent)] ring-1 ring-[var(--app-accent)]' : ''
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate font-serif text-xl font-medium text-[var(--app-ink)]">
                        {pl.name}
                      </h3>
                      {pl.description && (
                        <p className="mt-0.5 text-xs text-[var(--app-ink-muted)]">
                          {pl.description}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 text-[11px] font-medium tabular-nums text-[var(--app-gold)]">
                      {validCount} décl. · {voiceCount} audio
                    </span>
                  </div>
                  <p className="mt-2.5 text-[11px] text-[var(--app-ink-muted)]">
                    Pause : {pl.pauseSec}s
                    {pl.loop ? ' · Boucle' : ''}
                    {pl.shuffle ? ' · Aléatoire' : ''}
                    {pl.ambientTrack !== 'none'
                      ? ` · ${AMBIENT_OPTIONS.find((o) => o.id === pl.ambientTrack)?.label || ''}`
                      : ''}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--app-border)] pt-3">
                  <button
                    type="button"
                    onClick={() => (isActive ? togglePlayPause() : startPlaylist(pl))}
                    className="app-accent-btn inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-4 text-xs font-medium"
                  >
                    {isActive && isPlaying ? (
                      <>
                        <Pause className="h-3.5 w-3.5" /> Pause
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" /> Lire
                      </>
                    )}
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditing(pl)}
                      className="min-h-[36px] rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs text-[var(--app-ink)]"
                    >
                      Modifier
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePlaylist(pl.id)}
                      aria-label="Supprimer la playlist"
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--app-ink-muted)] hover:bg-red-500/10 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Active Continuous Player Bar */}
      {activePlaylist && activeItem && (
        <div className="app-surface sticky bottom-16 z-20 space-y-3 rounded-2xl border-[var(--app-accent)] p-4 shadow-xl lg:bottom-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--app-gold)] tabular-nums">
                {activePlaylist.name} · {queueIndex + 1}/{queueIds.length}
                {isWaitingGap ? ' · Pause silencieuse…' : !voiceMap[activeItem.id] ? ' · Lecture silencieuse' : ''}
              </p>
              <p className="mt-0.5 truncate font-serif text-lg font-medium text-[var(--app-ink)]">
                {activeItem.title}
              </p>
              <p className="mt-0.5 line-clamp-2 font-serif text-sm italic text-[var(--app-ink-muted)]">
                « {activeItem.statement} »
              </p>
            </div>
            <button
              type="button"
              onClick={stopPlayer}
              aria-label="Fermer le lecteur"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--app-border)] text-[var(--app-ink-muted)]"
            >
              <Square className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--app-border)] pt-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => advanceTo(queueIndex - 1)}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)]"
              >
                <SkipBack className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={togglePlayPause}
                className="app-accent-btn flex h-10 w-10 items-center justify-center rounded-lg"
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => advanceTo(queueIndex + 1)}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)]"
              >
                <SkipForward className="h-4 w-4" />
              </button>
              <div className="ml-2 flex items-center gap-1 text-[11px]">
                {SPEED_OPTIONS.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setPlaybackSpeed(sp)}
                    className={`rounded px-2 py-1 ${
                      playbackSpeed === sp
                        ? 'app-accent-btn'
                        : 'border border-[var(--app-border)] text-[var(--app-ink-muted)]'
                    }`}
                  >
                    {sp}×
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--app-ink-muted)]">
              <label className="flex items-center gap-2">
                <Volume2 className="h-3.5 w-3.5" />
                <span>Gain</span>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={1}
                  value={playGainDb}
                  onChange={(e) => setPlayGainDb(Number(e.target.value))}
                  className="w-24 accent-[var(--app-gold)]"
                />
                <span className="w-11 text-right font-mono tabular-nums text-[var(--app-ink)]">
                  {formatDb(playGainDb)}
                </span>
              </label>
              {activePlaylist.ambientTrack !== 'none' && (
                <label className="flex items-center gap-2">
                  <span>Fond</span>
                  <input
                    type="range"
                    min={0}
                    max={0.7}
                    step={0.02}
                    value={ambientVol}
                    onChange={(e) => setAmbientVol(Number(e.target.value))}
                    className="w-20 accent-[var(--app-accent)]"
                  />
                </label>
              )}
            </div>
          </div>

          <AbLoopBar
            mediaRef={audioRef}
            srcKey={activeItem.id}
            compact
            repeatMode={repeatMode}
            onCycleRepeatMode={() =>
              setRepeatMode((m) => (m === 'none' ? 'one' : m === 'one' ? 'all' : 'none'))
            }
          />
        </div>
      )}

      {/* Create / Edit Playlist Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setEditing(null)}
        >
          <form
            onSubmit={handleSavePlaylist}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink)] shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--app-border)] px-5 py-3.5">
              <h3 className="font-serif text-xl font-medium">Configurer la playlist</h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--app-ink-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                  Nom de la playlist
                </label>
                <input
                  type="text"
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  placeholder="Ex. Proclamation du matin"
                  className="min-h-[42px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                    Pause entre déclarations
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {PAUSE_OPTIONS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setEditing({ ...editing, pauseSec: sec })}
                        className={`rounded-md border px-2.5 py-1.5 text-xs ${
                          editing.pauseSec === sec
                            ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] font-semibold text-[var(--app-accent)]'
                            : 'border-[var(--app-border)]'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                    Ambiance sonore
                  </label>
                  <select
                    value={editing.ambientTrack}
                    onChange={(e) =>
                      setEditing({ ...editing, ambientTrack: e.target.value as AmbientSoundId })
                    }
                    className="min-h-[38px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 text-xs"
                  >
                    {AMBIENT_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-4 text-xs">
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editing.loop}
                    onChange={(e) => setEditing({ ...editing, loop: e.target.checked })}
                    className="accent-[var(--app-accent)]"
                  />
                  <Repeat className="h-3.5 w-3.5" />
                  Boucle continue
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editing.shuffle}
                    onChange={(e) => setEditing({ ...editing, shuffle: e.target.checked })}
                    className="accent-[var(--app-accent)]"
                  />
                  <Shuffle className="h-3.5 w-3.5" />
                  Ordre aléatoire
                </label>
              </div>

              {/* Selected order */}
              {editing.affirmationIds.length > 0 && (
                <div className="space-y-1.5 border-t border-[var(--app-border)] pt-3">
                  <p className="text-xs font-medium uppercase tracking-wide text-[var(--app-gold)]">
                    Ordre de lecture ({editing.affirmationIds.length})
                  </p>
                  <div className="space-y-1.5">
                    {editing.affirmationIds.map((id, idx) => {
                      const a = affirmations.find((x) => x.id === id);
                      if (!a) return null;
                      return (
                        <div
                          key={id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium">
                              {idx + 1}. {a.title}
                            </p>
                            <p className="text-[10px] text-[var(--app-ink-muted)]">
                              {voiceMap[id] ? 'Voix enregistrée' : 'Lecture silencieuse'}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => moveItemInDraft(idx, -1)}
                              disabled={idx === 0}
                              className="p-1 text-[var(--app-ink-muted)] disabled:opacity-30"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveItemInDraft(idx, 1)}
                              disabled={idx === editing.affirmationIds.length - 1}
                              className="p-1 text-[var(--app-ink-muted)] disabled:opacity-30"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleItemInDraft(id)}
                              className="p-1 text-rose-600"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Pick declarations */}
              <div className="space-y-1.5 border-t border-[var(--app-border)] pt-3">
                <p className="text-xs font-medium uppercase tracking-wide text-[var(--app-ink-muted)]">
                  Ajouter / retirer des déclarations
                </p>
                {affirmations.length === 0 ? (
                  <p className="text-xs italic text-[var(--app-ink-muted)]">
                    Créez d’abord des déclarations dans l’onglet Déclarations.
                  </p>
                ) : (
                  <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                    {affirmations.map((a) => {
                      const selected = editing.affirmationIds.includes(a.id);
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => toggleItemInDraft(a.id)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition ${
                            selected
                              ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)]'
                              : 'border-[var(--app-border)] bg-[var(--app-bg)]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium">{a.title}</p>
                            <p className="truncate text-[10px] text-[var(--app-ink-muted)]">
                              {a.category}
                              {voiceMap[a.id] ? ' · Voix prête' : ''}
                            </p>
                          </div>
                          <span className="shrink-0 text-[11px] font-medium text-[var(--app-accent)]">
                            {selected ? 'Retirer' : '+ Ajouter'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[var(--app-border)] bg-[var(--app-surface-muted)] px-5 py-3">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="min-h-[40px] rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-4 text-xs"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="app-accent-btn min-h-[40px] rounded-lg px-5 text-xs font-medium"
              >
                Enregistrer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

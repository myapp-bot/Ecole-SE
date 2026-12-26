import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Clock,
  Film,
  Headphones,
  Plus,
  Search,
  SkipBack,
  SkipForward,
  Trash2,
  Upload,
} from 'lucide-react';
import { AbLoopBar, type AudioRepeatMode } from '../components/AbLoopBar';
import { CategorySelect } from '../components/CategorySelect';
import { formatBytes, formatDuration } from '../lib/constants';
import { useSectionCategories } from '../lib/customCategories';
import {
  DEFAULT_MEDIA_CATEGORIES,
  deleteMediaBlob,
  loadMediaBlob,
  loadMediaMetaList,
  saveMediaBlob,
  saveMediaMetaList,
  type MediaKind,
  type MediaLibraryItem,
} from '../lib/mediaLibrary';
import { useWorkspace } from '../context/WorkspaceContext';

export function MediaLibraryView() {
  const { showToast } = useWorkspace();
  const {
    categories,
    customCategories,
    hiddenDefaults: hiddenMediaCategories,
    labelOverrides: mediaCategoryOverrides,
    addCategory,
    renameCategory,
    removeCategory,
    restoreDefaults: restoreMediaCategories,
  } = useSectionCategories('mediaLibrary', DEFAULT_MEDIA_CATEGORIES);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const playerRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null);

  const [items, setItems] = useState<MediaLibraryItem[]>(() => loadMediaMetaList());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [searchText, setSearchText] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [kindFilter, setKindFilter] = useState<'all' | MediaKind>('all');
  const [importing, setImporting] = useState(false);
  const [importCategory, setImportCategory] = useState(DEFAULT_MEDIA_CATEGORIES[0]);
  const [repeatMode, setRepeatMode] = useState<AudioRepeatMode>('none');

  const activeItem = useMemo(
    () => items.find((i) => i.id === selectedId) || null,
    [items, selectedId]
  );

  // Persist list changes
  const updateItems = (updater: (prev: MediaLibraryItem[]) => MediaLibraryItem[]) => {
    setItems((prev) => {
      const next = updater(prev);
      saveMediaMetaList(next);
      return next;
    });
  };

  // Cleanup object URL
  useEffect(() => {
    return () => {
      if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    };
  }, [mediaUrl]);

  const openItem = async (item: MediaLibraryItem) => {
    setSelectedId(item.id);
    const blob = await loadMediaBlob(item.id).catch(() => null);
    if (!blob) {
      setMediaUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      showToast('Fichier introuvable sur cet appareil.');
      return;
    }
    setMediaUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(blob);
    });
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true);
    try {
      const isVideo = file.type.startsWith('video/') || /\.(mp4|webm|mov|mkv)$/i.test(file.name);
      const id = `medlib_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

      // Probe duration
      const durationSec = await new Promise<number>((resolve) => {
        const tmpUrl = URL.createObjectURL(file);
        const el = document.createElement(isVideo ? 'video' : 'audio');
        el.preload = 'metadata';
        el.src = tmpUrl;
        el.onloadedmetadata = () => {
          const d = Number.isFinite(el.duration) ? Math.round(el.duration) : 0;
          URL.revokeObjectURL(tmpUrl);
          resolve(d);
        };
        el.onerror = () => {
          URL.revokeObjectURL(tmpUrl);
          resolve(0);
        };
      });

      await saveMediaBlob(id, file);
      const cleanTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      const entry: MediaLibraryItem = {
        id,
        title: cleanTitle || file.name,
        speaker: '',
        category: importCategory || categories[0],
        kind: isVideo ? 'video' : 'audio',
        mimeType: file.type || (isVideo ? 'video/mp4' : 'audio/mpeg'),
        sizeBytes: file.size,
        durationSec,
        positionSec: 0,
        completed: false,
        addedAt: new Date().toISOString(),
      };
      updateItems((prev) => [entry, ...prev]);
      showToast(`« ${entry.title} » ajouté à la médiathèque.`);
      openItem(entry);
    } catch {
      showToast('Impossible d’importer ce fichier média.');
    } finally {
      setImporting(false);
    }
  };

  const handleTimeUpdate = (currentTime: number, duration: number) => {
    if (!selectedId || !Number.isFinite(currentTime)) return;
    const sec = Math.floor(currentTime);
    const dur = Number.isFinite(duration) ? Math.floor(duration) : 0;
    const autoDone = dur > 10 && sec >= dur - 5;
    updateItems((prev) =>
      prev.map((item) => {
        if (item.id !== selectedId) return item;
        if (Math.abs(item.positionSec - sec) < 3 && item.completed === (item.completed || autoDone)) {
          return item;
        }
        return {
          ...item,
          durationSec: dur > 0 ? dur : item.durationSec,
          positionSec: sec,
          completed: item.completed || autoDone,
        };
      })
    );
  };

  const handleToggleCompleted = (id: string) => {
    updateItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, completed: !item.completed } : item))
    );
  };

  const handleDelete = async (id: string) => {
    await deleteMediaBlob(id).catch(() => {});
    updateItems((prev) => prev.filter((i) => i.id !== id));
    if (selectedId === id) {
      setSelectedId(null);
      setMediaUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    }
    showToast('Ressource retirée de la médiathèque.');
  };

  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return items.filter((item) => {
      if (catFilter !== 'all' && item.category !== catFilter) return false;
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.speaker || '').toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [items, catFilter, kindFilter, searchText]);

  const cycleRepeatMode = () => {
    setRepeatMode((m) => (m === 'none' ? 'one' : m === 'one' ? 'all' : 'none'));
  };

  const stepTrack = (dir: -1 | 1) => {
    const list = filtered.length > 0 ? filtered : items;
    if (list.length === 0) return;
    const idx = list.findIndex((i) => i.id === selectedId);
    const nextIdx =
      idx === -1 ? 0 : (idx + dir + list.length) % list.length;
    void openItem(list[nextIdx]);
  };

  const handleMediaEnded = () => {
    const el = playerRef.current;
    if (!el) return;
    if (repeatMode === 'one') {
      el.currentTime = 0;
      el.play().catch(() => {});
      return;
    }
    if (repeatMode === 'all') {
      const list = filtered.length > 0 ? filtered : items;
      if (list.length <= 1) {
        el.currentTime = 0;
        el.play().catch(() => {});
      } else {
        const idx = list.findIndex((i) => i.id === selectedId);
        const nextIdx = idx === -1 ? 0 : (idx + 1) % list.length;
        void openItem(list[nextIdx]);
        setTimeout(() => {
          playerRef.current?.play().catch(() => {});
        }, 120);
      }
    }
  };

  // KPIs
  const totalCount = items.length;
  const completedCount = items.filter((i) => i.completed).length;
  const totalSec = items.reduce((s, i) => s + (i.durationSec || 0), 0);
  const listenedSec = items.reduce(
    (s, i) => s + (i.completed ? i.durationSec || 0 : Math.min(i.positionSec || 0, i.durationSec || 0)),
    0
  );
  const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return (
    <div className="min-w-0 max-w-full space-y-5 pb-10">
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,video/*"
        onChange={handleImport}
        className="hidden"
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-[var(--app-gold)]">
            Audio & vidéo hors ligne
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-[var(--app-ink)] sm:text-4xl">
            Médiathèque spirituelle
          </h1>
          <p className="mt-1 text-xs text-[var(--app-ink-muted)] sm:text-sm">
            Écoutez vos enseignements, podcasts et vidéos enregistrés sur votre téléphone, avec reprise automatique et suivi.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <select
            value={importCategory}
            onChange={(e) => setImportCategory(e.target.value)}
            aria-label="Catégorie d’import"
            className="min-h-[40px] rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs text-[var(--app-ink)]"
          >
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            className="app-accent-btn inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-medium disabled:opacity-60"
          >
            <Upload className="h-4 w-4" />
            {importing ? 'Import…' : 'Ajouter audio / vidéo'}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4">
          <p className="text-[11px] font-medium text-[var(--app-ink-muted)]">Ressources</p>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {totalCount}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--app-ink-muted)]">
            {items.filter((i) => i.kind === 'audio').length} audio · {items.filter((i) => i.kind === 'video').length} vidéo
          </p>
        </div>
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4">
          <p className="text-[11px] font-medium text-[var(--app-ink-muted)]">Terminées</p>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {completedCount}/{totalCount}
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--app-surface-muted)]">
            <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4">
          <p className="flex items-center gap-1 text-[11px] font-medium text-[var(--app-ink-muted)]">
            <Clock className="h-3.5 w-3.5 text-[var(--app-gold)]" />
            Durée écoutée
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {formatDuration(listenedSec)}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--app-ink-muted)]">
            sur {formatDuration(totalSec)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4">
          <p className="text-[11px] font-medium text-[var(--app-ink-muted)]">Progression globale</p>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {pct}%
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--app-ink-muted)]">Stockage 100% local</p>
        </div>
      </div>

      {/* Active Player Card */}
      {activeItem && mediaUrl && (
        <div className="space-y-3 rounded-2xl border border-[var(--app-accent)]/35 bg-[var(--app-surface)] p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--app-gold)]">
                Lecture en cours · {activeItem.category}
              </p>
              <h2 className="truncate font-serif text-2xl font-semibold text-[var(--app-ink)]">
                {activeItem.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => handleToggleCompleted(activeItem.id)}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-1.5 text-xs font-medium text-[var(--app-ink)]"
            >
              {activeItem.completed ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Circle className="h-3.5 w-3.5" />
              )}
              {activeItem.completed ? 'Terminé' : 'Marquer terminé'}
            </button>
          </div>

          {activeItem.kind === 'video' ? (
            <video
              ref={(el) => {
                playerRef.current = el;
              }}
              src={mediaUrl}
              controls
              className="max-h-[420px] w-full rounded-xl bg-black"
              onLoadedMetadata={(e) => {
                if (activeItem.positionSec > 2 && activeItem.positionSec < e.currentTarget.duration - 5) {
                  e.currentTarget.currentTime = activeItem.positionSec;
                }
              }}
              onTimeUpdate={(e) =>
                handleTimeUpdate(e.currentTarget.currentTime, e.currentTarget.duration)
              }
              onEnded={handleMediaEnded}
            />
          ) : (
            <audio
              ref={(el) => {
                playerRef.current = el;
              }}
              src={mediaUrl}
              controls
              className="w-full"
              onLoadedMetadata={(e) => {
                if (activeItem.positionSec > 2 && activeItem.positionSec < e.currentTarget.duration - 5) {
                  e.currentTarget.currentTime = activeItem.positionSec;
                }
              }}
              onTimeUpdate={(e) =>
                handleTimeUpdate(e.currentTarget.currentTime, e.currentTarget.duration)
              }
              onEnded={handleMediaEnded}
            />
          )}

          <div className="flex flex-wrap items-center gap-2">
            {(filtered.length > 1 || items.length > 1) && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => stepTrack(-1)}
                  title="Piste précédente"
                  aria-label="Piste précédente"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink)] hover:border-[var(--app-accent)]"
                >
                  <SkipBack className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => stepTrack(1)}
                  title="Piste suivante"
                  aria-label="Piste suivante"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink)] hover:border-[var(--app-accent)]"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            <div className="min-w-0 flex-1">
              <AbLoopBar
                mediaRef={playerRef}
                srcKey={mediaUrl}
                repeatMode={repeatMode}
                onCycleRepeatMode={cycleRepeatMode}
              />
            </div>
          </div>

          <div className="grid gap-3 pt-1 sm:grid-cols-2">
            <input
              type="text"
              value={activeItem.speaker || ''}
              onChange={(e) =>
                updateItems((prev) =>
                  prev.map((i) => (i.id === activeItem.id ? { ...i, speaker: e.target.value } : i))
                )
              }
              placeholder="Orateur / artiste (facultatif)…"
              className="min-w-0 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-1.5 text-xs text-[var(--app-ink)]"
            />
            <CategorySelect
              value={activeItem.category}
              onChange={(next) =>
                updateItems((prev) =>
                  prev.map((i) => (i.id === activeItem.id ? { ...i, category: next } : i))
                )
              }
              categories={categories}
              customCategories={customCategories}
              onAddCategory={addCategory}
              onRenameCategory={renameCategory}
              onRemoveCustomCategory={removeCategory}
              onRestoreDefaults={restoreMediaCategories}
              hasHiddenDefaults={hiddenMediaCategories.length > 0}
              labelOverrides={mediaCategoryOverrides}
              selectClassName="min-h-[34px] min-w-0 flex-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 text-xs text-[var(--app-ink)]"
            />
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--app-ink-muted)]" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Rechercher un titre, orateur, catégorie…"
            className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] py-2 pl-8 pr-3 text-xs text-[var(--app-ink)]"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2 text-xs text-[var(--app-ink)]"
        >
          <option value="all">Toutes les catégories</option>
          {categories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <div className="inline-flex rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-muted)] p-0.5 text-xs">
          {([
            ['all', 'Tout'],
            ['audio', 'Audio'],
            ['video', 'Vidéo'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setKindFilter(id)}
              className={`cursor-pointer rounded-md px-3 py-1 font-medium ${
                kindFilter === id ? 'bg-[var(--app-surface)] text-[var(--app-ink)]' : 'text-[var(--app-ink-muted)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Resource List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--app-border)] bg-[var(--app-surface)] p-10 text-center">
          <Headphones className="mx-auto mb-2 h-8 w-8 text-[var(--app-gold)] opacity-70" />
          <p className="text-sm font-medium text-[var(--app-ink)]">
            Votre médiathèque est vide
          </p>
          <p className="mt-1 text-xs text-[var(--app-ink-muted)]">
            Importez vos fichiers audio (MP3, M4A, WAV) ou vidéo (MP4, WebM) depuis votre téléphone pour les organiser et suivre votre écoute hors ligne.
          </p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="app-accent-btn mt-4 inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-medium"
          >
            <Plus className="h-4 w-4" />
            Importer un premier fichier
          </button>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const pctItem =
              item.completed
                ? 100
                : item.durationSec > 0
                  ? Math.round((item.positionSec / item.durationSec) * 100)
                  : 0;
            const active = selectedId === item.id;
            return (
              <article
                key={item.id}
                className={`flex min-w-0 flex-col justify-between gap-3 rounded-xl border p-4 transition ${
                  active
                    ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)]'
                    : 'border-[var(--app-border)] bg-[var(--app-surface)] hover:border-[var(--app-border-strong)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => openItem(item)}
                  className="min-w-0 cursor-pointer text-left"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--app-gold)]">
                      {item.kind === 'video' ? (
                        <Film className="h-3.5 w-3.5" />
                      ) : (
                        <Headphones className="h-3.5 w-3.5" />
                      )}
                      {item.category}
                    </span>
                    {item.completed && (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    )}
                  </div>
                  <h3 className="mt-1 truncate font-serif text-lg font-semibold text-[var(--app-ink)]">
                    {item.title}
                  </h3>
                  <p className="mt-0.5 truncate text-[11px] text-[var(--app-ink-muted)]">
                    {[item.speaker, formatDuration(item.durationSec), formatBytes(item.sizeBytes)]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </button>

                <div className="space-y-2">
                  <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--app-surface-muted)]">
                    <div
                      className={`h-full rounded-full ${item.completed ? 'bg-emerald-600' : 'bg-[var(--app-accent)]'}`}
                      style={{ width: `${pctItem}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--app-ink-muted)]">
                    <button
                      type="button"
                      onClick={() => handleToggleCompleted(item.id)}
                      className="cursor-pointer hover:text-[var(--app-ink)]"
                    >
                      {item.completed ? 'Terminé' : `${pctItem}% écouté`}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="cursor-pointer hover:text-rose-600"
                      aria-label="Supprimer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

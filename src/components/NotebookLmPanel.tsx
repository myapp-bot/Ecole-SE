import { useEffect, useRef, useState, type ChangeEvent, type ClipboardEvent } from 'react';
import {
  FileText,
  Headphones,
  ImagePlus,
  Loader2,
  Maximize2,
  NotebookPen,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { AbLoopBar } from './AbLoopBar';
import { MarkdownText } from './MarkdownText';
import { NoteFullscreenPrintModal } from './NoteFullscreenPrintModal';
import { formatBytes } from '../lib/constants';
import {
  addNotebookLmInfographic,
  addOrUpdateNotebookLmNote,
  deleteNotebookLmNote,
  loadNotebookLmAudioUrl,
  loadNotebookLmBundle,
  loadNotebookLmImageUrl,
  removeNotebookLmAudioOverview,
  removeNotebookLmInfographic,
  saveNotebookLmAudioOverview,
  type NotebookLmBookBundle,
} from '../lib/notebookLm';
import type { ExportableNoteDocument } from '../lib/noteExport';

interface NotebookLmPanelProps {
  bookId: string;
  bookTitle: string;
  onOpenLightbox: (src: string, caption: string) => void;
  onNotify: (msg: string) => void;
}

export function NotebookLmPanel({
  bookId,
  bookTitle,
  onOpenLightbox,
  onNotify,
}: NotebookLmPanelProps) {
  const [bundle, setBundle] = useState<NotebookLmBookBundle>(() => loadNotebookLmBundle(bookId));
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [showNoteForm, setShowNoteForm] = useState(false);

  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const imageUrlsRef = useRef<Record<string, string>>({});
  const [uploadingImg, setUploadingImg] = useState(false);

  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [printDoc, setPrintDoc] = useState<ExportableNoteDocument | null>(null);

  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);

  // Reload bundle whenever bookId changes
  useEffect(() => {
    setBundle(loadNotebookLmBundle(bookId));
  }, [bookId]);

  // Load image blob URLs from IndexedDB
  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      const next: Record<string, string> = {};
      await Promise.all(
        bundle.images.map(async (img) => {
          const url = await loadNotebookLmImageUrl(bookId, img.id).catch(() => null);
          if (url) next[img.id] = url;
        })
      );
      if (!active) {
        Object.values(next).forEach((u) => URL.revokeObjectURL(u));
        return;
      }
      Object.values(imageUrlsRef.current).forEach((u) => URL.revokeObjectURL(u));
      imageUrlsRef.current = next;
      setImageUrls(next);
    };
    void loadAll();
    return () => {
      active = false;
    };
  }, [bookId, bundle.images]);

  // Load audio overview blob URL from IndexedDB
  useEffect(() => {
    let active = true;
    if (!bundle.hasAudioOverview) {
      setAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }
    loadNotebookLmAudioUrl(bookId)
      .then((url) => {
        if (!active) {
          if (url) URL.revokeObjectURL(url);
          return;
        }
        setAudioUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [bookId, bundle.hasAudioOverview, bundle.audioUpdatedAt]);

  // Cleanup URLs on unmount
  useEffect(() => {
    return () => {
      Object.values(imageUrlsRef.current).forEach((u) => URL.revokeObjectURL(u));
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveNote = () => {
    if (!noteContent.trim()) {
      onNotify('Collez d’abord le texte ou les notes NotebookLM.');
      return;
    }
    const updated = addOrUpdateNotebookLmNote(bookId, {
      id: editingNoteId || undefined,
      title: noteTitle || `Note NotebookLM · ${bookTitle}`,
      content: noteContent,
    });
    setBundle(updated);
    setNoteTitle('');
    setNoteContent('');
    setEditingNoteId(null);
    setShowNoteForm(false);
    onNotify(editingNoteId ? 'Note NotebookLM mise à jour.' : 'Note NotebookLM enregistrée.');
  };

  const handleDeleteNote = (id: string) => {
    setBundle(deleteNotebookLmNote(bookId, id));
    if (editingNoteId === id) {
      setEditingNoteId(null);
      setNoteTitle('');
      setNoteContent('');
      setShowNoteForm(false);
    }
    onNotify('Note supprimée.');
  };

  const handleImportImageFile = async (file: Blob | null, label?: string) => {
    if (!file) return;
    setUploadingImg(true);
    try {
      const updated = await addNotebookLmInfographic(bookId, file, label);
      setBundle(updated);
      onNotify('Infographie ajoutée localement.');
    } catch {
      onNotify('Impossible d’enregistrer cette image.');
    } finally {
      setUploadingImg(false);
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLDivElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((i) => i.type.startsWith('image/'));
    if (imgItem) {
      e.preventDefault();
      const file = imgItem.getAsFile();
      void handleImportImageFile(file, `Infographie collée ${bundle.images.length + 1}`);
    }
  };

  const handleImportAudio = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingAudio(true);
    try {
      const updated = await saveNotebookLmAudioOverview(bookId, file, file.name);
      setBundle(updated);
      onNotify('Résumé audio NotebookLM enregistré hors ligne.');
    } catch {
      onNotify('Impossible d’enregistrer ce fichier audio.');
    } finally {
      setUploadingAudio(false);
    }
  };

  const handleRemoveAudio = async () => {
    const updated = await removeNotebookLmAudioOverview(bookId);
    setBundle(updated);
    onNotify('Résumé audio retiré.');
  };

  return (
    <div
      onPaste={handlePaste}
      className="space-y-3 rounded-xl border border-[var(--app-gold)]/40 bg-[var(--app-surface)] p-3.5 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <NotebookPen className="h-4 w-4 text-[var(--app-gold)]" />
          <p className="font-serif text-base font-semibold text-[var(--app-ink)]">
            NotebookLM local du livre
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-[var(--app-bg)] px-2 py-0.5 text-[10px] font-medium text-[var(--app-ink-muted)]">
            {bundle.notes.length} note{bundle.notes.length > 1 ? 's' : ''} · {bundle.images.length} img
            {bundle.hasAudioOverview ? ' · Audio ✓' : ''}
          </span>
        </div>
      </div>

      <p className="text-[11px] leading-relaxed text-[var(--app-ink-muted)]">
        Centralisez ici les textes, infographies (import ou coller Ctrl+V) et le résumé audio local générés depuis NotebookLM pour ce livre.
      </p>

      {/* Quick Action Buttons */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => {
            setEditingNoteId(null);
            setNoteTitle('');
            setNoteContent('');
            setShowNoteForm((v) => !v);
          }}
          className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 text-[11px] font-semibold text-[var(--app-ink)] hover:border-[var(--app-accent)]"
        >
          <Plus className="h-3.5 w-3.5 text-[var(--app-accent)]" />
          Coller texte / note
        </button>

        <input
          ref={imgInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={async (e) => {
            const files = Array.from(e.target.files || []);
            e.target.value = '';
            for (const f of files) {
              await handleImportImageFile(f, f.name.replace(/\.[^.]+$/, ''));
            }
          }}
        />
        <button
          type="button"
          disabled={uploadingImg}
          onClick={() => imgInputRef.current?.click()}
          className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 text-[11px] font-semibold text-[var(--app-ink)] hover:border-[var(--app-accent)] disabled:opacity-50"
        >
          {uploadingImg ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ImagePlus className="h-3.5 w-3.5 text-[var(--app-gold)]" />
          )}
          Infographie(s)
        </button>

        <input
          ref={audioInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={handleImportAudio}
        />
        <button
          type="button"
          disabled={uploadingAudio}
          onClick={() => audioInputRef.current?.click()}
          className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 text-[11px] font-semibold text-[var(--app-ink)] hover:border-[var(--app-accent)] disabled:opacity-50"
        >
          {uploadingAudio ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Upload className="h-3.5 w-3.5 text-[var(--app-accent)]" />
          )}
          {bundle.hasAudioOverview ? 'Remplacer audio' : 'Résumé audio local'}
        </button>
      </div>

      {/* Add / Edit Text Note Form */}
      {showNoteForm && (
        <div className="space-y-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3">
          <input
            type="text"
            value={noteTitle}
            onChange={(e) => setNoteTitle(e.target.value)}
            placeholder="Titre (ex. Synthèse chapitres 1-4, Questions clés…)"
            className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1.5 text-xs text-[var(--app-ink)]"
          />
          <textarea
            rows={5}
            value={noteContent}
            onChange={(e) => setNoteContent(e.target.value)}
            placeholder="Collez ici l’analyse, le plan ou la FAQ générée par NotebookLM…"
            className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-2 text-xs leading-relaxed text-[var(--app-ink)]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowNoteForm(false);
                setEditingNoteId(null);
              }}
              className="cursor-pointer rounded-lg border border-[var(--app-border)] px-3 py-1.5 text-[11px]"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={handleSaveNote}
              className="app-accent-btn cursor-pointer rounded-lg px-3.5 py-1.5 text-[11px] font-semibold"
            >
              {editingNoteId ? 'Mettre à jour' : 'Enregistrer'}
            </button>
          </div>
        </div>
      )}

      {/* Local Audio Overview Player */}
      {bundle.hasAudioOverview && audioUrl && (
        <div className="space-y-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <Headphones className="h-3.5 w-3.5 shrink-0 text-[var(--app-accent)]" />
              <span className="truncate font-semibold text-[var(--app-ink)]">
                {bundle.audioFileName || 'Résumé audio NotebookLM'}
              </span>
              {bundle.audioSizeBytes ? (
                <span className="shrink-0 text-[10px] text-[var(--app-ink-muted)]">
                  ({formatBytes(bundle.audioSizeBytes)})
                </span>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => void handleRemoveAudio()}
              aria-label="Supprimer le résumé audio"
              className="cursor-pointer p-1 text-[var(--app-ink-muted)] hover:text-rose-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
          <audio ref={audioRef} controls src={audioUrl} className="w-full" />
          <AbLoopBar mediaRef={audioRef} srcKey={audioUrl} compact />
        </div>
      )}

      {/* Infographic Gallery */}
      {bundle.images.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          {bundle.images.map((img) => {
            const url = imageUrls[img.id];
            return (
              <div
                key={img.id}
                className="overflow-hidden rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)]"
              >
                {url ? (
                  <button
                    type="button"
                    onClick={() => onOpenLightbox(url, `${img.label} · ${bookTitle}`)}
                    className="block w-full cursor-zoom-in bg-white"
                  >
                    <img
                      src={url}
                      alt={img.label}
                      className="h-28 w-full object-contain"
                    />
                  </button>
                ) : (
                  <div className="flex h-28 items-center justify-center text-[10px] text-[var(--app-ink-muted)]">
                    Chargement…
                  </div>
                )}
                <div className="flex items-center justify-between gap-1 px-2 py-1.5 text-[10px]">
                  <span className="truncate font-medium text-[var(--app-ink)]">{img.label}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      const updated = await removeNotebookLmInfographic(bookId, img.id);
                      setBundle(updated);
                      onNotify('Infographie supprimée.');
                    }}
                    aria-label="Supprimer l’infographie"
                    className="shrink-0 cursor-pointer text-[var(--app-ink-muted)] hover:text-rose-600"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Saved NotebookLM Text Notes */}
      {bundle.notes.length > 0 && (
        <div className="space-y-2">
          {bundle.notes.map((n) => (
            <article
              key={n.id}
              className="space-y-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--app-gold)]" />
                  <p className="truncate font-semibold text-[var(--app-ink)]">{n.title}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setPrintDoc({
                        title: n.title,
                        subtitle: `NotebookLM · ${bookTitle}`,
                        categoryLabel: 'NotebookLM',
                        dateLabel: (n.updatedAt || n.createdAt || '').slice(0, 10),
                        sections: [{ heading: 'Analyse / Note', content: n.content }],
                      })
                    }
                    title="Plein écran / PDF / Image"
                    className="cursor-pointer rounded p-1 text-[var(--app-ink-muted)] hover:text-[var(--app-accent)]"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingNoteId(n.id);
                      setNoteTitle(n.title);
                      setNoteContent(n.content);
                      setShowNoteForm(true);
                    }}
                    className="cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-medium text-[var(--app-accent)] hover:underline"
                  >
                    Modifier
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteNote(n.id)}
                    aria-label="Supprimer la note"
                    className="cursor-pointer rounded p-1 text-[var(--app-ink-muted)] hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="max-h-48 overflow-y-auto pr-1">
                <MarkdownText text={n.content} compact autoStructure />
              </div>
            </article>
          ))}
        </div>
      )}

      <NoteFullscreenPrintModal
        open={Boolean(printDoc)}
        onClose={() => setPrintDoc(null)}
        doc={printDoc}
      />
    </div>
  );
}

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, ImageDown, Printer, X } from 'lucide-react';
import { useBackOverlay } from '../lib/backNavigation';
import {
  buildPlainTextFromNoteDocument,
  renderNoteDocumentToPng,
  type ExportableNoteDocument,
} from '../lib/noteExport';
import { TypographyPopoverButton } from './FormattedNoteToolbar';
import { MarkdownText } from './MarkdownText';

interface NoteFullscreenPrintModalProps {
  open: boolean;
  doc: ExportableNoteDocument | null;
  onClose: () => void;
  onFeedback?: (msg: string) => void;
}

export function NoteFullscreenPrintModal({
  open,
  doc,
  onClose,
  onFeedback,
}: NoteFullscreenPrintModalProps) {
  const [exportingPng, setExportingPng] = useState(false);
  const [copied, setCopied] = useState(false);

  useBackOverlay('note-fullscreen-print-modal', open && doc !== null, 95, onClose);

  if (!open || !doc) return null;

  const handlePrintPdf = () => {
    window.print();
  };

  const handleExportPng = async () => {
    setExportingPng(true);
    try {
      await renderNoteDocumentToPng(doc);
      onFeedback?.('Image structurée téléchargée.');
    } catch {
      onFeedback?.('Impossible de générer l’image.');
    } finally {
      setExportingPng(false);
    }
  };

  const handleCopyText = async () => {
    const text = buildPlainTextFromNoteDocument(doc);
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopied(true);
    onFeedback?.('Texte copié dans le presse-papiers.');
    window.setTimeout(() => setCopied(false), 1800);
  };

  const validSections = doc.sections.filter((s) => s.content.trim().length > 0);

  return createPortal(
    <div
      className="ese-print-portal fixed inset-0 z-[95] flex flex-col bg-[var(--app-bg)] text-[var(--app-ink)]"
      role="dialog"
      aria-modal="true"
      aria-label={`Lecture plein écran : ${doc.title}`}
    >
      {/* Interactive Toolbar — hidden on paper print */}
      <header className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[var(--app-border)] bg-[var(--app-surface)] px-4 py-3 sm:px-6">
        <div className="min-w-0">
          {doc.categoryLabel && (
            <p className="truncate text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--app-gold)]">
              {doc.categoryLabel}
            </p>
          )}
          <h2 className="truncate font-serif text-lg font-semibold text-[var(--app-ink)] sm:text-xl">
            {doc.title || 'Sans titre'}
          </h2>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:gap-2">
          <TypographyPopoverButton compact />
          <button
            type="button"
            onClick={() => void handleCopyText()}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 text-xs font-medium text-[var(--app-ink)] hover:border-[var(--app-accent)]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{copied ? 'Copié' : 'Copier'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExportPng()}
            disabled={exportingPng}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 text-xs font-medium text-[var(--app-ink)] hover:border-[var(--app-accent)] disabled:opacity-50"
          >
            <ImageDown className="h-3.5 w-3.5 text-[var(--app-gold)]" />
            <span>{exportingPng ? 'Export…' : 'Image PNG'}</span>
          </button>
          <button
            type="button"
            onClick={handlePrintPdf}
            className="app-accent-btn inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-semibold"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Imprimer / PDF</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le plein écran"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Printable Editorial Document Sheet */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-10">
        <article className="ese-print-sheet mx-auto max-w-3xl rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-6 shadow-sm sm:p-10">
          <div className="border-b border-[var(--app-border)] pb-5">
            {doc.categoryLabel && (
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--app-gold)]">
                {doc.categoryLabel}
              </p>
            )}
            <h1 className="mt-1.5 font-serif text-3xl font-semibold leading-tight text-[var(--app-ink)] sm:text-4xl">
              {doc.title || 'Sans titre'}
            </h1>
            {doc.subtitle && (
              <p className="mt-2 font-serif text-lg italic text-[var(--app-ink-muted)]">
                {doc.subtitle}
              </p>
            )}
            {(doc.dateLabel || (doc.metadata && doc.metadata.length > 0)) && (
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-[var(--app-ink-muted)]">
                {doc.dateLabel && <span className="font-medium">{doc.dateLabel}</span>}
                {doc.metadata?.map(
                  (m, idx) =>
                    m.value.trim() && (
                      <span key={idx}>
                        <strong className="font-semibold text-[var(--app-ink)]">{m.label} :</strong>{' '}
                        {m.value}
                      </span>
                    )
                )}
              </div>
            )}
          </div>

          <div className="mt-6 space-y-6">
            {validSections.length === 0 ? (
              <p className="text-sm italic text-[var(--app-ink-muted)]">
                Aucun contenu rédigé pour l’instant.
              </p>
            ) : (
              validSections.map((sec, idx) => (
                <section key={idx} className="ese-print-section space-y-2">
                  {sec.heading && (
                    <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--app-gold)]">
                      {sec.heading}
                    </h3>
                  )}
                  {sec.isQuote ? (
                    <blockquote className="rounded-xl border-l-2 border-[var(--app-gold)] bg-[var(--app-bg)] px-4 py-3 font-serif italic text-[var(--app-ink)]">
                      <MarkdownText text={sec.content} />
                    </blockquote>
                  ) : (
                    <MarkdownText text={sec.content} />
                  )}
                </section>
              ))
            )}
          </div>

          <footer className="mt-10 border-t border-[var(--app-border)] pt-4 text-[11px] text-[var(--app-ink-muted)]">
            École du Saint-Esprit — Fiche structurée
          </footer>
        </article>
      </div>
    </div>,
    document.body
  );
}

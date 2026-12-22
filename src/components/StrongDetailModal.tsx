import { BookOpen, Upload, X } from 'lucide-react';
import type { StrongLexiconEntry } from '../lib/types';

interface StrongDetailModalProps {
  strongRef: string | null;
  entry: StrongLexiconEntry | null;
  hasLexicon: boolean;
  onClose: () => void;
  onImportLexicon: () => void;
}

export function StrongDetailModal({
  strongRef,
  entry,
  hasLexicon,
  onClose,
  onImportLexicon,
}: StrongDetailModalProps) {
  if (!strongRef) return null;

  const isHebrew = strongRef.toUpperCase().startsWith('H');

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--app-border)] bg-[var(--app-surface-muted)] px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="inline-flex shrink-0 items-center rounded-md bg-[var(--app-accent)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--app-accent-fg)]">
              {strongRef}
            </span>
            <span className="truncate text-xs font-medium text-[var(--app-ink-muted)]">
              {entry?.language || (isHebrew ? 'Hébreu (Ancien Testament)' : 'Grec (Nouveau Testament)')}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--app-ink-muted)] hover:bg-[var(--app-surface)] hover:text-[var(--app-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[70vh] space-y-4 overflow-y-auto p-5 text-sm">
          {!entry ? (
            <div className="space-y-3 py-4 text-center">
              <BookOpen className="mx-auto h-8 w-8 text-[var(--app-gold)] opacity-75" />
              <p className="font-serif text-xl font-medium">
                Entrée {strongRef} non trouvée
              </p>
              <p className="text-xs leading-relaxed text-[var(--app-ink-muted)]">
                {hasLexicon
                  ? `Cette référence (${strongRef}) ne figure pas dans le lexique Strong’s actuellement importé.`
                  : 'Importez votre fichier JSON Bible Strong’s Lexicon pour consulter les mots grecs/hébreux, translittérations et significations théologiques directement hors ligne.'}
              </p>
              <button
                type="button"
                onClick={onImportLexicon}
                className="app-accent-btn inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg px-4 text-xs font-medium"
              >
                <Upload className="h-3.5 w-3.5" />
                Importer le lexique Strong’s (JSON)
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--app-border)] pb-3">
                <div>
                  <h3 className="font-serif text-3xl font-semibold text-[var(--app-ink)]">
                    {entry.originalWord || entry.term}
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--app-ink-muted)]">
                    {[entry.term, entry.transliteration ? `/${entry.transliteration}/` : '']
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </div>

              {entry.definition && (
                <div>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--app-gold)]">
                    Définition
                  </p>
                  <p className="leading-relaxed text-[var(--app-ink)]">{entry.definition}</p>
                </div>
              )}

              {entry.theologicalSignificance && (
                <div>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--app-accent)]">
                    Portée & signification théologique
                  </p>
                  <p className="leading-relaxed text-[var(--app-ink)]">
                    {entry.theologicalSignificance}
                  </p>
                </div>
              )}

              {entry.keyVerses && (
                <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3.5">
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--app-ink-muted)]">
                    Occurrences & versets clés
                  </p>
                  <p className="text-xs leading-relaxed text-[var(--app-ink)]">{entry.keyVerses}</p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

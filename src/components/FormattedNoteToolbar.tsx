import { useState, type RefObject } from 'react';
import {
  AlignJustify,
  AlignLeft,
  Bold,
  BookOpen,
  Eye,
  Heading2,
  Heading3,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Minus,
  PenLine,
  Quote,
  Type,
} from 'lucide-react';
import {
  FONT_FAMILY_OPTIONS,
  LINE_HEIGHT_OPTIONS,
  useTypographyPrefs,
  type TypoFontFamily,
  type TypoLineHeight,
} from '../lib/formattingPrefs';

interface FormattedNoteToolbarProps {
  value: string;
  onChange: (next: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  previewMode?: boolean;
  onTogglePreview?: () => void;
  onInsertVerse?: () => void;
  compact?: boolean;
}

export function TypographyPopoverButton({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [prefs, updatePrefs] = useTypographyPrefs();

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Personnaliser la typographie"
        aria-label="Personnaliser la typographie"
        className={`inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink)] transition hover:border-[var(--app-border-strong)] ${
          compact ? 'h-8 px-2 text-[11px]' : 'h-8 px-2.5 text-xs'
        }`}
      >
        <Type className="h-3.5 w-3.5 text-[var(--app-gold)]" />
        <span className="font-serif font-semibold">Aa</span>
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setOpen(false)}
          />
          <div className="absolute right-0 top-9 z-50 w-64 space-y-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3.5 shadow-xl">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--app-gold)]">
                Mise en forme globale
              </p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-[11px] text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]"
              >
                Fermer
              </button>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-[var(--app-ink-muted)]">Police</label>
              <select
                value={prefs.fontFamily}
                onChange={(e) => updatePrefs({ fontFamily: e.target.value as TypoFontFamily })}
                className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1.5 text-xs text-[var(--app-ink)]"
              >
                {FONT_FAMILY_OPTIONS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-[11px] text-[var(--app-ink-muted)]">
                <span>Taille</span>
                <span className="tabular-nums text-[var(--app-ink)]">{prefs.fontSize}px</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => updatePrefs({ fontSize: Math.max(13, prefs.fontSize - 1) })}
                  className="h-8 w-9 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] text-xs font-medium text-[var(--app-ink)]"
                >
                  A-
                </button>
                <input
                  type="range"
                  min={13}
                  max={24}
                  value={prefs.fontSize}
                  onChange={(e) => updatePrefs({ fontSize: Number(e.target.value) })}
                  className="min-w-0 flex-1 accent-[var(--app-accent)]"
                />
                <button
                  type="button"
                  onClick={() => updatePrefs({ fontSize: Math.min(24, prefs.fontSize + 1) })}
                  className="h-8 w-9 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] text-xs font-medium text-[var(--app-ink)]"
                >
                  A+
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] text-[var(--app-ink-muted)]">Interligne</label>
                <select
                  value={prefs.lineHeight}
                  onChange={(e) => updatePrefs({ lineHeight: e.target.value as TypoLineHeight })}
                  className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2 py-1.5 text-xs text-[var(--app-ink)]"
                >
                  {LINE_HEIGHT_OPTIONS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-[var(--app-ink-muted)]">Alignement</label>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => updatePrefs({ textAlign: 'left' })}
                    aria-label="Aligner à gauche"
                    className={`flex h-[30px] flex-1 items-center justify-center rounded-lg border ${
                      prefs.textAlign === 'left'
                        ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                        : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink-muted)]'
                    }`}
                  >
                    <AlignLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updatePrefs({ textAlign: 'justify' })}
                    aria-label="Justifier"
                    className={`flex h-[30px] flex-1 items-center justify-center rounded-lg border ${
                      prefs.textAlign === 'justify'
                        ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                        : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink-muted)]'
                    }`}
                  >
                    <AlignJustify className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function FormattedNoteToolbar({
  value,
  onChange,
  textareaRef,
  previewMode = false,
  onTogglePreview,
  onInsertVerse,
  compact = false,
}: FormattedNoteToolbarProps) {
  const wrapSelection = (before: string, after: string, fallback: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${value && !value.endsWith('\n') ? ' ' : ''}${before}${fallback}${after}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || fallback;
    const next = value.slice(0, start) + before + selected + after + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };

  const prefixLine = (prefix: string, fallback: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${value && !value.endsWith('\n') ? '\n' : ''}${prefix}${fallback}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const lineEndIdx = value.indexOf('\n', end);
    const lineEnd = lineEndIdx === -1 ? value.length : lineEndIdx;
    const selectedLines = value.slice(lineStart, lineEnd) || fallback;
    const transformed = selectedLines
      .split('\n')
      .map((line, idx) =>
        prefix === '1. ' ? `${idx + 1}. ${line.replace(/^\d+\.\s*/, '')}` : `${prefix}${line}`
      )
      .join('\n');
    const next = value.slice(0, lineStart) + transformed + value.slice(lineEnd);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(lineStart, lineStart + transformed.length);
    });
  };

  const insertDivider = () => {
    const el = textareaRef.current;
    const pos = el?.selectionStart ?? value.length;
    const before = value.slice(0, pos);
    const after = value.slice(pos);
    const padBefore = before && !before.endsWith('\n\n') ? (before.endsWith('\n') ? '\n' : '\n\n') : '';
    const padAfter = after && !after.startsWith('\n') ? '\n\n' : '\n';
    onChange(`${before}${padBefore}---${padAfter}${after}`);
  };

  const btnClass =
    'inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-[var(--app-ink-muted)] transition hover:bg-[var(--app-surface)] hover:text-[var(--app-ink)]';

  return (
    <div className="flex items-center justify-between gap-2 rounded-t-xl border border-b-0 border-[var(--app-border)] bg-[var(--app-surface-muted)]/70 px-2 py-1.5">
      <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
        {!previewMode && (
          <>
            <button
              type="button"
              onClick={() => prefixLine('## ', 'Titre')}
              title="Titre (H2)"
              aria-label="Titre"
              className={btnClass}
            >
              <Heading2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => prefixLine('### ', 'Sous-titre')}
              title="Sous-titre (H3)"
              aria-label="Sous-titre"
              className={btnClass}
            >
              <Heading3 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => wrapSelection('**', '**', 'texte en gras')}
              title="Gras"
              aria-label="Gras"
              className={btnClass}
            >
              <Bold className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => wrapSelection('*', '*', 'italique')}
              title="Italique"
              aria-label="Italique"
              className={btnClass}
            >
              <Italic className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => wrapSelection('==', '==', 'passage important')}
              title="Surligner"
              aria-label="Surligner"
              className={btnClass}
            >
              <Highlighter className="h-3.5 w-3.5" />
            </button>
            <span className="mx-1 h-4 w-px shrink-0 bg-[var(--app-border)]" />
            <button
              type="button"
              onClick={() => prefixLine('- ', 'Élément')}
              title="Liste à puces"
              aria-label="Liste à puces"
              className={btnClass}
            >
              <List className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => prefixLine('1. ', 'Étape')}
              title="Liste numérotée"
              aria-label="Liste numérotée"
              className={btnClass}
            >
              <ListOrdered className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => prefixLine('> ', 'Citation ou verset')}
              title="Citation"
              aria-label="Citation"
              className={btnClass}
            >
              <Quote className="h-3.5 w-3.5" />
            </button>
            {!compact && (
              <button
                type="button"
                onClick={insertDivider}
                title="Séparateur"
                aria-label="Séparateur"
                className={btnClass}
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
            )}
            {onInsertVerse && (
              <>
                <span className="mx-1 h-4 w-px shrink-0 bg-[var(--app-border)]" />
                <button
                  type="button"
                  onClick={onInsertVerse}
                  className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md px-2 text-[11px] font-medium text-[var(--app-accent)] hover:bg-[var(--app-surface)]"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Verset</span>
                </button>
              </>
            )}
          </>
        )}
        {previewMode && (
          <span className="px-2 text-[11px] font-medium text-[var(--app-ink-muted)]">
            Aperçu mis en forme
          </span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <TypographyPopoverButton compact={compact} />
        {onTogglePreview && (
          <button
            type="button"
            onClick={onTogglePreview}
            className={`inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition ${
              previewMode
                ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                : 'border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]'
            }`}
          >
            {previewMode ? (
              <>
                <PenLine className="h-3 w-3" />
                <span className="hidden sm:inline">Éditer</span>
              </>
            ) : (
              <>
                <Eye className="h-3 w-3" />
                <span className="hidden sm:inline">Aperçu</span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}

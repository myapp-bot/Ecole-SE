import { useState } from 'react';
import { Check, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';

interface CategorySelectProps {
  value: string;
  onChange: (value: string) => void;
  categories: string[];
  customCategories: string[];
  onAddCategory: (name: string) => string | null;
  onRenameCategory?: (key: string, newLabel: string) => string | null;
  onRemoveCustomCategory?: (name: string) => void;
  onRestoreDefaults?: () => void;
  hasHiddenDefaults?: boolean;
  labelMap?: Record<string, string>;
  labelOverrides?: Record<string, string>;
  placeholder?: string;
  className?: string;
  selectClassName?: string;
  ariaLabel?: string;
}

export function CategorySelect({
  value,
  onChange,
  categories,
  customCategories,
  onAddCategory,
  onRenameCategory,
  onRemoveCustomCategory,
  onRestoreDefaults,
  hasHiddenDefaults = false,
  labelMap,
  labelOverrides,
  placeholder = 'Nouvelle catégorie…',
  className = '',
  selectClassName = 'min-h-[40px] flex-1 min-w-0 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-sm text-[var(--app-ink)]',
  ariaLabel = 'Catégorie',
}: CategorySelectProps) {
  const [mode, setMode] = useState<'idle' | 'add' | 'edit'>('idle');
  const [draftName, setDraftName] = useState('');

  const getLabel = (key: string) => labelOverrides?.[key] || labelMap?.[key] || key;

  const isCustomSelected = customCategories.includes(value);
  const canDelete =
    Boolean(onRemoveCustomCategory) &&
    Boolean(value) &&
    (categories.length > 1 || isCustomSelected);

  const ensureOptionList = (() => {
    if (!value || categories.includes(value)) return categories;
    return [...categories, value];
  })();

  const handleConfirm = () => {
    const clean = draftName.trim();
    if (!clean) {
      setMode('idle');
      setDraftName('');
      return;
    }
    if (mode === 'add') {
      const created = onAddCategory(clean);
      if (created) {
        onChange(created);
      }
    } else if (mode === 'edit' && onRenameCategory && value) {
      onRenameCategory(value, clean);
    }
    setDraftName('');
    setMode('idle');
  };

  const handleStartEdit = () => {
    if (!value || !onRenameCategory) return;
    setDraftName(getLabel(value));
    setMode('edit');
  };

  const handleDeleteCurrent = () => {
    if (!onRemoveCustomCategory || !value || !canDelete) return;
    const removed = value;
    onRemoveCustomCategory(removed);
    const fallback = categories.find((c) => c !== removed) || '';
    onChange(fallback);
  };

  if (mode === 'add' || mode === 'edit') {
    return (
      <div className={`flex w-full max-w-full min-w-0 flex-wrap items-center gap-1.5 ${className}`}>
        <input
          type="text"
          value={draftName}
          onChange={(e) => setDraftName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleConfirm();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setDraftName('');
              setMode('idle');
            }
          }}
          maxLength={60}
          placeholder={mode === 'edit' ? 'Renommer la catégorie…' : placeholder}
          autoFocus
          className="min-h-[40px] w-0 min-w-[120px] flex-1 rounded-lg border border-[var(--app-accent)] bg-[var(--app-bg)] px-3 text-sm text-[var(--app-ink)] focus:outline-none"
        />
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={handleConfirm}
            aria-label={mode === 'edit' ? 'Enregistrer le nouveau nom' : 'Valider la catégorie'}
            title={mode === 'edit' ? 'Renommer' : 'Ajouter'}
            className="app-accent-btn flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg"
          >
            <Check className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setDraftName('');
              setMode('idle');
            }}
            aria-label="Annuler"
            title="Annuler"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex w-full max-w-full min-w-0 items-center gap-1.5 ${className}`}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={ariaLabel}
        className={`${selectClassName} w-0 min-w-0 max-w-full flex-1 truncate`}
      >
        {ensureOptionList.map((cat) => (
          <option key={cat} value={cat}>
            {getLabel(cat)}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={() => {
          setDraftName('');
          setMode('add');
        }}
        aria-label="Ajouter une catégorie"
        title="Nouvelle catégorie"
        className="flex h-10 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-accent)] transition hover:border-[var(--app-accent)] hover:bg-[var(--app-accent-soft)] sm:w-9"
      >
        <Plus className="h-4 w-4" />
      </button>
      {onRenameCategory && value && (
        <button
          type="button"
          onClick={handleStartEdit}
          aria-label="Modifier cette catégorie"
          title="Renommer cette catégorie"
          className="flex h-10 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)] transition hover:border-[var(--app-accent)] hover:text-[var(--app-accent)] sm:w-9"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
      )}
      {canDelete && (
        <button
          type="button"
          onClick={handleDeleteCurrent}
          aria-label="Supprimer cette catégorie"
          title={
            isCustomSelected
              ? 'Supprimer cette catégorie personnalisée'
              : 'Retirer cette catégorie de la liste'
          }
          className="flex h-10 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)] transition hover:border-rose-400 hover:text-rose-600 sm:w-9"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
      {onRestoreDefaults && hasHiddenDefaults && (
        <button
          type="button"
          onClick={onRestoreDefaults}
          aria-label="Restaurer les catégories par défaut"
          title="Restaurer les catégories masquées"
          className="flex h-10 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)] transition hover:border-[var(--app-gold)] hover:text-[var(--app-gold)] sm:w-9"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

import { useState } from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';

interface CategorySelectProps {
  value: string;
  onChange: (value: string) => void;
  categories: string[];
  customCategories: string[];
  onAddCategory: (name: string) => string | null;
  onRemoveCustomCategory?: (name: string) => void;
  labelMap?: Record<string, string>;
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
  onRemoveCustomCategory,
  labelMap,
  placeholder = 'Nouvelle catégorie…',
  className = '',
  selectClassName = 'min-h-[40px] flex-1 min-w-0 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-sm text-[var(--app-ink)]',
  ariaLabel = 'Catégorie',
}: CategorySelectProps) {
  const [adding, setAdding] = useState(false);
  const [draftName, setDraftName] = useState('');

  const isCustomSelected = customCategories.includes(value);

  const ensureOptionList = (() => {
    if (!value || categories.includes(value)) return categories;
    return [...categories, value];
  })();

  const handleConfirm = () => {
    const clean = draftName.trim();
    if (!clean) {
      setAdding(false);
      return;
    }
    const created = onAddCategory(clean);
    if (created) {
      onChange(created);
    }
    setDraftName('');
    setAdding(false);
  };

  const handleDeleteCurrent = () => {
    if (!onRemoveCustomCategory || !isCustomSelected) return;
    const removed = value;
    onRemoveCustomCategory(removed);
    const fallback = categories.find((c) => c !== removed) || '';
    onChange(fallback);
  };

  if (adding) {
    return (
      <div className={`flex min-w-0 items-center gap-1.5 ${className}`}>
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
              setAdding(false);
            }
          }}
          maxLength={60}
          placeholder={placeholder}
          autoFocus
          className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-[var(--app-accent)] bg-[var(--app-bg)] px-3 text-sm text-[var(--app-ink)] focus:outline-none"
        />
        <button
          type="button"
          onClick={handleConfirm}
          aria-label="Valider la catégorie"
          title="Ajouter"
          className="app-accent-btn flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg"
        >
          <Check className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            setDraftName('');
            setAdding(false);
          }}
          aria-label="Annuler"
          title="Annuler"
          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className={`flex min-w-0 items-center gap-1.5 ${className}`}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={ariaLabel}
        className={selectClassName}
      >
        {ensureOptionList.map((cat) => (
          <option key={cat} value={cat}>
            {labelMap?.[cat] || cat}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={() => setAdding(true)}
        aria-label="Ajouter une catégorie"
        title="Nouvelle catégorie"
        className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-accent)] transition hover:border-[var(--app-accent)] hover:bg-[var(--app-accent-soft)]"
      >
        <Plus className="h-4 w-4" />
      </button>
      {onRemoveCustomCategory && isCustomSelected && (
        <button
          type="button"
          onClick={handleDeleteCurrent}
          aria-label="Supprimer cette catégorie personnalisée"
          title="Supprimer cette catégorie personnalisée"
          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)] transition hover:border-rose-400 hover:text-rose-600"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

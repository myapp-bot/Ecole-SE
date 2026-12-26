import { useState, type FormEvent } from 'react';
import { Check, Maximize2, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  formatFrenchDate,
  PRAYER_CATEGORIES,
  PRAYER_PRIORITIES,
  PRAYER_STATUS_LABELS,
} from '../../lib/constants';
import { CategorySelect } from '../../components/CategorySelect';
import { NoteFullscreenPrintModal } from '../../components/NoteFullscreenPrintModal';
import { useSectionCategories } from '../../lib/customCategories';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { ExportableNoteDocument } from '../../lib/noteExport';
import type { PrayerPriority, PrayerRequest, PrayerStatus } from '../../lib/types';

interface PrayersTabProps {
  onCreateTestimonyFromPrayer: (prayer: PrayerRequest) => void;
}

export function PrayersTab({ onCreateTestimonyFromPrayer }: PrayersTabProps) {
  const { prayers, goals, savePrayer, markPrayerAnswered, removePrayer, showToast } = useWorkspace();
  const {
    categories: prayerCategories,
    customCategories: customPrayerCategories,
    hiddenDefaults: hiddenPrayerCategories,
    labelOverrides: prayerCategoryOverrides,
    addCategory: addPrayerCategory,
    renameCategory: renamePrayerCategory,
    removeCategory: removePrayerCategory,
    restoreDefaults: restorePrayerCategories,
  } = useSectionCategories('prayers', PRAYER_CATEGORIES);

  const [statusFilter, setStatusFilter] = useState<'all' | PrayerStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [showForm, setShowForm] = useState(false);
  const [printDoc, setPrintDoc] = useState<ExportableNoteDocument | null>(null);
  const [editing, setEditing] = useState<PrayerRequest | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(PRAYER_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<PrayerPriority>('medium');
  const [status, setStatus] = useState<PrayerStatus>('active');
  const [reminderDate, setReminderDate] = useState('');
  const [linkedGoalId, setLinkedGoalId] = useState('');

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setCategory(PRAYER_CATEGORIES[0]);
    setDescription('');
    setPriority('medium');
    setStatus('active');
    setReminderDate('');
    setLinkedGoalId('');
    setFormError(null);
    setShowForm(true);
  };

  const openEdit = (p: PrayerRequest) => {
    setEditing(p);
    setTitle(p.title);
    setCategory(p.category);
    setDescription(p.description || '');
    setPriority(p.priority);
    setStatus(p.status);
    setReminderDate(p.reminderDate || '');
    setLinkedGoalId(p.linkedGoalId || '');
    setFormError(null);
    setShowForm(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Veuillez saisir un sujet de prière.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await savePrayer(
        {
          title: title.trim(),
          category,
          description: description.trim(),
          priority,
          status,
          reminderDate,
          answeredDate: editing?.answeredDate || '',
          testimonyId: editing?.testimonyId || '',
          linkedGoalId: linkedGoalId || '',
        },
        editing?.id
      );
      setShowForm(false);
      showToast(editing ? 'Prière mise à jour.' : 'Sujet de prière ajouté.');
    } catch {
      setFormError('Erreur lors de l’enregistrement.');
    } finally {
      setSaving(false);
    }
  };

  const filtered = prayers.filter((p) => {
    if (statusFilter !== 'all' && p.status !== statusFilter) return false;
    if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F0ECE4] dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38]">
          {(['all', 'active', 'waiting', 'answered'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                statusFilter === s
                  ? 'bg-white dark:bg-[#252A33] text-[#1C1917] dark:text-[#F2EFEA]'
                  : 'text-[#57534E] dark:text-[#A6A29A]'
              }`}
            >
              {s === 'all' ? 'Toutes' : PRAYER_STATUS_LABELS[s]}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filtrer par catégorie"
            className="min-h-[38px] rounded-lg border border-[#E4DFD6] bg-white px-3 text-xs text-[#1C1917] dark:border-[#2A2F38] dark:bg-[#191C21] dark:text-[#F2EFEA]"
          >
            <option value="all">Toutes les catégories</option>
            {prayerCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316] text-sm font-medium hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter une prière</span>
        </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-6"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA]">
              {editing ? 'Modifier le sujet de prière' : 'Nouveau sujet de prière'}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              aria-label="Fermer"
              className="p-1.5 text-[#57534E] dark:text-[#A6A29A] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                Sujet de prière *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={160}
                placeholder="Ex. Sagesse pour mon nouveau projet"
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                Catégorie
              </label>
              <CategorySelect
                value={category}
                onChange={setCategory}
                categories={prayerCategories}
                customCategories={customPrayerCategories}
                onAddCategory={addPrayerCategory}
                onRenameCategory={renamePrayerCategory}
                onRemoveCustomCategory={removePrayerCategory}
                onRestoreDefaults={restorePrayerCategories}
                hasHiddenDefaults={hiddenPrayerCategories.length > 0}
                labelOverrides={prayerCategoryOverrides}
                selectClassName="min-h-[40px] min-w-0 flex-1 rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3.5 py-2 text-sm dark:border-[#2A2F38] dark:bg-[#111316]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                  Priorité
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as PrayerPriority)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
                >
                  {(Object.entries(PRAYER_PRIORITIES) as [PrayerPriority, string][]).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                  Statut
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as PrayerStatus)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
                >
                  {(Object.entries(PRAYER_STATUS_LABELS) as [PrayerStatus, string][]).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                Détails / intercession
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={3000}
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--app-ink-muted)]">
                Date de rappel
              </label>
              <input
                type="date"
                value={reminderDate}
                onChange={(e) => setReminderDate(e.target.value)}
                className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3.5 py-2 text-sm text-[var(--app-ink)]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--app-ink-muted)]">
                Objectif spirituel lié (optionnel)
              </label>
              <select
                value={linkedGoalId}
                onChange={(e) => setLinkedGoalId(e.target.value)}
                className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3.5 py-2 text-sm text-[var(--app-ink)]"
              >
                <option value="">Aucun objectif lié</option>
                {goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {formError && <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">{formError}</p>}

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-[#E4DFD6] dark:border-[#2A2F38] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-medium rounded-lg bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316] cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Enregistrement…' : 'Enregistrer'}
            </button>
          </div>
        </form>
      )}

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-10 text-center">
          <p className="text-sm text-[#57534E] dark:text-[#A6A29A]">
            Aucun sujet de prière dans cette vue.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--app-border)] rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)]">
          {filtered.map((p) => {
            const linkedGoal = p.linkedGoalId ? goals.find((g) => g.id === p.linkedGoalId) : null;
            return (
            <article key={p.id} className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-start sm:p-6">
              <div className="min-w-0 space-y-1.5">
                <p className="text-xs text-[var(--app-ink-muted)]">
                  {p.category} · Priorité {PRAYER_PRIORITIES[p.priority].toLowerCase()} ·{' '}
                  <span
                    className={
                      p.status === 'answered'
                        ? 'font-medium text-emerald-700 dark:text-emerald-400'
                        : ''
                    }
                  >
                    {PRAYER_STATUS_LABELS[p.status]}
                  </span>
                  {p.answeredDate ? ` le ${formatFrenchDate(p.answeredDate)}` : ''}
                  {p.reminderDate && p.status !== 'answered' ? ` · Rappel ${formatFrenchDate(p.reminderDate)}` : ''}
                </p>
                <h3 className="font-serif text-xl text-[var(--app-ink)]">
                  {p.title}
                </h3>
                {p.description && (
                  <p className="text-sm leading-relaxed text-[var(--app-ink-muted)]">
                    {p.description}
                  </p>
                )}
                {(linkedGoal || p.testimonyId) && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {linkedGoal && (
                      <span className="inline-flex items-center gap-1 rounded border border-[var(--app-accent)]/30 bg-[var(--app-accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--app-accent)]">
                        Objectif lié : {linkedGoal.title}
                      </span>
                    )}
                    {p.testimonyId && (
                      <span className="inline-flex items-center gap-1 rounded border border-[var(--app-gold)]/35 bg-[var(--app-surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--app-gold)]">
                        Témoignage associé
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                {p.status !== 'answered' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await markPrayerAnswered(p.id);
                      showToast('Prière marquée comme exaucée.');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#2F6F4E]/35 text-[#2F6F4E] dark:border-[#6BC490]/40 dark:text-[#6BC490] hover:bg-[#2F6F4E]/10 cursor-pointer whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Exaucée</span>
                  </button>
                )}
                {p.status === 'answered' && !p.testimonyId && (
                  <button
                    type="button"
                    onClick={() => onCreateTestimonyFromPrayer(p)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#8B6D3B]/15 text-[#8B6D3B] dark:bg-[#C4A56E]/20 dark:text-[#C4A56E] cursor-pointer whitespace-nowrap"
                  >
                    Écrire le témoignage
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setPrintDoc({
                      title: p.title,
                      subtitle: `Prière · ${p.category} · ${PRAYER_STATUS_LABELS[p.status]}`,
                      categoryLabel: 'Prière',
                      dateLabel: p.answeredDate
                        ? `Exaucée le ${formatFrenchDate(p.answeredDate)}`
                        : p.reminderDate
                          ? `Rappel le ${formatFrenchDate(p.reminderDate)}`
                          : undefined,
                      sections: [
                        ...(p.description ? [{ heading: 'Sujet de prière', content: p.description }] : []),
                      ],
                    })
                  }
                  aria-label="Plein écran / PDF / Image"
                  title="Plein écran / PDF / Image"
                  className="p-1.5 text-[#57534E] hover:text-[var(--app-accent)] dark:text-[#A6A29A] cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
                {p.status !== 'answered' && (
                  <button
                    type="button"
                    onClick={() => openEdit(p)}
                    aria-label="Modifier"
                    className="p-1.5 text-[#57534E] dark:text-[#A6A29A] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    await removePrayer(p.id);
                    showToast('Prière supprimée.');
                  }}
                  aria-label="Supprimer"
                  className="p-1.5 text-[#57534E] hover:text-[#B91C1C] dark:text-[#A6A29A] dark:hover:text-[#F87171] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
            );
          })}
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

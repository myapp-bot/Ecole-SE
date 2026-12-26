import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BookOpen, Copy, Download, Maximize2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { formatFrenchDate, TESTIMONY_CATEGORIES, todayIso } from '../../lib/constants';
import { exportTestimonyMarkdown } from '../../lib/exportData';
import { useWorkspace } from '../../context/WorkspaceContext';
import { BibleVersePickerModal } from '../../components/BibleVersePickerModal';
import { dispatchOpenBibleRef, formatVerseInsertSnippet } from '../../lib/handoff';
import { CategorySelect } from '../../components/CategorySelect';
import { FormattedNoteToolbar } from '../../components/FormattedNoteToolbar';
import { MarkdownText } from '../../components/MarkdownText';
import { NoteFullscreenPrintModal } from '../../components/NoteFullscreenPrintModal';
import { useSectionCategories } from '../../lib/customCategories';
import type { ExportableNoteDocument } from '../../lib/noteExport';
import type { PrayerRequest, Testimony } from '../../lib/types';

interface TestimoniesTabProps {
  linkedPrayer: PrayerRequest | null;
  onClearLinkedPrayer: () => void;
}

export function TestimoniesTab({ linkedPrayer, onClearLinkedPrayer }: TestimoniesTabProps) {
  const { testimonies, saveTestimony, markPrayerAnswered, removeTestimony, showToast } =
    useWorkspace();
  const {
    categories: testimonyCategories,
    customCategories: customTestimonyCategories,
    hiddenDefaults: hiddenTestimonyCategories,
    labelOverrides: testimonyCategoryOverrides,
    addCategory: addTestimonyCategory,
    renameCategory: renameTestimonyCategory,
    removeCategory: removeTestimonyCategory,
    restoreDefaults: restoreTestimonyCategories,
  } = useSectionCategories('testimonies', TESTIMONY_CATEGORIES);

  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [showForm, setShowForm] = useState(false);
  const [printDoc, setPrintDoc] = useState<ExportableNoteDocument | null>(null);
  const [editing, setEditing] = useState<Testimony | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [versePickerOpen, setVersePickerOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(TESTIMONY_CATEGORIES[0]);
  const [date, setDate] = useState(todayIso());
  const [scriptureRef, setScriptureRef] = useState('');
  const [content, setContent] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [prayerId, setPrayerId] = useState('');
  const [contentPreview, setContentPreview] = useState(false);
  const contentRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (linkedPrayer) {
      setEditing(null);
      setTitle(`Exaucement : ${linkedPrayer.title}`);
      setCategory('Prière exaucée');
      setDate(todayIso());
      setScriptureRef('');
      setContent(linkedPrayer.description ? `Suite à ma prière : ${linkedPrayer.description}\n\n` : '');
      setAttachmentName('');
      setPrayerId(linkedPrayer.id);
      setFormError(null);
      setShowForm(true);
      onClearLinkedPrayer();
    }
  }, [linkedPrayer, onClearLinkedPrayer]);

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setCategory(TESTIMONY_CATEGORIES[0]);
    setDate(todayIso());
    setScriptureRef('');
    setContent('');
    setAttachmentName('');
    setPrayerId('');
    setFormError(null);
    setShowForm(true);
  };

  const openEdit = (t: Testimony) => {
    setEditing(t);
    setTitle(t.title);
    setCategory(t.category);
    setDate(t.date);
    setScriptureRef(t.scriptureRef || '');
    setContent(t.content);
    setAttachmentName(t.attachmentName || '');
    setPrayerId(t.prayerId || '');
    setFormError(null);
    setShowForm(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      setFormError('Le titre et le récit du témoignage sont requis.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const savedId = await saveTestimony(
        {
          title: title.trim(),
          category,
          date,
          content: content.trim(),
          scriptureRef: scriptureRef.trim(),
          prayerId,
          attachmentName: attachmentName.trim(),
        },
        editing?.id
      );
      if (prayerId && !editing) {
        await markPrayerAnswered(prayerId, savedId).catch(() => {});
      }
      setShowForm(false);
      showToast(editing ? 'Témoignage mis à jour.' : 'Témoignage enregistré.');
    } catch {
      setFormError('Erreur lors de l’enregistrement.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async (t: Testimony) => {
    const text = `${t.title}\n${t.category} · ${formatFrenchDate(t.date)}\n\n${t.content}`;
    try {
      await navigator.clipboard.writeText(text);
      showToast('Témoignage copié pour partage volontaire.');
    } catch {
      showToast('Impossible de copier automatiquement.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <p className="text-sm text-[#57534E] dark:text-[#A6A29A]">
          Conservez la mémoire vivante des prières exaucées, progrès spirituels et bénédictions reçues.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filtrer par catégorie"
            className="min-h-[38px] rounded-lg border border-[#E4DFD6] bg-white px-3 text-xs text-[#1C1917] dark:border-[#2A2F38] dark:bg-[#191C21] dark:text-[#F2EFEA]"
          >
            <option value="all">Toutes les catégories</option>
            {testimonyCategories.map((c) => (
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
            <span>Ajouter un témoignage</span>
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA]">
              {editing ? 'Modifier le témoignage' : 'Nouveau témoignage'}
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
                Titre *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={160}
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
                categories={testimonyCategories}
                customCategories={customTestimonyCategories}
                onAddCategory={addTestimonyCategory}
                onRenameCategory={renameTestimonyCategory}
                onRemoveCustomCategory={removeTestimonyCategory}
                onRestoreDefaults={restoreTestimonyCategories}
                hasHiddenDefaults={hiddenTestimonyCategories.length > 0}
                labelOverrides={testimonyCategoryOverrides}
                selectClassName="min-h-[40px] min-w-0 flex-1 rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3.5 py-2 text-sm dark:border-[#2A2F38] dark:bg-[#111316]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                  Référence biblique associée
                </label>
                <button
                  type="button"
                  onClick={() => setVersePickerOpen(true)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--app-accent)] hover:underline"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Verset
                </button>
              </div>
              <input
                type="text"
                value={scriptureRef}
                onChange={(e) => setScriptureRef(e.target.value)}
                maxLength={160}
                placeholder="Ex. Psaume 34:5"
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                Référence de pièce jointe / photo (nom local)
              </label>
              <input
                type="text"
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
                maxLength={160}
                placeholder="Ex. carnet-retraite-2026.jpg"
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-[var(--app-ink-muted)]">
                Récit du témoignage *
              </label>
              <FormattedNoteToolbar
                value={content}
                onChange={setContent}
                textareaRef={contentRef}
                previewMode={contentPreview}
                onTogglePreview={() => setContentPreview((v) => !v)}
                onInsertVerse={() => setVersePickerOpen(true)}
              />
              {contentPreview ? (
                <div className="min-h-[136px] rounded-b-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3.5">
                  {content.trim() ? (
                    <MarkdownText text={content} />
                  ) : (
                    <p className="text-xs italic text-[var(--app-ink-muted)]">Rien à prévisualiser.</p>
                  )}
                </div>
              ) : (
                <textarea
                  ref={contentRef}
                  rows={5}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  maxLength={8000}
                  className="w-full rounded-b-xl border border-[var(--app-border)] bg-[var(--app-bg)] px-3.5 py-2.5 text-sm text-[var(--app-ink)]"
                />
              )}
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

      {testimonies.filter((t) => categoryFilter === 'all' || t.category === categoryFilter).length === 0 ? (
        <div className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-10 text-center">
          <p className="text-sm text-[#57534E] dark:text-[#A6A29A]">
            Aucun témoignage enregistré dans cette vue.
          </p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {testimonies
            .filter((t) => categoryFilter === 'all' || t.category === categoryFilter)
            .map((t) => (
            <article
              key={t.id}
              className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-6 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <p className="flex flex-wrap items-center gap-1.5 text-xs text-[#8B6D3B] dark:text-[#C4A56E]">
                  <span>{testimonyCategoryOverrides[t.category] || t.category} · {formatFrenchDate(t.date)}</span>
                  {t.scriptureRef && (
                    <button
                      type="button"
                      onClick={() => dispatchOpenBibleRef({ reference: t.scriptureRef! })}
                      title={`Ouvrir ${t.scriptureRef} dans la Bible`}
                      className="cursor-pointer font-semibold text-[var(--app-accent)] underline decoration-[var(--app-accent)]/40 underline-offset-2 hover:decoration-[var(--app-accent)]"
                    >
                      · {t.scriptureRef}
                    </button>
                  )}
                </p>
                <h3 className="font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA]">
                  {t.title}
                </h3>
                <div className="min-w-0">
                  <MarkdownText text={t.content} />
                </div>
                {t.attachmentName && (
                  <p className="text-xs text-[#57534E] dark:text-[#A6A29A]">
                    Pièce jointe notée : {t.attachmentName}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[#ECE7DF] dark:border-[#262B33]">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleCopy(t)}
                    className="inline-flex items-center gap-1 text-xs text-[#1E3A5F] dark:text-[#7EA6D8] hover:underline cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copier</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => exportTestimonyMarkdown(t)}
                    className="inline-flex items-center gap-1 text-xs text-[#1E3A5F] dark:text-[#7EA6D8] hover:underline cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Exporter</span>
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setPrintDoc({
                        title: t.title,
                        subtitle: `Témoignage · ${t.category}`,
                        categoryLabel: 'Témoignage',
                        dateLabel: formatFrenchDate(t.date),
                        metadata: t.scriptureRef
                          ? [{ label: 'Référence', value: t.scriptureRef }]
                          : undefined,
                        sections: [{ heading: 'Récit du témoignage', content: t.content }],
                      })
                    }
                    aria-label="Plein écran / PDF / Image"
                    title="Plein écran / PDF / Image"
                    className="p-1.5 text-[#57534E] hover:text-[var(--app-accent)] dark:text-[#A6A29A] cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(t)}
                    aria-label="Modifier"
                    className="p-1.5 text-[#57534E] dark:text-[#A6A29A] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await removeTestimony(t.id);
                      showToast('Témoignage supprimé.');
                    }}
                    aria-label="Supprimer"
                    className="p-1.5 text-[#57534E] hover:text-[#B91C1C] dark:text-[#A6A29A] dark:hover:text-[#F87171] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      <BibleVersePickerModal
        open={versePickerOpen}
        onClose={() => setVersePickerOpen(false)}
        title="Associer un verset au témoignage"
        onSelect={(h) => {
          const snippet = formatVerseInsertSnippet(h);
          setScriptureRef(h.reference.slice(0, 160));
          setContent((prev) =>
            prev ? `${prev}\n\n${snippet}` : `${snippet}\n\n`
          );
        }}
      />
      <NoteFullscreenPrintModal
        open={Boolean(printDoc)}
        onClose={() => setPrintDoc(null)}
        doc={printDoc}
      />
    </div>
  );
}

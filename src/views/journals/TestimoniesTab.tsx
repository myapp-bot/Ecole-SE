import { useEffect, useState, type FormEvent } from 'react';
import { Copy, Download, Pencil, Plus, Trash2, X } from 'lucide-react';
import { formatFrenchDate, TESTIMONY_CATEGORIES, todayIso } from '../../lib/constants';
import { exportTestimonyMarkdown } from '../../lib/exportData';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { PrayerRequest, Testimony } from '../../lib/types';

interface TestimoniesTabProps {
  linkedPrayer: PrayerRequest | null;
  onClearLinkedPrayer: () => void;
}

export function TestimoniesTab({ linkedPrayer, onClearLinkedPrayer }: TestimoniesTabProps) {
  const { testimonies, saveTestimony, markPrayerAnswered, removeTestimony, showToast } =
    useWorkspace();

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Testimony | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(TESTIMONY_CATEGORIES[0]);
  const [date, setDate] = useState(todayIso());
  const [scriptureRef, setScriptureRef] = useState('');
  const [content, setContent] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [prayerId, setPrayerId] = useState('');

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
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316] text-sm font-medium hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter un témoignage</span>
        </button>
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
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
              >
                {TESTIMONY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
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
              <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                Référence biblique associée
              </label>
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
              <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                Récit du témoignage *
              </label>
              <textarea
                rows={5}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                maxLength={8000}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
              />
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

      {testimonies.length === 0 ? (
        <div className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-10 text-center">
          <p className="text-sm text-[#57534E] dark:text-[#A6A29A]">
            Aucun témoignage enregistré pour le moment.
          </p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {testimonies.map((t) => (
            <article
              key={t.id}
              className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-6 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <p className="text-xs text-[#8B6D3B] dark:text-[#C4A56E]">
                  {t.category} · {formatFrenchDate(t.date)}
                  {t.scriptureRef ? ` · ${t.scriptureRef}` : ''}
                </p>
                <h3 className="font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA]">
                  {t.title}
                </h3>
                <p className="text-sm text-[#3F3A35] dark:text-[#D5D0C7] leading-relaxed whitespace-pre-line">
                  {t.content}
                </p>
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
    </div>
  );
}

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BookOpen, Loader2, Maximize2, Pencil, Plus, Trash2, Wand2, X } from 'lucide-react';
import { formatFrenchDate, todayIso } from '../../lib/constants';
import { apiUrl } from '../../lib/api';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useBackOverlay } from '../../lib/backNavigation';
import { AiContentActions } from '../../components/AiContentActions';
import { BibleVersePickerModal } from '../../components/BibleVersePickerModal';
import { dispatchOpenBibleRef, formatVerseInsertSnippet } from '../../lib/handoff';
import { FormattedNoteToolbar } from '../../components/FormattedNoteToolbar';
import { MarkdownText } from '../../components/MarkdownText';
import { NoteFullscreenPrintModal } from '../../components/NoteFullscreenPrintModal';
import type { ExportableNoteDocument } from '../../lib/noteExport';
import type { TwoWayDialogue, VerseHandoff } from '../../lib/types';

interface DialogueTabProps {
  pendingVerse?: VerseHandoff | null;
  onConsumePendingVerse?: () => void;
}

export function DialogueTab({ pendingVerse, onConsumePendingVerse }: DialogueTabProps = {}) {
  const { dialogues, saveDialogue, updateDialogueAiReflection, removeDialogue, showToast } =
    useWorkspace();

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<TwoWayDialogue | null>(null);
  const [saving, setSaving] = useState(false);
  const [printDoc, setPrintDoc] = useState<ExportableNoteDocument | null>(null);
  const [aiBusyId, setAiBusyId] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [versePickerOpen, setVersePickerOpen] = useState(false);

  useBackOverlay('dialogue-verse-picker', versePickerOpen, 80, () => setVersePickerOpen(false));
  useBackOverlay('dialogue-form', showForm, 55, () => setShowForm(false));

  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayIso());
  const [scriptureRef, setScriptureRef] = useState('');
  const [prayerPart, setPrayerPart] = useState('');
  const [worries, setWorries] = useState('');
  const [impressions, setImpressions] = useState('');
  const [understanding, setUnderstanding] = useState('');
  const [principles, setPrinciples] = useState('');
  const [actions, setActions] = useState('');
  const [deeperQuestions, setDeeperQuestions] = useState('');
  const [prayerPreview, setPrayerPreview] = useState(false);
  const [understandingPreview, setUnderstandingPreview] = useState(false);
  const prayerRef = useRef<HTMLTextAreaElement | null>(null);
  const understandingRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!pendingVerse) return;
    setEditing(null);
    setTitle(`Méditation sur ${pendingVerse.reference}`.slice(0, 160));
    setDate(todayIso());
    setScriptureRef(pendingVerse.reference.slice(0, 160));
    setPrayerPart(`« ${pendingVerse.text} »\n\n`.slice(0, 5000));
    setWorries('');
    setImpressions('');
    setUnderstanding('');
    setPrinciples('');
    setActions('');
    setDeeperQuestions('');
    setFormError(null);
    setShowForm(true);
    onConsumePendingVerse?.();
  }, [pendingVerse, onConsumePendingVerse]);

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setDate(todayIso());
    setScriptureRef('');
    setPrayerPart('');
    setWorries('');
    setImpressions('');
    setUnderstanding('');
    setPrinciples('');
    setActions('');
    setDeeperQuestions('');
    setFormError(null);
    setShowForm(true);
  };

  const openEdit = (d: TwoWayDialogue) => {
    setEditing(d);
    setTitle(d.title);
    setDate(d.date);
    setScriptureRef(d.scriptureRef || '');
    setPrayerPart(d.prayerPart);
    setWorries(d.worries || '');
    setImpressions(d.impressions || '');
    setUnderstanding(d.understanding || '');
    setPrinciples(d.principles || '');
    setActions(d.actions || '');
    setDeeperQuestions(d.deeperQuestions || '');
    setFormError(null);
    setShowForm(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !prayerPart.trim()) {
      setFormError('Le titre et la partie « Ma prière et mes réflexions » sont requis.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await saveDialogue(
        {
          title: title.trim(),
          date,
          scriptureRef: scriptureRef.trim(),
          prayerPart: prayerPart.trim(),
          worries: worries.trim(),
          impressions: impressions.trim(),
          understanding: understanding.trim(),
          principles: principles.trim(),
          actions: actions.trim(),
          deeperQuestions: deeperQuestions.trim(),
          aiReflection: editing?.aiReflection || '',
        },
        editing?.id
      );
      setShowForm(false);
      showToast(editing ? 'Réflexion mise à jour.' : 'Dialogue enregistré.');
    } catch {
      setFormError('Erreur lors de l’enregistrement.');
    } finally {
      setSaving(false);
    }
  };

  const handleAskAi = async (d: TwoWayDialogue) => {
    setAiBusyId(d.id);
    setAiError(null);
    try {
      const res = await fetch(apiUrl('/api/ai/dialogue-assist'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: d.title,
          scriptureRef: d.scriptureRef,
          prayerPart: d.prayerPart,
          worries: d.worries,
          impressions: d.impressions,
          understanding: d.understanding,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Erreur lors de l'analyse.");
      }
      await updateDialogueAiReflection(d.id, json.reflection);
      showToast('Aide à la réflexion enregistrée.');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Erreur inattendue.');
    } finally {
      setAiBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <p className="text-sm text-[#57534E] dark:text-[#A6A29A] max-w-2xl leading-relaxed">
          Structurez vos temps d’écoute en deux temps : ce que vous déposez devant Dieu, puis votre
          réflexion à la lumière des Écritures. L’IA peut vous aider à organiser vos notes sans
          jamais prétendre parler au nom de Dieu.
        </p>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316] text-sm font-medium hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Nouveau dialogue</span>
        </button>
      </div>

      {aiError && (
        <p className="text-xs text-[#B91C1C] dark:text-[#F87171] bg-[#FEF2F2] dark:bg-[#2A1717] border border-[#FECACA] dark:border-[#5C2626] rounded-lg px-4 py-2.5">
          {aiError}
        </p>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-6 space-y-6"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA]">
              {editing ? 'Modifier le dialogue' : 'Two-Way Journaling'}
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

          <div className="grid sm:grid-cols-3 gap-4">
            <div className="sm:col-span-1">
              <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                Titre *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={160}
                placeholder="Ex. Chercher la paix dans une décision"
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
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
                  Passage biblique associé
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
                placeholder="Ex. Psaume 23, Jacques 1:5"
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
              />
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-6 pt-2 border-t border-[#ECE7DF] dark:border-[#262B33]">
            {/* Part 1 */}
            <div className="space-y-4">
              <h4 className="font-serif text-xl text-[#1C1917] dark:text-[#F2EFEA]">
                01. Ma prière et mes réflexions
              </h4>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--app-ink-muted)]">
                  Ce que je souhaite exprimer à Dieu *
                </label>
                <FormattedNoteToolbar
                  compact
                  value={prayerPart}
                  onChange={setPrayerPart}
                  textareaRef={prayerRef}
                  previewMode={prayerPreview}
                  onTogglePreview={() => setPrayerPreview((v) => !v)}
                  onInsertVerse={() => setVersePickerOpen(true)}
                />
                {prayerPreview ? (
                  <div className="min-h-[112px] rounded-b-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3.5">
                    {prayerPart.trim() ? (
                      <MarkdownText text={prayerPart} compact />
                    ) : (
                      <p className="text-xs italic text-[var(--app-ink-muted)]">Rien à prévisualiser.</p>
                    )}
                  </div>
                ) : (
                  <textarea
                    ref={prayerRef}
                    rows={4}
                    value={prayerPart}
                    onChange={(e) => setPrayerPart(e.target.value)}
                    maxLength={5000}
                    className="w-full rounded-b-xl border border-[var(--app-border)] bg-[var(--app-bg)] px-3.5 py-2.5 text-sm text-[var(--app-ink)]"
                  />
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                  Questions, préoccupations et difficultés
                </label>
                <textarea
                  rows={2}
                  value={worries}
                  onChange={(e) => setWorries(e.target.value)}
                  maxLength={3000}
                  className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                  Impressions pendant la méditation
                </label>
                <textarea
                  rows={2}
                  value={impressions}
                  onChange={(e) => setImpressions(e.target.value)}
                  maxLength={3000}
                  className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
                />
              </div>
            </div>

            {/* Part 2 */}
            <div className="space-y-4">
              <h4 className="font-serif text-xl text-[#1C1917] dark:text-[#F2EFEA]">
                02. Réflexion et discernement
              </h4>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--app-ink-muted)]">
                  Ce que je comprends à travers la lecture biblique
                </label>
                <FormattedNoteToolbar
                  compact
                  value={understanding}
                  onChange={setUnderstanding}
                  textareaRef={understandingRef}
                  previewMode={understandingPreview}
                  onTogglePreview={() => setUnderstandingPreview((v) => !v)}
                  onInsertVerse={() => setVersePickerOpen(true)}
                />
                {understandingPreview ? (
                  <div className="min-h-[112px] rounded-b-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3.5">
                    {understanding.trim() ? (
                      <MarkdownText text={understanding} compact />
                    ) : (
                      <p className="text-xs italic text-[var(--app-ink-muted)]">Rien à prévisualiser.</p>
                    )}
                  </div>
                ) : (
                  <textarea
                    ref={understandingRef}
                    rows={4}
                    value={understanding}
                    onChange={(e) => setUnderstanding(e.target.value)}
                    maxLength={5000}
                    className="w-full rounded-b-xl border border-[var(--app-border)] bg-[var(--app-bg)] px-3.5 py-2.5 text-sm text-[var(--app-ink)]"
                  />
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                  Principes bibliques qui m’interpellent
                </label>
                <textarea
                  rows={2}
                  value={principles}
                  onChange={(e) => setPrinciples(e.target.value)}
                  maxLength={3000}
                  className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                    Actions ou changements
                  </label>
                  <textarea
                    rows={2}
                    value={actions}
                    onChange={(e) => setActions(e.target.value)}
                    maxLength={3000}
                    className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                    Questions à approfondir
                  </label>
                  <textarea
                    rows={2}
                    value={deeperQuestions}
                    onChange={(e) => setDeeperQuestions(e.target.value)}
                    maxLength={3000}
                    className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38]"
                  />
                </div>
              </div>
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

      {dialogues.length === 0 ? (
        <div className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-10 text-center">
          <p className="text-sm text-[#57534E] dark:text-[#A6A29A]">
            Aucun dialogue enregistré. Commencez un temps d’écriture structuré avec le bouton ci-dessus.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {dialogues.map((d) => (
            <article
              key={d.id}
              className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-6 space-y-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="flex flex-wrap items-center gap-1.5 text-xs text-[#57534E] dark:text-[#A6A29A]">
                    <span>{formatFrenchDate(d.date)}</span>
                    {d.scriptureRef && (
                      <button
                        type="button"
                        onClick={() => dispatchOpenBibleRef({ reference: d.scriptureRef! })}
                        title={`Ouvrir ${d.scriptureRef} dans la Bible`}
                        className="cursor-pointer font-semibold text-[var(--app-accent)] underline decoration-[var(--app-accent)]/40 underline-offset-2 hover:decoration-[var(--app-accent)]"
                      >
                        · {d.scriptureRef}
                      </button>
                    )}
                  </p>
                  <h3 className="font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA] mt-0.5">
                    {d.title}
                  </h3>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleAskAi(d)}
                    disabled={aiBusyId === d.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E4DFD6] dark:border-[#2A2F38] text-[#1E3A5F] dark:text-[#7EA6D8] hover:border-[#1E3A5F] dark:hover:border-[#7EA6D8] cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    {aiBusyId === d.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="w-3.5 h-3.5" />
                    )}
                    <span>Structurer avec l’IA</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPrintDoc({
                        title: d.title || `Dialogue · ${formatFrenchDate(d.date)}`,
                        subtitle: 'Dialogue avec Dieu',
                        categoryLabel: 'Dialogue',
                        dateLabel: formatFrenchDate(d.date),
                        metadata: d.scriptureRef ? [{ label: 'Référence', value: d.scriptureRef }] : undefined,
                        sections: [
                          { heading: '01. Ma prière et mes réflexions', content: d.prayerPart },
                          ...(d.worries ? [{ heading: 'Fardeaux déposés', content: d.worries }] : []),
                          ...(d.impressions
                            ? [{ heading: '02. Ce que j’ai reçu', content: d.impressions }]
                            : []),
                          ...(d.understanding
                            ? [{ heading: 'Compréhension', content: d.understanding }]
                            : []),
                          ...(d.principles ? [{ heading: 'Principes', content: d.principles }] : []),
                          ...(d.actions ? [{ heading: 'Actions à poser', content: d.actions }] : []),
                          ...(d.deeperQuestions
                            ? [{ heading: 'Questions à approfondir', content: d.deeperQuestions }]
                            : []),
                          ...(d.aiReflection
                            ? [{ heading: 'Synthèse', content: d.aiReflection }]
                            : []),
                        ],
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
                    onClick={() => openEdit(d)}
                    aria-label="Modifier"
                    className="p-1.5 text-[#57534E] dark:text-[#A6A29A] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await removeDialogue(d.id);
                      showToast('Dialogue supprimé.');
                    }}
                    aria-label="Supprimer"
                    className="p-1.5 text-[#57534E] hover:text-[#B91C1C] dark:text-[#A6A29A] dark:hover:text-[#F87171] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-6 pt-4 border-t border-[#ECE7DF] dark:border-[#262B33]">
                <div className="space-y-2.5 text-sm">
                  <p className="text-xs font-medium tracking-wider uppercase text-[#8B6D3B] dark:text-[#C4A56E]">
                    01. Ma prière et mes réflexions
                  </p>
                  <div className="min-w-0">
                    <MarkdownText text={d.prayerPart} />
                  </div>
                  {d.worries && (
                    <p className="text-xs text-[var(--app-ink-muted)]">
                      <strong>Préoccupations :</strong> {d.worries}
                    </p>
                  )}
                  {d.impressions && (
                    <p className="text-xs text-[var(--app-ink-muted)]">
                      <strong>Impressions :</strong> {d.impressions}
                    </p>
                  )}
                </div>

                <div className="space-y-2.5 text-sm">
                  <p className="text-xs font-medium uppercase tracking-wider text-[var(--app-accent)]">
                    02. Réflexion et discernement
                  </p>
                  {d.understanding ? (
                    <div className="min-w-0">
                      <MarkdownText text={d.understanding} />
                    </div>
                  ) : (
                    <p className="text-xs italic text-[var(--app-ink-muted)]">
                      Complétez cette partie lorsque vous aurez médité le texte biblique.
                    </p>
                  )}
                  {d.principles && (
                    <p className="text-xs text-[#57534E] dark:text-[#A6A29A]">
                      <strong>Principes :</strong> {d.principles}
                    </p>
                  )}
                  {d.actions && (
                    <p className="text-xs text-[#57534E] dark:text-[#A6A29A]">
                      <strong>Actions :</strong> {d.actions}
                    </p>
                  )}
                  {d.deeperQuestions && (
                    <p className="text-xs text-[#57534E] dark:text-[#A6A29A]">
                      <strong>À approfondir :</strong> {d.deeperQuestions}
                    </p>
                  )}
                </div>
              </div>

              {d.aiReflection && (
                <div className="space-y-3 pt-4 border-t border-[#ECE7DF] dark:border-[#262B33] bg-[#F7F4EE] dark:bg-[#14171C] rounded-lg p-4">
                  <p className="text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                    Pistes d’organisation et de discernement proposées par l’IA (à soumettre à la Bible et à la prière)
                  </p>
                  <MarkdownText text={d.aiReflection} />
                  <AiContentActions
                    compact
                    title={`Dialogue · ${d.title}`}
                    sourceLabel="Dialogue à deux voies IA"
                    content={d.aiReflection}
                    excludeTargets={['dialogue']}
                  />
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      <BibleVersePickerModal
        open={versePickerOpen}
        onClose={() => setVersePickerOpen(false)}
        title="Insérer un passage dans le dialogue"
        onSelect={(h) => {
          const snippet = formatVerseInsertSnippet(h);
          setScriptureRef(h.reference.slice(0, 160));
          setPrayerPart((prev) =>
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

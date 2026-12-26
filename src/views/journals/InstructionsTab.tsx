import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BookOpen, CheckCircle2, Compass, Maximize2, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  DIVINE_INSTRUCTION_SOURCES,
  DIVINE_INSTRUCTION_STATUS_LABELS,
  formatFrenchDate,
  todayIso,
} from '../../lib/constants';
import { useLanguage } from '../../context/LanguageContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useBackOverlay } from '../../lib/backNavigation';
import { AiContentActions } from '../../components/AiContentActions';
import { BibleVersePickerModal } from '../../components/BibleVersePickerModal';
import { dispatchOpenBibleRef, formatVerseInsertSnippet } from '../../lib/handoff';
import { FormattedNoteToolbar } from '../../components/FormattedNoteToolbar';
import { MarkdownText } from '../../components/MarkdownText';
import { NoteFullscreenPrintModal } from '../../components/NoteFullscreenPrintModal';
import type { ExportableNoteDocument } from '../../lib/noteExport';
import type {
  DivineInstruction,
  DivineInstructionSource,
  DivineInstructionStatus,
  VerseHandoff,
} from '../../lib/types';

interface InstructionsTabProps {
  pendingVerse?: VerseHandoff | null;
  onConsumePendingVerse?: () => void;
}

const SOURCE_LABELS_MG: Record<DivineInstructionSource, string> = {
  prayer: 'Vavaka & fihainoana',
  word: 'Teny & Soratra Masina',
  dream_vision: 'Nofy / fahitana / fahatsapana',
  counsel: 'Torohevitra ara-panahy',
  circumstance: 'Zava-miseho / varavarana misokatra',
  other: 'Loharano hafa',
};

const STATUS_LABELS_MG: Record<DivineInstructionStatus, string> = {
  discern: 'Eo am-pandinihana',
  applying: 'Eo am-panatanterahana',
  fulfilled: 'Tontosa',
  archived: 'Voatahiry',
};

const STATUS_BADGE_STYLES: Record<DivineInstructionStatus, string> = {
  discern: 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300',
  applying: 'border-[var(--app-accent)]/35 bg-[var(--app-accent-soft)] text-[var(--app-accent)]',
  fulfilled: 'border-emerald-600/35 bg-emerald-600/10 text-emerald-700 dark:text-emerald-400',
  archived: 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink-muted)]',
};

export function InstructionsTab({ pendingVerse, onConsumePendingVerse }: InstructionsTabProps = {}) {
  const { divineInstructions, saveDivineInstruction, removeDivineInstruction, showToast } =
    useWorkspace();
  const { language } = useLanguage();
  const mg = language === 'mg';

  const sourceLabels = mg ? SOURCE_LABELS_MG : DIVINE_INSTRUCTION_SOURCES;
  const statusLabels = mg ? STATUS_LABELS_MG : DIVINE_INSTRUCTION_STATUS_LABELS;

  const [statusFilter, setStatusFilter] = useState<'all' | DivineInstructionStatus>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | DivineInstructionSource>('all');
  const [showForm, setShowForm] = useState(false);
  const [printDoc, setPrintDoc] = useState<ExportableNoteDocument | null>(null);
  const [editing, setEditing] = useState<DivineInstruction | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [versePickerOpen, setVersePickerOpen] = useState(false);
  const [previewInstruction, setPreviewInstruction] = useState(false);
  const instructionRef = useRef<HTMLTextAreaElement | null>(null);

  useBackOverlay('instructions-verse-picker', versePickerOpen, 80, () => setVersePickerOpen(false));
  useBackOverlay('instructions-form', showForm, 55, () => setShowForm(false));

  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayIso());
  const [source, setSource] = useState<DivineInstructionSource>('prayer');
  const [status, setStatus] = useState<DivineInstructionStatus>('discern');
  const [scriptureRef, setScriptureRef] = useState('');
  const [instruction, setInstruction] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [obedienceSteps, setObedienceSteps] = useState('');

  useEffect(() => {
    if (!pendingVerse) return;
    setEditing(null);
    setTitle((pendingVerse.reference || 'Instruction reçue').slice(0, 160));
    setDate(todayIso());
    setSource('word');
    setStatus('discern');
    setScriptureRef(pendingVerse.reference.slice(0, 160));
    setInstruction(`« ${pendingVerse.text} »\n\n`.slice(0, 6000));
    setConfirmation('');
    setObedienceSteps('');
    setFormError(null);
    setShowForm(true);
    onConsumePendingVerse?.();
  }, [pendingVerse, onConsumePendingVerse]);

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setDate(todayIso());
    setSource('prayer');
    setStatus('discern');
    setScriptureRef('');
    setInstruction('');
    setConfirmation('');
    setObedienceSteps('');
    setPreviewInstruction(false);
    setFormError(null);
    setShowForm(true);
  };

  const openEdit = (item: DivineInstruction) => {
    setEditing(item);
    setTitle(item.title);
    setDate(item.date);
    setSource(item.source);
    setStatus(item.status);
    setScriptureRef(item.scriptureRef || '');
    setInstruction(item.instruction);
    setConfirmation(item.confirmation || '');
    setObedienceSteps(item.obedienceSteps || '');
    setPreviewInstruction(false);
    setFormError(null);
    setShowForm(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !instruction.trim()) {
      setFormError(
        mg
          ? 'Ilaina ny lohateny sy ny votoatin’ny toromarika voaray.'
          : 'Le titre et la directive reçue sont requis.'
      );
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await saveDivineInstruction(
        {
          title: title.trim(),
          date,
          source,
          status,
          scriptureRef: scriptureRef.trim(),
          instruction: instruction.trim(),
          confirmation: confirmation.trim(),
          obedienceSteps: obedienceSteps.trim(),
        },
        editing?.id
      );
      setShowForm(false);
      showToast(
        editing
          ? mg
            ? 'Toromarika nohavaozina.'
            : 'Instruction mise à jour.'
          : mg
            ? 'Toromarika voatahiry.'
            : 'Instruction enregistrée.'
      );
    } catch {
      setFormError(mg ? 'Tsy voatahiry.' : 'Erreur lors de l’enregistrement.');
    } finally {
      setSaving(false);
    }
  };

  const cycleStatus = async (item: DivineInstruction, nextStatus: DivineInstructionStatus) => {
    await saveDivineInstruction(
      {
        title: item.title,
        date: item.date,
        source: item.source,
        status: nextStatus,
        scriptureRef: item.scriptureRef || '',
        instruction: item.instruction,
        confirmation: item.confirmation || '',
        obedienceSteps: item.obedienceSteps || '',
      },
      item.id
    );
    showToast(
      mg ? `Sata novaina ho : ${statusLabels[nextStatus]}` : `Statut : ${statusLabels[nextStatus]}`
    );
  };

  const filtered = divineInstructions.filter((d) => {
    if (statusFilter !== 'all' && d.status !== statusFilter) return false;
    if (sourceFilter !== 'all' && d.source !== sourceFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.12em] text-[var(--app-gold)]">
            <Compass className="h-3.5 w-3.5" />
            <span>
              {mg
                ? 'Fahaiza-manavaka & fankatoavana manokana'
                : 'Discernement & obéissance personnelle'}
            </span>
          </p>
          <p className="max-w-2xl text-sm leading-relaxed text-[#57534E] dark:text-[#A6A29A]">
            {mg
              ? 'Tehirizo eto ny toromarika, teny azo, fahatsapana manokana, fanamafisana avy amin’ny Soratra Masina ary ny dingana fankatoavana hatao.'
              : 'Consignez ici les instructions, directions intérieures ou paroles reçues personnellement, avec leurs appuis bibliques, confirmations et pas concrets d’obéissance.'}
          </p>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#1E3A5F] px-4 py-2.5 text-sm font-medium text-white whitespace-nowrap hover:opacity-90 dark:bg-[#7EA6D8] dark:text-[#111316]"
        >
          <Plus className="h-4 w-4" />
          <span>{mg ? 'Toromarika vaovao' : 'Nouvelle instruction'}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 overflow-x-auto rounded-lg border border-[#E4DFD6] bg-[#F0ECE4] p-1 dark:border-[#2A2F38] dark:bg-[#191C21]">
          {(['all', 'discern', 'applying', 'fulfilled', 'archived'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`shrink-0 cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                statusFilter === s
                  ? 'bg-white text-[#1C1917] dark:bg-[#252A33] dark:text-[#F2EFEA]'
                  : 'text-[#57534E] dark:text-[#A6A29A]'
              }`}
            >
              {s === 'all' ? (mg ? 'Rehetra' : 'Toutes') : statusLabels[s]}
            </button>
          ))}
        </div>

        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value as 'all' | DivineInstructionSource)}
          aria-label={mg ? 'Sivana araka ny loharano' : 'Filtrer par provenance'}
          className="min-h-[38px] rounded-lg border border-[#E4DFD6] bg-white px-3 text-xs text-[#1C1917] dark:border-[#2A2F38] dark:bg-[#191C21] dark:text-[#F2EFEA]"
        >
          <option value="all">{mg ? 'Loharano rehetra' : 'Toutes les sources'}</option>
          {(Object.entries(sourceLabels) as [DivineInstructionSource, string][]).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {/* Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-xl border border-[#E4DFD6] bg-white p-5 sm:p-6 dark:border-[#2A2F38] dark:bg-[#191C21]"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA]">
              {editing
                ? mg
                  ? 'Hanova toromarika'
                  : 'Modifier l’instruction'
                : mg
                  ? 'Handray an-tsoratra toromarika azo'
                  : 'Consigner une instruction divine'}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              aria-label={mg ? 'Hanakatona' : 'Fermer'}
              className="cursor-pointer p-1.5 text-[#57534E] dark:text-[#A6A29A]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                {mg ? 'Lohateny / teny fototra *' : 'Titre / directive clé *'}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={160}
                placeholder={
                  mg
                    ? 'Oh. Fanapahan-kevitra momba ny asa sy ny fanompoana'
                    : 'Ex. Orientation pour cette saison et appel'
                }
                className="w-full rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3.5 py-2 text-sm dark:border-[#2A2F38] dark:bg-[#111316]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                  {mg ? 'Daty' : 'Date'}
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3 py-2 text-sm dark:border-[#2A2F38] dark:bg-[#111316]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                  {mg ? 'Sata' : 'Statut'}
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as DivineInstructionStatus)}
                  className="w-full rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3 py-2 text-sm dark:border-[#2A2F38] dark:bg-[#111316]"
                >
                  {(Object.entries(statusLabels) as [DivineInstructionStatus, string][]).map(
                    ([k, l]) => (
                      <option key={k} value={k}>
                        {l}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                {mg ? 'Loharano nahazoana azy' : 'Contexte / source'}
              </label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as DivineInstructionSource)}
                className="w-full rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3.5 py-2 text-sm dark:border-[#2A2F38] dark:bg-[#111316]"
              >
                {(Object.entries(sourceLabels) as [DivineInstructionSource, string][]).map(
                  ([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                {mg ? 'Andinin-teny manamafy (tsy voatery)' : 'Appui biblique / verset (optionnel)'}
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={scriptureRef}
                  onChange={(e) => setScriptureRef(e.target.value)}
                  maxLength={160}
                  placeholder="Ex. Esaïe 30:21 · Psaume 32:8"
                  className="min-w-0 flex-1 rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3.5 py-2 text-sm dark:border-[#2A2F38] dark:bg-[#111316]"
                />
                <button
                  type="button"
                  onClick={() => setVersePickerOpen(true)}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[var(--app-border)] px-3 py-2 text-xs font-medium text-[var(--app-accent)] hover:bg-[var(--app-surface-muted)]"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Bible</span>
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
              {mg
                ? 'Toromarika na teny voaray *'
                : 'Instruction, parole ou directive reçue *'}
            </label>
            <FormattedNoteToolbar
              textareaRef={instructionRef}
              value={instruction}
              onChange={setInstruction}
              previewMode={previewInstruction}
              onTogglePreview={() => setPreviewInstruction((v) => !v)}
            />
            {previewInstruction ? (
              <div className="min-h-[120px] rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] p-3.5 dark:border-[#2A2F38] dark:bg-[#111316]">
                {instruction.trim() ? (
                  <MarkdownText text={instruction} />
                ) : (
                  <p className="text-xs italic text-[var(--app-ink-muted)]">
                    {mg ? 'Mbola tsy misy soratra.' : 'Aucun contenu à prévisualiser.'}
                  </p>
                )}
              </div>
            ) : (
              <textarea
                ref={instructionRef}
                rows={4}
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                maxLength={6000}
                placeholder={
                  mg
                    ? 'Soraty mazava ny toromarika na fahatsapana noraisinao…'
                    : 'Décrivez fidèlement ce que vous avez discerné ou reçu…'
                }
                className="w-full rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3.5 py-2.5 text-sm leading-relaxed dark:border-[#2A2F38] dark:bg-[#111316]"
              />
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                {mg
                  ? 'Fanamafisana (Soratra Masina, fiadanana, famantarana)'
                  : 'Confirmations reçues (Écritures, paix, témoignages)'}
              </label>
              <textarea
                rows={3}
                value={confirmation}
                onChange={(e) => setConfirmation(e.target.value)}
                maxLength={3000}
                placeholder={
                  mg
                    ? 'Andininy na zava-mitranga nanamafy…'
                    : 'Éléments qui confirment et valident le discernement…'
                }
                className="w-full rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3.5 py-2 text-sm dark:border-[#2A2F38] dark:bg-[#111316]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                {mg
                  ? 'Dingana fankatoavana azo tsapain-tanana'
                  : 'Pas concrets d’obéissance'}
              </label>
              <textarea
                rows={3}
                value={obedienceSteps}
                onChange={(e) => setObedienceSteps(e.target.value)}
                maxLength={3000}
                placeholder={
                  mg
                    ? 'Inona no dingana voalohany atao amin’ity herinandro ity ?'
                    : 'Actions à entreprendre, calendrier, ajustements…'
                }
                className="w-full rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3.5 py-2 text-sm dark:border-[#2A2F38] dark:bg-[#111316]"
              />
            </div>
          </div>

          {formError && <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">{formError}</p>}

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="cursor-pointer rounded-lg border border-[#E4DFD6] px-4 py-2 text-xs font-medium dark:border-[#2A2F38]"
            >
              {mg ? 'Ajanona' : 'Annuler'}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="cursor-pointer rounded-lg bg-[#1E3A5F] px-5 py-2 text-xs font-medium text-white disabled:opacity-60 dark:bg-[#7EA6D8] dark:text-[#111316]"
            >
              {saving
                ? mg
                  ? 'Tehirizina…'
                  : 'Enregistrement…'
                : mg
                  ? 'Tehirizina'
                  : 'Enregistrer'}
            </button>
          </div>
        </form>
      )}

      {/* List */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E4DFD6] bg-white p-10 text-center dark:border-[#2A2F38] dark:bg-[#191C21]">
          <p className="text-sm text-[#57534E] dark:text-[#A6A29A]">
            {mg
              ? 'Mbola tsy misy toromarika voatahiry amin’ity sivana ity.'
              : 'Aucune instruction consignée dans cette vue.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => {
            const exportBlock = [
              item.instruction,
              item.scriptureRef ? `Appui biblique : ${item.scriptureRef}` : '',
              item.confirmation ? `Confirmations :\n${item.confirmation}` : '',
              item.obedienceSteps ? `Pas d'obéissance :\n${item.obedienceSteps}` : '',
            ]
              .filter(Boolean)
              .join('\n\n');

            return (
              <article
                key={item.id}
                className="space-y-4 rounded-xl border border-[#E4DFD6] bg-white p-6 dark:border-[#2A2F38] dark:bg-[#191C21]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E] dark:text-[#A6A29A]">
                      <span>{formatFrenchDate(item.date)}</span>
                      <span>·</span>
                      <span>{sourceLabels[item.source] || item.source}</span>
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${STATUS_BADGE_STYLES[item.status]}`}
                      >
                        {statusLabels[item.status]}
                      </span>
                    </div>
                    <h3 className="font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA]">
                      {item.title}
                    </h3>
                    {item.scriptureRef && (
                      <button
                        type="button"
                        onClick={() => dispatchOpenBibleRef({ reference: item.scriptureRef! })}
                        title={`Ouvrir ${item.scriptureRef} dans la Bible`}
                        className="cursor-pointer text-left text-xs font-semibold text-[var(--app-accent)] underline decoration-[var(--app-accent)]/40 underline-offset-2 hover:decoration-[var(--app-accent)]"
                      >
                        {item.scriptureRef}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {item.status !== 'fulfilled' && (
                      <button
                        type="button"
                        onClick={() =>
                          cycleStatus(item, item.status === 'discern' ? 'applying' : 'fulfilled')
                        }
                        title={
                          item.status === 'discern'
                            ? mg
                              ? 'Ataovy eo am-panatanterahana'
                              : 'Passer en application'
                            : mg
                              ? 'Mariho ho tontosa'
                              : 'Marquer accomplie'
                        }
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-600/35 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-600/10 dark:text-emerald-400"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>
                          {item.status === 'discern'
                            ? mg
                              ? 'Ampiharina'
                              : 'Appliquer'
                            : mg
                              ? 'Tontosa'
                              : 'Accomplie'}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setPrintDoc({
                          title: item.title,
                          subtitle: 'Instruction divine',
                          categoryLabel: 'Instruction',
                          dateLabel: formatFrenchDate(item.date),
                          metadata: item.scriptureRef
                            ? [{ label: 'Référence', value: item.scriptureRef }]
                            : undefined,
                          sections: [
                            { heading: 'Instruction reçue', content: item.instruction },
                            ...(item.confirmation
                              ? [{ heading: 'Confirmations', content: item.confirmation }]
                              : []),
                            ...(item.obedienceSteps
                              ? [{ heading: 'Pas d’obéissance', content: item.obedienceSteps }]
                              : []),
                          ],
                        })
                      }
                      aria-label="Plein écran / PDF / Image"
                      title="Plein écran / PDF / Image"
                      className="cursor-pointer p-1.5 text-[#57534E] hover:text-[var(--app-accent)] dark:text-[#A6A29A]"
                    >
                      <Maximize2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      aria-label={mg ? 'Hanova' : 'Modifier'}
                      className="cursor-pointer p-1.5 text-[#57534E] hover:text-[#1C1917] dark:text-[#A6A29A] dark:hover:text-[#F2EFEA]"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await removeDivineInstruction(item.id);
                        showToast(mg ? 'Toromarika voafafa.' : 'Instruction supprimée.');
                      }}
                      aria-label={mg ? 'Hamafa' : 'Supprimer'}
                      className="cursor-pointer p-1.5 text-[#57534E] hover:text-[#B91C1C] dark:text-[#A6A29A] dark:hover:text-[#F87171]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <MarkdownText text={item.instruction} />

                {(item.confirmation || item.obedienceSteps) && (
                  <div className="grid gap-4 border-t border-[#ECE7DF] pt-4 md:grid-cols-2 dark:border-[#262B33]">
                    {item.confirmation && (
                      <div className="rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] p-3.5">
                        <p className="mb-1 text-xs font-semibold uppercase tracking-[0.08em] text-[#8B6D3B] dark:text-[#C4A56E]">
                          {mg ? 'Fanamafisana' : 'Confirmations'}
                        </p>
                        <p className="whitespace-pre-line text-sm leading-relaxed text-[#3F3A35] dark:text-[#D5D0C7]">
                          {item.confirmation}
                        </p>
                      </div>
                    )}
                    {item.obedienceSteps && (
                      <div className="rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] p-3.5">
                        <p className="mb-1 text-xs font-semibold uppercase tracking-[0.08em] text-[#1E3A5F] dark:text-[#7EA6D8]">
                          {mg ? 'Dingana fankatoavana' : 'Pas d’obéissance'}
                        </p>
                        <p className="whitespace-pre-line text-sm leading-relaxed text-[#3F3A35] dark:text-[#D5D0C7]">
                          {item.obedienceSteps}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                <AiContentActions
                  compact
                  title={item.title}
                  sourceLabel={mg ? 'Toromarika azo' : 'Instruction divine'}
                  content={exportBlock}
                  excludeTargets={['instructions']}
                />
              </article>
            );
          })}
        </div>
      )}

      <BibleVersePickerModal
        open={versePickerOpen}
        onClose={() => setVersePickerOpen(false)}
        title={mg ? 'Hisafidy andinin-teny manamafy' : 'Choisir un verset d’appui'}
        onSelect={(h) => {
          const snippet = formatVerseInsertSnippet(h);
          setScriptureRef(h.reference);
          setInstruction((prev) =>
            prev.trim() ? `${prev.trim()}\n\n${snippet}` : `${snippet}\n\n`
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

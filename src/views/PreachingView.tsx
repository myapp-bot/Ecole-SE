import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Download,
  Headphones,
  Lightbulb,
  Loader2,
  Maximize2,
  Mic,
  Plus,
  Presentation,
  Printer,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AiContentActions } from '../components/AiContentActions';
import { BibleVersePickerModal } from '../components/BibleVersePickerModal';
import {
  FormattedNoteToolbar,
  TypographyPopoverButton,
} from '../components/FormattedNoteToolbar';
import { MarkdownText } from '../components/MarkdownText';
import { NoteFullscreenPrintModal } from '../components/NoteFullscreenPrintModal';
import { useLanguage } from '../context/LanguageContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiUrl, formatClientAiError } from '../lib/api';
import { dispatchOpenBibleRef, formatVerseInsertSnippet } from '../lib/handoff';
import { useBackOverlay } from '../lib/backNavigation';
import {
  formatFrenchDate,
  generateDocId,
  SERMON_AI_TASKS,
  SERMON_STATUS_LABELS,
  todayIso,
} from '../lib/constants';
import { PulpitMode } from './PulpitMode';
import type {
  Sermon,
  SermonAiTask,
  SermonNote,
  SermonPoint,
  SermonStatus,
  SermonTransferPayload,
  VerseHandoff,
} from '../lib/types';

function parsePoints(raw?: string): SermonPoint[] {
  if (!raw?.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function emptyPoint(): SermonPoint {
  return {
    id: generateDocId('pt'),
    title: '',
    verseRef: '',
    verseText: '',
    content: '',
    illustrationType: 'bible',
    illustration: '',
  };
}

interface PreachingViewProps {
  pendingVerse?: VerseHandoff | null;
  onConsumePendingVerse?: () => void;
  pendingSermonTransfer?: SermonTransferPayload | null;
  onConsumePendingSermonTransfer?: () => void;
}

function emptyDraft(): Omit<Sermon, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> {
  return {
    title: '',
    status: 'draft',
    date: todayIso(),
    location: '',
    series: '',
    audience: 'Assemblée dominicale',
    targetMinutes: 30,
    scriptureRef: '',
    scriptureText: '',
    centralIdea: '',
    introduction: '',
    development: '',
    illustrations: '',
    applications: '',
    conclusion: '',
    pulpitNotes: '',
    aiSuggestions: '',
    structuredPoints: '[]',
  };
}

export function PreachingView({
  pendingVerse,
  onConsumePendingVerse,
  pendingSermonTransfer,
  onConsumePendingSermonTransfer,
}: PreachingViewProps) {
  const { language } = useLanguage();
  const {
    sermons,
    sermonNotes,
    saveSermon,
    updateSermonStatus,
    updateSermonAiSuggestions,
    removeSermon,
    showToast,
  } = useWorkspace();

  const [statusFilter, setStatusFilter] = useState<'all' | SermonStatus>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState(emptyDraft);
  const [printOpen, setPrintOpen] = useState(false);
  const [points, setPoints] = useState<SermonPoint[]>([]);
  const [saving, setSaving] = useState(false);
  const [pulpitOpen, setPulpitOpen] = useState(false);
  const [importNoteOpen, setImportNoteOpen] = useState(false);
  const [versePickerOpen, setVersePickerOpen] = useState(false);
  const [versePickerPointId, setVersePickerPointId] = useState<string | null>(null);
  const [devPreview, setDevPreview] = useState(false);
  const devRef = useRef<HTMLTextAreaElement | null>(null);

  useBackOverlay('preaching-pulpit', pulpitOpen, 95, () => setPulpitOpen(false));
  useBackOverlay('preaching-import-note', importNoteOpen, 75, () => setImportNoteOpen(false));
  useBackOverlay('preaching-verse-picker', versePickerOpen, 80, () => {
    setVersePickerOpen(false);
    setVersePickerPointId(null);
  });

  const kpis = useMemo(() => {
    const total = sermons.length;
    const preached = sermons.filter((s) => s.status === 'preached').length;
    const ready = sermons.filter((s) => s.status === 'ready').length;
    const drafts = sermons.filter((s) => s.status === 'draft' || s.status === 'review').length;
    const avgMin =
      total > 0
        ? Math.round(sermons.reduce((sum, s) => sum + (s.targetMinutes || 30), 0) / total)
        : 0;
    const seriesCount = new Set(
      sermons.map((s) => (s.series || '').trim().toLowerCase()).filter(Boolean)
    ).size;
    return { total, preached, ready, drafts, avgMin, seriesCount };
  }, [sermons]);

  // AI panel state
  const [aiOpen, setAiOpen] = useState(false);
  const [aiTask, setAiTask] = useState<SermonAiTask>('outline');
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  const applyTransferPayload = (payload: SermonTransferPayload) => {
    const importedPoints = parsePoints(payload.structuredPoints).map((pt) => ({
      ...pt,
      id: generateDocId('pt'),
    }));
    setSelectedId(null);
    setPoints(importedPoints);
    setDraft({
      ...emptyDraft(),
      title: payload.title || 'Prédication importée',
      series: payload.series || '',
      location: payload.church || '',
      scriptureRef: payload.scriptureRef || '',
      centralIdea: payload.centralIdea || '',
      introduction: payload.introduction || '',
      development: payload.development || '',
      illustrations: payload.illustrations || '',
      applications: payload.applications || '',
      conclusion: payload.conclusion || '',
      pulpitNotes:
        payload.pulpitNotes ||
        (payload.speaker ? `Note source : ${payload.speaker}` : ''),
      structuredPoints: JSON.stringify(importedPoints),
    });
  };

  // Consume Bible handoff into a new or current sermon
  useEffect(() => {
    if (!pendingVerse) return;
    setSelectedId(null);
    setPoints([]);
    setDraft({
      ...emptyDraft(),
      title: `Méditation sur ${pendingVerse.reference}`,
      scriptureRef: `${pendingVerse.reference}${pendingVerse.versionName ? ` (${pendingVerse.versionName})` : ''}`,
      scriptureText: pendingVerse.text,
    });
    showToast(`Passage ${pendingVerse.reference} importé dans l'atelier.`);
    onConsumePendingVerse?.();
  }, [pendingVerse, onConsumePendingVerse, showToast]);

  // Consume transfer from SermonNotesView
  useEffect(() => {
    if (!pendingSermonTransfer) return;
    applyTransferPayload(pendingSermonTransfer);
    showToast(`Note « ${pendingSermonTransfer.title} » transférée dans l’atelier.`);
    onConsumePendingSermonTransfer?.();
  }, [pendingSermonTransfer, onConsumePendingSermonTransfer, showToast]);

  const handleImportSavedSermonNote = (note: SermonNote) => {
    const devSections = [note.notes?.trim(), note.aiSummary?.trim()].filter(Boolean).join('\n\n');
    const pulpitSections = [
      note.speaker
        ? `Inspiré des notes de : ${note.speaker}${note.church ? ` (${note.church})` : ''}`
        : '',
      note.personalWord?.trim() ? `Parole personnelle reçue :\n${note.personalWord.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    applyTransferPayload({
      title: note.title,
      speaker: note.speaker,
      church: note.church,
      series: note.series,
      scriptureRef: note.scriptureRef,
      centralIdea: note.centralIdea,
      introduction: note.introduction,
      development: devSections,
      structuredPoints: note.structuredPoints,
      illustrations: note.illustrations,
      applications: note.applications,
      conclusion: note.conclusion,
      pulpitNotes: pulpitSections,
    });
    setImportNoteOpen(false);
    showToast(`Note « ${note.title} » importée dans la prédication.`);
  };

  const filtered = sermons.filter((s) =>
    statusFilter === 'all' ? true : s.status === statusFilter
  );

  const openSermon = (s: Sermon) => {
    setSelectedId(s.id);
    setPoints(parsePoints(s.structuredPoints));
    setDraft({
      title: s.title,
      status: s.status,
      date: s.date || todayIso(),
      location: s.location || '',
      series: s.series || '',
      audience: s.audience || '',
      targetMinutes: s.targetMinutes || 30,
      scriptureRef: s.scriptureRef || '',
      scriptureText: s.scriptureText || '',
      centralIdea: s.centralIdea || '',
      introduction: s.introduction || '',
      development: s.development || '',
      illustrations: s.illustrations || '',
      applications: s.applications || '',
      conclusion: s.conclusion || '',
      pulpitNotes: s.pulpitNotes || '',
      aiSuggestions: s.aiSuggestions || '',
      structuredPoints: s.structuredPoints || '[]',
    });
  };

  const handleNew = () => {
    setSelectedId(null);
    setPoints([]);
    setDraft(emptyDraft());
  };

  const updatePoint = (id: string, patch: Partial<SermonPoint>) => {
    setPoints((prev) => prev.map((pt) => (pt.id === id ? { ...pt, ...patch } : pt)));
  };

  const handleSave = async () => {
    if (!draft.title.trim()) {
      showToast('Veuillez donner un titre à votre prédication.');
      return;
    }
    setSaving(true);
    try {
      const payload = { ...draft, structuredPoints: JSON.stringify(points) };
      const id = await saveSermon(payload, selectedId || undefined);
      setSelectedId(id);
      setDraft(payload);
      showToast('Prédication enregistrée.');
    } catch {
      showToast('Impossible d’enregistrer cette prédication.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedId) return;
    try {
      await removeSermon(selectedId);
      setSelectedId(null);
      setPoints([]);
      setDraft(emptyDraft());
      showToast('Prédication supprimée.');
    } catch {
      showToast('Suppression impossible.');
    }
  };

  const handleAiAssist = async () => {
    if (!draft.title.trim()) {
      showToast('Ajoutez d’abord un titre pour guider l’assistant.');
      return;
    }
    setAiLoading(true);
    try {
      const combinedDraft = [
        draft.introduction,
        draft.development,
        draft.illustrations,
        draft.applications,
        draft.conclusion,
      ]
        .filter(Boolean)
        .join('\n\n')
        .slice(0, 18000);

      const res = await fetch(apiUrl('/api/ai/sermon-assist'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: draft.title.trim(),
          scriptureRef: draft.scriptureRef,
          scriptureText: draft.scriptureText,
          centralIdea: draft.centralIdea,
          targetMinutes: draft.targetMinutes,
          audience: draft.audience,
          draft: combinedDraft,
          task: aiTask,
          customQuestion: aiQuestion.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { content?: string; error?: string };
      if (!res.ok || !data.content) {
        throw new Error(data.error || 'Erreur de réponse IA.');
      }
      setDraft((prev) => ({ ...prev, aiSuggestions: data.content }));
      if (selectedId) {
        await updateSermonAiSuggestions(selectedId, data.content);
      }
      showToast('Proposition IA prête à relire et vérifier.');
    } catch (err) {
      showToast(formatClientAiError(err, language));
    } finally {
      setAiLoading(false);
    }
  };

  const handleExportMarkdown = () => {
    const md = [
      `# ${draft.title || 'Prédication'}`,
      draft.scriptureRef ? `**Passage :** ${draft.scriptureRef}` : '',
      draft.date ? `**Date :** ${draft.date}${draft.location ? ` · ${draft.location}` : ''}` : '',
      draft.targetMinutes ? `**Durée prévue :** ${draft.targetMinutes} min` : '',
      draft.centralIdea ? `\n**Idée centrale :** ${draft.centralIdea}` : '',
      draft.scriptureText ? `\n## Texte biblique\n\n> ${draft.scriptureText}` : '',
      draft.introduction ? `\n## Introduction\n\n${draft.introduction}` : '',
      draft.development ? `\n## Développement\n\n${draft.development}` : '',
      draft.illustrations ? `\n## Illustrations\n\n${draft.illustrations}` : '',
      draft.applications ? `\n## Applications\n\n${draft.applications}` : '',
      draft.conclusion ? `\n## Conclusion\n\n${draft.conclusion}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(draft.title || 'predication').toLowerCase().replace(/[^a-z0-9]+/gi, '-')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const pulpitSermon: Sermon = {
    ...draft,
    structuredPoints: JSON.stringify(points),
    id: selectedId || 'preview',
    ownerId: 'local',
    title: draft.title || 'Aperçu de prédication',
  };

  return (
    <div className="min-w-0 max-w-full space-y-5 overflow-x-clip">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <p className="font-sans text-xs uppercase tracking-[0.18em] text-[var(--app-gold)]">
            Préparation & proclamation
          </p>
          <h2 className="mt-1 font-serif text-3xl font-semibold text-[var(--app-ink)]">
            Atelier de prédication
          </h2>
          <p className="mt-1 text-sm text-[var(--app-ink-muted)]">
            Structurez vos points avec versets et illustrations, puis prêchez en mode chaire plein écran.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleNew}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3.5 py-2 text-xs font-medium text-[var(--app-ink)] hover:bg-[var(--app-surface-muted)]"
          >
            <Plus className="h-3.5 w-3.5" />
            Nouveau
          </button>
          <button
            type="button"
            onClick={() => setImportNoteOpen(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3.5 py-2 text-xs font-medium text-[var(--app-ink)] hover:bg-[var(--app-surface-muted)]"
          >
            <Headphones className="h-3.5 w-3.5 text-[var(--app-accent)]" />
            Importer note ({sermonNotes.length})
          </button>
          <button
            type="button"
            onClick={() => setAiOpen((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-gold)]/40 bg-[var(--app-surface-muted)] px-3.5 py-2 text-xs font-medium text-[var(--app-gold)] hover:opacity-90"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Assistant IA
          </button>
          <button
            type="button"
            onClick={() => setPulpitOpen(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--app-accent)] px-4 py-2 text-xs font-medium text-[var(--app-accent-fg)] hover:opacity-90"
          >
            <Presentation className="h-3.5 w-3.5" />
            Mode Chaire
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'Total', value: kpis.total },
          { label: 'Prêchées', value: kpis.preached },
          { label: 'Prêtes', value: kpis.ready },
          { label: 'Brouillons', value: kpis.drafts },
          { label: 'Durée moy.', value: `${kpis.avgMin} min` },
          { label: 'Séries', value: kpis.seriesCount },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-3.5 py-2.5"
          >
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--app-ink-muted)]">
              {item.label}
            </p>
            <p className="mt-0.5 font-serif text-xl font-semibold tabular-nums text-[var(--app-ink)]">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      <div className="grid min-w-0 gap-5 lg:grid-cols-12">
        {/* Left: Sermon Library */}
        <aside className="min-w-0 space-y-3 lg:col-span-3">
          <div className="flex flex-wrap gap-1">
            {(['all', 'draft', 'review', 'ready', 'preached'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                  statusFilter === st
                    ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)]'
                    : 'border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)]'
                }`}
              >
                {st === 'all' ? 'Tous' : SERMON_STATUS_LABELS[st]}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            {filtered.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--app-border-strong)] bg-[var(--app-surface)] p-5 text-center text-xs text-[var(--app-ink-muted)]">
                <Mic className="mx-auto mb-2 h-6 w-6 opacity-40" />
                Aucune prédication dans ce filtre.
              </div>
            ) : (
              filtered.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => openSermon(s)}
                  className={`w-full cursor-pointer rounded-xl border p-3.5 text-left transition ${
                    selectedId === s.id
                      ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)]'
                      : 'border-[var(--app-border)] bg-[var(--app-surface)] hover:border-[var(--app-border-strong)]'
                  }`}
                >
                  <p className="truncate font-serif text-base font-semibold text-[var(--app-ink)]">
                    {s.title}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-[var(--app-gold)]">
                    {s.scriptureRef || 'Sans référence'}
                  </p>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--app-ink-muted)]">
                    <span>{SERMON_STATUS_LABELS[s.status]}</span>
                    <span className="tabular-nums">{s.targetMinutes} min</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </aside>

        {/* Center: Editor */}
        <section
          className={`min-w-0 space-y-4 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-6 ${
            aiOpen ? 'lg:col-span-5' : 'lg:col-span-9'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEAE0] pb-3 dark:border-[#262B33]">
            <input
              type="text"
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              placeholder="Titre de la prédication…"
              className="w-full min-w-0 flex-1 bg-transparent font-serif text-xl font-semibold text-[#1C1917] placeholder:text-[#A49C91] focus:outline-none dark:text-[#F2EFEA] sm:text-2xl"
            />
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleExportMarkdown}
                className="rounded-lg border border-[#DDD6CA] p-2 text-[#57524A] hover:bg-[#F5F1E9] dark:border-[#303640] dark:text-[#B8B2A9]"
                title="Exporter en Markdown"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPrintOpen(true)}
                className="cursor-pointer rounded-lg border border-[#DDD6CA] p-2 text-[#57524A] hover:bg-[#F5F1E9] dark:border-[#303640] dark:text-[#B8B2A9]"
                title="Plein écran / PDF / Image"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPrintOpen(true)}
                className="cursor-pointer rounded-lg border border-[#DDD6CA] p-2 text-[#57524A] hover:bg-[#F5F1E9] dark:border-[#303640] dark:text-[#B8B2A9]"
                title="Imprimer / PDF"
              >
                <Printer className="h-3.5 w-3.5" />
              </button>
              {selectedId && (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="rounded-lg border border-[#DDD6CA] p-2 text-rose-600 hover:bg-rose-50 dark:border-[#303640] dark:hover:bg-rose-950/30"
                  title="Supprimer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#172E4C] disabled:opacity-60 dark:bg-[#7EA6D8] dark:text-[#111316]"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                Enregistrer
              </button>
            </div>
          </div>

          {/* Metadata Grid */}
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
            <label className="text-xs">
              <span className="text-[#6B655D] dark:text-[#A39E96]">Statut</span>
              <select
                value={draft.status}
                onChange={(e) => {
                  const st = e.target.value as SermonStatus;
                  setDraft({ ...draft, status: st });
                  if (selectedId) updateSermonStatus(selectedId, st).catch(() => {});
                }}
                className="mt-1 w-full rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] px-2.5 py-1.5 text-xs dark:border-[#303640] dark:bg-[#111316]"
              >
                {(Object.keys(SERMON_STATUS_LABELS) as SermonStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {SERMON_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs">
              <span className="text-[#6B655D] dark:text-[#A39E96]">Date prévue</span>
              <input
                type="date"
                value={draft.date || ''}
                onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] px-2.5 py-1.5 text-xs dark:border-[#303640] dark:bg-[#111316]"
              />
            </label>
            <label className="text-xs">
              <span className="text-[#6B655D] dark:text-[#A39E96]">Durée cible (min)</span>
              <input
                type="number"
                min={5}
                max={180}
                value={draft.targetMinutes}
                onChange={(e) =>
                  setDraft({ ...draft, targetMinutes: Math.max(5, Math.min(180, Number(e.target.value) || 30)) })
                }
                className="mt-1 w-full rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] px-2.5 py-1.5 text-xs dark:border-[#303640] dark:bg-[#111316]"
              />
            </label>
            <label className="text-xs">
              <span className="text-[#6B655D] dark:text-[#A39E96]">Série / Lieu</span>
              <input
                type="text"
                value={draft.series || ''}
                onChange={(e) => setDraft({ ...draft, series: e.target.value })}
                placeholder="Ex: Série Psaumes"
                className="mt-1 w-full rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] px-2.5 py-1.5 text-xs dark:border-[#303640] dark:bg-[#111316]"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B655D] dark:text-[#A39E96]">Référence biblique principale</span>
                {draft.scriptureRef?.trim() && (
                  <button
                    type="button"
                    onClick={() => dispatchOpenBibleRef({ reference: draft.scriptureRef!.split('·')[0].trim() })}
                    className="cursor-pointer font-semibold text-[var(--app-accent)] hover:underline"
                  >
                    Ouvrir dans la Bible
                  </button>
                )}
              </div>
              <input
                type="text"
                value={draft.scriptureRef || ''}
                onChange={(e) => setDraft({ ...draft, scriptureRef: e.target.value })}
                placeholder="Ex: Jean 15:1-8"
                className="mt-1 w-full rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] px-3 py-2 text-sm dark:border-[#303640] dark:bg-[#111316]"
              />
            </div>
            <label className="text-xs">
              <span className="text-[#6B655D] dark:text-[#A39E96]">Idée centrale (en une phrase)</span>
              <input
                type="text"
                value={draft.centralIdea || ''}
                onChange={(e) => setDraft({ ...draft, centralIdea: e.target.value })}
                placeholder="Le message essentiel que l'assemblée retiendra…"
                className="mt-1 w-full rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] px-3 py-2 text-sm dark:border-[#303640] dark:bg-[#111316]"
              />
            </label>
          </div>

          <div className="block text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[#6B655D] dark:text-[#A39E96]">Texte biblique (affichable en Mode Chaire)</span>
              <button
                type="button"
                onClick={() => setVersePickerOpen(true)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--app-accent)] hover:underline"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Insérer un verset
              </button>
            </div>
            <textarea
              rows={3}
              value={draft.scriptureText || ''}
              onChange={(e) => setDraft({ ...draft, scriptureText: e.target.value })}
              placeholder="Collez ou insérez depuis la Bible…"
              className="mt-1 w-full rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] p-3 text-sm leading-relaxed dark:border-[#303640] dark:bg-[#111316]"
              style={{ fontFamily: 'Lora, Georgia, serif' }}
            />
          </div>

          <label className="block text-xs">
            <span className="text-[#6B655D] dark:text-[#A39E96]">Introduction & accroche</span>
            <textarea
              rows={3}
              value={draft.introduction || ''}
              onChange={(e) => setDraft({ ...draft, introduction: e.target.value })}
              placeholder="Entrée en matière, tension ou question posée…"
              className="mt-1 w-full rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] p-3 text-sm leading-relaxed dark:border-[#303640] dark:bg-[#111316]"
            />
          </label>

          <div className="space-y-1 text-xs">
            <span className="block text-[var(--app-ink-muted)]">
              Développement{' '}
              <span className="opacity-75">(utilisez « ## Titre » pour découper en diapositives en Mode Chaire)</span>
            </span>
            <div>
              <FormattedNoteToolbar
                value={draft.development || ''}
                onChange={(next) => setDraft({ ...draft, development: next })}
                textareaRef={devRef}
                previewMode={devPreview}
                onTogglePreview={() => setDevPreview((v) => !v)}
                onInsertVerse={() => setVersePickerOpen(true)}
              />
              {devPreview ? (
                <div className="min-h-[200px] rounded-b-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-4">
                  {draft.development?.trim() ? (
                    <MarkdownText text={draft.development} />
                  ) : (
                    <p className="text-xs italic text-[var(--app-ink-muted)]">
                      Aucun contenu à prévisualiser.
                    </p>
                  )}
                </div>
              ) : (
                <textarea
                  ref={devRef}
                  rows={8}
                  value={draft.development || ''}
                  onChange={(e) => setDraft({ ...draft, development: e.target.value })}
                  placeholder={'## 1. Premier point\n...\n\n## 2. Deuxième point\n...'}
                  className="w-full rounded-b-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3 text-sm leading-relaxed text-[var(--app-ink)] focus:border-[var(--app-accent)] focus:outline-none"
                />
              )}
            </div>
          </div>

          {/* Structured Points Builder */}
          <div className="space-y-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--app-accent)]">
                  Points structurés ({points.length})
                </p>
                <p className="text-[11px] text-[var(--app-ink-muted)]">
                  Chaque point peut s’appuyer sur un verset et une illustration (biblique ou du quotidien).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPoints((prev) => [...prev, emptyPoint()])}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[var(--app-accent)] px-3 py-1.5 text-xs font-medium text-[var(--app-accent-fg)]"
              >
                <Plus className="h-3.5 w-3.5" />
                Ajouter un point
              </button>
            </div>

            {points.length === 0 ? (
              <p className="py-2 text-center text-xs italic text-[var(--app-ink-muted)]">
                Ajoutez des points structurés pour afficher chaque idée avec son verset et son illustration en Mode Chaire.
              </p>
            ) : (
              <div className="space-y-3">
                {points.map((pt, idx) => (
                  <div
                    key={pt.id}
                    className="space-y-2.5 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3 sm:p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--app-gold)]">
                        Point {idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPoints((prev) => prev.filter((item) => item.id !== pt.id))}
                        className="cursor-pointer rounded p-1 text-[var(--app-ink-muted)] hover:text-rose-600"
                        aria-label="Supprimer ce point"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={pt.title}
                      onChange={(e) => updatePoint(pt.id, { title: e.target.value })}
                      placeholder="Titre du point (ex: Demeurer attaché au cep)"
                      className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-sm font-medium text-[var(--app-ink)]"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={pt.verseRef}
                        onChange={(e) => updatePoint(pt.id, { verseRef: e.target.value })}
                        placeholder="Verset d’appui (ex: Jean 15:5)"
                        className="min-w-0 flex-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-1.5 text-xs text-[var(--app-ink)]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setVersePickerPointId(pt.id);
                          setVersePickerOpen(true);
                        }}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-muted)] px-2.5 py-1.5 text-xs font-medium text-[var(--app-accent)]"
                      >
                        <BookOpen className="h-3 w-3" />
                        Choisir
                      </button>
                    </div>
                    {pt.verseText && (
                      <textarea
                        rows={2}
                        value={pt.verseText}
                        onChange={(e) => updatePoint(pt.id, { verseText: e.target.value })}
                        className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-1.5 font-serif text-xs italic text-[var(--app-ink)]"
                      />
                    )}
                    <textarea
                      rows={3}
                      value={pt.content}
                      onChange={(e) => updatePoint(pt.id, { content: e.target.value })}
                      placeholder="Explication et développement de ce point…"
                      className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-xs leading-relaxed text-[var(--app-ink)]"
                    />
                    <div className="space-y-1.5 rounded-lg border border-dashed border-[var(--app-gold)]/40 bg-[var(--app-surface-muted)]/60 p-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--app-gold)]">
                          <Lightbulb className="h-3 w-3" />
                          Illustration de ce point
                        </span>
                        <div className="inline-flex overflow-hidden rounded-md border border-[var(--app-border)] text-[10px]">
                          {(['bible', 'quotidien'] as const).map((tp) => (
                            <button
                              key={tp}
                              type="button"
                              onClick={() => updatePoint(pt.id, { illustrationType: tp })}
                              className={`cursor-pointer px-2 py-0.5 font-medium ${
                                pt.illustrationType === tp
                                  ? 'bg-[var(--app-gold)] text-white'
                                  : 'bg-[var(--app-surface)] text-[var(--app-ink-muted)]'
                              }`}
                            >
                              {tp === 'bible' ? 'Biblique' : 'Quotidien'}
                            </button>
                          ))}
                        </div>
                      </div>
                      <textarea
                        rows={2}
                        value={pt.illustration}
                        onChange={(e) => updatePoint(pt.id, { illustration: e.target.value })}
                        placeholder={
                          pt.illustrationType === 'bible'
                            ? 'Ex: L’histoire de Pierre marchant sur l’eau…'
                            : 'Ex: Une image vécue au travail ou en famille…'
                        }
                        className="w-full rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1.5 text-xs text-[var(--app-ink)]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Standalone Illustrations & Exemples Block */}
          <div className="space-y-2 rounded-xl border border-[var(--app-gold)]/35 bg-[var(--app-surface-muted)] p-3.5 sm:p-4">
            <div className="flex items-center gap-1.5">
              <Lightbulb className="h-4 w-4 text-[var(--app-gold)]" />
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--app-gold)]">
                Illustrations & exemples (bloc dédié)
              </span>
            </div>
            <p className="text-[11px] text-[var(--app-ink-muted)]">
              Rassemblez ici vos anecdotes, métaphores, témoignages et exemples bibliques ou du quotidien.
            </p>
            <textarea
              rows={4}
              value={draft.illustrations || ''}
              onChange={(e) => setDraft({ ...draft, illustrations: e.target.value })}
              placeholder="Notez vos illustrations transversales ou témoignages marquants…"
              className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] p-3 text-sm leading-relaxed text-[var(--app-ink)]"
            />
          </div>

          <label className="block text-xs">
            <span className="text-[var(--app-ink-muted)]">Applications concrètes</span>
            <textarea
              rows={4}
              value={draft.applications || ''}
              onChange={(e) => setDraft({ ...draft, applications: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] p-3 text-sm leading-relaxed text-[var(--app-ink)]"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="text-[#6B655D] dark:text-[#A39E96]">Conclusion & appel</span>
              <textarea
                rows={3}
                value={draft.conclusion || ''}
                onChange={(e) => setDraft({ ...draft, conclusion: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] p-3 text-sm leading-relaxed dark:border-[#303640] dark:bg-[#111316]"
              />
            </label>
            <label className="block text-xs">
              <span className="text-[#6B655D] dark:text-[#A39E96]">Repères privés de chaire (non imprimés)</span>
              <textarea
                rows={3}
                value={draft.pulpitNotes || ''}
                onChange={(e) => setDraft({ ...draft, pulpitNotes: e.target.value })}
                placeholder="Pauses, ton de voix, versets secondaires…"
                className="mt-1 w-full rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] p-3 text-sm leading-relaxed dark:border-[#303640] dark:bg-[#111316]"
              />
            </label>
          </div>
        </section>

        {/* Right: AI Preaching Assistant Drawer */}
        {aiOpen && (
          <aside className="space-y-4 rounded-2xl border border-[#8B6D3B]/35 bg-[#FBF7EE] p-5 dark:border-[#C4A56E]/30 dark:bg-[#1D1A15] lg:col-span-4">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.15em] text-[#8B6D3B] dark:text-[#C4A56E]">
                <Sparkles className="h-3.5 w-3.5" />
                Assistant de préparation
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-[#6F5F4B] dark:text-[#B9A78A]">
                Propose des pistes de travail à vérifier dans les Écritures et à porter dans la prière.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {SERMON_AI_TASKS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAiTask(t.id)}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                    aiTask === t.id
                      ? 'border-[#8B6D3B] bg-[#8B6D3B] text-white dark:border-[#C4A56E] dark:bg-[#C4A56E] dark:text-[#171410]'
                      : 'border-[#DFD4BC] bg-white/80 text-[#5C4C35] dark:border-[#3A3327] dark:bg-[#252119] dark:text-[#D5C3A1]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <textarea
              rows={2}
              value={aiQuestion}
              onChange={(e) => setAiQuestion(e.target.value)}
              placeholder="Précision facultative (auditoire, angle, difficulté du texte…)"
              className="w-full rounded-lg border border-[#DFD4BC] bg-white p-2.5 text-xs focus:border-[#8B6D3B] focus:outline-none dark:border-[#3A3327] dark:bg-[#14120E]"
            />

            <button
              type="button"
              onClick={handleAiAssist}
              disabled={aiLoading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#8B6D3B] px-4 py-2 text-xs font-medium text-white hover:bg-[#755A2F] disabled:opacity-60 dark:bg-[#C4A56E] dark:text-[#171410]"
            >
              {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              Générer des pistes
            </button>

            {draft.aiSuggestions && (
              <div className="space-y-3 border-t border-[var(--app-border)] pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--app-ink-muted)]">
                    Suggestions IA
                  </span>
                  <TypographyPopoverButton compact />
                </div>
                <div className="max-h-96 overflow-y-auto rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3.5 pr-3">
                  <MarkdownText text={draft.aiSuggestions} compact />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setDraft((prev) => ({
                        ...prev,
                        development: prev.development
                          ? `${prev.development}\n\n${prev.aiSuggestions}`
                          : prev.aiSuggestions || '',
                      }));
                      showToast('Inséré dans le Développement.');
                    }}
                    className="rounded-md border border-[#8B6D3B]/40 px-2.5 py-1 text-[11px] font-medium hover:bg-[#8B6D3B]/10"
                  >
                    + Développement
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraft((prev) => ({
                        ...prev,
                        illustrations: prev.illustrations
                          ? `${prev.illustrations}\n\n${prev.aiSuggestions}`
                          : prev.aiSuggestions || '',
                      }));
                      showToast('Inséré dans Illustrations.');
                    }}
                    className="rounded-md border border-[#8B6D3B]/40 px-2.5 py-1 text-[11px] font-medium hover:bg-[#8B6D3B]/10"
                  >
                    + Illustrations
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraft((prev) => ({
                        ...prev,
                        applications: prev.applications
                          ? `${prev.applications}\n\n${prev.aiSuggestions}`
                          : prev.aiSuggestions || '',
                      }));
                      showToast('Inséré dans Applications.');
                    }}
                    className="rounded-md border border-[#8B6D3B]/40 px-2.5 py-1 text-[11px] font-medium hover:bg-[#8B6D3B]/10"
                  >
                    + Applications
                  </button>
                </div>
                <AiContentActions
                  compact
                  title={draft.title.trim() || draft.scriptureRef || 'Pistes de prédication IA'}
                  sourceLabel="Atelier de prédication IA"
                  content={draft.aiSuggestions}
                  excludeTargets={['preaching']}
                />
              </div>
            )}
          </aside>
        )}
      </div>

      {pulpitOpen && (
        <PulpitMode sermon={pulpitSermon} onClose={() => setPulpitOpen(false)} />
      )}
      {importNoteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-3 sm:items-center"
          onClick={() => setImportNoteOpen(false)}
        >
          <div
            className="flex max-h-[82vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--app-border)] px-4 py-3">
              <div>
                <h3 className="font-serif text-lg font-semibold text-[var(--app-ink)]">
                  Importer une note de sermon
                </h3>
                <p className="text-[11px] text-[var(--app-ink-muted)]">
                  Choisissez une note classique ou structurée pour démarrer cette prédication.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportNoteOpen(false)}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {sermonNotes.length === 0 ? (
                <p className="py-8 text-center text-xs text-[var(--app-ink-muted)]">
                  Aucune note de sermon enregistrée pour le moment.
                </p>
              ) : (
                sermonNotes.map((sn) => (
                  <button
                    key={sn.id}
                    type="button"
                    onClick={() => handleImportSavedSermonNote(sn)}
                    className="w-full cursor-pointer rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3 text-left transition hover:border-[var(--app-accent)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate font-serif text-base font-semibold text-[var(--app-ink)]">
                        {sn.title}
                      </p>
                      {sn.noteType === 'structured' && (
                        <span className="shrink-0 rounded bg-[var(--app-accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--app-accent)]">
                          Structurée
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-[var(--app-ink-muted)]">
                      {[sn.speaker, sn.scriptureRef, sn.date].filter(Boolean).join(' · ')}
                    </p>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
      <BibleVersePickerModal
        open={versePickerOpen}
        onClose={() => {
          setVersePickerOpen(false);
          setVersePickerPointId(null);
        }}
        title={
          versePickerPointId
            ? 'Choisir un verset d’appui pour ce point'
            : 'Insérer un passage dans la prédication'
        }
        onSelect={(h) => {
          if (versePickerPointId) {
            updatePoint(versePickerPointId, {
              verseRef: h.reference,
              verseText: h.text,
            });
            setVersePickerPointId(null);
          } else {
            const snippet = formatVerseInsertSnippet(h);
            setDraft((prev) => ({
              ...prev,
              scriptureRef: prev.scriptureRef ? `${prev.scriptureRef} · ${h.reference}` : h.reference,
              scriptureText: prev.scriptureText
                ? `${prev.scriptureText}\n\n${snippet}`
                : snippet,
            }));
          }
        }}
      />
      <NoteFullscreenPrintModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        doc={{
          title: draft.title || 'Prédication',
          subtitle: [draft.series, draft.location, draft.audience].filter(Boolean).join(' · ') || 'Atelier de prédication',
          categoryLabel: 'Prédication',
          dateLabel: draft.date ? formatFrenchDate(draft.date) : undefined,
          metadata: draft.scriptureRef ? [{ label: 'Référence', value: draft.scriptureRef }] : undefined,
          sections: [
            ...(draft.scriptureText
              ? [{ heading: 'Texte biblique', content: draft.scriptureText, isQuote: true }]
              : []),
            ...(draft.centralIdea ? [{ heading: 'Idée centrale', content: draft.centralIdea }] : []),
            ...(draft.introduction ? [{ heading: 'Introduction', content: draft.introduction }] : []),
            ...(draft.development ? [{ heading: 'Développement', content: draft.development }] : []),
            ...(draft.structuredPoints
              ? (() => {
                  const pts = parsePoints(draft.structuredPoints);
                  return [
                    {
                      heading: 'Plan / Points',
                      content:
                        pts.length > 0
                          ? pts
                              .map(
                                (p, i) =>
                                  `### ${i + 1}. ${p.title || 'Point'}${p.verseRef ? ` (${p.verseRef})` : ''}\n${p.verseText ? `> ${p.verseText}\n` : ''}${p.content || ''}${p.illustration ? `\n\n*Illustration :* ${p.illustration}` : ''}`
                              )
                              .join('\n\n')
                          : draft.structuredPoints,
                    },
                  ];
                })()
              : []),
            ...(draft.illustrations ? [{ heading: 'Illustrations', content: draft.illustrations }] : []),
            ...(draft.applications ? [{ heading: 'Applications', content: draft.applications }] : []),
            ...(draft.conclusion ? [{ heading: 'Conclusion', content: draft.conclusion }] : []),
          ],
        }}
      />
    </div>
  );
}

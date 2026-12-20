import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Download,
  Loader2,
  Mic,
  Plus,
  Presentation,
  Printer,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { BibleVersePickerModal } from '../components/BibleVersePickerModal';
import {
  FormattedNoteToolbar,
  TypographyPopoverButton,
} from '../components/FormattedNoteToolbar';
import { MarkdownText } from '../components/MarkdownText';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiUrl } from '../lib/api';
import { SERMON_AI_TASKS, SERMON_STATUS_LABELS, todayIso } from '../lib/constants';
import { PulpitMode } from './PulpitMode';
import type { Sermon, SermonAiTask, SermonStatus, VerseHandoff } from '../lib/types';

interface PreachingViewProps {
  pendingVerse?: VerseHandoff | null;
  onConsumePendingVerse?: () => void;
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
  };
}

export function PreachingView({ pendingVerse, onConsumePendingVerse }: PreachingViewProps) {
  const {
    sermons,
    saveSermon,
    updateSermonStatus,
    updateSermonAiSuggestions,
    removeSermon,
    showToast,
  } = useWorkspace();

  const [statusFilter, setStatusFilter] = useState<'all' | SermonStatus>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [pulpitOpen, setPulpitOpen] = useState(false);
  const [versePickerOpen, setVersePickerOpen] = useState(false);
  const [devPreview, setDevPreview] = useState(false);
  const devRef = useRef<HTMLTextAreaElement | null>(null);

  // AI panel state
  const [aiOpen, setAiOpen] = useState(false);
  const [aiTask, setAiTask] = useState<SermonAiTask>('outline');
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  // Consume Bible handoff into a new or current sermon
  useEffect(() => {
    if (!pendingVerse) return;
    setSelectedId(null);
    setDraft({
      ...emptyDraft(),
      title: `Méditation sur ${pendingVerse.reference}`,
      scriptureRef: `${pendingVerse.reference}${pendingVerse.versionName ? ` (${pendingVerse.versionName})` : ''}`,
      scriptureText: pendingVerse.text,
    });
    showToast(`Passage ${pendingVerse.reference} importé dans l'atelier.`);
    onConsumePendingVerse?.();
  }, [pendingVerse, onConsumePendingVerse, showToast]);

  const filtered = sermons.filter((s) =>
    statusFilter === 'all' ? true : s.status === statusFilter
  );

  const openSermon = (s: Sermon) => {
    setSelectedId(s.id);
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
    });
  };

  const handleNew = () => {
    setSelectedId(null);
    setDraft(emptyDraft());
  };

  const handleSave = async () => {
    if (!draft.title.trim()) {
      showToast('Veuillez donner un titre à votre prédication.');
      return;
    }
    setSaving(true);
    try {
      const id = await saveSermon(draft, selectedId || undefined);
      setSelectedId(id);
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
      showToast(err instanceof Error ? err.message : 'Erreur lors de la génération IA.');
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
    id: selectedId || 'preview',
    ownerId: 'local',
    title: draft.title || 'Aperçu de prédication',
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="font-sans text-xs uppercase tracking-[0.18em] text-[#8B6D3B] dark:text-[#C4A56E]">
            Préparation & proclamation
          </p>
          <h2 className="mt-1 font-serif text-3xl font-semibold text-[#1C1917] dark:text-[#F2EFEA]">
            Atelier de prédication
          </h2>
          <p className="mt-1 text-sm text-[#6B655D] dark:text-[#A39E96]">
            Structurez vos messages avec l’aide d’un assistant d’étude IA humble, puis prêchez en mode chaire plein écran.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleNew}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6CA] bg-white px-3.5 py-2 text-xs font-medium hover:bg-[#F5F1E9] dark:border-[#303640] dark:bg-[#191C21] dark:hover:bg-[#232831]"
          >
            <Plus className="h-3.5 w-3.5" />
            Nouveau
          </button>
          <button
            type="button"
            onClick={() => setAiOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#8B6D3B]/40 bg-[#FBF6EC] px-3.5 py-2 text-xs font-medium text-[#6F5327] hover:bg-[#F2E7CF] dark:border-[#C4A56E]/35 dark:bg-[#231F17] dark:text-[#DEC28F]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Assistant IA
          </button>
          <button
            type="button"
            onClick={() => setPulpitOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-medium text-white hover:bg-[#172E4C] dark:bg-[#7EA6D8] dark:text-[#111316]"
          >
            <Presentation className="h-3.5 w-3.5" />
            Mode Chaire
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Sermon Library */}
        <aside className="space-y-3 lg:col-span-3">
          <div className="flex flex-wrap gap-1">
            {(['all', 'draft', 'review', 'ready', 'preached'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                  statusFilter === st
                    ? 'bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316]'
                    : 'bg-white text-[#6B655D] hover:bg-[#F2EDE4] dark:bg-[#191C21] dark:text-[#A39E96]'
                }`}
              >
                {st === 'all' ? 'Tous' : SERMON_STATUS_LABELS[st]}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            {filtered.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D6CFC3] bg-white p-5 text-center text-xs text-[#7A746B] dark:border-[#343B46] dark:bg-[#191C21]">
                <Mic className="mx-auto mb-2 h-6 w-6 opacity-40" />
                Aucune prédication dans ce filtre.
              </div>
            ) : (
              filtered.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => openSermon(s)}
                  className={`w-full rounded-xl border p-3.5 text-left transition ${
                    selectedId === s.id
                      ? 'border-[#1E3A5F] bg-[#1E3A5F]/6 dark:border-[#7EA6D8] dark:bg-[#7EA6D8]/12'
                      : 'border-[#E4DFD6] bg-white hover:border-[#C9C1B4] dark:border-[#2A2F38] dark:bg-[#191C21]'
                  }`}
                >
                  <p className="truncate font-serif text-base font-semibold text-[#1C1917] dark:text-[#F2EFEA]">
                    {s.title}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-[#8B6D3B] dark:text-[#C4A56E]">
                    {s.scriptureRef || 'Sans référence'}
                  </p>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-[#7A746B] dark:text-[#969087]">
                    <span>{SERMON_STATUS_LABELS[s.status]}</span>
                    <span>{s.targetMinutes} min</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </aside>

        {/* Center: Editor */}
        <section
          className={`space-y-4 rounded-2xl border border-[#E4DFD6] bg-white p-5 dark:border-[#2A2F38] dark:bg-[#191C21] sm:p-6 ${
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
                onClick={() => window.print()}
                className="rounded-lg border border-[#DDD6CA] p-2 text-[#57524A] hover:bg-[#F5F1E9] dark:border-[#303640] dark:text-[#B8B2A9]"
                title="Imprimer"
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
            <label className="text-xs">
              <span className="text-[#6B655D] dark:text-[#A39E96]">Référence biblique principale</span>
              <input
                type="text"
                value={draft.scriptureRef || ''}
                onChange={(e) => setDraft({ ...draft, scriptureRef: e.target.value })}
                placeholder="Ex: Jean 15:1-8"
                className="mt-1 w-full rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] px-3 py-2 text-sm dark:border-[#303640] dark:bg-[#111316]"
              />
            </label>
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

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="text-[#6B655D] dark:text-[#A39E96]">Illustrations & exemples</span>
              <textarea
                rows={4}
                value={draft.illustrations || ''}
                onChange={(e) => setDraft({ ...draft, illustrations: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] p-3 text-sm leading-relaxed dark:border-[#303640] dark:bg-[#111316]"
              />
            </label>
            <label className="block text-xs">
              <span className="text-[#6B655D] dark:text-[#A39E96]">Applications concrètes</span>
              <textarea
                rows={4}
                value={draft.applications || ''}
                onChange={(e) => setDraft({ ...draft, applications: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#DDD6CA] bg-[#FBF9F5] p-3 text-sm leading-relaxed dark:border-[#303640] dark:bg-[#111316]"
              />
            </label>
          </div>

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
              </div>
            )}
          </aside>
        )}
      </div>

      {pulpitOpen && (
        <PulpitMode sermon={pulpitSermon} onClose={() => setPulpitOpen(false)} />
      )}
      <BibleVersePickerModal
        open={versePickerOpen}
        onClose={() => setVersePickerOpen(false)}
        title="Insérer un passage dans la prédication"
        onSelect={(h) =>
          setDraft((prev) => ({
            ...prev,
            scriptureRef: prev.scriptureRef ? `${prev.scriptureRef} · ${h.reference}` : h.reference,
            scriptureText: prev.scriptureText
              ? `${prev.scriptureText}\n\n${h.reference} — ${h.text}`
              : `${h.reference} — ${h.text}`,
          }))
        }
      />
    </div>
  );
}

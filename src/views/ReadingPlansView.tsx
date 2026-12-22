import { useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  Flame,
  PenLine,
  Plus,
  Sparkles,
  Trash2,
  Trophy,
  Volume2,
  X,
} from 'lucide-react';
import { AiReadingPlanWizard } from '../components/AiReadingPlanWizard';
import { BibleAudioBar } from '../components/BibleAudioBar';
import { BibleStudySheet } from '../components/BibleStudySheet';
import { useWorkspace } from '../context/WorkspaceContext';
import { CANONICAL_BOOKS, loadBibleData } from '../lib/bible';
import {
  buildCustomReadingPlan,
  computeReadingStreak,
  getPresetReadingPlans,
  loadReadingPlanProgress,
  saveReadingPlanProgress,
  togglePlanDay,
  type ReadingPlan,
  type ReadingPlanDay,
  type ReadingPlanProgress,
} from '../lib/readingPlans';
import type { ParsedBibleVerse } from '../lib/types';

const HIDE_COMPLETED_KEY = 'ese_hide_completed_plans_v1';
const DAY_NOTES_KEY = 'ese_reading_plan_notes_v1';

function loadDayNotes(): Record<string, string> {
  try {
    const raw = localStorage.getItem(DAY_NOTES_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveDayNotes(map: Record<string, string>): void {
  try {
    localStorage.setItem(DAY_NOTES_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

interface ReadingPlansViewProps {
  onOpenPassage: (bookNumber: number, chapter: number) => void;
}

export function ReadingPlansView({ onOpenPassage }: ReadingPlansViewProps) {
  const { bibles, showToast } = useWorkspace();
  const presets = useMemo(() => getPresetReadingPlans(), []);
  const [progress, setProgress] = useState<ReadingPlanProgress>(() => loadReadingPlanProgress());
  const [showAiWizard, setShowAiWizard] = useState(false);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customBook, setCustomBook] = useState(500); // Jean
  const [customDays, setCustomDays] = useState(21);
  const [viewFilter, setViewFilter] = useState<'all' | 'todo' | 'done'>('all');
  const [hideCompleted, setHideCompleted] = useState<boolean>(() => {
    try {
      return localStorage.getItem(HIDE_COMPLETED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [studyDay, setStudyDay] = useState<ReadingPlanDay | null>(null);
  const [previewVerses, setPreviewVerses] = useState<ParsedBibleVerse[]>([]);
  const [previewBookName, setPreviewBookName] = useState('');
  const [previewLang, setPreviewLang] = useState<string>('fr');
  const [previewAudioOpen, setPreviewAudioOpen] = useState(false);
  const [speakingVerse, setSpeakingVerse] = useState<number | null>(null);
  const [dayNotes, setDayNotes] = useState<Record<string, string>>(() => loadDayNotes());

  const allPlans = useMemo(
    () => [...presets, ...progress.customPlans],
    [presets, progress.customPlans]
  );

  const completedPlanIds = useMemo(() => {
    const s = new Set<string>();
    for (const p of allPlans) {
      const done = (progress.completedDaysByPlan[p.id] || []).length;
      if (done >= p.durationDays && p.durationDays > 0) s.add(p.id);
    }
    return s;
  }, [allPlans, progress.completedDaysByPlan]);

  const displayedPlans = useMemo(
    () => (hideCompleted ? allPlans.filter((p) => !completedPlanIds.has(p.id)) : allPlans),
    [allPlans, hideCompleted, completedPlanIds]
  );

  const toggleHideCompleted = () => {
    setHideCompleted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(HIDE_COMPLETED_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const openStudyForDay = async (dayObj: ReadingPlanDay) => {
    setStudyDay(dayObj);
    setPreviewVerses([]);
    setPreviewAudioOpen(false);
    setSpeakingVerse(null);
    const first = dayObj.passages[0];
    if (!first) return;
    setPreviewBookName(first.label.replace(/\s+\d+$/, ''));
    const favBible = bibles.find((b) => b.isFavorite) || bibles[0];
    if (!favBible) return;
    setPreviewLang(favBible.language || 'fr');
    try {
      const loaded = await loadBibleData(favBible.id);
      if (loaded) {
        const bk = loaded.books.find((b) => b.bookNumber === first.bookNumber);
        if (bk) setPreviewBookName(bk.longName);
        const verses = loaded.verses.filter(
          (v) => v.bookNumber === first.bookNumber && v.chapter === first.chapter
        );
        setPreviewVerses(verses);
      }
    } catch {
      // keep preview empty gracefully
    }
  };

  const noteKeyFor = (planId: string, day: number) => `${planId}__d${day}`;

  const handleUpdateDayNote = (planId: string, day: number, value: string) => {
    const key = noteKeyFor(planId, day);
    setDayNotes((prev) => {
      const next = { ...prev, [key]: value };
      saveDayNotes(next);
      return next;
    });
  };

  const activePlan = useMemo(
    () => allPlans.find((p) => p.id === progress.activePlanId) || allPlans[0],
    [allPlans, progress.activePlanId]
  );

  const completedSet = useMemo(
    () => new Set(progress.completedDaysByPlan[activePlan.id] || []),
    [progress.completedDaysByPlan, activePlan.id]
  );

  const streak = useMemo(() => computeReadingStreak(progress.checkDates), [progress.checkDates]);
  const completedCount = completedSet.size;
  const pct = Math.round((completedCount / Math.max(1, activePlan.durationDays)) * 100);
  const chaptersRead = useMemo(() => {
    let total = 0;
    for (const d of activePlan.days) {
      if (completedSet.has(d.day)) total += d.passages.length;
    }
    return total;
  }, [activePlan.days, completedSet]);

  const nextUnreadDay = useMemo(
    () => activePlan.days.find((d) => !completedSet.has(d.day)) || activePlan.days[0],
    [activePlan.days, completedSet]
  );

  const visibleDays = useMemo(() => {
    const filtered = activePlan.days.filter((d) => {
      if (viewFilter === 'done') return completedSet.has(d.day);
      if (viewFilter === 'todo') return !completedSet.has(d.day);
      return true;
    });
    return filtered.slice(0, 90);
  }, [activePlan.days, completedSet, viewFilter]);

  const selectPlan = (planId: string) => {
    const next = { ...progress, activePlanId: planId };
    setProgress(next);
    saveReadingPlanProgress(next);
  };

  const handleToggleDay = (day: number) => {
    setProgress((prev) => togglePlanDay(prev, activePlan.id, day));
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const newPlan = buildCustomReadingPlan(customName, customBook, customDays);
    const next: ReadingPlanProgress = {
      ...progress,
      activePlanId: newPlan.id,
      customPlans: [...progress.customPlans, newPlan],
    };
    setProgress(next);
    saveReadingPlanProgress(next);
    setCustomName('');
    setShowCustomModal(false);
  };

  const handleDeleteCustom = (planId: string) => {
    const remaining = progress.customPlans.filter((p) => p.id !== planId);
    const next: ReadingPlanProgress = {
      ...progress,
      activePlanId: progress.activePlanId === planId ? presets[0].id : progress.activePlanId,
      customPlans: remaining,
    };
    setProgress(next);
    saveReadingPlanProgress(next);
  };

  const handleAiPlanCreated = (newPlan: ReadingPlan, usedFallback: boolean) => {
    const next: ReadingPlanProgress = {
      ...progress,
      activePlanId: newPlan.id,
      customPlans: [newPlan, ...progress.customPlans],
    };
    setProgress(next);
    saveReadingPlanProgress(next);
    showToast(
      usedFallback
        ? `Plan « ${newPlan.name} » créé (sélection biblique hors ligne).`
        : `Plan IA « ${newPlan.name} » créé avec succès.`
    );
  };

  return (
    <div className="min-w-0 max-w-full space-y-5 pb-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-[var(--app-gold)]">
            Discipline & constance
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-[var(--app-ink)] sm:text-4xl">
            Plans de lecture biblique
          </h1>
          <p className="mt-1 text-xs text-[var(--app-ink-muted)] sm:text-sm">
            Suivez votre parcours jour après jour avec ouverture directe dans la Bible et série de fidélité.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowAiWizard(true)}
            className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#C46B20] px-4 text-xs font-semibold text-white shadow-xs hover:bg-[#AA5A18]"
          >
            <Sparkles className="h-4 w-4" />
            Plan assisté IA
          </button>
          <button
            type="button"
            onClick={() => setShowCustomModal(true)}
            className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-3.5 text-xs font-medium text-[var(--app-ink)] hover:border-[var(--app-border-strong)]"
          >
            <Plus className="h-4 w-4" />
            Par livre
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4">
          <div className="flex items-center gap-2 text-[11px] font-medium text-[var(--app-ink-muted)]">
            <Trophy className="h-3.5 w-3.5 text-[var(--app-gold)]" />
            Progression
          </div>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {pct}%
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--app-surface-muted)]">
            <div className="h-full rounded-full bg-[var(--app-accent)] transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4">
          <div className="flex items-center gap-2 text-[11px] font-medium text-[var(--app-ink-muted)]">
            <Flame className="h-3.5 w-3.5 text-[var(--app-gold)]" />
            Série active
          </div>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {streak} j
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--app-ink-muted)]">Jours consécutifs</p>
        </div>
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4">
          <div className="flex items-center gap-2 text-[11px] font-medium text-[var(--app-ink-muted)]">
            <CalendarDays className="h-3.5 w-3.5 text-[var(--app-accent)]" />
            Jours accomplis
          </div>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {completedCount}/{activePlan.durationDays}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--app-ink-muted)]">Sur ce plan</p>
        </div>
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4">
          <div className="flex items-center gap-2 text-[11px] font-medium text-[var(--app-ink-muted)]">
            <BookOpen className="h-3.5 w-3.5 text-[var(--app-accent)]" />
            Chapitres lus
          </div>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {chaptersRead}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--app-ink-muted)]">Validés</p>
        </div>
      </div>

      {/* Plan Selector Header + Hide Completed Toggle */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--app-ink-muted)]">
            Mes parcours ({displayedPlans.length}/{allPlans.length})
          </p>
          <button
            type="button"
            onClick={toggleHideCompleted}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition ${
              hideCompleted
                ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                : 'border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)]'
            }`}
          >
            {hideCompleted ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            {hideCompleted
              ? `Voir terminés (${completedPlanIds.size})`
              : `Masquer terminés${completedPlanIds.size > 0 ? ` (${completedPlanIds.size})` : ''}`}
          </button>
        </div>

        {displayedPlans.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--app-border)] bg-[var(--app-surface)] p-6 text-center text-xs text-[var(--app-ink-muted)]">
            Tous vos plans affichés sont terminés ! Cliquez sur « Voir terminés » ou créez un nouveau plan IA.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {displayedPlans.map((p) => {
              const isSelected = p.id === activePlan.id;
              const done = (progress.completedDaysByPlan[p.id] || []).length;
              const pPct = Math.round((done / Math.max(1, p.durationDays)) * 100);
              const isFinished = done >= p.durationDays;
              return (
                <div
                  key={p.id}
                  onClick={() => selectPlan(p.id)}
                  className={`min-w-0 cursor-pointer rounded-xl border p-3.5 transition ${
                    isSelected
                      ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)]'
                      : 'border-[var(--app-border)] bg-[var(--app-surface)] hover:border-[var(--app-border-strong)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate font-serif text-base font-semibold text-[var(--app-ink)]">
                      {p.name}
                    </p>
                    {p.isCustom && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteCustom(p.id);
                        }}
                        className="shrink-0 cursor-pointer text-[var(--app-ink-muted)] hover:text-rose-600"
                        aria-label="Supprimer le plan"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] text-[var(--app-ink-muted)]">
                    {p.description}
                  </p>
                  <div className="mt-2.5 flex items-center justify-between text-[11px] font-medium tabular-nums text-[var(--app-ink)]">
                    <span>
                      {done}/{p.durationDays} jours{isFinished ? ' ✓' : ''}
                    </span>
                    <span className={isFinished ? 'text-emerald-600' : 'text-[var(--app-gold)]'}>
                      {pPct}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Today's Recommended Reading */}
      {nextUnreadDay && (
        <div className="flex flex-col gap-3 rounded-2xl border border-[var(--app-gold)]/40 bg-[var(--app-surface)] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--app-gold)]">
              Prochaine lecture recommandée · Jour {nextUnreadDay.day}
            </p>
            <h2 className="mt-0.5 truncate font-serif text-2xl font-semibold text-[var(--app-ink)]">
              {nextUnreadDay.title}
            </h2>
            {nextUnreadDay.note && (
              <p className="mt-1 text-xs leading-relaxed text-[var(--app-ink-muted)]">
                {nextUnreadDay.note}
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openStudyForDay(nextUnreadDay)}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg bg-[#9A4D0D] px-4 text-xs font-semibold text-white shadow-xs hover:bg-[#7F3F09]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Étudier ce jour
            </button>
            {nextUnreadDay.passages[0] && (
              <button
                type="button"
                onClick={() =>
                  onOpenPassage(
                    nextUnreadDay.passages[0].bookNumber,
                    nextUnreadDay.passages[0].chapter
                  )
                }
                className="app-accent-btn inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg px-4 text-xs font-medium"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Lire
              </button>
            )}
            <button
              type="button"
              onClick={() => handleToggleDay(nextUnreadDay.day)}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3.5 text-xs font-medium text-[var(--app-ink)]"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              Marquer lu
            </button>
          </div>
        </div>
      )}

      {/* Checklist Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-muted)] p-1 text-xs">
          {([
            ['all', 'Tous'],
            ['todo', 'À lire'],
            ['done', 'Lus'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setViewFilter(id)}
              className={`cursor-pointer rounded-md px-3 py-1 font-medium ${
                viewFilter === id
                  ? 'bg-[var(--app-surface)] text-[var(--app-ink)]'
                  : 'text-[var(--app-ink-muted)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-[var(--app-ink-muted)]">
          Affichage des {visibleDays.length} premiers jours
        </span>
      </div>

      {/* Day-by-Day Checklist */}
      <div className="divide-y divide-[var(--app-border)] overflow-hidden rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)]">
        {visibleDays.map((d) => {
          const isDone = completedSet.has(d.day);
          return (
            <div
              key={d.day}
              className={`flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${
                isDone ? 'opacity-65' : ''
              }`}
            >
              <button
                type="button"
                onClick={() => handleToggleDay(d.day)}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
              >
                {isDone ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                ) : (
                  <Circle className="h-5 w-5 shrink-0 text-[var(--app-border-strong)]" />
                )}
                <div className="min-w-0">
                  <p className={`text-sm font-medium text-[var(--app-ink)] ${isDone ? 'line-through' : ''}`}>
                    <span className="mr-1.5 text-xs font-semibold tabular-nums text-[var(--app-gold)]">
                      J{d.day}
                    </span>
                    {d.title}
                  </p>
                  {d.note && (
                    <p className="mt-0.5 text-[11px] leading-snug text-[var(--app-ink-muted)]">
                      {d.note}
                    </p>
                  )}
                </div>
              </button>

              <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-8 sm:pl-0">
                <button
                  type="button"
                  onClick={() => openStudyForDay(d)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[#9A4D0D]/12 px-2.5 py-1 text-[11px] font-semibold text-[#9A4D0D] hover:bg-[#9A4D0D]/22 dark:bg-[#9A4D0D]/25 dark:text-[#F0C896]"
                >
                  <Sparkles className="h-3 w-3" />
                  Étude
                </button>
                {d.passages.slice(0, 3).map((psg) => (
                  <button
                    key={`${d.day}-${psg.bookNumber}-${psg.chapter}`}
                    type="button"
                    onClick={() => onOpenPassage(psg.bookNumber, psg.chapter)}
                    className="cursor-pointer rounded-md border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--app-accent)] hover:border-[var(--app-accent)]"
                  >
                    {psg.label}
                  </button>
                ))}
                {d.passages.length > 3 && (
                  <span className="self-center text-[11px] text-[var(--app-ink-muted)]">
                    +{d.passages.length - 3}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Custom Plan Modal */}
      {showCustomModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setShowCustomModal(false)}
        >
          <form
            onSubmit={handleCreateCustom}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-2xl font-semibold text-[var(--app-ink)]">
                Créer un plan personnalisé
              </h3>
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="cursor-pointer text-[var(--app-ink-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <label className="block text-xs">
              <span className="text-[var(--app-ink-muted)]">Nom du plan</span>
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Ex: Méditer l’Évangile de Jean"
                className="mt-1 w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-sm text-[var(--app-ink)]"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs">
                <span className="text-[var(--app-ink-muted)]">Livre biblique</span>
                <select
                  value={customBook}
                  onChange={(e) => setCustomBook(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-2 text-xs text-[var(--app-ink)]"
                >
                  {CANONICAL_BOOKS.map((b) => (
                    <option key={b.bookNumber} value={b.bookNumber}>
                      {b.longName}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs">
                <span className="text-[var(--app-ink-muted)]">Durée (jours)</span>
                <input
                  type="number"
                  min={1}
                  max={150}
                  value={customDays}
                  onChange={(e) => setCustomDays(Math.max(1, Number(e.target.value) || 7))}
                  className="mt-1 w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-sm tabular-nums text-[var(--app-ink)]"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="cursor-pointer rounded-lg border border-[var(--app-border)] px-4 py-2 text-xs font-medium"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="app-accent-btn cursor-pointer rounded-lg px-4 py-2 text-xs font-medium"
              >
                Créer le plan
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Ethan Bible–style 3-Step Daily Study Modal */}
      {studyDay && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4"
          onClick={() => {
            setPreviewAudioOpen(false);
            setStudyDay(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-[var(--app-border)] bg-[var(--app-bg)] shadow-2xl sm:rounded-3xl"
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[var(--app-border)] bg-[var(--app-surface)] px-4 py-3.5 sm:px-5">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#9A4D0D] dark:text-[#E5B076]">
                  {activePlan.name} · Jour {studyDay.day}/{activePlan.durationDays}
                </p>
                <h2 className="mt-0.5 truncate font-serif text-xl font-bold text-[var(--app-ink)]">
                  {studyDay.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPreviewAudioOpen(false);
                  setStudyDay(null);
                }}
                aria-label="Fermer"
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--app-border)] text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable 3-step Body */}
            <div className="min-w-0 flex-1 space-y-6 overflow-y-auto px-4 py-5 sm:px-5">
              {/* STEP 1: Read the Passage */}
              <section className="space-y-2.5">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#9A4D0D] text-sm font-bold text-white shadow-xs">
                    1
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-serif text-lg font-bold text-[var(--app-ink)] sm:text-xl">
                        Lire le passage
                      </h3>
                      <div className="flex items-center gap-1.5">
                        {previewVerses.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setPreviewAudioOpen((v) => !v)}
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                              previewAudioOpen
                                ? 'border-[var(--app-accent)] bg-[var(--app-accent)] text-[var(--app-accent-fg)]'
                                : 'border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink)]'
                            }`}
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                            Audio FR
                          </button>
                        )}
                        {studyDay.passages[0] && (
                          <button
                            type="button"
                            onClick={() => {
                              const p = studyDay.passages[0];
                              setPreviewAudioOpen(false);
                              setStudyDay(null);
                              onOpenPassage(p.bookNumber, p.chapter);
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--app-accent)]/40 bg-[var(--app-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--app-accent)]"
                          >
                            <BookOpen className="h-3.5 w-3.5" />
                            Ouvrir dans la Bible
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-[var(--app-ink-muted)]">
                      {studyDay.passages.map((p) => p.label).join(' · ')}
                    </p>
                  </div>
                </div>

                {previewAudioOpen && previewVerses.length > 0 && (
                  <BibleAudioBar
                    open={previewAudioOpen}
                    onClose={() => setPreviewAudioOpen(false)}
                    bookName={previewBookName || 'Passage'}
                    chapter={studyDay.passages[0]?.chapter || 1}
                    language={previewLang}
                    verses={previewVerses}
                    onActiveVerseChange={setSpeakingVerse}
                  />
                )}

                <div className="max-h-56 overflow-y-auto rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3.5 text-sm leading-relaxed text-[var(--app-ink)]">
                  {previewVerses.length > 0 ? (
                    previewVerses.slice(0, 20).map((v) => (
                      <p
                        key={v.verse}
                        id={`verse-${v.verse}`}
                        className={`rounded px-1 py-0.5 ${
                          speakingVerse === v.verse
                            ? 'bg-[#FDE68A]/70 dark:bg-[#92400E]/40'
                            : ''
                        }`}
                      >
                        <span className="mr-1.5 font-sans text-xs font-bold tabular-nums text-[#9A4D0D]">
                          {v.verse}
                        </span>
                        {v.text}
                      </p>
                    ))
                  ) : (
                    <p className="text-xs text-[var(--app-ink-muted)]">
                      {studyDay.note || 'Ouvrez ce passage dans votre Bible locale pour lire le chapitre complet.'}
                    </p>
                  )}
                  {previewVerses.length > 20 && (
                    <p className="mt-2 text-center text-[11px] text-[var(--app-ink-muted)]">
                      … ({previewVerses.length - 20} versets suivants dans la Bible complète)
                    </p>
                  )}
                </div>
              </section>

              {/* STEP 2: Understand this Passage (Ethan Bible editorial card) */}
              <BibleStudySheet
                reference={studyDay.passages.map((p) => p.label).join(', ') || studyDay.title}
                passageText={previewVerses.map((v) => `${v.verse} ${v.text}`).join(' ')}
                stepNumber={2}
                compact
              />

              {/* STEP 3: Reflect & Validate */}
              <section className="space-y-2.5">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#9A4D0D] text-sm font-bold text-white shadow-xs">
                    3
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-serif text-lg font-bold text-[var(--app-ink)] sm:text-xl">
                      Réfléchir & valider la lecture
                    </h3>
                    <p className="text-xs text-[var(--app-ink-muted)]">
                      Notez ce qui vous a touché aujourd’hui (conservé hors ligne sur cet appareil).
                    </p>
                  </div>
                </div>

                <label className="block space-y-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--app-ink-muted)]">
                    <PenLine className="h-3.5 w-3.5" />
                    Ma réflexion personnelle
                  </span>
                  <textarea
                    rows={3}
                    value={dayNotes[noteKeyFor(activePlan.id, studyDay.day)] || ''}
                    onChange={(e) => handleUpdateDayNote(activePlan.id, studyDay.day, e.target.value)}
                    placeholder="Un mot, une promesse ou un pas concret pour aujourd’hui…"
                    className="w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3 text-sm text-[var(--app-ink)] focus:border-[#9A4D0D] focus:outline-none"
                  />
                </label>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const wasDone = completedSet.has(studyDay.day);
                      handleToggleDay(studyDay.day);
                      showToast(
                        wasDone
                          ? `Jour ${studyDay.day} marqué à lire.`
                          : `Jour ${studyDay.day} validé ! Continuez ainsi.`
                      );
                    }}
                    className={`inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full px-5 text-xs font-semibold shadow-xs ${
                      completedSet.has(studyDay.day)
                        ? 'border border-emerald-600/40 bg-emerald-600/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-[#9A4D0D] text-white hover:bg-[#7F3F09]'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {completedSet.has(studyDay.day)
                      ? 'Lecture validée ✓'
                      : 'Valider ce jour comme lu'}
                  </button>
                </div>
              </section>
            </div>
          </div>
        </div>
      )}

      {/* 4-step AI Wizard (Ethan Bible style) */}
      <AiReadingPlanWizard
        open={showAiWizard}
        onClose={() => setShowAiWizard(false)}
        onCreated={handleAiPlanCreated}
      />
    </div>
  );
}

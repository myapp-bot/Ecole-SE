import { useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Flame,
  Link2,
  ListChecks,
  Minus,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatFrenchDate,
  GOAL_CATEGORIES,
  GOAL_STATUS_LABELS,
  todayIso,
} from '../lib/constants';
import { CategorySelect } from '../components/CategorySelect';
import {
  computeFocusStreak,
  GoalFocusTimer,
  loadGoalSessions,
  saveGoalSessions,
  type GoalFocusSession,
} from '../components/GoalFocusTimer';
import { loadArticles } from '../lib/articles';
import { useSectionCategories } from '../lib/customCategories';
import { useBackOverlay } from '../lib/backNavigation';
import { loadBibleStudies } from '../lib/bibleStudies';
import {
  GOAL_RESOURCE_TYPE_LABELS,
  loadGoalActionPlans,
  loadGoalLinks,
  loadHabits,
  saveGoalActionPlans,
  saveGoalLinks,
  type GoalActionPlan,
  type GoalActionPlansMap,
  type GoalLinkedResource,
  type GoalLinksMap,
  type GoalResourceType,
  type GoalTask,
  type GoalTaskPriority,
} from '../lib/goalExtras';
import { getPresetReadingPlans, loadReadingPlanProgress } from '../lib/readingPlans';
import { useWorkspace } from '../context/WorkspaceContext';
import type { AppSection, GoalStatus, JournalTab, SpiritualGoal } from '../lib/types';

const DEFAULT_GOAL_CATEGORY_KEYS = Object.keys(GOAL_CATEGORIES);

const PRIORITY_LABELS: Record<GoalTaskPriority, string> = {
  high: 'Essentiel',
  medium: 'Important',
  low: 'Plus tard',
};

const PRIORITY_CLASSES: Record<GoalTaskPriority, string> = {
  high: 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300',
  medium: 'border-[var(--app-gold)]/40 bg-[var(--app-gold)]/10 text-[var(--app-gold)]',
  low: 'border-[var(--app-border)] bg-[var(--app-surface-muted)] text-[var(--app-ink-muted)]',
};

interface GoalsViewProps {
  onNavigate?: (section: AppSection, journalTab?: JournalTab, bookId?: string) => void;
}

export function GoalsView({ onNavigate }: GoalsViewProps) {
  const {
    goals,
    prayers,
    affirmations,
    sermons,
    sermonNotes,
    books,
    meditations,
    divineInstructions,
    dialogues,
    testimonies,
    saveGoal,
    updateGoalProgress,
    removeGoal,
    showToast,
  } = useWorkspace();

  const {
    categories: goalCategories,
    customCategories: customGoalCategories,
    hiddenDefaults: hiddenGoalCategories,
    labelOverrides: goalCategoryOverrides,
    getCategoryLabel: getGoalCategoryLabel,
    addCategory: addGoalCategory,
    renameCategory: renameGoalCategory,
    removeCategory: removeGoalCategory,
    restoreDefaults: restoreGoalCategories,
  } = useSectionCategories('goals', DEFAULT_GOAL_CATEGORY_KEYS);

  const [activeTab, setActiveTab] = useState<'goals' | 'pomodoro'>('goals');
  const [statusFilter, setStatusFilter] = useState<'all' | GoalStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<SpiritualGoal | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [sessions, setSessions] = useState<GoalFocusSession[]>(() => loadGoalSessions());
  const [timerGoalId, setTimerGoalId] = useState<string>('');
  const [goalLinks, setGoalLinks] = useState<GoalLinksMap>(() => loadGoalLinks());
  const [actionPlans, setActionPlans] = useState<GoalActionPlansMap>(() => loadGoalActionPlans());
  const [expandedPlanIds, setExpandedPlanIds] = useState<Record<string, boolean>>({});
  const [taskDrafts, setTaskDrafts] = useState<
    Record<string, { title: string; priority: GoalTaskPriority; dueDate: string }>
  >({});

  const habits = useMemo(() => loadHabits(), []);

  // Resource linker modal
  const [linkingGoal, setLinkingGoal] = useState<SpiritualGoal | null>(null);
  const [linkSearch, setLinkSearch] = useState('');
  const [linkTypeFilter, setLinkTypeFilter] = useState<'all' | GoalResourceType>('all');

  useBackOverlay('goals-form', showForm, 55, () => setShowForm(false));
  useBackOverlay('goals-linker', linkingGoal !== null, 60, () => setLinkingGoal(null));

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>('bible');
  const [description, setDescription] = useState('');
  const [targetValue, setTargetValue] = useState(30);
  const [currentValue, setCurrentValue] = useState(0);
  const [unit, setUnit] = useState('étapes');
  const [deadline, setDeadline] = useState('');
  const [reminderTime, setReminderTime] = useState('');
  const [status, setStatus] = useState<GoalStatus>('active');

  const today = todayIso();

  const updatePlan = (goalId: string, updater: (curr: GoalActionPlan) => GoalActionPlan) => {
    setActionPlans((prev) => {
      const curr = prev[goalId] || { tasks: [] };
      const next = { ...prev, [goalId]: updater(curr) };
      saveGoalActionPlans(next);
      return next;
    });
  };

  const handleAddTask = (goalId: string) => {
    const draft = taskDrafts[goalId] || { title: '', priority: 'high' as const, dueDate: '' };
    const clean = draft.title.trim();
    if (!clean) return;
    const newTask: GoalTask = {
      id: `tsk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      title: clean,
      priority: draft.priority,
      dueDate: draft.dueDate || undefined,
      done: false,
    };
    updatePlan(goalId, (curr) => ({
      ...curr,
      tasks: [...curr.tasks, newTask],
    }));
    setTaskDrafts((prev) => ({
      ...prev,
      [goalId]: { title: '', priority: 'medium', dueDate: '' },
    }));
  };

  const handleToggleTask = (goalId: string, taskId: string) => {
    updatePlan(goalId, (curr) => ({
      ...curr,
      tasks: curr.tasks.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t)),
    }));
  };

  const handleDeleteTask = (goalId: string, taskId: string) => {
    updatePlan(goalId, (curr) => ({
      ...curr,
      tasks: curr.tasks.filter((t) => t.id !== taskId),
    }));
  };

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setCategory(goalCategories[0] || 'bible');
    setDescription('');
    setTargetValue(30);
    setCurrentValue(0);
    setUnit('étapes');
    setDeadline('');
    setReminderTime('');
    setStatus('active');
    setFormError(null);
    setShowForm(true);
    setActiveTab('goals');
  };

  const openEdit = (g: SpiritualGoal) => {
    setEditing(g);
    setTitle(g.title);
    setCategory(g.category);
    setDescription(g.description || '');
    setTargetValue(g.targetValue);
    setCurrentValue(g.currentValue);
    setUnit(g.unit || '');
    setDeadline(g.deadline || '');
    setReminderTime(g.reminderTime || '');
    setStatus(g.status);
    setFormError(null);
    setShowForm(true);
    setActiveTab('goals');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Veuillez saisir un titre pour votre objectif.');
      return;
    }
    if (targetValue < 1) {
      setFormError('La cible doit être supérieure ou égale à 1.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const nextStatus: GoalStatus = currentValue >= targetValue ? 'completed' : status;
      await saveGoal(
        {
          title: title.trim(),
          category,
          description: description.trim(),
          targetValue: Number(targetValue),
          currentValue: Number(currentValue),
          unit: unit.trim(),
          deadline,
          reminderTime,
          status: nextStatus,
        },
        editing?.id
      );
      setShowForm(false);
      showToast(editing ? 'Objectif mis à jour.' : 'Nouvel objectif créé.');
    } catch {
      setFormError('Erreur lors de l’enregistrement. Veuillez réessayer.');
    } finally {
      setSaving(false);
    }
  };

  const availableResources = useMemo<GoalLinkedResource[]>(() => {
    if (!linkingGoal) return [];
    const list: GoalLinkedResource[] = [];

    for (const p of prayers) {
      list.push({
        key: `prayer:${p.id}`,
        type: 'prayer',
        id: p.id,
        title: p.title,
        subtitle: p.category,
        section: 'prayers',
      });
    }
    for (const a of affirmations) {
      list.push({
        key: `affirmation:${a.id}`,
        type: 'affirmation',
        id: a.id,
        title: a.title,
        subtitle: a.scriptureRef || a.category,
        section: 'affirmations',
      });
    }
    for (const s of loadBibleStudies()) {
      list.push({
        key: `bibleStudy:${s.id}`,
        type: 'bibleStudy',
        id: s.id,
        title: s.title || s.reference || 'Étude sans titre',
        subtitle: s.reference || s.theme,
        section: 'bibleStudies',
      });
    }
    for (const s of sermons) {
      list.push({
        key: `sermon:${s.id}`,
        type: 'sermon',
        id: s.id,
        title: s.title,
        subtitle: s.scriptureRef,
        section: 'preaching',
      });
    }
    for (const n of sermonNotes) {
      list.push({
        key: `sermonNote:${n.id}`,
        type: 'sermonNote',
        id: n.id,
        title: n.title,
        subtitle: n.speaker || n.scriptureRef || n.category,
        section: 'sermonNotes',
      });
    }
    for (const b of books) {
      list.push({
        key: `book:${b.id}`,
        type: 'book',
        id: b.id,
        title: b.title,
        subtitle: b.author || b.theme,
        section: 'library',
        bookId: b.id,
      });
    }
    for (const art of loadArticles()) {
      list.push({
        key: `article:${art.id}`,
        type: 'article',
        id: art.id,
        title: art.title,
        subtitle: art.platform || art.author || art.category,
        section: 'articles',
      });
    }
    for (const m of meditations) {
      list.push({
        key: `meditation:${m.id}`,
        type: 'meditation',
        id: m.id,
        title: m.title,
        subtitle: m.scriptureRef,
        section: 'meditation',
      });
    }
    for (const inst of divineInstructions) {
      list.push({
        key: `divineInstruction:${inst.id}`,
        type: 'divineInstruction',
        id: inst.id,
        title: inst.title,
        subtitle: inst.source || inst.scriptureRef,
        section: 'journals',
        journalTab: 'instructions',
      });
    }
    for (const d of dialogues) {
      list.push({
        key: `dialogue:${d.id}`,
        type: 'dialogue',
        id: d.id,
        title: d.title,
        subtitle: d.date,
        section: 'journals',
        journalTab: 'dialogue',
      });
    }
    for (const tItem of testimonies) {
      list.push({
        key: `testimony:${tItem.id}`,
        type: 'testimony',
        id: tItem.id,
        title: tItem.title,
        subtitle: tItem.category,
        section: 'journals',
        journalTab: 'testimonies',
      });
    }
    const planState = loadReadingPlanProgress();
    for (const plan of [...getPresetReadingPlans(), ...planState.customPlans]) {
      list.push({
        key: `readingPlan:${plan.id}`,
        type: 'readingPlan',
        id: plan.id,
        title: plan.name,
        subtitle: `${plan.durationDays} jours`,
        section: 'readingPlans',
      });
    }

    const q = linkSearch.trim().toLowerCase();
    return list.filter((item) => {
      if (linkTypeFilter !== 'all' && item.type !== linkTypeFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.subtitle || '').toLowerCase().includes(q) ||
        GOAL_RESOURCE_TYPE_LABELS[item.type].toLowerCase().includes(q)
      );
    });
  }, [
    linkingGoal,
    prayers,
    affirmations,
    sermons,
    sermonNotes,
    books,
    meditations,
    divineInstructions,
    dialogues,
    testimonies,
    linkSearch,
    linkTypeFilter,
  ]);

  const toggleLinkResource = (goalId: string, item: GoalLinkedResource) => {
    const existing = goalLinks[goalId] || [];
    const found = existing.some((r) => r.key === item.key);
    const nextList = found ? existing.filter((r) => r.key !== item.key) : [...existing, item];
    const nextMap: GoalLinksMap = { ...goalLinks, [goalId]: nextList };
    setGoalLinks(nextMap);
    saveGoalLinks(nextMap);
  };

  const filtered = goals.filter((g) => {
    if (statusFilter !== 'all' && g.status !== statusFilter) return false;
    if (categoryFilter !== 'all' && g.category !== categoryFilter) return false;
    return true;
  });

  const activeGoals = goals.filter((g) => g.status === 'active');
  const completedCount = goals.filter((g) => g.status === 'completed').length;

  const todaySessions = useMemo(
    () => sessions.filter((s) => s.date === today),
    [sessions, today]
  );
  const todayFocusMinutes = useMemo(
    () => todaySessions.reduce((acc, s) => acc + s.durationMinutes, 0),
    [todaySessions]
  );
  const focusStreak = useMemo(() => computeFocusStreak(sessions), [sessions]);
  const totalTasksDone = useMemo(
    () =>
      Object.values(actionPlans).reduce(
        (acc, p) => acc + p.tasks.filter((t) => t.done).length,
        0
      ),
    [actionPlans]
  );

  const handleSessionCompleted = async (session: GoalFocusSession, incrementGoal: boolean) => {
    setSessions((prev) => {
      const next = [session, ...prev];
      saveGoalSessions(next);
      return next;
    });
    if (incrementGoal && session.goalId) {
      const target = goals.find((g) => g.id === session.goalId);
      if (target) {
        await updateGoalProgress(target, target.currentValue + 1);
      }
    }
    showToast(
      `Session enregistrée (${session.durationMinutes} min)${incrementGoal && session.goalId ? ' · objectif +1 !' : '.'}`
    );
  };

  const handleDeleteSession = (id: string) => {
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      saveGoalSessions(next);
      return next;
    });
  };

  const handleJumpResource = (res: GoalLinkedResource) => {
    if (!onNavigate) return;
    onNavigate(res.section, res.journalTab, res.bookId);
  };

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-serif text-3xl text-[#1C1917] dark:text-[#F2EFEA] sm:text-4xl">
            Objectifs & Plan d’action
          </h1>
          <p className="mt-1 text-sm tabular-nums text-[#57534E] dark:text-[#A6A29A]">
            {activeGoals.length} en cours · {completedCount} atteint{completedCount > 1 ? 's' : ''} ·{' '}
            {totalTasksDone} étape{totalTasksDone > 1 ? 's' : ''} accomplie{totalTasksDone > 1 ? 's' : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('habits')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3.5 py-2.5 text-xs font-semibold text-[var(--app-ink)] hover:border-[var(--app-accent)]"
            >
              <Flame className="h-3.5 w-3.5 text-[var(--app-gold)]" />
              Mes Habitudes
            </button>
          )}
          <button
            type="button"
            onClick={openNew}
            className="app-accent-btn inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-medium transition-opacity hover:opacity-90"
          >
            <Plus className="h-4 w-4" />
            <span>Nouvel objectif</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3.5">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--app-ink-muted)]">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            Objectifs atteints
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {completedCount} / {goals.length}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3.5">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--app-ink-muted)]">
            <ListChecks className="h-3.5 w-3.5 text-[var(--app-accent)]" />
            Tâches cochées
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {totalTasksDone}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3.5">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--app-ink-muted)]">
            <Clock className="h-3.5 w-3.5 text-[var(--app-accent)]" />
            Focus aujourd’hui
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {todayFocusMinutes} min
          </p>
        </div>
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3.5">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--app-ink-muted)]">
            <Flame className="h-3.5 w-3.5 text-[var(--app-gold)]" />
            Série de sessions
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {focusStreak} j
          </p>
        </div>
      </div>

      {/* Main Tabs: Objectifs & Plans / Pomodoro & Ambiance */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-muted)] p-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('goals')}
          className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition sm:flex-none sm:px-4 ${
            activeTab === 'goals'
              ? 'bg-[var(--app-surface)] text-[var(--app-ink)] shadow-xs'
              : 'text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]'
          }`}
        >
          <ListChecks className="h-3.5 w-3.5" />
          Objectifs & Plans ({goals.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('pomodoro')}
          className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition sm:flex-none sm:px-4 ${
            activeTab === 'pomodoro'
              ? 'bg-[var(--app-surface)] text-[var(--app-accent)] shadow-xs'
              : 'text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]'
          }`}
        >
          <Timer className="h-3.5 w-3.5 text-[var(--app-accent)]" />
          Pomodoro & Ambiance
        </button>
      </div>

      {activeTab === 'pomodoro' && (
        <GoalFocusTimer
          goals={goals}
          sessions={sessions}
          initialGoalId={timerGoalId}
          onSessionCompleted={(s, inc) => {
            void handleSessionCompleted(s, inc);
          }}
          onDeleteSession={handleDeleteSession}
        />
      )}

      {activeTab === 'goals' && (
        <>
          <div className="flex flex-wrap items-center gap-3 border-b border-[#E4DFD6] pb-4 dark:border-[#2A2F38]">
            <div className="inline-flex items-center gap-1 rounded-lg border border-[#E4DFD6] bg-[#F0ECE4] p-1 dark:border-[#2A2F38] dark:bg-[#191C21]">
              {(['all', 'active', 'completed', 'paused'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`shrink-0 cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    statusFilter === s
                      ? 'bg-white text-[#1C1917] dark:bg-[#252A33] dark:text-[#F2EFEA]'
                      : 'text-[#57534E] hover:text-[#1C1917] dark:text-[#A6A29A] dark:hover:text-[#F2EFEA]'
                  }`}
                >
                  {s === 'all' ? 'Tous' : GOAL_STATUS_LABELS[s]}
                </button>
              ))}
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filtrer par catégorie"
              className="rounded-lg border border-[#E4DFD6] bg-white px-3 py-2 text-xs text-[#1C1917] dark:border-[#2A2F38] dark:bg-[#191C21] dark:text-[#F2EFEA]"
            >
              <option value="all">Toutes les catégories</option>
              {goalCategories.map((k) => (
                <option key={k} value={k}>
                  {getGoalCategoryLabel(k, GOAL_CATEGORIES)}
                </option>
              ))}
            </select>
          </div>

          {showForm && (
            <form
              onSubmit={handleSubmit}
              className="space-y-4 rounded-xl border border-[#E4DFD6] bg-white p-6 dark:border-[#2A2F38] dark:bg-[#191C21]"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA]">
                  {editing ? 'Modifier l’objectif' : 'Définir un objectif'}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  aria-label="Fermer"
                  className="cursor-pointer p-1.5 text-[#57534E] hover:text-[#1C1917] dark:text-[#A6A29A] dark:hover:text-[#F2EFEA]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                    Titre de l’objectif *
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={160}
                    placeholder="Ex. Lire les Évangiles en 90 jours"
                    className="w-full rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3.5 py-2.5 text-sm text-[#1C1917] dark:border-[#2A2F38] dark:bg-[#111316] dark:text-[#F2EFEA]"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                    Catégorie
                  </label>
                  <CategorySelect
                    value={category}
                    onChange={setCategory}
                    categories={goalCategories}
                    customCategories={customGoalCategories}
                    onAddCategory={addGoalCategory}
                    onRenameCategory={renameGoalCategory}
                    onRemoveCustomCategory={removeGoalCategory}
                    onRestoreDefaults={restoreGoalCategories}
                    hasHiddenDefaults={hiddenGoalCategories.length > 0}
                    labelMap={GOAL_CATEGORIES}
                    labelOverrides={goalCategoryOverrides}
                    selectClassName="min-h-[42px] min-w-0 flex-1 rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3.5 py-2.5 text-sm text-[#1C1917] dark:border-[#2A2F38] dark:bg-[#111316] dark:text-[#F2EFEA]"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                    Statut
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as GoalStatus)}
                    className="w-full rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3.5 py-2.5 text-sm text-[#1C1917] dark:border-[#2A2F38] dark:bg-[#111316] dark:text-[#F2EFEA]"
                  >
                    {(Object.entries(GOAL_STATUS_LABELS) as [GoalStatus, string][]).map(
                      ([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                    Résumé ou résultat attendu
                  </label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    maxLength={1000}
                    placeholder="Quel résultat clair voulez-vous constater à l’échéance ?"
                    className="w-full rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3.5 py-2.5 text-sm text-[#1C1917] dark:border-[#2A2F38] dark:bg-[#111316] dark:text-[#F2EFEA]"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                    Progression actuelle
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    value={currentValue}
                    onChange={(e) => setCurrentValue(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3.5 py-2.5 text-sm tabular-nums text-[#1C1917] dark:border-[#2A2F38] dark:bg-[#111316] dark:text-[#F2EFEA]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                      Cible *
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      value={targetValue}
                      onChange={(e) => setTargetValue(Number(e.target.value))}
                      className="w-full rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3.5 py-2.5 text-sm tabular-nums text-[#1C1917] dark:border-[#2A2F38] dark:bg-[#111316] dark:text-[#F2EFEA]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                      Unité
                    </label>
                    <input
                      type="text"
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      maxLength={40}
                      placeholder="étapes, chapitres…"
                      className="w-full rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3.5 py-2.5 text-sm text-[#1C1917] dark:border-[#2A2F38] dark:bg-[#111316] dark:text-[#F2EFEA]"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                    Échéance
                  </label>
                  <input
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3.5 py-2.5 text-sm text-[#1C1917] dark:border-[#2A2F38] dark:bg-[#111316] dark:text-[#F2EFEA]"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                    Heure de rappel
                  </label>
                  <input
                    type="time"
                    value={reminderTime}
                    onChange={(e) => setReminderTime(e.target.value)}
                    className="w-full rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3.5 py-2.5 text-sm text-[#1C1917] dark:border-[#2A2F38] dark:bg-[#111316] dark:text-[#F2EFEA]"
                  />
                </div>
              </div>

              {formError && <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">{formError}</p>}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="cursor-pointer rounded-lg border border-[#E4DFD6] px-4 py-2 text-xs font-medium text-[#57534E] dark:border-[#2A2F38] dark:text-[#A6A29A]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="app-accent-btn cursor-pointer rounded-lg px-5 py-2 text-xs font-medium hover:opacity-90 disabled:opacity-60"
                >
                  {saving ? 'Enregistrement…' : editing ? 'Mettre à jour' : 'Enregistrer'}
                </button>
              </div>
            </form>
          )}

          {filtered.length === 0 ? (
            <div className="rounded-xl border border-[#E4DFD6] bg-white p-12 text-center dark:border-[#2A2F38] dark:bg-[#191C21]">
              <h3 className="mb-2 font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA]">
                Commencez votre plan de réussite
              </h3>
              <p className="mx-auto mb-6 max-w-md text-sm text-[#57534E] dark:text-[#A6A29A]">
                Définissez un objectif clair avec son « Pourquoi », ses tâches prioritaires, ses obstacles et ses ressources liées.
              </p>
              <button
                type="button"
                onClick={openNew}
                className="app-accent-btn cursor-pointer rounded-lg px-5 py-2.5 text-sm font-medium"
              >
                Créer mon premier objectif
              </button>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filtered.map((goal) => {
                const pct = Math.min(100, Math.round((goal.currentValue / goal.targetValue) * 100));
                const plan: GoalActionPlan = actionPlans[goal.id] || { tasks: [] };
                const planExpanded = Boolean(expandedPlanIds[goal.id]);
                const tasksDone = plan.tasks.filter((t) => t.done).length;
                const nextPriorityTask =
                  plan.tasks.find((t) => !t.done && t.priority === 'high') ||
                  plan.tasks.find((t) => !t.done);
                const linkedHabits = habits.filter((h) => h.linkedGoalId === goal.id);
                const taskDraft = taskDrafts[goal.id] || {
                  title: '',
                  priority: 'high' as const,
                  dueDate: '',
                };

                const manualLinks = goalLinks[goal.id] || [];
                const reverseLinks: GoalLinkedResource[] = [
                  ...prayers
                    .filter((p) => p.linkedGoalId === goal.id)
                    .map((p) => ({
                      key: `prayer:${p.id}`,
                      type: 'prayer' as const,
                      id: p.id,
                      title: p.title,
                      section: 'prayers' as const,
                    })),
                  ...affirmations
                    .filter((a) => a.linkedGoalId === goal.id)
                    .map((a) => ({
                      key: `affirmation:${a.id}`,
                      type: 'affirmation' as const,
                      id: a.id,
                      title: a.title,
                      section: 'affirmations' as const,
                    })),
                ];
                const seenKeys = new Set<string>();
                const allLinked: GoalLinkedResource[] = [];
                for (const item of [...manualLinks, ...reverseLinks]) {
                  if (!seenKeys.has(item.key)) {
                    seenKeys.add(item.key);
                    allLinked.push(item);
                  }
                }

                const goalSessionMins = sessions
                  .filter((s) => s.goalId === goal.id)
                  .reduce((acc, s) => acc + s.durationMinutes, 0);

                return (
                  <article
                    key={goal.id}
                    className="flex min-w-0 flex-col justify-between gap-4 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-5"
                  >
                    <div className="min-w-0 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs text-[var(--app-ink-muted)]">
                            {getGoalCategoryLabel(goal.category, GOAL_CATEGORIES)} ·{' '}
                            {GOAL_STATUS_LABELS[goal.status]}
                          </p>
                          <h3 className="mt-0.5 font-serif text-2xl leading-snug text-[#1C1917] dark:text-[#F2EFEA]">
                            {goal.title}
                          </h3>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(goal)}
                            aria-label="Modifier"
                            className="cursor-pointer p-1.5 text-[#57534E] hover:text-[#1C1917] dark:text-[#A6A29A] dark:hover:text-[#F2EFEA]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await removeGoal(goal.id);
                              showToast('Objectif supprimé.');
                            }}
                            aria-label="Supprimer"
                            className="cursor-pointer p-1.5 text-[#57534E] hover:text-[#B91C1C] dark:text-[#A6A29A] dark:hover:text-[#F87171]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {goal.description && (
                        <p className="text-sm leading-relaxed text-[#57534E] dark:text-[#A6A29A]">
                          {goal.description}
                        </p>
                      )}

                      {(goal.deadline || goal.reminderTime) && (
                        <p className="text-xs tabular-nums text-[var(--app-ink-muted)]">
                          {goal.deadline ? `Échéance : ${formatFrenchDate(goal.deadline)}` : ''}
                          {goal.deadline && goal.reminderTime ? ' · ' : ''}
                          {goal.reminderTime ? `Rappel à ${goal.reminderTime}` : ''}
                        </p>
                      )}

                      {/* Highlighted Next Priority Action ("Grenouille du jour") */}
                      {nextPriorityTask && (
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--app-gold)]/35 bg-[var(--app-gold)]/10 px-3 py-2 text-xs">
                          <button
                            type="button"
                            onClick={() => handleToggleTask(goal.id, nextPriorityTask.id)}
                            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                          >
                            <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--app-gold)]" />
                            <span className="truncate font-medium text-[var(--app-ink)]">
                              Prochaine action : {nextPriorityTask.title}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setTimerGoalId(goal.id);
                              setActiveTab('pomodoro');
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="shrink-0 cursor-pointer rounded-md bg-[var(--app-surface)] px-2 py-1 text-[10px] font-semibold text-[var(--app-accent)]"
                          >
                            Focus
                          </button>
                        </div>
                      )}

                      {/* Brian Tracy 7-Step Action Plan (Collapsible) */}
                      <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)]">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedPlanIds((prev) => ({
                              ...prev,
                              [goal.id]: !prev[goal.id],
                            }))
                          }
                          className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left text-xs font-semibold text-[var(--app-ink)]"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <ListChecks className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                            Plan d’action détaillé
                            {plan.tasks.length > 0 && (
                              <span className="rounded-md bg-[var(--app-accent-soft)] px-1.5 py-0.5 text-[10px] tabular-nums text-[var(--app-accent)]">
                                {tasksDone}/{plan.tasks.length} tâches
                              </span>
                            )}
                          </span>
                          {planExpanded ? (
                            <ChevronUp className="h-4 w-4 text-[var(--app-ink-muted)]" />
                          ) : (
                            <ChevronDown className="h-4 w-4 text-[var(--app-ink-muted)]" />
                          )}
                        </button>

                        {planExpanded && (
                          <div className="space-y-3 border-t border-[var(--app-border)] p-3 text-xs">
                            <label className="block space-y-1">
                              <span className="font-semibold text-[var(--app-gold)]">
                                1. Le « Pourquoi » profond
                              </span>
                              <textarea
                                rows={2}
                                value={plan.why || ''}
                                onChange={(e) =>
                                  updatePlan(goal.id, (c) => ({ ...c, why: e.target.value }))
                                }
                                placeholder="Pourquoi cet objectif compte vraiment pour votre vie et votre foi…"
                                className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1.5 text-xs text-[var(--app-ink)]"
                              />
                            </label>

                            <div className="space-y-1.5">
                              <span className="font-semibold text-[var(--app-gold)]">
                                2. Étapes & tâches ordonnées
                              </span>
                              {plan.tasks.length > 0 && (
                                <div className="space-y-1">
                                  {plan.tasks.map((tItem) => (
                                    <div
                                      key={tItem.id}
                                      className="flex items-center gap-2 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1.5"
                                    >
                                      <button
                                        type="button"
                                        onClick={() => handleToggleTask(goal.id, tItem.id)}
                                        className={`flex h-4.5 w-4.5 shrink-0 cursor-pointer items-center justify-center rounded border ${
                                          tItem.done
                                            ? 'border-emerald-600 bg-emerald-600 text-white'
                                            : 'border-[var(--app-border-strong)] text-transparent'
                                        }`}
                                      >
                                        <Check className="h-3 w-3" />
                                      </button>
                                      <span
                                        className={`min-w-0 flex-1 ${
                                          tItem.done
                                            ? 'text-[var(--app-ink-muted)] line-through'
                                            : 'text-[var(--app-ink)]'
                                        }`}
                                      >
                                        {tItem.title}
                                      </span>
                                      <span
                                        className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-semibold ${PRIORITY_CLASSES[tItem.priority]}`}
                                      >
                                        {PRIORITY_LABELS[tItem.priority]}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteTask(goal.id, tItem.id)}
                                        aria-label="Supprimer la tâche"
                                        className="shrink-0 cursor-pointer text-[var(--app-ink-muted)] hover:text-rose-600"
                                      >
                                        <X className="h-3 w-3" />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                <input
                                  type="text"
                                  value={taskDraft.title}
                                  onChange={(e) =>
                                    setTaskDrafts((prev) => ({
                                      ...prev,
                                      [goal.id]: { ...taskDraft, title: e.target.value },
                                    }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleAddTask(goal.id);
                                    }
                                  }}
                                  placeholder="Nouvelle tâche…"
                                  className="min-w-[120px] flex-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1.5 text-xs text-[var(--app-ink)]"
                                />
                                <select
                                  value={taskDraft.priority}
                                  onChange={(e) =>
                                    setTaskDrafts((prev) => ({
                                      ...prev,
                                      [goal.id]: {
                                        ...taskDraft,
                                        priority: e.target.value as GoalTaskPriority,
                                      },
                                    }))
                                  }
                                  className="rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2 py-1.5 text-[11px] text-[var(--app-ink)]"
                                >
                                  <option value="high">Essentiel</option>
                                  <option value="medium">Important</option>
                                  <option value="low">Plus tard</option>
                                </select>
                                <button
                                  type="button"
                                  onClick={() => handleAddTask(goal.id)}
                                  className="app-accent-btn cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            <label className="block space-y-1">
                              <span className="font-semibold text-[var(--app-gold)]">
                                3. Obstacles & solutions
                              </span>
                              <textarea
                                rows={2}
                                value={plan.obstacles || ''}
                                onChange={(e) =>
                                  updatePlan(goal.id, (c) => ({ ...c, obstacles: e.target.value }))
                                }
                                placeholder="Qu’est-ce qui pourrait freiner, et comment y répondre ?"
                                className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1.5 text-xs text-[var(--app-ink)]"
                              />
                            </label>

                            <label className="block space-y-1">
                              <span className="font-semibold text-[var(--app-gold)]">
                                4. Soutien & redevabilité
                              </span>
                              <input
                                type="text"
                                value={plan.accountability || ''}
                                onChange={(e) =>
                                  updatePlan(goal.id, (c) => ({
                                    ...c,
                                    accountability: e.target.value,
                                  }))
                                }
                                placeholder="Mentor, ami, groupe de prière…"
                                className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1.5 text-xs text-[var(--app-ink)]"
                              />
                            </label>
                          </div>
                        )}
                      </div>

                      {/* Linked Habits (from HabitsView) */}
                      {linkedHabits.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-medium text-[var(--app-ink-muted)]">
                            Habitudes :
                          </span>
                          {linkedHabits.map((h) => (
                            <button
                              key={h.id}
                              type="button"
                              onClick={() => onNavigate?.('habits')}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-emerald-600/30 bg-emerald-600/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
                            >
                              <Flame className="h-3 w-3" />
                              {h.title}
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Cross-Section Linked Resources */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--app-ink-muted)]">
                            <Link2 className="h-3 w-3" />
                            Ressources liées ({allLinked.length})
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setLinkSearch('');
                              setLinkTypeFilter('all');
                              setLinkingGoal(goal);
                            }}
                            className="cursor-pointer text-[11px] font-semibold text-[var(--app-accent)] hover:underline"
                          >
                            + Lier une ressource
                          </button>
                        </div>
                        {allLinked.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {allLinked.map((res) => (
                              <button
                                key={res.key}
                                type="button"
                                onClick={() => handleJumpResource(res)}
                                title={`Ouvrir dans ${GOAL_RESOURCE_TYPE_LABELS[res.type]}`}
                                className="inline-flex max-w-full cursor-pointer items-center gap-1 rounded-md border border-[var(--app-border)] bg-[var(--app-bg)] px-2 py-1 text-[11px] text-[var(--app-ink)] transition hover:border-[var(--app-accent)] hover:text-[var(--app-accent)]"
                              >
                                <span className="shrink-0 font-semibold text-[var(--app-gold)]">
                                  {GOAL_RESOURCE_TYPE_LABELS[res.type]}
                                </span>
                                <span className="max-w-[140px] truncate">· {res.title}</span>
                                <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-60" />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="font-medium tabular-nums text-[#1C1917] dark:text-[#F2EFEA]">
                          {goal.currentValue} / {goal.targetValue} {goal.unit || ''}
                        </span>
                        <span className="tabular-nums text-[#57534E] dark:text-[#A6A29A]">{pct}%</span>
                      </div>
                      <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-[#EFEBE3] dark:bg-[#252A32]">
                        <div
                          className={`h-full rounded-full transition-all duration-200 ${
                            goal.status === 'completed'
                              ? 'bg-[#2F6F4E] dark:bg-[#6BC490]'
                              : 'bg-[#1E3A5F] dark:bg-[#7EA6D8]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateGoalProgress(goal, goal.currentValue - 1)}
                            disabled={goal.currentValue <= 0}
                            aria-label="Diminuer la progression"
                            className="cursor-pointer rounded-md border border-[#E4DFD6] p-1.5 text-[#57534E] disabled:opacity-35 dark:border-[#2A2F38] dark:text-[#A6A29A]"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => updateGoalProgress(goal, goal.currentValue + 1)}
                            aria-label="Augmenter la progression"
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#E4DFD6] px-2.5 py-1.5 text-xs font-medium text-[#1C1917] hover:border-[var(--app-accent)] dark:border-[#2A2F38] dark:text-[#F2EFEA]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>1 {goal.unit || ''}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setTimerGoalId(goal.id);
                              setActiveTab('pomodoro');
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            title="Lancer une session Pomodoro pour cet objectif"
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--app-accent)]/35 bg-[var(--app-accent-soft)] px-2.5 py-1.5 text-xs font-medium text-[var(--app-accent)]"
                          >
                            <Timer className="h-3.5 w-3.5" />
                            <span>
                              Pomodoro{goalSessionMins > 0 ? ` (${goalSessionMins}m)` : ''}
                            </span>
                          </button>
                        </div>
                        {goal.status !== 'completed' ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await updateGoalProgress(goal, goal.targetValue);
                              showToast('Objectif marqué comme atteint.');
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#2F6F4E] hover:underline dark:text-[#6BC490]"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Marquer atteint</span>
                          </button>
                        ) : (
                          <span className="text-xs font-medium text-[#2F6F4E] dark:text-[#6BC490]">
                            Accompli
                          </span>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Cross-Section Resource Linker Modal */}
      {linkingGoal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Lier des ressources à l’objectif"
          onClick={() => setLinkingGoal(null)}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink)] shadow-2xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--app-border)] px-5 py-3.5">
              <div className="min-w-0">
                <h3 className="truncate font-serif text-lg font-semibold">
                  Lier à « {linkingGoal.title} »
                </h3>
                <p className="text-[11px] text-[var(--app-ink-muted)]">
                  Sélectionnez des prières, livres, articles, études, prédications, notes ou plans.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLinkingGoal(null)}
                aria-label="Fermer"
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5 border-b border-[var(--app-border)] px-5 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--app-ink-muted)]" />
                <input
                  type="text"
                  value={linkSearch}
                  onChange={(e) => setLinkSearch(e.target.value)}
                  placeholder="Rechercher dans toutes les sections…"
                  className="min-h-[38px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] pr-3 pl-9 text-xs text-[var(--app-ink)] focus:border-[var(--app-accent)] focus:outline-none"
                />
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setLinkTypeFilter('all')}
                  className={`shrink-0 cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                    linkTypeFilter === 'all'
                      ? 'bg-[var(--app-accent)] text-white'
                      : 'bg-[var(--app-surface-muted)] text-[var(--app-ink-muted)]'
                  }`}
                >
                  Tout
                </button>
                {(Object.keys(GOAL_RESOURCE_TYPE_LABELS) as GoalResourceType[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setLinkTypeFilter(type)}
                    className={`shrink-0 cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                      linkTypeFilter === type
                        ? 'bg-[var(--app-accent)] text-white'
                        : 'bg-[var(--app-surface-muted)] text-[var(--app-ink-muted)]'
                    }`}
                  >
                    {GOAL_RESOURCE_TYPE_LABELS[type]}
                  </button>
                ))}
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-5 py-3">
              {availableResources.length === 0 ? (
                <p className="py-8 text-center text-xs text-[var(--app-ink-muted)]">
                  Aucune ressource trouvée pour ce filtre.
                </p>
              ) : (
                availableResources.map((item) => {
                  const linked = (goalLinks[linkingGoal.id] || []).some(
                    (r) => r.key === item.key
                  );
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => toggleLinkResource(linkingGoal.id, item)}
                      className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
                        linked
                          ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)]'
                          : 'border-[var(--app-border)] bg-[var(--app-bg)] hover:border-[var(--app-border-strong)]'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--app-gold)]">
                          {GOAL_RESOURCE_TYPE_LABELS[item.type]}
                        </span>
                        <p className="truncate text-xs font-semibold text-[var(--app-ink)]">
                          {item.title}
                        </p>
                        {item.subtitle && (
                          <p className="truncate text-[11px] text-[var(--app-ink-muted)]">
                            {item.subtitle}
                          </p>
                        )}
                      </div>
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${
                          linked
                            ? 'border-[var(--app-accent)] bg-[var(--app-accent)] text-white'
                            : 'border-[var(--app-border)] bg-[var(--app-surface)] text-transparent'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="flex justify-end border-t border-[var(--app-border)] bg-[var(--app-surface-muted)] px-5 py-3">
              <button
                type="button"
                onClick={() => setLinkingGoal(null)}
                className="app-accent-btn cursor-pointer rounded-lg px-4 py-2 text-xs font-semibold"
              >
                Terminé
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  Calendar as CalendarIcon,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Flame,
  Link2,
  ListChecks,
  Maximize2,
  Minus,
  Pencil,
  Plus,
  Search,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatFrenchDate,
  GOAL_CATEGORIES,
  GOAL_STATUS_LABELS,
} from '../lib/constants';
import { CategorySelect } from '../components/CategorySelect';
import { loadGoalSessions } from '../components/GoalFocusTimer';
import { getGoalHabitIconComponent, IconPicker } from '../components/IconPicker';
import { NoteFullscreenPrintModal } from '../components/NoteFullscreenPrintModal';
import { SpiritualCalendarView } from '../components/SpiritualCalendarView';
import { loadArticles } from '../lib/articles';
import { useSectionCategories } from '../lib/customCategories';
import { useBackOverlay } from '../lib/backNavigation';
import { loadBibleStudies } from '../lib/bibleStudies';
import { EXTRAS_UPDATED_EVENT } from '../lib/extrasEvents';
import {
  deleteGoogleCalendarEvent,
  downloadGoalIcs,
  downloadHabitIcs,
  upsertGoalCalendarEvent,
} from '../lib/googleCalendar';
import type { ExportableNoteDocument } from '../lib/noteExport';
import {
  DEFAULT_GOAL_UNITS,
  GOAL_RESOURCE_TYPE_LABELS,
  loadGoalActionPlans,
  loadGoalLinks,
  loadHabits,
  saveGoalActionPlans,
  saveGoalLinks,
  useSectionUnits,
  type GoalActionPlan,
  type GoalActionPlansMap,
  type GoalLinkedResource,
  type GoalLinksMap,
  type GoalResourceType,
  type GoalTask,
  type GoalTaskPriority,
  type HabitItem,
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

  const {
    units: goalUnits,
    customUnits: customGoalUnits,
    hiddenDefaultUnits: hiddenDefaultGoalUnits,
    unitOverrides: goalUnitOverrides,
    getUnitLabel: getGoalUnitLabel,
    addUnit: addGoalUnit,
    renameUnit: renameGoalUnit,
    removeUnit: removeGoalUnit,
    restoreDefaultUnits: restoreDefaultGoalUnits,
  } = useSectionUnits('goals', DEFAULT_GOAL_UNITS);

  const [mainTab, setMainTab] = useState<'list' | 'calendar'>('list');
  const [statusFilter, setStatusFilter] = useState<'all' | GoalStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<SpiritualGoal | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [printGoalDoc, setPrintGoalDoc] = useState<ExportableNoteDocument | null>(null);
  const [gcalConfirm, setGcalConfirm] = useState<
    | { mode: 'update'; payload: Omit<SpiritualGoal, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>; existingId: string; eventId: string }
    | { mode: 'delete'; goal: SpiritualGoal }
    | null
  >(null);

  const [goalLinks, setGoalLinks] = useState<GoalLinksMap>(() => loadGoalLinks());
  const [actionPlans, setActionPlans] = useState<GoalActionPlansMap>(() => loadGoalActionPlans());
  const [expandedPlanIds, setExpandedPlanIds] = useState<Record<string, boolean>>({});
  const [taskDrafts, setTaskDrafts] = useState<
    Record<string, { title: string; priority: GoalTaskPriority; dueDate: string }>
  >({});

  const [habits, setHabits] = useState<HabitItem[]>(() => loadHabits());

  useEffect(() => {
    const syncExtras = () => {
      setGoalLinks(loadGoalLinks());
      setActionPlans(loadGoalActionPlans());
      setHabits(loadHabits());
    };
    window.addEventListener(EXTRAS_UPDATED_EVENT, syncExtras);
    return () => window.removeEventListener(EXTRAS_UPDATED_EVENT, syncExtras);
  }, []);

  // Resource linker modal
  const [linkingGoal, setLinkingGoal] = useState<SpiritualGoal | null>(null);
  const [linkSearch, setLinkSearch] = useState('');
  const [linkTypeFilter, setLinkTypeFilter] = useState<'all' | GoalResourceType>('all');

  useBackOverlay('goals-form', showForm, 55, () => setShowForm(false));
  useBackOverlay('goals-linker', linkingGoal !== null, 60, () => setLinkingGoal(null));
  useBackOverlay('goals-gcal-confirm', gcalConfirm !== null, 70, () => setGcalConfirm(null));

  // Form states
  const [title, setTitle] = useState('');
  const [icon, setIcon] = useState('Target');
  const [category, setCategory] = useState<string>('bible');
  const [description, setDescription] = useState('');
  const [targetValue, setTargetValue] = useState(30);
  const [currentValue, setCurrentValue] = useState(0);
  const [unit, setUnit] = useState(DEFAULT_GOAL_UNITS[0]);
  const [startDate, setStartDate] = useState('');
  const [deadline, setDeadline] = useState('');
  const [reminderTime, setReminderTime] = useState('');
  const [status, setStatus] = useState<GoalStatus>('active');
  const [googleCalendarEnabled, setGoogleCalendarEnabled] = useState(false);

  // Plan details directly inside form
  const [draftWhy, setDraftWhy] = useState('');
  const [draftHow, setDraftHow] = useState('');
  const [draftObstacles, setDraftObstacles] = useState('');
  const [draftAccountability, setDraftAccountability] = useState('');
  const [draftReward, setDraftReward] = useState('');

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

  const handleMoveTask = (goalId: string, taskId: string, dir: -1 | 1) => {
    updatePlan(goalId, (curr) => {
      const idx = curr.tasks.findIndex((t) => t.id === taskId);
      const nextIdx = idx + dir;
      if (idx === -1 || nextIdx < 0 || nextIdx >= curr.tasks.length) return curr;
      const copy = [...curr.tasks];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return { ...curr, tasks: copy };
    });
  };

  const handleDeleteTask = (goalId: string, taskId: string) => {
    updatePlan(goalId, (curr) => ({
      ...curr,
      tasks: curr.tasks.filter((t) => t.id !== taskId),
    }));
  };

  const getAllLinkedForGoal = (goalId: string): GoalLinkedResource[] => {
    const manualLinks = goalLinks[goalId] || [];
    const reverseLinks: GoalLinkedResource[] = [
      ...prayers
        .filter((p) => p.linkedGoalId === goalId)
        .map((p) => ({
          key: `prayer:${p.id}`,
          type: 'prayer' as const,
          id: p.id,
          title: p.title,
          section: 'prayers' as const,
        })),
      ...affirmations
        .filter((a) => a.linkedGoalId === goalId)
        .map((a) => ({
          key: `affirmation:${a.id}`,
          type: 'affirmation' as const,
          id: a.id,
          title: a.title,
          section: 'affirmations' as const,
        })),
    ];
    const seenKeys = new Set<string>();
    const all: GoalLinkedResource[] = [];
    for (const item of [...manualLinks, ...reverseLinks]) {
      if (!seenKeys.has(item.key)) {
        seenKeys.add(item.key);
        all.push(item);
      }
    }
    return all;
  };

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setIcon('Target');
    setCategory(goalCategories[0] || 'bible');
    setDescription('');
    setTargetValue(30);
    setCurrentValue(0);
    setUnit(goalUnits[0] || 'étapes');
    setStartDate(new Date().toISOString().slice(0, 10));
    setDeadline('');
    setReminderTime('');
    setStatus('active');
    setGoogleCalendarEnabled(false);
    setDraftWhy('');
    setDraftHow('');
    setDraftObstacles('');
    setDraftAccountability('');
    setDraftReward('');
    setFormError(null);
    setMainTab('list');
    setShowForm(true);
  };

  const openEdit = (g: SpiritualGoal) => {
    const existingPlan = actionPlans[g.id] || { tasks: [] };
    setEditing(g);
    setTitle(g.title);
    setIcon(existingPlan.icon || 'Target');
    setCategory(g.category);
    setDescription(g.description || '');
    setTargetValue(g.targetValue);
    setCurrentValue(g.currentValue);
    setUnit(g.unit || goalUnits[0] || 'étapes');
    setStartDate(g.startDate || '');
    setDeadline(g.deadline || '');
    setReminderTime(g.reminderTime || '');
    setStatus(g.status);
    setGoogleCalendarEnabled(Boolean(g.googleCalendarEnabled));
    setDraftWhy(existingPlan.why || '');
    setDraftHow(existingPlan.how || '');
    setDraftObstacles(existingPlan.obstacles || '');
    setDraftAccountability(existingPlan.accountability || '');
    setDraftReward(existingPlan.reward || '');
    setFormError(null);
    setMainTab('list');
    setShowForm(true);
  };

  const finalizeGoalSave = async (
    payload: Omit<SpiritualGoal, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId: string | undefined,
    syncAction: 'none' | 'upsert' | 'delete'
  ) => {
    setSaving(true);
    setFormError(null);
    try {
      let nextEventId = payload.googleCalendarEventId;
      let nextGcalEnabled = payload.googleCalendarEnabled;
      if (syncAction === 'upsert') {
        try {
          nextEventId = await upsertGoalCalendarEvent({
            ...payload,
            id: existingId || 'goal_temp',
            ownerId: 'local',
          });
          nextGcalEnabled = true;
        } catch (err) {
          showToast(
            err instanceof Error
              ? `${err.message} Téléchargement .ics conseillé hors ligne.`
              : 'Synchronisation Google Calendar impossible pour le moment.'
          );
        }
      } else if (syncAction === 'delete' && payload.googleCalendarEventId) {
        try {
          await deleteGoogleCalendarEvent(payload.googleCalendarEventId);
        } catch {
          // ignore remote failure
        }
        nextEventId = undefined;
        nextGcalEnabled = false;
      }

      const savedId = await saveGoal(
        {
          ...payload,
          googleCalendarEnabled: nextGcalEnabled,
          googleCalendarEventId: nextEventId,
        },
        existingId
      );
      if (savedId) {
        updatePlan(savedId, (curr) => ({
          ...curr,
          icon,
          why: draftWhy.trim(),
          how: draftHow.trim(),
          obstacles: draftObstacles.trim(),
          accountability: draftAccountability.trim(),
          reward: draftReward.trim(),
        }));
      }
      setShowForm(false);
      showToast(existingId ? 'Objectif mis à jour.' : 'Nouvel objectif créé.');
    } catch {
      setFormError('Erreur lors de l’enregistrement. Veuillez réessayer.');
    } finally {
      setSaving(false);
    }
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
    if (startDate && deadline && deadline < startDate) {
      setFormError('L’échéance doit être postérieure ou égale à la date de début.');
      return;
    }
    const nextStatus: GoalStatus = currentValue >= targetValue ? 'completed' : status;
    const payload: Omit<SpiritualGoal, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
      title: title.trim(),
      category,
      description: description.trim(),
      targetValue: Number(targetValue),
      currentValue: Number(currentValue),
      unit: getGoalUnitLabel(unit.trim()) || unit.trim(),
      startDate,
      deadline,
      reminderTime,
      status: nextStatus,
      googleCalendarEnabled,
      googleCalendarEventId: editing?.googleCalendarEventId,
    };

    if (editing?.googleCalendarEventId) {
      setGcalConfirm({
        mode: 'update',
        payload,
        existingId: editing.id,
        eventId: editing.googleCalendarEventId,
      });
      return;
    }

    await finalizeGoalSave(
      payload,
      editing?.id,
      googleCalendarEnabled ? 'upsert' : 'none'
    );
  };

  const handleRequestDeleteGoal = async (goal: SpiritualGoal) => {
    if (goal.googleCalendarEventId) {
      setGcalConfirm({ mode: 'delete', goal });
      return;
    }
    await removeGoal(goal.id);
    showToast('Objectif supprimé.');
  };

  const openPrintGoal = (goal: SpiritualGoal) => {
    const plan: GoalActionPlan = actionPlans[goal.id] || { tasks: [] };
    const pct = Math.min(100, Math.round((goal.currentValue / Math.max(1, goal.targetValue)) * 100));
    const doc: ExportableNoteDocument = {
      title: goal.title,
      categoryLabel: `${getGoalCategoryLabel(goal.category, GOAL_CATEGORIES)} · ${GOAL_STATUS_LABELS[goal.status]}`,
      subtitle: `${goal.currentValue} / ${goal.targetValue} ${goal.unit || ''} (${pct}%)`,
      metadata: [
        ...(goal.startDate ? [{ label: 'Début', value: formatFrenchDate(goal.startDate) }] : []),
        ...(goal.deadline ? [{ label: 'Échéance', value: formatFrenchDate(goal.deadline) }] : []),
        ...(goal.reminderTime ? [{ label: 'Rappel', value: goal.reminderTime }] : []),
      ],
      sections: [
        ...(goal.description ? [{ heading: 'Résultat attendu', content: goal.description }] : []),
        ...(plan.why ? [{ heading: 'Pourquoi ? (Motivation)', content: plan.why }] : []),
        ...(plan.how ? [{ heading: 'Comment ? (Stratégie)', content: plan.how }] : []),
        ...(plan.obstacles ? [{ heading: 'Obstacles & solutions', content: plan.obstacles }] : []),
        ...(plan.accountability ? [{ heading: 'Soutien & redevabilité', content: plan.accountability }] : []),
        ...(plan.reward ? [{ heading: 'Récompense', content: plan.reward }] : []),
        ...(plan.tasks.length > 0
          ? [
              {
                heading: `Étapes & tâches (${plan.tasks.filter((t) => t.done).length}/${plan.tasks.length})`,
                content: plan.tasks
                  .map((t) => `- [${t.done ? 'x' : ' '}] ${t.title} (${PRIORITY_LABELS[t.priority]})`)
                  .join('\n'),
              },
            ]
          : []),
      ],
    };
    setPrintGoalDoc(doc);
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

  const totalTasks = useMemo(
    () => Object.values(actionPlans).reduce((acc, p) => acc + p.tasks.length, 0),
    [actionPlans]
  );
  const totalTasksDone = useMemo(
    () =>
      Object.values(actionPlans).reduce(
        (acc, p) => acc + p.tasks.filter((t) => t.done).length,
        0
      ),
    [actionPlans]
  );

  const avgProgress = useMemo(() => {
    if (goals.length === 0) return 0;
    const sum = goals.reduce(
      (acc, g) => acc + Math.min(100, Math.round((g.currentValue / Math.max(1, g.targetValue)) * 100)),
      0
    );
    return Math.round(sum / goals.length);
  }, [goals]);

  const handleJumpResource = (res: GoalLinkedResource) => {
    if (!onNavigate) return;
    onNavigate(res.section, res.journalTab, res.bookId);
  };

  return (
    <div className="min-w-0 max-w-full space-y-5 overflow-x-hidden pb-10">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="min-w-0">
          <h1 className="font-serif text-3xl text-[#1C1917] dark:text-[#F2EFEA] sm:text-4xl">
            Objectifs
          </h1>
          <p className="mt-1 text-sm tabular-nums text-[#57534E] dark:text-[#A6A29A]">
            {activeGoals.length} en cours · {completedCount} atteint{completedCount > 1 ? 's' : ''} ·{' '}
            {totalTasksDone}/{totalTasks} étape{totalTasks > 1 ? 's' : ''} accomplie
            {totalTasksDone > 1 ? 's' : ''}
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
              Habitudes & Pomodoro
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
            <Target className="h-3.5 w-3.5 text-[var(--app-accent)]" />
            En cours
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {activeGoals.length}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3.5">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--app-ink-muted)]">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            Atteints
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {completedCount} / {goals.length}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3.5">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--app-ink-muted)]">
            <ListChecks className="h-3.5 w-3.5 text-[var(--app-accent)]" />
            Étapes cochées
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {totalTasksDone} / {totalTasks}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3.5">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--app-ink-muted)]">
            <Award className="h-3.5 w-3.5 text-[var(--app-gold)]" />
            Progression moyenne
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {avgProgress}%
          </p>
        </div>
      </div>

      {/* Main Tabs: Mes Objectifs / Calendrier */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4DFD6] pb-4 dark:border-[#2A2F38]">
        <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-muted)] p-1">
          <button
            type="button"
            onClick={() => setMainTab('list')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              mainTab === 'list'
                ? 'bg-[var(--app-surface)] text-[var(--app-ink)] shadow-xs'
                : 'text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]'
            }`}
          >
            <Target className="h-3.5 w-3.5 text-[var(--app-accent)]" />
            Mes objectifs ({goals.length})
          </button>
          <button
            type="button"
            onClick={() => setMainTab('calendar')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              mainTab === 'calendar'
                ? 'bg-[var(--app-surface)] text-[var(--app-accent)] shadow-xs'
                : 'text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]'
            }`}
          >
            <CalendarIcon className="h-3.5 w-3.5 text-[var(--app-gold)]" />
            Calendrier
          </button>
        </div>

        {mainTab === 'list' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg border border-[#E4DFD6] bg-[#F0ECE4] p-1 dark:border-[#2A2F38] dark:bg-[#191C21]">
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
              className="max-w-full rounded-lg border border-[#E4DFD6] bg-white px-3 py-2 text-xs text-[#1C1917] dark:border-[#2A2F38] dark:bg-[#191C21] dark:text-[#F2EFEA]"
            >
              <option value="all">Toutes les catégories</option>
              {goalCategories.map((k) => (
                <option key={k} value={k}>
                  {getGoalCategoryLabel(k, GOAL_CATEGORIES)}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {mainTab === 'calendar' && (
        <SpiritualCalendarView
          goals={goals}
          habits={habits}
          sessions={loadGoalSessions()}
          goalActionPlans={actionPlans}
          initialFilter="goals"
          onAdvanceGoal={updateGoalProgress}
          onEditGoal={openEdit}
          onDownloadGoalIcs={downloadGoalIcs}
          onDownloadHabitIcs={downloadHabitIcs}
        />
      )}

      {/* Add / Edit Goal Form — strictly overflow-safe on small screens */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-full min-w-0 space-y-4 overflow-hidden rounded-xl border border-[#E4DFD6] bg-white p-4 dark:border-[#2A2F38] dark:bg-[#191C21] sm:p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="min-w-0 truncate font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA]">
              {editing ? 'Modifier l’objectif' : 'Nouvel objectif'}
            </h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              aria-label="Fermer"
              className="shrink-0 cursor-pointer p-1.5 text-[#57534E] hover:text-[#1C1917] dark:text-[#A6A29A] dark:hover:text-[#F2EFEA]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
            <div className="min-w-0 sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                Titre de l’objectif *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={160}
                placeholder="Ex. Lire les Évangiles en 90 jours"
                className="w-full min-w-0 max-w-full rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3.5 py-2.5 text-sm text-[#1C1917] dark:border-[#2A2F38] dark:bg-[#111316] dark:text-[#F2EFEA]"
              />
            </div>

            <div className="min-w-0 sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                Icône de l’objectif
              </label>
              <IconPicker value={icon} defaultIcon="Target" onChange={setIcon} />
            </div>

            <div className="min-w-0">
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
                selectClassName="min-h-[42px] rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3 text-sm text-[#1C1917] dark:border-[#2A2F38] dark:bg-[#111316] dark:text-[#F2EFEA]"
              />
            </div>

            <div className="min-w-0">
              <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                Statut
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as GoalStatus)}
                className="min-h-[42px] w-full min-w-0 max-w-full rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3.5 py-2.5 text-sm text-[#1C1917] dark:border-[#2A2F38] dark:bg-[#111316] dark:text-[#F2EFEA]"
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

            <div className="min-w-0 sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                Résultat attendu
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={1000}
                placeholder="Quel résultat clair voulez-vous constater à l’échéance ?"
                className="w-full min-w-0 max-w-full rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3.5 py-2.5 text-sm text-[#1C1917] dark:border-[#2A2F38] dark:bg-[#111316] dark:text-[#F2EFEA]"
              />
            </div>

            <div className="grid min-w-0 grid-cols-2 gap-3">
              <div className="min-w-0">
                <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                  Progression
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={currentValue}
                  onChange={(e) => setCurrentValue(Number(e.target.value))}
                  className="w-full min-w-0 max-w-full rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3 py-2.5 text-sm tabular-nums text-[#1C1917] dark:border-[#2A2F38] dark:bg-[#111316] dark:text-[#F2EFEA]"
                />
              </div>
              <div className="min-w-0">
                <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                  Cible *
                </label>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={targetValue}
                  onChange={(e) => setTargetValue(Number(e.target.value))}
                  className="w-full min-w-0 max-w-full rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3 py-2.5 text-sm tabular-nums text-[#1C1917] dark:border-[#2A2F38] dark:bg-[#111316] dark:text-[#F2EFEA]"
                />
              </div>
            </div>

            <div className="min-w-0">
              <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                Unité (sélectionnable et modifiable)
              </label>
              <CategorySelect
                value={unit}
                onChange={setUnit}
                categories={goalUnits}
                customCategories={customGoalUnits}
                onAddCategory={addGoalUnit}
                onRenameCategory={renameGoalUnit}
                onRemoveCustomCategory={removeGoalUnit}
                onRestoreDefaults={restoreDefaultGoalUnits}
                hasHiddenDefaults={hiddenDefaultGoalUnits.length > 0}
                labelOverrides={goalUnitOverrides}
                placeholder="Nouvelle unité…"
                ariaLabel="Unité de mesure"
                selectClassName="min-h-[42px] rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3 text-sm text-[#1C1917] dark:border-[#2A2F38] dark:bg-[#111316] dark:text-[#F2EFEA]"
              />
            </div>

            <div className="grid min-w-0 gap-3 sm:col-span-2 sm:grid-cols-3">
              <div className="min-w-0">
                <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                  Date de début
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full min-w-0 max-w-full rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3 py-2.5 text-sm text-[#1C1917] dark:border-[#2A2F38] dark:bg-[#111316] dark:text-[#F2EFEA]"
                />
              </div>

              <div className="min-w-0">
                <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                  Échéance
                </label>
                <input
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="w-full min-w-0 max-w-full rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3 py-2.5 text-sm text-[#1C1917] dark:border-[#2A2F38] dark:bg-[#111316] dark:text-[#F2EFEA]"
                />
              </div>

              <div className="min-w-0">
                <label className="mb-1.5 block text-xs font-medium text-[#57534E] dark:text-[#A6A29A]">
                  Heure de rappel
                </label>
                <input
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                  className="w-full min-w-0 max-w-full rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3 py-2.5 text-sm text-[#1C1917] dark:border-[#2A2F38] dark:bg-[#111316] dark:text-[#F2EFEA]"
                />
              </div>
            </div>

            <div className="min-w-0 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3.5 sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--app-ink)]">
                    <CalendarPlus className="h-4 w-4 text-[var(--app-accent)]" />
                    Ajouter au calendrier Google
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--app-ink-muted)]">
                    Optionnel : synchronisez la période de l’objectif ou téléchargez le fichier .ics.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {editing && (
                    <button
                      type="button"
                      onClick={() =>
                        downloadGoalIcs({
                          ...editing,
                          title: title.trim() || editing.title,
                          startDate,
                          deadline,
                          reminderTime,
                        })
                      }
                      className="cursor-pointer rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--app-ink)] hover:border-[var(--app-accent)]"
                    >
                      Export .ics
                    </button>
                  )}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={googleCalendarEnabled}
                    onClick={() => setGoogleCalendarEnabled((v) => !v)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                      googleCalendarEnabled ? 'bg-blue-600' : 'bg-[var(--app-border-strong)]'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                        googleCalendarEnabled ? 'translate-x-5.5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>

            {/* Key details to achieve the goal */}
            <div className="min-w-0 space-y-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3.5 sm:col-span-2">
              <p className="text-xs font-semibold text-[var(--app-gold)]">
                Pour réussir cet objectif
              </p>
              <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                <label className="min-w-0 space-y-1 text-xs">
                  <span className="font-medium text-[var(--app-ink-muted)]">
                    Pourquoi ? (motivation & bénéfices)
                  </span>
                  <textarea
                    rows={2}
                    value={draftWhy}
                    onChange={(e) => setDraftWhy(e.target.value)}
                    placeholder="Pourquoi cet objectif est important pour vous et votre foi…"
                    className="w-full min-w-0 max-w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2 text-xs text-[var(--app-ink)]"
                  />
                </label>

                <label className="min-w-0 space-y-1 text-xs">
                  <span className="font-medium text-[var(--app-ink-muted)]">
                    Comment ? (stratégie, moyens, rythme)
                  </span>
                  <textarea
                    rows={2}
                    value={draftHow}
                    onChange={(e) => setDraftHow(e.target.value)}
                    placeholder="Comment allez-vous vous organiser concrètement chaque jour/semaine ?"
                    className="w-full min-w-0 max-w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2 text-xs text-[var(--app-ink)]"
                  />
                </label>

                <label className="min-w-0 space-y-1 text-xs">
                  <span className="font-medium text-[var(--app-ink-muted)]">
                    Obstacles prévus & solutions
                  </span>
                  <input
                    type="text"
                    value={draftObstacles}
                    onChange={(e) => setDraftObstacles(e.target.value)}
                    placeholder="Ce qui pourrait freiner + comment y faire face"
                    className="w-full min-w-0 max-w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2 text-xs text-[var(--app-ink)]"
                  />
                </label>

                <label className="min-w-0 space-y-1 text-xs">
                  <span className="font-medium text-[var(--app-ink-muted)]">
                    Soutien & redevabilité
                  </span>
                  <input
                    type="text"
                    value={draftAccountability}
                    onChange={(e) => setDraftAccountability(e.target.value)}
                    placeholder="Qui vous encourage, conseille ou prie avec vous ?"
                    className="w-full min-w-0 max-w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2 text-xs text-[var(--app-ink)]"
                  />
                </label>

                <label className="min-w-0 space-y-1 text-xs sm:col-span-2">
                  <span className="font-medium text-[var(--app-ink-muted)]">
                    Récompense (une fois l’objectif atteint)
                  </span>
                  <input
                    type="text"
                    value={draftReward}
                    onChange={(e) => setDraftReward(e.target.value)}
                    placeholder="Comment célébrer votre victoire ? (sortie, temps de repos, cadeau…)"
                    className="w-full min-w-0 max-w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2 text-xs text-[var(--app-ink)]"
                  />
                </label>
              </div>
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

      {mainTab === 'list' && filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E4DFD6] bg-white p-12 text-center dark:border-[#2A2F38] dark:bg-[#191C21]">
          <h3 className="mb-2 font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA]">
            Définissez vos objectifs
          </h3>
          <p className="mx-auto mb-6 max-w-md text-sm text-[#57534E] dark:text-[#A6A29A]">
            Précisez le pourquoi, le comment, les étapes, le soutien et votre récompense, puis reliez vos ressources de l’application.
          </p>
          <button
            type="button"
            onClick={openNew}
            className="app-accent-btn cursor-pointer rounded-lg px-5 py-2.5 text-sm font-medium"
          >
            Créer mon premier objectif
          </button>
        </div>
      ) : mainTab === 'list' ? (
        <div className="grid min-w-0 gap-4 md:grid-cols-2">
          {filtered.map((goal) => {
            const pct = Math.min(100, Math.round((goal.currentValue / goal.targetValue) * 100));
            const plan: GoalActionPlan = actionPlans[goal.id] || { tasks: [] };
            const GoalIcon = getGoalHabitIconComponent(plan.icon, 'Target');
            const planExpanded = Boolean(expandedPlanIds[goal.id]);
            const tasksDone = plan.tasks.filter((t) => t.done).length;
            const nextPriorityTask =
              plan.tasks.find((t) => !t.done && t.priority === 'high') ||
              plan.tasks.find((t) => !t.done);
            const linkedHabits = habits.filter((h) => h.linkedGoalId === goal.id);
            const allLinked = getAllLinkedForGoal(goal.id);
            const taskDraft = taskDrafts[goal.id] || {
              title: '',
              priority: 'high' as const,
              dueDate: '',
            };

            return (
              <article
                key={goal.id}
                className="flex min-w-0 flex-col justify-between gap-4 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-5"
              >
                <div className="min-w-0 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
                        <GoalIcon className="h-4.5 w-4.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs text-[var(--app-ink-muted)]">
                          {getGoalCategoryLabel(goal.category, GOAL_CATEGORIES)} ·{' '}
                          {GOAL_STATUS_LABELS[goal.status]}
                        </p>
                        <h3 className="mt-0.5 font-serif text-2xl leading-snug text-[#1C1917] dark:text-[#F2EFEA]">
                          {goal.title}
                        </h3>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openPrintGoal(goal)}
                        aria-label="Plein écran / Imprimer"
                        title="Plein écran / Export PDF ou PNG"
                        className="cursor-pointer p-1.5 text-[#57534E] hover:text-[var(--app-accent)] dark:text-[#A6A29A]"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadGoalIcs(goal)}
                        aria-label="Exporter au calendrier (.ics)"
                        title="Exporter au calendrier (.ics)"
                        className="cursor-pointer p-1.5 text-[#57534E] hover:text-[var(--app-accent)] dark:text-[#A6A29A]"
                      >
                        <CalendarPlus className="h-3.5 w-3.5" />
                      </button>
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
                        onClick={() => void handleRequestDeleteGoal(goal)}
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

                  {(plan.why || plan.how || plan.reward) && (
                    <div className="space-y-1.5 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3 text-xs">
                      {plan.why && (
                        <p className="text-[var(--app-ink)]">
                          <span className="font-semibold text-[var(--app-gold)]">Pourquoi : </span>
                          {plan.why}
                        </p>
                      )}
                      {plan.how && (
                        <p className="text-[var(--app-ink)]">
                          <span className="font-semibold text-[var(--app-accent)]">Comment : </span>
                          {plan.how}
                        </p>
                      )}
                      {plan.reward && (
                        <p className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                          <Award className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            <strong>Récompense :</strong> {plan.reward}
                          </span>
                        </p>
                      )}
                    </div>
                  )}

                  {(goal.startDate || goal.deadline || goal.reminderTime || goal.googleCalendarEnabled) && (
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums text-[var(--app-ink-muted)]">
                      {goal.startDate && <span>Début : {formatFrenchDate(goal.startDate)}</span>}
                      {goal.deadline && <span>· Échéance : {formatFrenchDate(goal.deadline)}</span>}
                      {goal.reminderTime && <span>· Rappel à {goal.reminderTime}</span>}
                      {goal.googleCalendarEnabled && (
                        <span className="inline-flex items-center gap-1 rounded bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                          Google Calendar
                        </span>
                      )}
                    </p>
                  )}

                  {nextPriorityTask && (
                    <button
                      type="button"
                      onClick={() => handleToggleTask(goal.id, nextPriorityTask.id)}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-lg border border-[var(--app-gold)]/35 bg-[var(--app-gold)]/10 px-3 py-2 text-left text-xs"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--app-gold)]" />
                      <span className="truncate font-medium text-[var(--app-ink)]">
                        Prochaine étape : {nextPriorityTask.title}
                      </span>
                    </button>
                  )}

                  {/* Collapsible Goal Plan (Pourquoi, Comment, Obstacles, Soutien, Récompense, Étapes) */}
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
                        Plan & étapes pour réussir
                        {plan.tasks.length > 0 && (
                          <span className="rounded-md bg-[var(--app-accent-soft)] px-1.5 py-0.5 text-[10px] tabular-nums text-[var(--app-accent)]">
                            {tasksDone}/{plan.tasks.length}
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
                          <span className="font-semibold text-[var(--app-gold)]">Pourquoi ?</span>
                          <textarea
                            rows={2}
                            value={plan.why || ''}
                            onChange={(e) =>
                              updatePlan(goal.id, (c) => ({ ...c, why: e.target.value }))
                            }
                            placeholder="Motivation profonde & bénéfices…"
                            className="w-full min-w-0 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1.5 text-xs text-[var(--app-ink)]"
                          />
                        </label>

                        <label className="block space-y-1">
                          <span className="font-semibold text-[var(--app-gold)]">Comment ?</span>
                          <textarea
                            rows={2}
                            value={plan.how || ''}
                            onChange={(e) =>
                              updatePlan(goal.id, (c) => ({ ...c, how: e.target.value }))
                            }
                            placeholder="Stratégie, moyens et rythme…"
                            className="w-full min-w-0 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1.5 text-xs text-[var(--app-ink)]"
                          />
                        </label>

                        <div className="grid gap-2 sm:grid-cols-2">
                          <label className="block min-w-0 space-y-1">
                            <span className="font-semibold text-[var(--app-gold)]">
                              Obstacles & solutions
                            </span>
                            <input
                              type="text"
                              value={plan.obstacles || ''}
                              onChange={(e) =>
                                updatePlan(goal.id, (c) => ({ ...c, obstacles: e.target.value }))
                              }
                              placeholder="Freins prévus + solutions"
                              className="w-full min-w-0 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1.5 text-xs text-[var(--app-ink)]"
                            />
                          </label>
                          <label className="block min-w-0 space-y-1">
                            <span className="font-semibold text-[var(--app-gold)]">
                              Soutien & redevabilité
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
                              placeholder="Mentor, ami, groupe…"
                              className="w-full min-w-0 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1.5 text-xs text-[var(--app-ink)]"
                            />
                          </label>
                        </div>

                        <label className="block space-y-1">
                          <span className="font-semibold text-[var(--app-gold)]">Récompense</span>
                          <input
                            type="text"
                            value={plan.reward || ''}
                            onChange={(e) =>
                              updatePlan(goal.id, (c) => ({ ...c, reward: e.target.value }))
                            }
                            placeholder="Votre récompense une fois accompli"
                            className="w-full min-w-0 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1.5 text-xs text-[var(--app-ink)]"
                          />
                        </label>

                        <div className="space-y-1.5">
                          <span className="font-semibold text-[var(--app-gold)]">
                            Étapes & tâches concrètes
                          </span>
                          {plan.tasks.length > 0 && (
                            <div className="space-y-1">
                              {plan.tasks.map((tItem, idx) => (
                                <div
                                  key={tItem.id}
                                  className="flex items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1.5"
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
                                    className={`min-w-0 flex-1 truncate ${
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
                                    onClick={() => handleMoveTask(goal.id, tItem.id, -1)}
                                    disabled={idx === 0}
                                    aria-label="Monter"
                                    className="cursor-pointer p-0.5 text-[var(--app-ink-muted)] disabled:opacity-30"
                                  >
                                    <ArrowUp className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleMoveTask(goal.id, tItem.id, 1)}
                                    disabled={idx === plan.tasks.length - 1}
                                    aria-label="Descendre"
                                    className="cursor-pointer p-0.5 text-[var(--app-ink-muted)] disabled:opacity-30"
                                  >
                                    <ArrowDown className="h-3 w-3" />
                                  </button>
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
                              placeholder="Nouvelle étape…"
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
                      </div>
                    )}
                  </div>

                  {/* Linked Habits */}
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
      ) : null}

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

      {/* Explicit Confirmation Modal before updating/deleting existing Google Calendar event */}
      {gcalConfirm && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setGcalConfirm(null)}
        >
          <div
            className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-5 text-[var(--app-ink)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-serif text-xl font-semibold">
              {gcalConfirm.mode === 'delete'
                ? 'Supprimer de Google Calendar ?'
                : 'Mettre à jour dans Google Calendar ?'}
            </h3>
            <p className="text-xs leading-relaxed text-[var(--app-ink-muted)]">
              {gcalConfirm.mode === 'delete'
                ? `L’objectif « ${gcalConfirm.goal.title} » est lié à un événement Google Calendar. Souhaitez-vous aussi supprimer l’événement dans Google Calendar ?`
                : 'Cet objectif est déjà synchronisé avec Google Calendar. Confirmez-vous la mise à jour de l’événement Google Calendar ?'}
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setGcalConfirm(null)}
                className="cursor-pointer rounded-lg border border-[var(--app-border)] px-3.5 py-2 text-xs font-medium text-[var(--app-ink-muted)]"
              >
                Annuler
              </button>
              {gcalConfirm.mode === 'update' ? (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      const ctx = gcalConfirm;
                      setGcalConfirm(null);
                      await finalizeGoalSave(ctx.payload, ctx.existingId, 'none');
                    }}
                    className="cursor-pointer rounded-lg border border-[var(--app-border)] px-3.5 py-2 text-xs font-medium text-[var(--app-ink)]"
                  >
                    App uniquement
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const ctx = gcalConfirm;
                      setGcalConfirm(null);
                      await finalizeGoalSave(
                        ctx.payload,
                        ctx.existingId,
                        ctx.payload.googleCalendarEnabled ? 'upsert' : 'delete'
                      );
                    }}
                    className="app-accent-btn cursor-pointer rounded-lg px-4 py-2 text-xs font-semibold"
                  >
                    Confirmer Google Calendar
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      const g = gcalConfirm.goal;
                      setGcalConfirm(null);
                      await removeGoal(g.id);
                      showToast('Objectif supprimé localement.');
                    }}
                    className="cursor-pointer rounded-lg border border-[var(--app-border)] px-3.5 py-2 text-xs font-medium text-[var(--app-ink)]"
                  >
                    App uniquement
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const g = gcalConfirm.goal;
                      setGcalConfirm(null);
                      if (g.googleCalendarEventId) {
                        try {
                          await deleteGoogleCalendarEvent(g.googleCalendarEventId);
                        } catch {
                          // ignore remote error
                        }
                      }
                      await removeGoal(g.id);
                      showToast('Objectif et événement Google Calendar supprimés.');
                    }}
                    className="cursor-pointer rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white"
                  >
                    Supprimer partout
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <NoteFullscreenPrintModal
        open={printGoalDoc !== null}
        doc={printGoalDoc}
        onClose={() => setPrintGoalDoc(null)}
      />
    </div>
  );
}

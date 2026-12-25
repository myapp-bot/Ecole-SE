import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Award,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Flame,
  Link2,
  Pencil,
  Plus,
  Timer,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { CategorySelect } from '../components/CategorySelect';
import {
  computeFocusStreak,
  GoalFocusTimer,
  loadGoalSessions,
  saveGoalSessions,
  type GoalFocusSession,
} from '../components/GoalFocusTimer';
import { getGoalHabitIconComponent, IconPicker } from '../components/IconPicker';
import { useLanguage } from '../context/LanguageContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useBackOverlay } from '../lib/backNavigation';
import { todayIso } from '../lib/constants';
import { useSectionCategories } from '../lib/customCategories';
import { EXTRAS_UPDATED_EVENT } from '../lib/extrasEvents';
import {
  computeGoalHabitStreak,
  computeHabitAnalytics,
  computeLongestHabitStreak,
  DEFAULT_HABIT_CATEGORIES,
  DEFAULT_HABIT_UNITS,
  getLast7Days,
  HABIT_FREQUENCY_LABELS,
  HABIT_TIME_LABELS,
  loadHabits,
  saveHabits,
  useSectionUnits,
  type HabitFrequency,
  type HabitItem,
  type HabitTimeOfDay,
} from '../lib/goalExtras';
import type { AppSection } from '../lib/types';

interface HabitsViewProps {
  onNavigate?: (section: AppSection) => void;
}

export function HabitsView({ onNavigate }: HabitsViewProps) {
  const { goals, updateGoalProgress, showToast } = useWorkspace();
  const { t } = useLanguage();
  const {
    categories,
    customCategories,
    hiddenDefaults,
    labelOverrides,
    getCategoryLabel,
    addCategory,
    renameCategory,
    removeCategory,
    restoreDefaults,
  } = useSectionCategories('habits', DEFAULT_HABIT_CATEGORIES);

  const {
    units,
    customUnits,
    hiddenDefaultUnits,
    unitOverrides,
    getUnitLabel,
    addUnit,
    renameUnit,
    removeUnit,
    restoreDefaultUnits,
  } = useSectionUnits('habits', DEFAULT_HABIT_UNITS);

  const [habits, setHabits] = useState<HabitItem[]>(() => loadHabits());
  const [sessions, setSessions] = useState<GoalFocusSession[]>(() => loadGoalSessions());

  useEffect(() => {
    const sync = () => {
      setHabits(loadHabits());
      setSessions(loadGoalSessions());
    };
    window.addEventListener(EXTRAS_UPDATED_EVENT, sync);
    return () => window.removeEventListener(EXTRAS_UPDATED_EVENT, sync);
  }, []);
  const [activeTab, setActiveTab] = useState<'habits' | 'stats' | 'pomodoro'>('habits');
  const [timerHabitId, setTimerHabitId] = useState('');
  const [timerGoalId, setTimerGoalId] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<HabitItem | null>(null);
  const [goalFilter, setGoalFilter] = useState<string>('all');

  const [title, setTitle] = useState('');
  const [icon, setIcon] = useState('Flame');
  const [category, setCategory] = useState(DEFAULT_HABIT_CATEGORIES[0]);
  const [frequency, setFrequency] = useState<HabitFrequency>('daily');
  const [timeOfDay, setTimeOfDay] = useState<HabitTimeOfDay>('morning');
  const [targetValue, setTargetValue] = useState<number>(1);
  const [unit, setUnit] = useState<string>(DEFAULT_HABIT_UNITS[0]);
  const [linkedGoalId, setLinkedGoalId] = useState('');
  const [reminderTime, setReminderTime] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useBackOverlay('habits-form', showForm, 55, () => setShowForm(false));

  const last7Days = useMemo(() => getLast7Days(), []);
  const today = todayIso();

  const persist = (next: HabitItem[]) => {
    setHabits(next);
    saveHabits(next);
  };

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setIcon('Flame');
    setCategory(categories[0] || DEFAULT_HABIT_CATEGORIES[0]);
    setFrequency('daily');
    setTimeOfDay('morning');
    setTargetValue(1);
    setUnit(units[0] || DEFAULT_HABIT_UNITS[0]);
    setLinkedGoalId('');
    setReminderTime('');
    setNotes('');
    setFormError(null);
    setShowForm(true);
  };

  const openEdit = (h: HabitItem) => {
    setEditing(h);
    setTitle(h.title);
    setIcon(h.icon || 'Flame');
    setCategory(h.category);
    setFrequency(h.frequency);
    setTimeOfDay(h.timeOfDay);
    setTargetValue(h.targetValue || 1);
    setUnit(h.unit || units[0] || DEFAULT_HABIT_UNITS[0]);
    setLinkedGoalId(h.linkedGoalId || '');
    setReminderTime(h.reminderTime || '');
    setNotes(h.notes || '');
    setFormError(null);
    setShowForm(true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Saisissez le nom de votre habitude.');
      return;
    }
    const cleanTarget = Math.max(1, Number(targetValue) || 1);
    const cleanUnit = unit.trim();
    if (editing) {
      persist(
        habits.map((item) =>
          item.id === editing.id
            ? {
                ...item,
                title: title.trim(),
                icon,
                category,
                frequency,
                timeOfDay,
                targetValue: cleanTarget,
                unit: cleanUnit,
                linkedGoalId: linkedGoalId || undefined,
                reminderTime: reminderTime || undefined,
                notes: notes.trim() || undefined,
              }
            : item
        )
      );
      showToast('Habitude mise à jour.');
    } else {
      const created: HabitItem = {
        id: `hab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        title: title.trim(),
        icon,
        category,
        frequency,
        timeOfDay,
        targetValue: cleanTarget,
        unit: cleanUnit,
        linkedGoalId: linkedGoalId || undefined,
        reminderTime: reminderTime || undefined,
        notes: notes.trim() || undefined,
        checkedDates: [],
        createdAt: new Date().toISOString(),
      };
      persist([created, ...habits]);
      showToast('Nouvelle habitude créée.');
    }
    setShowForm(false);
  };

  const handleToggleDay = async (habit: HabitItem, dateIso: string) => {
    const exists = habit.checkedDates.includes(dateIso);
    const nextDates = exists
      ? habit.checkedDates.filter((d) => d !== dateIso)
      : [...habit.checkedDates, dateIso].sort();
    persist(habits.map((h) => (h.id === habit.id ? { ...h, checkedDates: nextDates } : h)));

    if (dateIso === today && habit.linkedGoalId) {
      const goal = goals.find((g) => g.id === habit.linkedGoalId);
      if (goal) {
        const delta = exists ? -1 : 1;
        await updateGoalProgress(goal, Math.max(0, goal.currentValue + delta));
      }
    }
    if (dateIso === today) {
      showToast(
        exists
          ? `Habitude décochée (${habit.title}).`
          : `Bravo ! « ${habit.title} » accompli aujourd’hui.`
      );
    }
  };

  const filtered = habits.filter((h) => {
    if (goalFilter === 'standalone') return !h.linkedGoalId;
    if (goalFilter !== 'all') return h.linkedGoalId === goalFilter;
    return true;
  });

  const checkedTodayCount = habits.filter((h) => h.checkedDates.includes(today)).length;
  const focusStreak = useMemo(() => computeFocusStreak(sessions), [sessions]);
  const analytics = useMemo(() => computeHabitAnalytics(habits, sessions), [habits, sessions]);

  const todayMinutes = useMemo(
    () =>
      sessions
        .filter((s) => s.date === today)
        .reduce((acc, s) => acc + s.durationMinutes, 0),
    [sessions, today]
  );

  const handleSessionCompleted = async (session: GoalFocusSession, autoTrack: boolean) => {
    setSessions((prev) => {
      const next = [session, ...prev];
      saveGoalSessions(next);
      return next;
    });

    let advancedGoal = false;
    if (autoTrack && session.habitId) {
      const habit = habits.find((h) => h.id === session.habitId);
      if (habit && !habit.checkedDates.includes(today)) {
        const nextDates = [...habit.checkedDates, today].sort();
        persist(habits.map((h) => (h.id === habit.id ? { ...h, checkedDates: nextDates } : h)));
        if (habit.linkedGoalId) {
          const linked = goals.find((g) => g.id === habit.linkedGoalId);
          if (linked) {
            await updateGoalProgress(linked, linked.currentValue + 1);
            advancedGoal = true;
          }
        }
      }
    }
    if (autoTrack && !advancedGoal && session.goalId) {
      const target = goals.find((g) => g.id === session.goalId);
      if (target) {
        await updateGoalProgress(target, target.currentValue + 1);
      }
    }
    showToast(`Session enregistrée (${session.durationMinutes} min).`);
  };

  return (
    <div className="min-w-0 max-w-full space-y-5 overflow-x-hidden pb-10">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-[0.14em] uppercase text-[var(--app-gold)]">
            {t.habits.eyebrow}
          </p>
          <h1 className="mt-1 font-serif text-3xl text-[var(--app-ink)] sm:text-4xl">
            {t.habits.title}
          </h1>
          <p className="mt-1 text-sm tabular-nums text-[var(--app-ink-muted)]">
            {t.habits.subtitle} · {checkedTodayCount}/{habits.length} {t.dashboard.habitsCompletedRatio}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setActiveTab('habits');
            openNew();
          }}
          className="app-accent-btn inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium"
        >
          <Plus className="h-4 w-4" />
          {t.habits.newHabit}
        </button>
      </div>

      {/* Main Tabs: Habitudes / Statistiques / Pomodoro & Ambiance */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-muted)] p-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('habits')}
          className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition sm:flex-none sm:px-4 ${
            activeTab === 'habits'
              ? 'bg-[var(--app-surface)] text-[var(--app-ink)] shadow-xs'
              : 'text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]'
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
          {t.habits.tabHabits} ({habits.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('stats')}
          className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition sm:flex-none sm:px-4 ${
            activeTab === 'stats'
              ? 'bg-[var(--app-surface)] text-[var(--app-gold)] shadow-xs'
              : 'text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]'
          }`}
        >
          <BarChart3 className="h-3.5 w-3.5 text-[var(--app-gold)]" />
          {t.habits.tabStats}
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
          {t.habits.tabPomodoro}
        </button>
      </div>

      {/* Enriched KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="app-surface rounded-xl p-3.5">
          <p className="inline-flex items-center gap-1 text-[11px] text-[var(--app-ink-muted)]">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            Aujourd’hui
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {checkedTodayCount} / {habits.length}
          </p>
        </div>
        <div className="app-surface rounded-xl p-3.5">
          <p className="inline-flex items-center gap-1 text-[11px] text-[var(--app-ink-muted)]">
            <TrendingUp className="h-3.5 w-3.5 text-[var(--app-accent)]" />
            Assiduité (7 j)
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {analytics.rate7Days}%
          </p>
        </div>
        <div className="app-surface rounded-xl p-3.5">
          <p className="inline-flex items-center gap-1 text-[11px] text-[var(--app-ink-muted)]">
            <Flame className="h-3.5 w-3.5 text-[var(--app-gold)]" />
            Série max (record {analytics.bestLongestStreak} j)
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {analytics.currentBestStreak} j
          </p>
        </div>
        <div className="app-surface rounded-xl p-3.5">
          <p className="inline-flex items-center gap-1 text-[11px] text-[var(--app-ink-muted)]">
            <Timer className="h-3.5 w-3.5 text-[var(--app-accent)]" />
            Focus ({todayMinutes}m auj.)
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {focusStreak} j
          </p>
        </div>
      </div>

      {/* Enriched Statistics Tab */}
      {activeTab === 'stats' && (
        <section className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="app-surface rounded-xl p-4">
              <p className="text-[11px] text-[var(--app-ink-muted)]">Taux sur 30 jours</p>
              <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
                {analytics.rate30Days}%
              </p>
            </div>
            <div className="app-surface rounded-xl p-4">
              <p className="text-[11px] text-[var(--app-ink-muted)]">Total validations</p>
              <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
                {analytics.totalCheckIns}
              </p>
            </div>
            <div className="app-surface rounded-xl p-4">
              <p className="text-[11px] text-[var(--app-ink-muted)]">Record historique</p>
              <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-gold)]">
                {analytics.bestLongestStreak} j
              </p>
            </div>
            <div className="app-surface rounded-xl p-4">
              <p className="text-[11px] text-[var(--app-ink-muted)]">Focus Pomodoro total</p>
              <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-accent)]">
                {analytics.focusTotalMinutes} min
              </p>
              <p className="text-[10px] tabular-nums text-[var(--app-ink-muted)]">
                {analytics.focusWeekMinutes} min cette semaine
              </p>
            </div>
          </div>

          {/* 7-day Visual Consistency Chart */}
          <div className="app-surface space-y-3 rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-xl text-[var(--app-ink)]">
                Régularité des 7 derniers jours
              </h2>
              <span className="text-xs tabular-nums text-[var(--app-ink-muted)]">
                Moyenne : {analytics.rate7Days}%
              </span>
            </div>
            <div className="grid grid-cols-7 gap-2 pt-2">
              {analytics.daily7.map((d) => (
                <div key={d.iso} className="flex flex-col items-center gap-1.5">
                  <span className="text-[10px] tabular-nums text-[var(--app-ink-muted)]">
                    {d.pct}%
                  </span>
                  <div className="flex h-24 w-full max-w-[34px] items-end overflow-hidden rounded-lg bg-[var(--app-surface-muted)] p-0.5">
                    <div
                      className={`w-full rounded-md transition-all ${
                        d.pct >= 80
                          ? 'bg-emerald-600'
                          : d.pct > 0
                            ? 'bg-[var(--app-accent)]'
                            : 'bg-transparent'
                      }`}
                      style={{ height: `${Math.max(d.pct, d.doneCount > 0 ? 12 : 0)}%` }}
                    />
                  </div>
                  <span
                    className={`text-[11px] font-semibold ${
                      d.isToday ? 'text-[var(--app-accent)]' : 'text-[var(--app-ink-muted)]'
                    }`}
                  >
                    {d.shortLabel} {d.dayNum}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {/* Moments de la journée */}
            <div className="app-surface space-y-3 rounded-2xl p-5">
              <h2 className="inline-flex items-center gap-1.5 font-serif text-xl text-[var(--app-ink)]">
                <Clock className="h-4 w-4 text-[var(--app-accent)]" />
                Répartition par moment
              </h2>
              <div className="space-y-2.5">
                {analytics.byTimeOfDay.map((row) => {
                  const pct = row.total > 0 ? Math.round((row.doneToday / row.total) * 100) : 0;
                  return (
                    <div key={row.slot} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-[var(--app-ink)]">{row.label}</span>
                        <span className="tabular-nums text-[var(--app-ink-muted)]">
                          {row.doneToday}/{row.total} aujourd’hui
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--app-surface-muted)]">
                        <div
                          className="h-full rounded-full bg-[var(--app-accent)]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Classement & Détail par habitude */}
            <div className="app-surface space-y-3 rounded-2xl p-5">
              <h2 className="inline-flex items-center gap-1.5 font-serif text-xl text-[var(--app-ink)]">
                <Award className="h-4 w-4 text-[var(--app-gold)]" />
                Détail par habitude (30 jours)
              </h2>
              {habits.length === 0 ? (
                <p className="text-xs text-[var(--app-ink-muted)]">
                  Ajoutez des habitudes pour voir leur régularité détaillée.
                </p>
              ) : (
                <div className="space-y-2">
                  {habits.map((h) => {
                    const HabitIcon = getGoalHabitIconComponent(h.icon, 'Flame');
                    const currStreak = computeGoalHabitStreak(h.checkedDates);
                    const record = computeLongestHabitStreak(h.checkedDates);
                    return (
                      <div
                        key={h.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
                            <HabitIcon className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[var(--app-ink)]">{h.title}</p>
                            <p className="text-[10px] text-[var(--app-ink-muted)]">
                              {h.checkedDates.length} validations · record {record} j
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 font-semibold tabular-nums text-[var(--app-gold)]">
                          {currStreak} j
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {activeTab === 'pomodoro' && (
        <GoalFocusTimer
          goals={goals}
          habits={habits}
          sessions={sessions}
          initialGoalId={timerGoalId}
          initialHabitId={timerHabitId}
          onSessionCompleted={(s, autoTrack) => void handleSessionCompleted(s, autoTrack)}
          onDeleteSession={(id) => {
            setSessions((prev) => {
              const next = prev.filter((s) => s.id !== id);
              saveGoalSessions(next);
              return next;
            });
          }}
        />
      )}

      {activeTab === 'habits' && (
        <>
          {/* Filter by linked goal */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <select
                value={goalFilter}
                onChange={(e) => setGoalFilter(e.target.value)}
                className="min-h-[38px] max-w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs text-[var(--app-ink)]"
              >
                <option value="all">Toutes les habitudes</option>
                <option value="standalone">Habitudes indépendantes</option>
                {goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    Liées à : {g.title}
                  </option>
                ))}
              </select>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('goals')}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[var(--app-accent)] hover:underline"
              >
                <Compass className="h-3.5 w-3.5" />
                Voir mes objectifs
              </button>
            )}
          </div>

          {/* Add / Edit Form — strictly mobile overflow-safe */}
          {showForm && (
            <form
              onSubmit={handleSubmit}
              className="app-surface w-full max-w-full min-w-0 space-y-4 overflow-hidden rounded-2xl p-4 sm:p-6"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="min-w-0 truncate font-serif text-2xl text-[var(--app-ink)]">
                  {editing ? 'Modifier l’habitude' : 'Nouvelle habitude'}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="shrink-0 cursor-pointer p-1.5 text-[var(--app-ink-muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                <div className="min-w-0 sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                    Routine / habitude *
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={140}
                    placeholder="Ex. 15 min de prière au réveil, Lire 2 chapitres…"
                    className="w-full min-w-0 max-w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3.5 py-2.5 text-sm text-[var(--app-ink)]"
                  />
                </div>

                <div className="min-w-0 sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                    Icône de l’habitude
                  </label>
                  <IconPicker value={icon} defaultIcon="Flame" onChange={setIcon} />
                </div>

                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                    Catégorie
                  </label>
                  <CategorySelect
                    value={category}
                    onChange={setCategory}
                    categories={categories}
                    customCategories={customCategories}
                    onAddCategory={addCategory}
                    onRenameCategory={renameCategory}
                    onRemoveCustomCategory={removeCategory}
                    onRestoreDefaults={restoreDefaults}
                    hasHiddenDefaults={hiddenDefaults.length > 0}
                    labelOverrides={labelOverrides}
                  />
                </div>

                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                    Objectif lié (facultatif)
                  </label>
                  <select
                    value={linkedGoalId}
                    onChange={(e) => setLinkedGoalId(e.target.value)}
                    className="min-h-[40px] w-full min-w-0 max-w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-sm text-[var(--app-ink)]"
                  >
                    <option value="">— Aucun (habitude autonome) —</option>
                    {goals.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                    Quantité visée par séance
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    value={targetValue}
                    onChange={(e) => setTargetValue(Number(e.target.value))}
                    className="min-h-[40px] w-full min-w-0 max-w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-sm tabular-nums text-[var(--app-ink)]"
                  />
                </div>

                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                    Unité (sélectionnable et modifiable)
                  </label>
                  <CategorySelect
                    value={unit}
                    onChange={setUnit}
                    categories={units}
                    customCategories={customUnits}
                    onAddCategory={addUnit}
                    onRenameCategory={renameUnit}
                    onRemoveCustomCategory={removeUnit}
                    onRestoreDefaults={restoreDefaultUnits}
                    hasHiddenDefaults={hiddenDefaultUnits.length > 0}
                    labelOverrides={unitOverrides}
                    placeholder="Nouvelle unité…"
                    ariaLabel="Unité"
                  />
                </div>

                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                    Fréquence
                  </label>
                  <select
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value as HabitFrequency)}
                    className="min-h-[40px] w-full min-w-0 max-w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-sm text-[var(--app-ink)]"
                  >
                    {(Object.keys(HABIT_FREQUENCY_LABELS) as HabitFrequency[]).map((k) => (
                      <option key={k} value={k}>
                        {HABIT_FREQUENCY_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid min-w-0 grid-cols-2 gap-3">
                  <div className="min-w-0">
                    <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                      Moment
                    </label>
                    <select
                      value={timeOfDay}
                      onChange={(e) => setTimeOfDay(e.target.value as HabitTimeOfDay)}
                      className="min-h-[40px] w-full min-w-0 max-w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-2 text-sm text-[var(--app-ink)]"
                    >
                      {(Object.keys(HABIT_TIME_LABELS) as HabitTimeOfDay[]).map((k) => (
                        <option key={k} value={k}>
                          {HABIT_TIME_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="min-w-0">
                    <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                      Rappel
                    </label>
                    <input
                      type="time"
                      value={reminderTime}
                      onChange={(e) => setReminderTime(e.target.value)}
                      className="min-h-[40px] w-full min-w-0 max-w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-2 text-sm text-[var(--app-ink)]"
                    />
                  </div>
                </div>

                <div className="min-w-0 sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                    Note ou déclencheur (ex. « Après le café du matin »)
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    maxLength={180}
                    placeholder="Astuce pour ne pas oublier cette routine…"
                    className="w-full min-w-0 max-w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3.5 py-2 text-sm text-[var(--app-ink)]"
                  />
                </div>
              </div>

              {formError && <p className="text-xs text-rose-600">{formError}</p>}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="cursor-pointer rounded-lg border border-[var(--app-border)] px-4 py-2 text-xs font-medium text-[var(--app-ink-muted)]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="app-accent-btn cursor-pointer rounded-lg px-5 py-2 text-xs font-semibold"
                >
                  {editing ? 'Mettre à jour' : 'Créer'}
                </button>
              </div>
            </form>
          )}

          {/* 7-day Habits Grid */}
          {filtered.length === 0 ? (
            <div className="app-surface rounded-2xl p-10 text-center">
              <Flame className="mx-auto mb-3 h-10 w-10 text-[var(--app-gold)] opacity-80" />
              <h3 className="font-serif text-2xl text-[var(--app-ink)]">
                Construisez des routines fidèles
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--app-ink-muted)]">
                Créez vos habitudes quotidiennes avec icône, unité et quantité, et reliez-les en option à un objectif.
              </p>
              <button
                type="button"
                onClick={openNew}
                className="app-accent-btn mt-5 inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold"
              >
                <Plus className="h-4 w-4" />
                Ajouter ma première habitude
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((h) => {
                const doneSet = new Set(h.checkedDates);
                const doneToday = doneSet.has(today);
                const streak = computeGoalHabitStreak(h.checkedDates);
                const linkedGoal = h.linkedGoalId ? goals.find((g) => g.id === h.linkedGoalId) : null;
                const HabitIcon = getGoalHabitIconComponent(h.icon, 'Flame');
                const unitLabel = h.unit ? getUnitLabel(h.unit) : '';

                return (
                  <article
                    key={h.id}
                    className="app-surface flex min-w-0 flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <button
                        type="button"
                        onClick={() => void handleToggleDay(h, today)}
                        aria-label={doneToday ? 'Décocher aujourd’hui' : 'Cocher aujourd’hui'}
                        className={`mt-0.5 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border transition ${
                          doneToday
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-[var(--app-border)] bg-[var(--app-bg)] text-transparent hover:border-emerald-600'
                        }`}
                      >
                        <Check className="h-5 w-5" />
                      </button>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--app-ink-muted)]">
                          <span className="font-semibold text-[var(--app-gold)]">
                            {getCategoryLabel(h.category)}
                          </span>
                          <span>· {HABIT_FREQUENCY_LABELS[h.frequency]}</span>
                          <span>· {HABIT_TIME_LABELS[h.timeOfDay]}</span>
                          {unitLabel && (
                            <span>
                              · {h.targetValue || 1} {unitLabel}
                            </span>
                          )}
                          {h.reminderTime && <span>· {h.reminderTime}</span>}
                        </div>
                        <h3
                          className={`mt-0.5 flex items-center gap-1.5 font-serif text-xl leading-snug ${
                            doneToday ? 'text-[var(--app-ink)]/70 line-through' : 'text-[var(--app-ink)]'
                          }`}
                        >
                          <HabitIcon className="h-4 w-4 shrink-0 text-[var(--app-accent)]" />
                          <span className="truncate">{h.title}</span>
                        </h3>
                        {h.notes && (
                          <p className="mt-0.5 text-xs text-[var(--app-ink-muted)]">{h.notes}</p>
                        )}
                        {linkedGoal && (
                          <button
                            type="button"
                            onClick={() => onNavigate?.('goals')}
                            className="mt-1 inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--app-accent)]/30 bg-[var(--app-accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--app-accent)]"
                          >
                            <Link2 className="h-3 w-3" />
                            Objectif lié : {linkedGoal.title}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 sm:flex-col sm:items-end">
                      <div className="flex items-center gap-1">
                        {last7Days.map((d) => {
                          const done = doneSet.has(d.iso);
                          return (
                            <button
                              key={d.iso}
                              type="button"
                              onClick={() => void handleToggleDay(h, d.iso)}
                              title={`${d.shortLabel} ${d.dayNum}`}
                              className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[10px] font-bold transition ${
                                done
                                  ? 'bg-emerald-600 text-white'
                                  : d.isToday
                                    ? 'border border-[var(--app-accent)] text-[var(--app-accent)]'
                                    : 'bg-[var(--app-surface-muted)] text-[var(--app-ink-muted)]'
                              }`}
                            >
                              {d.shortLabel}
                            </button>
                          );
                        })}
                        <span className="ml-1.5 inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums text-[var(--app-gold)]">
                          <Flame className="h-3.5 w-3.5" />
                          {streak}j
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setTimerHabitId(h.id);
                            setTimerGoalId(h.linkedGoalId || '');
                            setActiveTab('pomodoro');
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--app-accent)]/35 bg-[var(--app-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--app-accent)]"
                        >
                          <Timer className="h-3 w-3" />
                          Focus
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(h)}
                          aria-label="Modifier"
                          className="cursor-pointer p-1.5 text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            persist(habits.filter((x) => x.id !== h.id));
                            showToast('Habitude supprimée.');
                          }}
                          aria-label="Supprimer"
                          className="cursor-pointer p-1.5 text-[var(--app-ink-muted)] hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

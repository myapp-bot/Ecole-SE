import { useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Compass,
  Flame,
  Link2,
  Pencil,
  Plus,
  Timer,
  Trash2,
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
import { useWorkspace } from '../context/WorkspaceContext';
import { useBackOverlay } from '../lib/backNavigation';
import { todayIso } from '../lib/constants';
import { useSectionCategories } from '../lib/customCategories';
import {
  computeGoalHabitStreak,
  DEFAULT_HABIT_CATEGORIES,
  getLast7Days,
  HABIT_FREQUENCY_LABELS,
  HABIT_TIME_LABELS,
  loadHabits,
  saveHabits,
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

  const [habits, setHabits] = useState<HabitItem[]>(() => loadHabits());
  const [sessions, setSessions] = useState<GoalFocusSession[]>(() => loadGoalSessions());
  const [showTimer, setShowTimer] = useState(false);
  const [timerGoalId, setTimerGoalId] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<HabitItem | null>(null);
  const [goalFilter, setGoalFilter] = useState<string>('all');

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(DEFAULT_HABIT_CATEGORIES[0]);
  const [frequency, setFrequency] = useState<HabitFrequency>('daily');
  const [timeOfDay, setTimeOfDay] = useState<HabitTimeOfDay>('morning');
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
    setCategory(categories[0] || DEFAULT_HABIT_CATEGORIES[0]);
    setFrequency('daily');
    setTimeOfDay('morning');
    setLinkedGoalId('');
    setReminderTime('');
    setNotes('');
    setFormError(null);
    setShowForm(true);
  };

  const openEdit = (h: HabitItem) => {
    setEditing(h);
    setTitle(h.title);
    setCategory(h.category);
    setFrequency(h.frequency);
    setTimeOfDay(h.timeOfDay);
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
    if (editing) {
      persist(
        habits.map((item) =>
          item.id === editing.id
            ? {
                ...item,
                title: title.trim(),
                category,
                frequency,
                timeOfDay,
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
        category,
        frequency,
        timeOfDay,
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
  const bestStreak = useMemo(
    () => habits.reduce((max, h) => Math.max(max, computeGoalHabitStreak(h.checkedDates)), 0),
    [habits]
  );
  const focusStreak = useMemo(() => computeFocusStreak(sessions), [sessions]);

  const handleSessionCompleted = async (session: GoalFocusSession, incrementGoal: boolean) => {
    setSessions((prev) => {
      const next = [session, ...prev];
      saveGoalSessions(next);
      return next;
    });
    if (incrementGoal && session.goalId) {
      const target = goals.find((g) => g.id === session.goalId);
      if (target) await updateGoalProgress(target, target.currentValue + 1);
    }
    showToast(`Session enregistrée (${session.durationMinutes} min).`);
  };

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-serif text-3xl text-[var(--app-ink)] sm:text-4xl">
            Habitudes quotidiennes
          </h1>
          <p className="mt-1 text-sm tabular-nums text-[var(--app-ink-muted)]">
            Vos routines fidèles, indépendantes ou reliées à un objectif · {checkedTodayCount}/{habits.length} faites aujourd’hui
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTimer((v) => !v)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3.5 py-2.5 text-xs font-semibold ${
              showTimer
                ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                : 'border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink)]'
            }`}
          >
            <Timer className="h-4 w-4" />
            Pomodoro & Ambiance
          </button>
          <button
            type="button"
            onClick={openNew}
            className="app-accent-btn inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium"
          >
            <Plus className="h-4 w-4" />
            Nouvelle habitude
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-3">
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
            <Flame className="h-3.5 w-3.5 text-[var(--app-gold)]" />
            Meilleure série
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {bestStreak} j
          </p>
        </div>
        <div className="app-surface rounded-xl p-3.5">
          <p className="inline-flex items-center gap-1 text-[11px] text-[var(--app-ink-muted)]">
            <Timer className="h-3.5 w-3.5 text-[var(--app-accent)]" />
            Série Pomodoro
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {focusStreak} j
          </p>
        </div>
      </div>

      {showTimer && (
        <GoalFocusTimer
          goals={goals}
          sessions={sessions}
          initialGoalId={timerGoalId}
          onSessionCompleted={(s, inc) => void handleSessionCompleted(s, inc)}
          onDeleteSession={(id) => {
            setSessions((prev) => {
              const next = prev.filter((s) => s.id !== id);
              saveGoalSessions(next);
              return next;
            });
          }}
          onClose={() => setShowTimer(false)}
        />
      )}

      {/* Filter by linked goal */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={goalFilter}
            onChange={(e) => setGoalFilter(e.target.value)}
            className="min-h-[38px] rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs text-[var(--app-ink)]"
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
            Voir mes objectifs & plans d’action
          </button>
        )}
      </div>

      {/* Add / Edit Form */}
      {showForm && (
        <form onSubmit={handleSubmit} className="app-surface space-y-4 rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl text-[var(--app-ink)]">
              {editing ? 'Modifier l’habitude' : 'Nouvelle habitude'}
            </h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="cursor-pointer p-1.5 text-[var(--app-ink-muted)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                Routine / habitude *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={140}
                placeholder="Ex. 15 min de prière au réveil, Lire 2 chapitres…"
                className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3.5 py-2.5 text-sm text-[var(--app-ink)]"
              />
            </div>

            <div>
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

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                Objectif lié (facultatif)
              </label>
              <select
                value={linkedGoalId}
                onChange={(e) => setLinkedGoalId(e.target.value)}
                className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2.5 text-sm text-[var(--app-ink)]"
              >
                <option value="">— Aucun (habitude autonome) —</option>
                {goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                Fréquence
              </label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as HabitFrequency)}
                className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2.5 text-sm text-[var(--app-ink)]"
              >
                {(Object.keys(HABIT_FREQUENCY_LABELS) as HabitFrequency[]).map((k) => (
                  <option key={k} value={k}>
                    {HABIT_FREQUENCY_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                  Moment
                </label>
                <select
                  value={timeOfDay}
                  onChange={(e) => setTimeOfDay(e.target.value as HabitTimeOfDay)}
                  className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-2.5 text-sm text-[var(--app-ink)]"
                >
                  {(Object.keys(HABIT_TIME_LABELS) as HabitTimeOfDay[]).map((k) => (
                    <option key={k} value={k}>
                      {HABIT_TIME_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                  Rappel
                </label>
                <input
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                  className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-2.5 text-sm text-[var(--app-ink)]"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[var(--app-ink-muted)]">
                Note ou déclencheur (ex. « Après le café du matin »)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={180}
                placeholder="Astuce pour ne pas oublier cette routine…"
                className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3.5 py-2 text-sm text-[var(--app-ink)]"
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
            Créez vos habitudes quotidiennes (prière, lecture, gratitude, sport, étude) et reliez-les facultativement à un objectif qu’elles font avancer.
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

            return (
              <article
                key={h.id}
                className="app-surface flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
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
                      {h.reminderTime && <span>· {h.reminderTime}</span>}
                    </div>
                    <h3
                      className={`font-serif text-xl leading-snug ${
                        doneToday ? 'text-[var(--app-ink)]/70 line-through' : 'text-[var(--app-ink)]'
                      }`}
                    >
                      {h.title}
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
                        setTimerGoalId(h.linkedGoalId || '');
                        setShowTimer(true);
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
    </div>
  );
}

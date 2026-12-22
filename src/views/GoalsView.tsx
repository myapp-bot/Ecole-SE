import { useMemo, useState, type FormEvent } from 'react';
import { Check, Clock, Flame, Minus, Pencil, Plus, Timer, Trash2, X } from 'lucide-react';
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
import { useSectionCategories } from '../lib/customCategories';
import { useWorkspace } from '../context/WorkspaceContext';
import type { GoalCategory, GoalStatus, SpiritualGoal } from '../lib/types';

const DEFAULT_GOAL_CATEGORY_KEYS = Object.keys(GOAL_CATEGORIES);

export function GoalsView() {
  const { goals, prayers, affirmations, saveGoal, updateGoalProgress, removeGoal, showToast } =
    useWorkspace();
  const {
    categories: goalCategories,
    customCategories: customGoalCategories,
    addCategory: addGoalCategory,
    removeCategory: removeGoalCategory,
  } = useSectionCategories('goals', DEFAULT_GOAL_CATEGORY_KEYS);

  const [statusFilter, setStatusFilter] = useState<'all' | GoalStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<SpiritualGoal | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [sessions, setSessions] = useState<GoalFocusSession[]>(() => loadGoalSessions());
  const [showTimer, setShowTimer] = useState(false);
  const [timerGoalId, setTimerGoalId] = useState<string>('');

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>('bible');
  const [description, setDescription] = useState('');
  const [targetValue, setTargetValue] = useState(30);
  const [currentValue, setCurrentValue] = useState(0);
  const [unit, setUnit] = useState('jours');
  const [deadline, setDeadline] = useState('');
  const [reminderTime, setReminderTime] = useState('');
  const [status, setStatus] = useState<GoalStatus>('active');

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setCategory('bible');
    setDescription('');
    setTargetValue(30);
    setCurrentValue(0);
    setUnit('jours');
    setDeadline('');
    setReminderTime('');
    setStatus('active');
    setFormError(null);
    setShowForm(true);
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
      const nextStatus: GoalStatus =
        currentValue >= targetValue ? 'completed' : status;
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

  const filtered = goals.filter((g) => {
    if (statusFilter !== 'all' && g.status !== statusFilter) return false;
    if (categoryFilter !== 'all' && g.category !== categoryFilter) return false;
    return true;
  });

  const activeCount = goals.filter((g) => g.status === 'active').length;
  const completedCount = goals.filter((g) => g.status === 'completed').length;

  const today = todayIso();
  const todaySessions = useMemo(
    () => sessions.filter((s) => s.date === today),
    [sessions, today]
  );
  const todayFocusMinutes = useMemo(
    () => todaySessions.reduce((acc, s) => acc + s.durationMinutes, 0),
    [todaySessions]
  );
  const focusStreak = useMemo(() => computeFocusStreak(sessions), [sessions]);
  const totalPomodoros = useMemo(
    () => sessions.filter((s) => s.mode === 'pomodoro').length,
    [sessions]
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

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl text-[#1C1917] dark:text-[#F2EFEA]">
            Objectifs spirituels
          </h1>
          <p className="text-sm text-[#57534E] dark:text-[#A6A29A] mt-1 tabular-nums">
            {activeCount} en cours · {completedCount} atteint{completedCount > 1 ? 's' : ''} · {goals.length} au total
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setTimerGoalId('');
              setShowTimer((v) => !v);
            }}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              showTimer
                ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                : 'border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink)] hover:border-[var(--app-accent)]'
            }`}
          >
            <Timer className="w-4 h-4" />
            <span>Pomodoro & Session</span>
          </button>
          <button
            type="button"
            onClick={openNew}
            className="app-accent-btn inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Nouvel objectif</span>
          </button>
        </div>
      </div>

      {/* Habit & Focus KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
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
            <Check className="h-3.5 w-3.5 text-emerald-600" />
            Sessions du jour
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {todaySessions.length}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3.5">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--app-ink-muted)]">
            <Flame className="h-3.5 w-3.5 text-[var(--app-gold)]" />
            Série d’habitudes
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {focusStreak} j
          </p>
        </div>
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3.5">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--app-ink-muted)]">
            <Timer className="h-3.5 w-3.5 text-[var(--app-accent)]" />
            Pomodoros cumulés
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {totalPomodoros}
          </p>
        </div>
      </div>

      {/* Expandable Pomodoro & Free Session Widget */}
      {showTimer && (
        <GoalFocusTimer
          goals={goals}
          sessions={sessions}
          initialGoalId={timerGoalId}
          onSessionCompleted={(s, inc) => {
            void handleSessionCompleted(s, inc);
          }}
          onDeleteSession={handleDeleteSession}
          onClose={() => setShowTimer(false)}
        />
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 pb-4 border-b border-[#E4DFD6] dark:border-[#2A2F38]">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F0ECE4] dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38]">
          {(['all', 'active', 'completed', 'paused'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                statusFilter === s
                  ? 'bg-white dark:bg-[#252A33] text-[#1C1917] dark:text-[#F2EFEA]'
                  : 'text-[#57534E] dark:text-[#A6A29A] hover:text-[#1C1917] dark:hover:text-[#F2EFEA]'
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
          className="px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] text-[#1C1917] dark:text-[#F2EFEA]"
        >
          <option value="all">Toutes les catégories</option>
          {goalCategories.map((k) => (
            <option key={k} value={k}>
              {GOAL_CATEGORIES[k as GoalCategory] || k}
            </option>
          ))}
        </select>
      </div>

      {/* Inline editor form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA]">
              {editing ? 'Modifier l’objectif' : 'Définir un objectif'}
            </h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              aria-label="Fermer"
              className="p-1.5 text-[#57534E] hover:text-[#1C1917] dark:text-[#A6A29A] dark:hover:text-[#F2EFEA] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                Titre de l’objectif *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={160}
                placeholder="Ex. Lire les Évangiles en 90 jours"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38] text-[#1C1917] dark:text-[#F2EFEA]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                Catégorie
              </label>
              <CategorySelect
                value={category}
                onChange={setCategory}
                categories={goalCategories}
                customCategories={customGoalCategories}
                onAddCategory={addGoalCategory}
                onRemoveCustomCategory={removeGoalCategory}
                labelMap={GOAL_CATEGORIES}
                selectClassName="min-h-[42px] min-w-0 flex-1 rounded-lg border border-[#E4DFD6] bg-[#FBF9F5] px-3.5 py-2.5 text-sm text-[#1C1917] dark:border-[#2A2F38] dark:bg-[#111316] dark:text-[#F2EFEA]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                Statut
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as GoalStatus)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38] text-[#1C1917] dark:text-[#F2EFEA]"
              >
                {(Object.entries(GOAL_STATUS_LABELS) as [GoalStatus, string][]).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                Intention ou description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={1000}
                placeholder="Pourquoi cet objectif compte pour ma marche spirituelle…"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38] text-[#1C1917] dark:text-[#F2EFEA]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                Progression actuelle
              </label>
              <input
                type="number"
                min={0}
                max={10000}
                value={currentValue}
                onChange={(e) => setCurrentValue(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38] text-[#1C1917] dark:text-[#F2EFEA] tabular-nums"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                  Cible *
                </label>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={targetValue}
                  onChange={(e) => setTargetValue(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38] text-[#1C1917] dark:text-[#F2EFEA] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                  Unité
                </label>
                <input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  maxLength={40}
                  placeholder="chapitres, jours…"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38] text-[#1C1917] dark:text-[#F2EFEA]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                Échéance
              </label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38] text-[#1C1917] dark:text-[#F2EFEA]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] dark:text-[#A6A29A] mb-1.5">
                Heure de rappel
              </label>
              <input
                type="time"
                value={reminderTime}
                onChange={(e) => setReminderTime(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#FBF9F5] dark:bg-[#111316] border border-[#E4DFD6] dark:border-[#2A2F38] text-[#1C1917] dark:text-[#F2EFEA]"
              />
            </div>
          </div>

          {formError && <p className="text-xs text-[#B91C1C] dark:text-[#F87171]">{formError}</p>}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-[#E4DFD6] dark:border-[#2A2F38] text-[#57534E] dark:text-[#A6A29A] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-medium rounded-lg bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316] hover:opacity-90 disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Enregistrement…' : editing ? 'Mettre à jour' : 'Enregistrer'}
            </button>
          </div>
        </form>
      )}

      {/* List */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-12 text-center">
          <h3 className="font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA] mb-2">
            Commencez votre parcours
          </h3>
          <p className="text-sm text-[#57534E] dark:text-[#A6A29A] max-w-md mx-auto mb-6">
            Définissez des objectifs simples et réalistes : lecture biblique, temps de prière,
            étude d’un thème, lecture de livres chrétiens ou préparation d’un enseignement.
          </p>
          <button
            type="button"
            onClick={openNew}
            className="px-5 py-2.5 text-sm font-medium rounded-lg bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316] cursor-pointer"
          >
            Créer mon premier objectif
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((goal) => {
            const pct = Math.min(100, Math.round((goal.currentValue / goal.targetValue) * 100));
            const linkedPrayers = prayers.filter((p) => p.linkedGoalId === goal.id);
            const linkedAffirmations = affirmations.filter((a) => a.linkedGoalId === goal.id);
            return (
              <article
                key={goal.id}
                className="flex min-w-0 flex-col justify-between gap-4 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-6"
              >
                <div className="min-w-0">
                  <div className="mb-2 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-[var(--app-ink-muted)]">
                        {GOAL_CATEGORIES[goal.category as GoalCategory] || goal.category} · {GOAL_STATUS_LABELS[goal.status]}
                      </p>
                      <h3 className="font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA] mt-0.5 leading-snug">
                        {goal.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(goal)}
                        aria-label="Modifier"
                        className="p-1.5 text-[#57534E] hover:text-[#1C1917] dark:text-[#A6A29A] dark:hover:text-[#F2EFEA] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await removeGoal(goal.id);
                          showToast('Objectif supprimé.');
                        }}
                        aria-label="Supprimer"
                        className="p-1.5 text-[#57534E] hover:text-[#B91C1C] dark:text-[#A6A29A] dark:hover:text-[#F87171] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {goal.description && (
                    <p className="text-sm text-[#57534E] dark:text-[#A6A29A] leading-relaxed">
                      {goal.description}
                    </p>
                  )}
                  {(goal.deadline || goal.reminderTime) && (
                    <p className="mt-2 text-xs tabular-nums text-[var(--app-ink-muted)]">
                      {goal.deadline ? `Échéance : ${formatFrenchDate(goal.deadline)}` : ''}
                      {goal.deadline && goal.reminderTime ? ' · ' : ''}
                      {goal.reminderTime ? `Rappel à ${goal.reminderTime}` : ''}
                    </p>
                  )}
                  {(linkedPrayers.length > 0 || linkedAffirmations.length > 0) && (
                    <div className="mt-3 space-y-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] p-2.5 text-[11px]">
                      {linkedPrayers.length > 0 && (
                        <p className="text-[var(--app-ink)]">
                          <span className="font-semibold text-[var(--app-accent)]">
                            Prières liées ({linkedPrayers.length}) :
                          </span>{' '}
                          {linkedPrayers.map((p) => p.title).join(' · ')}
                        </p>
                      )}
                      {linkedAffirmations.length > 0 && (
                        <p className="text-[var(--app-ink)]">
                          <span className="font-semibold text-[var(--app-gold)]">
                            Déclarations liées ({linkedAffirmations.length}) :
                          </span>{' '}
                          {linkedAffirmations.map((a) => a.title).join(' · ')}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="font-medium tabular-nums text-[#1C1917] dark:text-[#F2EFEA]">
                      {goal.currentValue} / {goal.targetValue} {goal.unit || ''}
                    </span>
                    <span className="tabular-nums text-[#57534E] dark:text-[#A6A29A]">{pct}%</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#EFEBE3] dark:bg-[#252A32] overflow-hidden mb-3">
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${
                        goal.status === 'completed'
                          ? 'bg-[#2F6F4E] dark:bg-[#6BC490]'
                          : 'bg-[#1E3A5F] dark:bg-[#7EA6D8]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateGoalProgress(goal, goal.currentValue - 1)}
                        disabled={goal.currentValue <= 0}
                        aria-label="Diminuer la progression"
                        className="p-1.5 rounded-md border border-[#E4DFD6] dark:border-[#2A2F38] text-[#57534E] dark:text-[#A6A29A] disabled:opacity-35 cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateGoalProgress(goal, goal.currentValue + 1)}
                        aria-label="Augmenter la progression"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#E4DFD6] dark:border-[#2A2F38] text-xs font-medium text-[#1C1917] dark:text-[#F2EFEA] hover:border-[var(--app-accent)] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>1 {goal.unit || ''}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTimerGoalId(goal.id);
                          setShowTimer(true);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        title="Lancer une session Pomodoro pour cet objectif"
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--app-accent)]/35 bg-[var(--app-accent-soft)] px-2.5 py-1.5 text-xs font-medium text-[var(--app-accent)] cursor-pointer"
                      >
                        <Timer className="h-3.5 w-3.5" />
                        <span>
                          Session
                          {(() => {
                            const mins = sessions
                              .filter((s) => s.goalId === goal.id)
                              .reduce((acc, s) => acc + s.durationMinutes, 0);
                            return mins > 0 ? ` (${mins}m)` : '';
                          })()}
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
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#2F6F4E] dark:text-[#6BC490] hover:underline cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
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
    </div>
  );
}

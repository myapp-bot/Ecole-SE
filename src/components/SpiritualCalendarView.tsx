import { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Pencil,
  Plus,
  Target,
  Timer,
} from 'lucide-react';
import type { GoalFocusSession } from './GoalFocusTimer';
import { getGoalHabitIconComponent } from './IconPicker';
import { formatFrenchDate, todayIso } from '../lib/constants';
import {
  formatHabitScheduleLabel,
  isHabitScheduledOnDate,
  type GoalActionPlansMap,
  type HabitItem,
} from '../lib/goalExtras';
import type { SpiritualGoal } from '../lib/types';

const MONTHS_FR = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

const WEEKDAYS_FR = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

function toIsoLocal(year: number, monthZero: number, day: number): string {
  return `${year}-${String(monthZero + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function isGoalOnDate(goal: SpiritualGoal, iso: string): boolean {
  const start = goal.startDate || '';
  const end = goal.deadline || '';
  if (start && end) {
    return iso >= start && iso <= end;
  }
  if (start) return iso === start;
  if (end) return iso === end;
  return false;
}

interface SpiritualCalendarViewProps {
  goals: SpiritualGoal[];
  habits: HabitItem[];
  sessions?: GoalFocusSession[];
  goalActionPlans?: GoalActionPlansMap;
  initialFilter?: 'all' | 'habits' | 'goals';
  onToggleHabitDay?: (habit: HabitItem, dateIso: string) => void | Promise<void>;
  onAdvanceGoal?: (goal: SpiritualGoal, nextValue: number) => void | Promise<void>;
  onEditHabit?: (habit: HabitItem) => void;
  onEditGoal?: (goal: SpiritualGoal) => void;
  onDownloadHabitIcs?: (habit: HabitItem) => void;
  onDownloadGoalIcs?: (goal: SpiritualGoal) => void;
}

export function SpiritualCalendarView({
  goals,
  habits,
  sessions = [],
  goalActionPlans = {},
  initialFilter = 'all',
  onToggleHabitDay,
  onAdvanceGoal,
  onEditHabit,
  onEditGoal,
  onDownloadHabitIcs,
  onDownloadGoalIcs,
}: SpiritualCalendarViewProps) {
  const today = todayIso();
  const [cursorMonth, setCursorMonth] = useState<{ year: number; month: number }>(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [selectedIso, setSelectedIso] = useState<string>(today);
  const [filter, setFilter] = useState<'all' | 'habits' | 'goals'>(initialFilter);

  const monthCells = useMemo(() => {
    const { year, month } = cursorMonth;
    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7; // 0 = Monday ... 6 = Sunday

    const cells: { iso: string; dayNum: number; inMonth: boolean }[] = [];

    const prevMonthLastDay = new Date(year, month, 0);
    const prevYear = prevMonthLastDay.getFullYear();
    const prevMonth = prevMonthLastDay.getMonth();
    const prevDaysCount = prevMonthLastDay.getDate();

    for (let i = startOffset - 1; i >= 0; i--) {
      const dNum = prevDaysCount - i;
      cells.push({
        iso: toIsoLocal(prevYear, prevMonth, dNum),
        dayNum: dNum,
        inMonth: false,
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        iso: toIsoLocal(year, month, d),
        dayNum: d,
        inMonth: true,
      });
    }

    const rem = cells.length % 7;
    if (rem > 0) {
      const nextFirst = new Date(year, month + 1, 1);
      const nextYear = nextFirst.getFullYear();
      const nextMonth = nextFirst.getMonth();
      for (let d = 1; d <= 7 - rem; d++) {
        cells.push({
          iso: toIsoLocal(nextYear, nextMonth, d),
          dayNum: d,
          inMonth: false,
        });
      }
    }
    return cells;
  }, [cursorMonth]);

  const moveMonth = (delta: number) => {
    setCursorMonth((prev) => {
      const dt = new Date(prev.year, prev.month + delta, 1);
      return { year: dt.getFullYear(), month: dt.getMonth() };
    });
  };

  const jumpToToday = () => {
    const now = new Date();
    setCursorMonth({ year: now.getFullYear(), month: now.getMonth() });
    setSelectedIso(today);
  };

  const dayHabits = useMemo(() => {
    if (filter === 'goals') return [];
    return habits.filter(
      (h) => isHabitScheduledOnDate(h, selectedIso) || h.checkedDates.includes(selectedIso)
    );
  }, [filter, habits, selectedIso]);

  const dayGoals = useMemo(() => {
    if (filter === 'habits') return [];
    return goals.filter((g) => isGoalOnDate(g, selectedIso));
  }, [filter, goals, selectedIso]);

  const unscheduledGoalsCount = useMemo(
    () => goals.filter((g) => !g.startDate && !g.deadline).length,
    [goals]
  );

  const daySessions = useMemo(
    () => sessions.filter((s) => s.date === selectedIso),
    [selectedIso, sessions]
  );

  return (
    <section className="space-y-4">
      {/* Toolbar */}
      <div className="app-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => moveMonth(-1)}
            aria-label="Mois précédent"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink)] hover:border-[var(--app-accent)]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <h2 className="min-w-[140px] text-center font-serif text-xl text-[var(--app-ink)] sm:text-2xl">
            {MONTHS_FR[cursorMonth.month]} {cursorMonth.year}
          </h2>
          <button
            type="button"
            onClick={() => moveMonth(1)}
            aria-label="Mois suivant"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink)] hover:border-[var(--app-accent)]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={jumpToToday}
            className="cursor-pointer rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--app-accent)] hover:border-[var(--app-accent)]"
          >
            Aujourd’hui
          </button>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-1">
          {(['all', 'habits', 'goals'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                filter === key
                  ? 'bg-[var(--app-accent)] text-white'
                  : 'text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]'
              }`}
            >
              {key === 'all' ? 'Tout' : key === 'habits' ? 'Habitudes' : 'Objectifs'}
            </button>
          ))}
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="app-surface overflow-hidden rounded-2xl p-3 sm:p-4">
        <div className="mb-2 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--app-ink-muted)]">
          {WEEKDAYS_FR.map((d) => (
            <div key={d} className="py-1">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {monthCells.map((cell) => {
            const cellHabits =
              filter === 'goals'
                ? []
                : habits.filter(
                    (h) => isHabitScheduledOnDate(h, cell.iso) || h.checkedDates.includes(cell.iso)
                  );
            const cellGoals =
              filter === 'habits' ? [] : goals.filter((g) => isGoalOnDate(g, cell.iso));
            const isSelected = cell.iso === selectedIso;
            const isToday = cell.iso === today;

            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => setSelectedIso(cell.iso)}
                className={`flex min-h-[58px] cursor-pointer flex-col items-start justify-between rounded-xl border p-1.5 text-left transition sm:min-h-[76px] sm:p-2 ${
                  isSelected
                    ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] ring-1 ring-[var(--app-accent)]'
                    : isToday
                      ? 'border-[var(--app-gold)] bg-[var(--app-gold)]/10'
                      : cell.inMonth
                        ? 'border-[var(--app-border)] bg-[var(--app-bg)] hover:border-[var(--app-border-strong)]'
                        : 'border-transparent bg-[var(--app-surface-muted)]/50 opacity-55'
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span
                    className={`text-xs font-semibold tabular-nums ${
                      isToday
                        ? 'text-[var(--app-gold)]'
                        : isSelected
                          ? 'text-[var(--app-accent)]'
                          : 'text-[var(--app-ink)]'
                    }`}
                  >
                    {cell.dayNum}
                  </span>
                  {cellGoals.some((g) => g.deadline === cell.iso || g.startDate === cell.iso) && (
                    <Target className="h-3 w-3 shrink-0 text-[var(--app-gold)]" />
                  )}
                </div>

                {/* Compact color dots on mobile & mini badges on desktop */}
                <div className="mt-1 flex w-full flex-wrap items-center gap-1">
                  {cellHabits.slice(0, 4).map((h) => {
                    const done = h.checkedDates.includes(cell.iso);
                    return (
                      <span
                        key={h.id}
                        title={h.title}
                        className="inline-block h-2 w-2 rounded-full ring-1 ring-white/60 dark:ring-black/40"
                        style={{
                          backgroundColor: done ? '#16A34A' : h.color || '#2563EB',
                        }}
                      />
                    );
                  })}
                  {cellHabits.length > 4 && (
                    <span className="text-[9px] font-bold text-[var(--app-ink-muted)]">
                      +{cellHabits.length - 4}
                    </span>
                  )}
                  {cellGoals.length > 0 && (
                    <span className="hidden truncate rounded bg-[var(--app-gold)]/20 px-1 py-0.2 text-[9px] font-semibold text-[var(--app-gold)] sm:inline-block sm:max-w-full">
                      {cellGoals.length} obj.
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-[var(--app-border)] pt-3 text-[11px] text-[var(--app-ink-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
            Habitude accomplie
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
            Habitude planifiée
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Target className="h-3.5 w-3.5 text-[var(--app-gold)]" />
            Début / Échéance d’objectif
          </span>
        </div>
      </div>

      {/* Selected Day Panel */}
      <div className="app-surface space-y-4 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--app-border)] pb-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--app-gold)]">
              Programme du jour
            </p>
            <h3 className="font-serif text-xl text-[var(--app-ink)]">
              {formatFrenchDate(selectedIso)}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums text-[var(--app-ink-muted)]">
            {filter !== 'goals' && <span>{dayHabits.length} habitude(s)</span>}
            {filter !== 'habits' && <span>{dayGoals.length} objectif(s)</span>}
          </div>
        </div>

        {dayHabits.length === 0 && dayGoals.length === 0 && daySessions.length === 0 ? (
          <div className="py-6 text-center text-xs text-[var(--app-ink-muted)]">
            <CalendarIcon className="mx-auto mb-2 h-6 w-6 opacity-50" />
            Aucun élément planifié pour le {formatFrenchDate(selectedIso)}.
            {unscheduledGoalsCount > 0 && filter !== 'habits' && (
              <p className="mt-1 text-[11px]">
                Astuce : ajoutez une date de début ou une échéance à vos {unscheduledGoalsCount}{' '}
                objectif(s) pour les voir apparaître ici.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Habits due or checked on selected date */}
            {dayHabits.length > 0 && (
              <div className="space-y-2">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--app-ink)]">
                  <Flame className="h-3.5 w-3.5 text-[var(--app-gold)]" />
                  Habitudes du jour
                </p>
                <div className="space-y-2">
                  {dayHabits.map((h) => {
                    const done = h.checkedDates.includes(selectedIso);
                    const HabitIcon = getGoalHabitIconComponent(h.icon, 'Flame');
                    const color = h.color || '#2563EB';
                    return (
                      <div
                        key={h.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3"
                        style={{ borderLeftWidth: '4px', borderLeftColor: color }}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => onToggleHabitDay?.(h, selectedIso)}
                            aria-label={done ? 'Décocher' : 'Cocher'}
                            className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border transition ${
                              done
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-[var(--app-border)] bg-[var(--app-surface)] text-transparent hover:border-emerald-600'
                            }`}
                          >
                            <Check className="h-4 w-4" />
                          </button>
                          <div className="min-w-0">
                            <p
                              className={`flex items-center gap-1.5 text-sm font-semibold ${
                                done ? 'text-[var(--app-ink-muted)] line-through' : 'text-[var(--app-ink)]'
                              }`}
                            >
                              <HabitIcon className="h-3.5 w-3.5 shrink-0" style={{ color }} />
                              <span className="truncate">{h.title}</span>
                            </p>
                            <p className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--app-ink-muted)]">
                              <span>{formatHabitScheduleLabel(h)}</span>
                              {(h.scheduledTime || h.reminderTime) && (
                                <span className="inline-flex items-center gap-0.5 tabular-nums">
                                  <Clock className="h-3 w-3" />
                                  {h.scheduledTime || h.reminderTime}
                                  {h.durationMinutes ? ` (${h.durationMinutes} min)` : ''}
                                </span>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          {onDownloadHabitIcs && (
                            <button
                              type="button"
                              onClick={() => onDownloadHabitIcs(h)}
                              title="Télécharger l'événement (.ics)"
                              className="cursor-pointer rounded-lg border border-[var(--app-border)] p-1.5 text-[var(--app-ink-muted)] hover:text-[var(--app-accent)]"
                            >
                              <CalendarPlus className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {onEditHabit && (
                            <button
                              type="button"
                              onClick={() => onEditHabit(h)}
                              title="Modifier"
                              className="cursor-pointer rounded-lg border border-[var(--app-border)] p-1.5 text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Goals spanning or landing on selected date */}
            {dayGoals.length > 0 && (
              <div className="space-y-2">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--app-ink)]">
                  <Target className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                  Objectifs concernés
                </p>
                <div className="space-y-2">
                  {dayGoals.map((goal) => {
                    const pct = Math.min(
                      100,
                      Math.round((goal.currentValue / Math.max(1, goal.targetValue)) * 100)
                    );
                    const GoalIcon = getGoalHabitIconComponent(
                      goalActionPlans[goal.id]?.icon,
                      'Target'
                    );
                    const isStart = goal.startDate === selectedIso;
                    const isEnd = goal.deadline === selectedIso;

                    return (
                      <div
                        key={goal.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-2.5">
                          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
                            <GoalIcon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate text-sm font-semibold text-[var(--app-ink)]">
                                {goal.title}
                              </p>
                              {isStart && (
                                <span className="rounded bg-[var(--app-accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--app-accent)]">
                                  Début
                                </span>
                              )}
                              {isEnd && (
                                <span className="rounded bg-[var(--app-gold)]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--app-gold)]">
                                  Échéance
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] tabular-nums text-[var(--app-ink-muted)]">
                              {goal.currentValue}/{goal.targetValue} {goal.unit || ''} ({pct}%)
                              {goal.startDate ? ` · du ${formatFrenchDate(goal.startDate)}` : ''}
                              {goal.deadline ? ` au ${formatFrenchDate(goal.deadline)}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {onAdvanceGoal && (
                            <button
                              type="button"
                              onClick={() => void onAdvanceGoal(goal, goal.currentValue + 1)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--app-ink)] hover:border-[var(--app-accent)]"
                            >
                              <Plus className="h-3 w-3" />1
                            </button>
                          )}
                          {onDownloadGoalIcs && (
                            <button
                              type="button"
                              onClick={() => onDownloadGoalIcs(goal)}
                              title="Télécharger (.ics)"
                              className="cursor-pointer rounded-lg border border-[var(--app-border)] p-1.5 text-[var(--app-ink-muted)] hover:text-[var(--app-accent)]"
                            >
                              <CalendarPlus className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {onEditGoal && (
                            <button
                              type="button"
                              onClick={() => onEditGoal(goal)}
                              title="Modifier"
                              className="cursor-pointer rounded-lg border border-[var(--app-border)] p-1.5 text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Focus sessions on selected date */}
            {daySessions.length > 0 && (
              <div className="space-y-1.5 border-t border-[var(--app-border)] pt-3">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--app-ink)]">
                  <Timer className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                  Sessions Pomodoro ({daySessions.reduce((a, s) => a + s.durationMinutes, 0)} min)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {daySessions.map((s) => (
                    <span
                      key={s.id}
                      className="rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1 text-[11px] text-[var(--app-ink-muted)]"
                    >
                      {s.durationMinutes} min{s.note ? ` · ${s.note}` : ''}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

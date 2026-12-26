import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Award,
  BarChart3,
  Bell,
  Calendar as CalendarIcon,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Flag,
  Flame,
  Image as ImageIcon,
  Link2,
  Palette,
  Pencil,
  Plus,
  Tag,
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
import { SpiritualCalendarView } from '../components/SpiritualCalendarView';
import { useLanguage } from '../context/LanguageContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useBackOverlay } from '../lib/backNavigation';
import { todayIso } from '../lib/constants';
import { useSectionCategories } from '../lib/customCategories';
import { EXTRAS_UPDATED_EVENT } from '../lib/extrasEvents';
import {
  deleteGoogleCalendarEvent,
  downloadGoalIcs,
  downloadHabitIcs,
  upsertHabitCalendarEvent,
} from '../lib/googleCalendar';
import {
  computeGoalHabitStreak,
  computeHabitAnalytics,
  computeLongestHabitStreak,
  DEFAULT_HABIT_CATEGORIES,
  DEFAULT_HABIT_UNITS,
  formatHabitScheduleLabel,
  getLast7Days,
  HABIT_COLOR_SWATCHES,
  HABIT_FREQUENCY_LABELS,
  HABIT_PRIORITY_LABELS,
  HABIT_TIME_LABELS,
  isHabitScheduledOnDate,
  loadGoalActionPlans,
  loadHabits,
  saveHabits,
  useSectionUnits,
  WEEKDAY_SHORT_LABELS,
  type HabitFrequency,
  type HabitItem,
  type HabitPriority,
  type HabitTimeOfDay,
} from '../lib/goalExtras';
import {
  compressImageFile,
  deleteVisualImage,
  habitImageKey,
  loadVisualImage,
  saveVisualImage,
} from '../lib/visualMedia';
import type { AppSection } from '../lib/types';

interface HabitsViewProps {
  onNavigate?: (section: AppSection) => void;
}

const RECURRING_GRID_OPTIONS: { key: HabitFrequency; label: string }[] = [
  { key: 'daily', label: 'Quotidien' },
  { key: 'weekly', label: 'Hebdomadaire' },
  { key: 'monthly', label: 'Mensuel' },
  { key: 'specific_days', label: 'Jours spécifiques' },
  { key: 'periodic', label: 'Périodique' },
  { key: 'annual', label: 'Annuel' },
];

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
  const [habitThumbs, setHabitThumbs] = useState<Record<string, string>>({});

  useEffect(() => {
    const sync = () => {
      setHabits(loadHabits());
      setSessions(loadGoalSessions());
    };
    window.addEventListener(EXTRAS_UPDATED_EVENT, sync);
    return () => window.removeEventListener(EXTRAS_UPDATED_EVENT, sync);
  }, []);

  // Load habit thumbnail images stored in IndexedDB
  useEffect(() => {
    let active = true;
    const urls: string[] = [];
    const withImages = habits.filter((h) => h.hasImage);
    if (withImages.length === 0) {
      setHabitThumbs({});
      return;
    }
    Promise.all(
      withImages.map(async (h) => {
        const stored = await loadVisualImage(habitImageKey(h.id));
        if (!stored) return null;
        const url = URL.createObjectURL(stored.blob);
        urls.push(url);
        return [h.id, url] as const;
      })
    ).then((pairs) => {
      if (!active) {
        urls.forEach((u) => URL.revokeObjectURL(u));
        return;
      }
      const next: Record<string, string> = {};
      for (const pair of pairs) {
        if (pair) next[pair[0]] = pair[1];
      }
      setHabitThumbs(next);
    });
    return () => {
      active = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [habits]);

  const [activeTab, setActiveTab] = useState<'habits' | 'calendar' | 'stats' | 'pomodoro'>('habits');
  const [timerHabitId, setTimerHabitId] = useState('');
  const [timerGoalId, setTimerGoalId] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<HabitItem | null>(null);
  const [goalFilter, setGoalFilter] = useState<string>('all');

  // Planifier une routine form states
  const [draftHabitId, setDraftHabitId] = useState('');
  const [title, setTitle] = useState('');
  const [icon, setIcon] = useState('Flame');
  const [category, setCategory] = useState(DEFAULT_HABIT_CATEGORIES[0]);
  const [scheduleMode, setScheduleMode] = useState<'once' | 'recurring'>('recurring');
  const [frequency, setFrequency] = useState<HabitFrequency>('daily');
  const [specificDays, setSpecificDays] = useState<number[]>([1, 3, 5]);
  const [monthDay, setMonthDay] = useState<number>(1);
  const [intervalDays, setIntervalDays] = useState<number>(3);
  const [annualDate, setAnnualDate] = useState<string>(() => todayIso().slice(5));
  const [onceDate, setOnceDate] = useState<string>(() => todayIso());
  const [startDate, setStartDate] = useState<string>(() => todayIso());

  const [timeOfDay, setTimeOfDay] = useState<HabitTimeOfDay>('morning');
  const [scheduledTime, setScheduledTime] = useState<string>('');
  const [durationMinutes, setDurationMinutes] = useState<number>(30);
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [hasImage, setHasImage] = useState(false);
  const [draftThumbUrl, setDraftThumbUrl] = useState<string | null>(null);
  const [priority, setPriority] = useState<HabitPriority>('normal');
  const [color, setColor] = useState<string>(HABIT_COLOR_SWATCHES[0].hex);
  const [targetValue, setTargetValue] = useState<number>(1);
  const [unit, setUnit] = useState<string>(DEFAULT_HABIT_UNITS[0]);
  const [linkedGoalId, setLinkedGoalId] = useState('');
  const [reminderEnabled, setReminderEnabled] = useState<boolean>(false);
  const [reminderTime, setReminderTime] = useState('');
  const [googleCalendarEnabled, setGoogleCalendarEnabled] = useState<boolean>(false);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Accordion rows inside Planifier une routine modal
  const [expandedRow, setExpandedRow] = useState<
    null | 'time' | 'duration' | 'tags' | 'image' | 'priority' | 'color' | 'goal' | 'details'
  >(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [gcalConfirm, setGcalConfirm] = useState<
    | { mode: 'update'; candidate: HabitItem }
    | { mode: 'delete'; habit: HabitItem }
    | null
  >(null);

  useBackOverlay('habits-form', showForm, 55, () => setShowForm(false));
  useBackOverlay('habits-gcal-confirm', gcalConfirm !== null, 70, () => setGcalConfirm(null));

  const last7Days = useMemo(() => getLast7Days(), []);
  const today = todayIso();

  const persist = (next: HabitItem[]) => {
    setHabits(next);
    saveHabits(next);
  };

  const resetDraftImageUrl = (nextUrl: string | null) => {
    setDraftThumbUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
  };

  const openNew = () => {
    const freshId = `hab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    setDraftHabitId(freshId);
    setEditing(null);
    setTitle('');
    setIcon('Flame');
    setCategory(categories[0] || DEFAULT_HABIT_CATEGORIES[0]);
    setScheduleMode('recurring');
    setFrequency('daily');
    setSpecificDays([1, 3, 5]);
    setMonthDay(new Date().getDate());
    setIntervalDays(3);
    setAnnualDate(today.slice(5));
    setOnceDate(today);
    setStartDate(today);
    setTimeOfDay('morning');
    setScheduledTime('');
    setDurationMinutes(30);
    setTags([]);
    setTagInput('');
    setHasImage(false);
    resetDraftImageUrl(null);
    setPriority('normal');
    setColor(HABIT_COLOR_SWATCHES[0].hex);
    setTargetValue(1);
    setUnit(units[0] || DEFAULT_HABIT_UNITS[0]);
    setLinkedGoalId('');
    setReminderEnabled(false);
    setReminderTime('');
    setGoogleCalendarEnabled(false);
    setNotes('');
    setExpandedRow(null);
    setFormError(null);
    setShowForm(true);
  };

  const openEdit = (h: HabitItem) => {
    setDraftHabitId(h.id);
    setEditing(h);
    setTitle(h.title);
    setIcon(h.icon || 'Flame');
    setCategory(h.category);
    const isOnce = h.scheduleMode === 'once' || h.frequency === 'once';
    setScheduleMode(isOnce ? 'once' : 'recurring');
    setFrequency(isOnce ? 'once' : h.frequency || 'daily');
    setSpecificDays(
      Array.isArray(h.specificDays) && h.specificDays.length > 0 ? h.specificDays : [1, 3, 5]
    );
    setMonthDay(h.monthDay || 1);
    setIntervalDays(h.intervalDays || 3);
    setAnnualDate(h.annualDate || today.slice(5));
    setOnceDate(h.onceDate || today);
    setStartDate(h.startDate || today);
    setTimeOfDay(h.timeOfDay || 'morning');
    setScheduledTime(h.scheduledTime || h.reminderTime || '');
    setDurationMinutes(h.durationMinutes || 30);
    setTags(Array.isArray(h.tags) ? h.tags : []);
    setTagInput('');
    setHasImage(Boolean(h.hasImage));
    resetDraftImageUrl(null);
    if (h.hasImage) {
      void loadVisualImage(habitImageKey(h.id)).then((stored) => {
        if (stored) resetDraftImageUrl(URL.createObjectURL(stored.blob));
      });
    }
    setPriority(h.priority || 'normal');
    setColor(h.color || HABIT_COLOR_SWATCHES[0].hex);
    setTargetValue(h.targetValue || 1);
    setUnit(h.unit || units[0] || DEFAULT_HABIT_UNITS[0]);
    setLinkedGoalId(h.linkedGoalId || '');
    setReminderEnabled(Boolean(h.reminderEnabled ?? h.reminderTime));
    setReminderTime(h.reminderTime || h.scheduledTime || '');
    setGoogleCalendarEnabled(Boolean(h.googleCalendarEnabled));
    setNotes(h.notes || '');
    setExpandedRow(null);
    setFormError(null);
    setShowForm(true);
  };

  const handleImagePick = async (file: File | null) => {
    if (!file || !draftHabitId) return;
    try {
      const compressed = await compressImageFile(file, 960, 0.78);
      await saveVisualImage(habitImageKey(draftHabitId), compressed);
      setHasImage(true);
      resetDraftImageUrl(URL.createObjectURL(compressed.blob));
      showToast('Image compressée et enregistrée localement.');
    } catch {
      showToast('Impossible de charger cette image.');
    }
  };

  const handleRemoveDraftImage = async () => {
    if (draftHabitId) {
      await deleteVisualImage(habitImageKey(draftHabitId));
    }
    setHasImage(false);
    resetDraftImageUrl(null);
  };

  const finalizeHabitSave = async (
    candidate: HabitItem,
    syncAction: 'none' | 'upsert' | 'delete'
  ) => {
    setSaving(true);
    try {
      let nextCandidate = { ...candidate };
      if (syncAction === 'upsert') {
        try {
          const eventId = await upsertHabitCalendarEvent(candidate);
          nextCandidate = {
            ...candidate,
            googleCalendarEnabled: true,
            googleCalendarEventId: eventId || candidate.googleCalendarEventId,
          };
        } catch (err) {
          showToast(
            err instanceof Error
              ? `${err.message} Utilisez .ics hors ligne.`
              : 'Synchronisation Google Calendar impossible.'
          );
        }
      } else if (syncAction === 'delete' && candidate.googleCalendarEventId) {
        try {
          await deleteGoogleCalendarEvent(candidate.googleCalendarEventId);
        } catch {
          // ignore remote failure
        }
        nextCandidate = {
          ...candidate,
          googleCalendarEnabled: false,
          googleCalendarEventId: undefined,
        };
      }

      if (editing) {
        persist(habits.map((item) => (item.id === editing.id ? nextCandidate : item)));
        showToast('Routine mise à jour.');
      } else {
        persist([nextCandidate, ...habits]);
        showToast('Nouvelle routine créée.');
      }
      setShowForm(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Saisissez le nom de votre routine / habitude.');
      return;
    }
    const effectiveFrequency: HabitFrequency =
      scheduleMode === 'once' ? 'once' : frequency === 'once' ? 'daily' : frequency;
    if (
      scheduleMode === 'recurring' &&
      effectiveFrequency === 'specific_days' &&
      specificDays.length === 0
    ) {
      setFormError('Sélectionnez au moins un jour pour « Jours spécifiques ».');
      return;
    }

    const cleanTarget = Math.max(1, Number(targetValue) || 1);
    const cleanUnit = unit.trim();
    const resolvedTime = scheduledTime || reminderTime || undefined;
    const resolvedReminderTime = reminderEnabled ? reminderTime || scheduledTime || '08:00' : undefined;

    const candidate: HabitItem = {
      id: editing ? editing.id : draftHabitId,
      title: title.trim(),
      icon,
      category,
      scheduleMode,
      frequency: effectiveFrequency,
      specificDays:
        effectiveFrequency === 'specific_days' || effectiveFrequency === 'weekly'
          ? specificDays
          : undefined,
      monthDay: effectiveFrequency === 'monthly' ? Math.max(1, Math.min(31, monthDay)) : undefined,
      intervalDays:
        effectiveFrequency === 'periodic' ? Math.max(2, Math.min(365, intervalDays)) : undefined,
      annualDate: effectiveFrequency === 'annual' ? annualDate : undefined,
      onceDate: scheduleMode === 'once' ? onceDate : undefined,
      startDate: scheduleMode === 'recurring' ? startDate : onceDate,
      timeOfDay,
      scheduledTime: resolvedTime,
      durationMinutes: Math.max(5, Math.min(480, durationMinutes || 30)),
      tags: tags.length > 0 ? tags : undefined,
      hasImage,
      priority,
      color,
      targetValue: cleanTarget,
      unit: cleanUnit,
      linkedGoalId: linkedGoalId || undefined,
      reminderEnabled,
      reminderTime: resolvedReminderTime,
      googleCalendarEnabled,
      googleCalendarEventId: editing?.googleCalendarEventId,
      notes: notes.trim() || undefined,
      checkedDates: editing ? editing.checkedDates : [],
      createdAt: editing ? editing.createdAt : new Date().toISOString(),
    };

    if (editing?.googleCalendarEventId) {
      setGcalConfirm({ mode: 'update', candidate });
      return;
    }

    await finalizeHabitSave(candidate, googleCalendarEnabled ? 'upsert' : 'none');
  };

  const handleRequestDeleteHabit = async (habit: HabitItem) => {
    if (habit.googleCalendarEventId) {
      setGcalConfirm({ mode: 'delete', habit });
      return;
    }
    if (habit.hasImage) {
      await deleteVisualImage(habitImageKey(habit.id));
    }
    persist(habits.filter((x) => x.id !== habit.id));
    showToast('Habitude supprimée.');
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

  const toggleSpecificDay = (dayNum: number) => {
    setSpecificDays((prev) =>
      prev.includes(dayNum) ? prev.filter((d) => d !== dayNum) : [...prev, dayNum]
    );
  };

  const handleAddTag = () => {
    const clean = tagInput.trim().slice(0, 30);
    if (!clean) return;
    if (!tags.some((tItem) => tItem.toLowerCase() === clean.toLowerCase())) {
      setTags((prev) => [...prev, clean].slice(0, 12));
    }
    setTagInput('');
  };

  const filtered = habits.filter((h) => {
    if (goalFilter === 'standalone') return !h.linkedGoalId;
    if (goalFilter !== 'all') return h.linkedGoalId === goalFilter;
    return true;
  });

  const checkedTodayCount = habits.filter((h) => h.checkedDates.includes(today)).length;
  const focusStreak = useMemo(() => computeFocusStreak(sessions), [sessions]);
  const analytics = useMemo(() => computeHabitAnalytics(habits, sessions), [habits, sessions]);
  const goalActionPlans = useMemo(() => loadGoalActionPlans(), []);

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

      {/* Main Tabs: Habitudes / Calendrier / Statistiques / Pomodoro */}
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
          onClick={() => setActiveTab('calendar')}
          className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition sm:flex-none sm:px-4 ${
            activeTab === 'calendar'
              ? 'bg-[var(--app-surface)] text-[var(--app-accent)] shadow-xs'
              : 'text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]'
          }`}
        >
          <CalendarIcon className="h-3.5 w-3.5 text-[var(--app-gold)]" />
          Calendrier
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

      {/* Calendar Tab (Habits + Goals unified view) */}
      {activeTab === 'calendar' && (
        <SpiritualCalendarView
          goals={goals}
          habits={habits}
          sessions={sessions}
          goalActionPlans={goalActionPlans}
          initialFilter="habits"
          onToggleHabitDay={handleToggleDay}
          onAdvanceGoal={updateGoalProgress}
          onEditHabit={openEdit}
          onDownloadHabitIcs={downloadHabitIcs}
          onDownloadGoalIcs={downloadGoalIcs}
        />
      )}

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

            <div className="app-surface space-y-3 rounded-2xl p-5">
              <h2 className="inline-flex items-center gap-1.5 font-serif text-xl text-[var(--app-ink)]">
                <Award className="h-4 w-4 text-[var(--app-gold)]" />
                Détail par habitude
              </h2>
              {habits.length === 0 ? (
                <p className="text-xs text-[var(--app-ink-muted)]">
                  Ajoutez des habitudes pour voir leur régularité détaillée.
                </p>
              ) : (
                <div className="space-y-2">
                  {habits.map((h) => {
                    const HabitIcon = getGoalHabitIconComponent(h.icon, 'Flame');
                    const currStreak = computeGoalHabitStreak(h.checkedDates, h);
                    const record = computeLongestHabitStreak(h.checkedDates, h);
                    return (
                      <div
                        key={h.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--app-accent-soft)]"
                            style={{ color: h.color || 'var(--app-accent)' }}
                          >
                            <HabitIcon className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[var(--app-ink)]">{h.title}</p>
                            <p className="text-[10px] text-[var(--app-ink-muted)]">
                              {formatHabitScheduleLabel(h)} · {h.checkedDates.length} validations · record {record}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 font-semibold tabular-nums text-[var(--app-gold)]">
                          {currStreak} {h.frequency === 'weekly' ? 'sem.' : 'j'}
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

          {filtered.length === 0 ? (
            <div className="app-surface rounded-2xl p-10 text-center">
              <Flame className="mx-auto mb-3 h-10 w-10 text-[var(--app-gold)] opacity-80" />
              <h3 className="font-serif text-2xl text-[var(--app-ink)]">
                Construisez des routines fidèles
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--app-ink-muted)]">
                Planifiez vos habitudes quotidiennes, hebdomadaires ou personnalisées avec couleur, heure, durée et rappel Google Calendar.
              </p>
              <button
                type="button"
                onClick={openNew}
                className="app-accent-btn mt-5 inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold"
              >
                <Plus className="h-4 w-4" />
                Planifier ma première routine
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((h) => {
                const doneSet = new Set(h.checkedDates);
                const doneToday = doneSet.has(today);
                const streak = computeGoalHabitStreak(h.checkedDates, h);
                const linkedGoal = h.linkedGoalId ? goals.find((g) => g.id === h.linkedGoalId) : null;
                const HabitIcon = getGoalHabitIconComponent(h.icon, 'Flame');
                const unitLabel = h.unit ? getUnitLabel(h.unit) : '';
                const accentColor = h.color || '#2563EB';
                const thumbUrl = habitThumbs[h.id];

                return (
                  <article
                    key={h.id}
                    className="app-surface flex min-w-0 flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
                    style={{ borderLeftWidth: '4px', borderLeftColor: accentColor }}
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
                      {thumbUrl && (
                        <img
                          src={thumbUrl}
                          alt={h.title}
                          className="mt-0.5 h-10 w-10 shrink-0 rounded-xl border border-[var(--app-border)] object-cover"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--app-ink-muted)]">
                          <span className="font-semibold text-[var(--app-gold)]">
                            {getCategoryLabel(h.category)}
                          </span>
                          <span>· {formatHabitScheduleLabel(h)}</span>
                          <span>· {HABIT_TIME_LABELS[h.timeOfDay]}</span>
                          {unitLabel && (
                            <span>
                              · {h.targetValue || 1} {unitLabel}
                            </span>
                          )}
                          {(h.scheduledTime || h.reminderTime) && (
                            <span>
                              · {h.scheduledTime || h.reminderTime}
                              {h.durationMinutes ? ` (${h.durationMinutes}m)` : ''}
                            </span>
                          )}
                          {h.priority && h.priority !== 'normal' && (
                            <span
                              className={`rounded px-1.5 py-0.2 text-[10px] font-semibold ${
                                h.priority === 'high'
                                  ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                                  : 'bg-[var(--app-surface-muted)] text-[var(--app-ink-muted)]'
                              }`}
                            >
                              {HABIT_PRIORITY_LABELS[h.priority]}
                            </span>
                          )}
                          {h.googleCalendarEnabled && (
                            <span className="rounded bg-blue-500/12 px-1.5 py-0.2 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                              Google Calendar
                            </span>
                          )}
                        </div>
                        <h3
                          className={`mt-0.5 flex items-center gap-1.5 font-serif text-xl leading-snug ${
                            doneToday ? 'text-[var(--app-ink)]/70 line-through' : 'text-[var(--app-ink)]'
                          }`}
                        >
                          <HabitIcon className="h-4 w-4 shrink-0" style={{ color: accentColor }} />
                          <span className="truncate">{h.title}</span>
                        </h3>
                        {h.notes && (
                          <p className="mt-0.5 text-xs text-[var(--app-ink-muted)]">{h.notes}</p>
                        )}
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {linkedGoal && (
                            <button
                              type="button"
                              onClick={() => onNavigate?.('goals')}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--app-accent)]/30 bg-[var(--app-accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--app-accent)]"
                            >
                              <Link2 className="h-3 w-3" />
                              Objectif lié : {linkedGoal.title}
                            </button>
                          )}
                          {(h.tags || []).map((tagItem) => (
                            <span
                              key={tagItem}
                              className="rounded-md bg-[var(--app-surface-muted)] px-2 py-0.5 text-[10px] font-medium text-[var(--app-ink-muted)]"
                            >
                              #{tagItem}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 sm:flex-col sm:items-end">
                      {/* All 7 days clickable regardless of recurrence */}
                      <div className="flex items-center gap-1">
                        {last7Days.map((d) => {
                          const done = doneSet.has(d.iso);
                          const scheduled = isHabitScheduledOnDate(h, d.iso);
                          return (
                            <button
                              key={d.iso}
                              type="button"
                              onClick={() => void handleToggleDay(h, d.iso)}
                              title={`${d.shortLabel} ${d.dayNum}${scheduled ? ' (prévu)' : ''}`}
                              className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[10px] font-bold transition ${
                                done
                                  ? 'bg-emerald-600 text-white'
                                  : d.isToday
                                    ? 'border-2 border-[var(--app-accent)] text-[var(--app-accent)]'
                                    : scheduled
                                      ? 'border border-blue-500/45 bg-blue-500/10 text-blue-700 dark:text-blue-300'
                                      : 'bg-[var(--app-surface-muted)] text-[var(--app-ink-muted)]'
                              }`}
                            >
                              {d.shortLabel}
                            </button>
                          );
                        })}
                        <span className="ml-1.5 inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums text-[var(--app-gold)]">
                          <Flame className="h-3.5 w-3.5" />
                          {streak}
                          {h.frequency === 'weekly' ? 's' : 'j'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => downloadHabitIcs(h)}
                          title="Télécharger l'événement (.ics)"
                          className="cursor-pointer p-1.5 text-[var(--app-ink-muted)] hover:text-[var(--app-accent)]"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                        </button>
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
                          onClick={() => void handleRequestDeleteHabit(h)}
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

      {/* Modal « Planifier une routine » */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Planifier une routine"
          onClick={() => setShowForm(false)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink)] shadow-2xl sm:rounded-2xl"
          >
            {/* Header matching screenshot: X | Planifier une routine | Terminé */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--app-border)] px-4 py-3.5 sm:px-5">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                aria-label="Fermer"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
              <h2 className="truncate font-serif text-lg font-semibold sm:text-xl">
                {editing ? 'Modifier la routine' : 'Planifier une routine'}
              </h2>
              <button
                type="submit"
                disabled={saving}
                className="cursor-pointer rounded-lg px-2.5 py-1.5 text-sm font-semibold text-blue-600 hover:bg-blue-500/10 disabled:opacity-50 dark:text-blue-400"
              >
                {saving ? '…' : 'Terminé'}
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
              <div className="space-y-4">
                {/* Title & Icon */}
                <div className="space-y-2.5 rounded-2xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3.5">
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={140}
                    placeholder="Nom de la routine (ex. Prière matinale, Lire 2 chapitres…)"
                    className="w-full min-w-0 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-3.5 py-2.5 text-sm font-medium text-[var(--app-ink)] focus:border-blue-500 focus:outline-none"
                  />
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div className="min-w-0">
                      <label className="mb-1 block text-[11px] font-medium text-[var(--app-ink-muted)]">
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
                    <div className="grid min-w-0 grid-cols-[84px_minmax(0,1fr)] gap-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-[var(--app-ink-muted)]">
                          Cible
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={10000}
                          value={targetValue}
                          onChange={(e) => setTargetValue(Number(e.target.value))}
                          className="min-h-[40px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 text-sm tabular-nums text-[var(--app-ink)]"
                        />
                      </div>
                      <div className="min-w-0">
                        <label className="mb-1 block text-[11px] font-medium text-[var(--app-ink-muted)]">
                          Unité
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
                    </div>
                  </div>
                </div>

                {/* Segmented Tabs: Une fois | Récurrent */}
                <div className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3">
                  <div className="grid grid-cols-2 border-b border-[var(--app-border)]">
                    <button
                      type="button"
                      onClick={() => {
                        setScheduleMode('once');
                        setFrequency('once');
                      }}
                      className={`cursor-pointer border-b-2 pb-2.5 text-center text-sm font-semibold transition ${
                        scheduleMode === 'once'
                          ? 'border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400'
                          : 'border-transparent text-[var(--app-ink-muted)]'
                      }`}
                    >
                      Une fois
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setScheduleMode('recurring');
                        if (frequency === 'once') setFrequency('daily');
                      }}
                      className={`cursor-pointer border-b-2 pb-2.5 text-center text-sm font-semibold transition ${
                        scheduleMode === 'recurring'
                          ? 'border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400'
                          : 'border-transparent text-[var(--app-ink-muted)]'
                      }`}
                    >
                      Récurrent
                    </button>
                  </div>

                  {scheduleMode === 'once' ? (
                    <div className="mt-3 space-y-2">
                      <label className="block text-xs font-medium text-[var(--app-ink-muted)]">
                        Date prévue
                      </label>
                      <input
                        type="date"
                        value={onceDate}
                        onChange={(e) => setOnceDate(e.target.value)}
                        className="w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2 text-sm text-[var(--app-ink)]"
                      />
                    </div>
                  ) : (
                    <div className="mt-3 space-y-3">
                      {/* 2x3 Frequency Buttons matching screenshot */}
                      <div className="grid grid-cols-2 gap-2">
                        {RECURRING_GRID_OPTIONS.map((opt) => {
                          const active = frequency === opt.key;
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() => setFrequency(opt.key)}
                              className={`min-h-[40px] cursor-pointer rounded-xl px-3 py-2 text-xs font-semibold transition ${
                                active
                                  ? 'bg-blue-600 text-white shadow-xs'
                                  : 'bg-[var(--app-surface-muted)] text-[var(--app-ink)] hover:bg-[var(--app-border)]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>

                      {/* Specific configuration per recurrence */}
                      {(frequency === 'specific_days' || frequency === 'weekly') && (
                        <div className="space-y-1.5 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3">
                          <p className="text-[11px] font-medium text-[var(--app-ink-muted)]">
                            {frequency === 'weekly'
                              ? 'Jour(s) préféré(s) de la semaine (tout jour reste cochable) :'
                              : 'Sélectionnez les jours :'}
                          </p>
                          <div className="grid grid-cols-7 gap-1">
                            {WEEKDAY_SHORT_LABELS.map((w) => {
                              const picked = specificDays.includes(w.day);
                              return (
                                <button
                                  key={w.day}
                                  type="button"
                                  onClick={() => toggleSpecificDay(w.day)}
                                  className={`cursor-pointer rounded-lg py-2 text-[11px] font-bold transition ${
                                    picked
                                      ? 'bg-blue-600 text-white'
                                      : 'bg-[var(--app-surface-muted)] text-[var(--app-ink-muted)]'
                                  }`}
                                >
                                  {w.short}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {frequency === 'monthly' && (
                        <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2 text-xs">
                          <span className="font-medium text-[var(--app-ink-muted)]">
                            Jour du mois (1–31)
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={31}
                            value={monthDay}
                            onChange={(e) => setMonthDay(Number(e.target.value))}
                            className="w-20 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1.5 text-center text-sm tabular-nums text-[var(--app-ink)]"
                          />
                        </label>
                      )}

                      {frequency === 'periodic' && (
                        <div className="grid gap-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3 sm:grid-cols-2">
                          <label className="space-y-1 text-xs">
                            <span className="font-medium text-[var(--app-ink-muted)]">
                              Répéter tous les (jours)
                            </span>
                            <input
                              type="number"
                              min={2}
                              max={365}
                              value={intervalDays}
                              onChange={(e) => setIntervalDays(Number(e.target.value))}
                              className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1.5 text-sm tabular-nums text-[var(--app-ink)]"
                            />
                          </label>
                          <label className="space-y-1 text-xs">
                            <span className="font-medium text-[var(--app-ink-muted)]">
                              Date de début
                            </span>
                            <input
                              type="date"
                              value={startDate}
                              onChange={(e) => setStartDate(e.target.value)}
                              className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1.5 text-sm text-[var(--app-ink)]"
                            />
                          </label>
                        </div>
                      )}

                      {frequency === 'annual' && (
                        <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2 text-xs">
                          <span className="font-medium text-[var(--app-ink-muted)]">
                            Date annuelle
                          </span>
                          <input
                            type="date"
                            value={`${new Date().getFullYear()}-${annualDate}`}
                            onChange={(e) => {
                              if (e.target.value.length === 10) {
                                setAnnualDate(e.target.value.slice(5));
                              }
                            }}
                            className="rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1.5 text-sm text-[var(--app-ink)]"
                          />
                        </label>
                      )}
                    </div>
                  )}
                </div>

                {/* Expandable Row Cards matching screenshot */}
                <div className="space-y-2.5">
                  {/* Time */}
                  <div className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-bg)] px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setExpandedRow(expandedRow === 'time' ? null : 'time')}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
                    >
                      <span className="inline-flex items-center gap-2 text-sm text-[var(--app-ink-muted)]">
                        <Clock className="h-4 w-4" />
                        Time
                      </span>
                      <span className="inline-flex items-center gap-2 text-sm font-medium text-[var(--app-ink)]">
                        {scheduledTime
                          ? `${scheduledTime} (${HABIT_TIME_LABELS[timeOfDay]})`
                          : HABIT_TIME_LABELS[timeOfDay]}
                        <Plus className="h-4 w-4 text-[var(--app-ink-muted)]" />
                      </span>
                    </button>
                    {expandedRow === 'time' && (
                      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--app-border)] pt-3">
                        <input
                          type="time"
                          value={scheduledTime}
                          onChange={(e) => setScheduledTime(e.target.value)}
                          className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2 text-sm text-[var(--app-ink)]"
                        />
                        <select
                          value={timeOfDay}
                          onChange={(e) => setTimeOfDay(e.target.value as HabitTimeOfDay)}
                          className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2 text-sm text-[var(--app-ink)]"
                        >
                          {(Object.keys(HABIT_TIME_LABELS) as HabitTimeOfDay[]).map((k) => (
                            <option key={k} value={k}>
                              {HABIT_TIME_LABELS[k]}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Duration */}
                  <div className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-bg)] px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setExpandedRow(expandedRow === 'duration' ? null : 'duration')}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
                    >
                      <span className="inline-flex items-center gap-2 text-sm text-[var(--app-ink-muted)]">
                        <Timer className="h-4 w-4" />
                        Duration
                      </span>
                      <span className="inline-flex items-center gap-2 text-sm font-medium tabular-nums text-[var(--app-ink)]">
                        {durationMinutes} min
                        <Plus className="h-4 w-4 text-[var(--app-ink-muted)]" />
                      </span>
                    </button>
                    {expandedRow === 'duration' && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--app-border)] pt-3">
                        {[10, 15, 25, 30, 45, 60].map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setDurationMinutes(m)}
                            className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                              durationMinutes === m
                                ? 'bg-blue-600 text-white'
                                : 'bg-[var(--app-surface-muted)] text-[var(--app-ink)]'
                            }`}
                          >
                            {m}m
                          </button>
                        ))}
                        <input
                          type="number"
                          min={5}
                          max={480}
                          value={durationMinutes}
                          onChange={(e) => setDurationMinutes(Number(e.target.value))}
                          className="w-20 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1 text-xs tabular-nums text-[var(--app-ink)]"
                        />
                      </div>
                    )}
                  </div>

                  {/* Étiquettes */}
                  <div className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-bg)] px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setExpandedRow(expandedRow === 'tags' ? null : 'tags')}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
                    >
                      <span className="inline-flex items-center gap-2 text-sm text-[var(--app-ink-muted)]">
                        <Tag className="h-4 w-4" />
                        Étiquettes
                      </span>
                      <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--app-ink)]">
                        {tags.length > 0 ? `${tags.length} étiquette(s)` : ''}
                        <Plus className="h-4 w-4 text-[var(--app-ink-muted)]" />
                      </span>
                    </button>
                    {expandedRow === 'tags' && (
                      <div className="mt-3 space-y-2 border-t border-[var(--app-border)] pt-3">
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={tagInput}
                            onChange={(e) => setTagInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddTag();
                              }
                            }}
                            placeholder="Ex. matin, foi, santé…"
                            className="min-w-0 flex-1 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-1.5 text-xs text-[var(--app-ink)]"
                          />
                          <button
                            type="button"
                            onClick={handleAddTag}
                            className="app-accent-btn cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold"
                          >
                            Ajouter
                          </button>
                        </div>
                        {tags.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {tags.map((tagItem) => (
                              <span
                                key={tagItem}
                                className="inline-flex items-center gap-1 rounded-lg bg-[var(--app-surface)] px-2 py-1 text-xs text-[var(--app-ink)]"
                              >
                                #{tagItem}
                                <button
                                  type="button"
                                  onClick={() => setTags((p) => p.filter((x) => x !== tagItem))}
                                  className="cursor-pointer text-[var(--app-ink-muted)] hover:text-rose-600"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Ajouter une Image */}
                  <div className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-bg)] px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex flex-1 cursor-pointer items-center justify-between gap-2 text-left"
                      >
                        <span className="inline-flex items-center gap-2 text-sm text-[var(--app-ink-muted)]">
                          <ImageIcon className="h-4 w-4" />
                          Ajouter une Image
                        </span>
                        <span className="inline-flex items-center gap-2 text-xs text-[var(--app-ink)]">
                          {hasImage ? 'Image ajoutée' : ''}
                          <Plus className="h-4 w-4 text-[var(--app-ink-muted)]" />
                        </span>
                      </button>
                      {hasImage && (
                        <button
                          type="button"
                          onClick={() => void handleRemoveDraftImage()}
                          className="cursor-pointer rounded-lg p-1 text-rose-600 hover:bg-rose-500/10"
                          aria-label="Retirer l'image"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        void handleImagePick(e.target.files?.[0] || null);
                        e.currentTarget.value = '';
                      }}
                    />
                    {draftThumbUrl && (
                      <img
                        src={draftThumbUrl}
                        alt="Aperçu routine"
                        className="mt-2.5 max-h-36 w-full rounded-xl border border-[var(--app-border)] object-cover"
                      />
                    )}
                  </div>

                  {/* Priority */}
                  <div className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-bg)] px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setExpandedRow(expandedRow === 'priority' ? null : 'priority')}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
                    >
                      <span className="inline-flex items-center gap-2 text-sm text-[var(--app-ink-muted)]">
                        <Flag className="h-4 w-4" />
                        Priority
                      </span>
                      <span className="text-sm font-medium capitalize text-[var(--app-ink)]">
                        {HABIT_PRIORITY_LABELS[priority].toLowerCase()}
                      </span>
                    </button>
                    {expandedRow === 'priority' && (
                      <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--app-border)] pt-3">
                        {(['low', 'normal', 'high'] as HabitPriority[]).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setPriority(p)}
                            className={`cursor-pointer rounded-xl py-2 text-xs font-semibold ${
                              priority === p
                                ? 'bg-blue-600 text-white'
                                : 'bg-[var(--app-surface-muted)] text-[var(--app-ink)]'
                            }`}
                          >
                            {HABIT_PRIORITY_LABELS[p]}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Color */}
                  <div className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-bg)] px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setExpandedRow(expandedRow === 'color' ? null : 'color')}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
                    >
                      <span className="inline-flex items-center gap-2 text-sm text-[var(--app-ink-muted)]">
                        <Palette className="h-4 w-4" />
                        Color
                      </span>
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="h-4 w-4 rounded-full border border-white/60 shadow-xs"
                          style={{ backgroundColor: color }}
                        />
                        <Plus className="h-4 w-4 text-[var(--app-ink-muted)]" />
                      </span>
                    </button>
                    {expandedRow === 'color' && (
                      <div className="mt-3 flex flex-wrap gap-2 border-t border-[var(--app-border)] pt-3">
                        {HABIT_COLOR_SWATCHES.map((sw) => (
                          <button
                            key={sw.hex}
                            type="button"
                            onClick={() => setColor(sw.hex)}
                            title={sw.label}
                            className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 transition ${
                              color === sw.hex
                                ? 'scale-110 border-[var(--app-ink)]'
                                : 'border-transparent'
                            }`}
                            style={{ backgroundColor: sw.hex }}
                          >
                            {color === sw.hex && <Check className="h-4 w-4 text-white" />}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Lier à l'objectif */}
                  <div className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-bg)] px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setExpandedRow(expandedRow === 'goal' ? null : 'goal')}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
                    >
                      <span className="inline-flex items-center gap-2 text-sm text-[var(--app-ink-muted)]">
                        <Link2 className="h-4 w-4" />
                        Lier à l’objectif
                      </span>
                      <span className="inline-flex max-w-[55%] items-center gap-1.5 truncate text-xs font-medium text-[var(--app-ink)]">
                        {linkedGoalId
                          ? goals.find((g) => g.id === linkedGoalId)?.title || 'Objectif lié'
                          : ''}
                        <Plus className="h-4 w-4 shrink-0 text-[var(--app-ink-muted)]" />
                      </span>
                    </button>
                    {expandedRow === 'goal' && (
                      <div className="mt-3 border-t border-[var(--app-border)] pt-3">
                        <select
                          value={linkedGoalId}
                          onChange={(e) => setLinkedGoalId(e.target.value)}
                          className="min-h-[40px] w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2 text-xs text-[var(--app-ink)]"
                        >
                          <option value="">— Aucun (habitude autonome) —</option>
                          {goals.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Ajouter un rappel */}
                  <div className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-bg)] px-4 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-2 text-sm font-medium text-[var(--app-ink)]">
                        <Bell className="h-4 w-4 text-[var(--app-ink-muted)]" />
                        Ajouter un rappel
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={reminderEnabled}
                        onClick={() => setReminderEnabled((v) => !v)}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                          reminderEnabled ? 'bg-blue-600' : 'bg-[var(--app-border-strong)]'
                        }`}
                      >
                        <span
                          className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                            reminderEnabled ? 'translate-x-5.5' : 'translate-x-0.5'
                          }`}
                        />
                      </button>
                    </div>
                    {reminderEnabled && (
                      <div className="mt-3 flex items-center justify-between gap-3 border-t border-[var(--app-border)] pt-3">
                        <span className="text-xs text-[var(--app-ink-muted)]">Heure du rappel</span>
                        <input
                          type="time"
                          value={reminderTime || scheduledTime || '08:00'}
                          onChange={(e) => setReminderTime(e.target.value)}
                          className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-1.5 text-sm text-[var(--app-ink)]"
                        />
                      </div>
                    )}
                  </div>

                  {/* Ajouter au calendrier Google */}
                  <div className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-bg)] px-4 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-2 text-sm font-medium text-[var(--app-ink)]">
                        <CalendarPlus className="h-4 w-4 text-[var(--app-ink-muted)]" />
                        Ajouter au calendrier Google
                      </span>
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
                    <p className="mt-1 text-[11px] text-[var(--app-ink-muted)]">
                      Synchronise automatiquement la récurrence dans votre agenda Google (ou export .ics hors ligne).
                    </p>
                  </div>

                  {/* Icon & Note */}
                  <div className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-bg)] px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setExpandedRow(expandedRow === 'details' ? null : 'details')}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
                    >
                      <span className="text-sm text-[var(--app-ink-muted)]">
                        Icône & note / déclencheur
                      </span>
                      <Plus className="h-4 w-4 text-[var(--app-ink-muted)]" />
                    </button>
                    {expandedRow === 'details' && (
                      <div className="mt-3 space-y-3 border-t border-[var(--app-border)] pt-3">
                        <IconPicker value={icon} defaultIcon="Flame" onChange={setIcon} />
                        <input
                          type="text"
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          maxLength={180}
                          placeholder="Déclencheur ou remarque (ex. « Après le réveil »)…"
                          className="w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2 text-xs text-[var(--app-ink)]"
                        />
                      </div>
                    )}
                  </div>
                </div>

                {formError && <p className="text-xs text-rose-600">{formError}</p>}
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Google Calendar Confirmation Modal */}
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
                : 'Mettre à jour Google Calendar ?'}
            </h3>
            <p className="text-xs leading-relaxed text-[var(--app-ink-muted)]">
              {gcalConfirm.mode === 'delete'
                ? `L’habitude « ${gcalConfirm.habit.title} » est synchronisée avec Google Calendar. Souhaitez-vous supprimer aussi l’événement Google Calendar ?`
                : 'Cette routine possède déjà un événement Google Calendar. Confirmez-vous la mise à jour dans Google Calendar ?'}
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
                      const cand = gcalConfirm.candidate;
                      setGcalConfirm(null);
                      await finalizeHabitSave(cand, 'none');
                    }}
                    className="cursor-pointer rounded-lg border border-[var(--app-border)] px-3.5 py-2 text-xs font-medium text-[var(--app-ink)]"
                  >
                    App uniquement
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const cand = gcalConfirm.candidate;
                      setGcalConfirm(null);
                      await finalizeHabitSave(
                        cand,
                        cand.googleCalendarEnabled ? 'upsert' : 'delete'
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
                      const hab = gcalConfirm.habit;
                      setGcalConfirm(null);
                      if (hab.hasImage) await deleteVisualImage(habitImageKey(hab.id));
                      persist(habits.filter((x) => x.id !== hab.id));
                      showToast('Habitude supprimée localement.');
                    }}
                    className="cursor-pointer rounded-lg border border-[var(--app-border)] px-3.5 py-2 text-xs font-medium text-[var(--app-ink)]"
                  >
                    App uniquement
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const hab = gcalConfirm.habit;
                      setGcalConfirm(null);
                      if (hab.googleCalendarEventId) {
                        try {
                          await deleteGoogleCalendarEvent(hab.googleCalendarEventId);
                        } catch {
                          // ignore remote error
                        }
                      }
                      if (hab.hasImage) await deleteVisualImage(habitImageKey(hab.id));
                      persist(habits.filter((x) => x.id !== hab.id));
                      showToast('Habitude et événement Google Calendar supprimés.');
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
    </div>
  );
}

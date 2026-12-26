import { useCallback, useEffect, useState } from 'react';
import { todayIso } from './constants';
import { EXTRAS_UPDATED_EVENT, notifyLocalExtrasMutated } from './extrasEvents';
import type { AppSection, JournalTab } from './types';

export type GoalResourceType =
  | 'prayer'
  | 'affirmation'
  | 'bibleStudy'
  | 'sermon'
  | 'sermonNote'
  | 'book'
  | 'article'
  | 'meditation'
  | 'divineInstruction'
  | 'dialogue'
  | 'testimony'
  | 'readingPlan';

export interface GoalLinkedResource {
  key: string; // `${type}:${id}`
  type: GoalResourceType;
  id: string;
  title: string;
  subtitle?: string;
  section: AppSection;
  journalTab?: JournalTab;
  bookId?: string;
}

export const GOAL_RESOURCE_TYPE_LABELS: Record<GoalResourceType, string> = {
  prayer: 'Prière',
  affirmation: 'Déclaration',
  bibleStudy: 'Étude biblique',
  sermon: 'Prédication',
  sermonNote: 'Note de sermon',
  book: 'Livre',
  article: 'Article chrétien',
  meditation: 'Méditation',
  divineInstruction: 'Instruction divine',
  dialogue: 'Dialogue',
  testimony: 'Témoignage',
  readingPlan: 'Plan de lecture',
};

// --- Goal Action Plan (Pourquoi, Comment, Obstacles, Soutien, Récompense, Étapes) ---
export type GoalTaskPriority = 'high' | 'medium' | 'low';

export interface GoalTask {
  id: string;
  title: string;
  priority: GoalTaskPriority;
  dueDate?: string;
  done: boolean;
}

export interface GoalActionPlan {
  icon?: string;
  why?: string; // Pourquoi cet objectif compte
  how?: string; // Comment y parvenir (stratégie, moyens, rythme)
  obstacles?: string; // Obstacles prévus & solutions
  accountability?: string; // Personnes, soutien & redevabilité
  reward?: string; // Récompense une fois l'objectif atteint
  tasks: GoalTask[];
}

export type GoalActionPlansMap = Record<string, GoalActionPlan>;

// --- Dedicated Habits ---
export type HabitFrequency =
  | 'daily'
  | 'weekdays'
  | 'weekly'
  | 'specific_days'
  | 'monthly'
  | 'periodic'
  | 'annual'
  | 'once';
export type HabitTimeOfDay = 'morning' | 'afternoon' | 'evening' | 'anytime';
export type HabitPriority = 'low' | 'normal' | 'high';

export interface HabitItem {
  id: string;
  title: string;
  icon?: string;
  category: string;
  scheduleMode?: 'once' | 'recurring';
  frequency: HabitFrequency;
  specificDays?: number[]; // 0 = Dim ... 6 = Sam
  monthDay?: number; // 1..31
  intervalDays?: number; // every N days
  annualDate?: string; // MM-DD
  onceDate?: string; // YYYY-MM-DD
  startDate?: string; // YYYY-MM-DD
  timeOfDay: HabitTimeOfDay;
  scheduledTime?: string; // HH:mm
  durationMinutes?: number;
  tags?: string[];
  hasImage?: boolean;
  priority?: HabitPriority;
  color?: string;
  targetValue?: number;
  unit?: string;
  linkedGoalId?: string;
  reminderTime?: string;
  reminderEnabled?: boolean;
  googleCalendarEnabled?: boolean;
  googleCalendarEventId?: string;
  notes?: string;
  checkedDates: string[];
  createdAt: string;
}

export const HABIT_COLOR_SWATCHES: { hex: string; label: string }[] = [
  { hex: '#2563EB', label: 'Bleu' },
  { hex: '#0D9488', label: 'Turquoise' },
  { hex: '#16A34A', label: 'Émeraude' },
  { hex: '#D97706', label: 'Ambre' },
  { hex: '#9A4D0D', label: 'Cuivre' },
  { hex: '#DC2626', label: 'Rubis' },
  { hex: '#7C3AED', label: 'Violet' },
  { hex: '#DB2777', label: 'Rose' },
  { hex: '#475569', label: 'Ardoise' },
];

export const HABIT_PRIORITY_LABELS: Record<HabitPriority, string> = {
  low: 'Basse',
  normal: 'Normale',
  high: 'Élevée',
};

export const WEEKDAY_SHORT_LABELS: { day: number; short: string; label: string }[] = [
  { day: 1, short: 'Lun', label: 'Lundi' },
  { day: 2, short: 'Mar', label: 'Mardi' },
  { day: 3, short: 'Mer', label: 'Mercredi' },
  { day: 4, short: 'Jeu', label: 'Jeudi' },
  { day: 5, short: 'Ven', label: 'Vendredi' },
  { day: 6, short: 'Sam', label: 'Samedi' },
  { day: 0, short: 'Dim', label: 'Dimanche' },
];

export const DEFAULT_HABIT_CATEGORIES = [
  'Prière',
  'Parole & Lecture',
  'Gratitude & Journal',
  'Discipline & Santé',
  'Service & Famille',
  'Étude',
];

export const DEFAULT_HABIT_UNITS = [
  'fois',
  'minutes',
  'heures',
  'chapitres',
  'pages',
  'prières',
  'verres',
  'km',
  'pas',
];

export const DEFAULT_GOAL_UNITS = [
  'étapes',
  'chapitres',
  'jours',
  'heures',
  'minutes',
  'pages',
  'sessions',
  'livres',
  'fois',
];

export const HABIT_FREQUENCY_LABELS: Record<HabitFrequency, string> = {
  daily: 'Quotidien',
  weekdays: 'Jours de semaine',
  weekly: 'Hebdomadaire',
  specific_days: 'Jours spécifiques',
  monthly: 'Mensuel',
  periodic: 'Périodique',
  annual: 'Annuel',
  once: 'Une fois',
};

export const HABIT_TIME_LABELS: Record<HabitTimeOfDay, string> = {
  morning: 'Matin',
  afternoon: 'Après-midi',
  evening: 'Soir',
  anytime: 'Libre',
};

const HABIT_CHECKS_KEY = 'ese_goal_habit_checks_v1';
const GOAL_LINKS_KEY = 'ese_goal_linked_resources_v1';
const GOAL_PLANS_KEY = 'ese_goal_action_plans_v1';
const HABITS_LIST_KEY = 'ese_habits_v1';
const CUSTOM_UNITS_KEY = 'ese_custom_units_v1';

export type HabitChecksMap = Record<string, string[]>;
export type GoalLinksMap = Record<string, GoalLinkedResource[]>;

export function loadHabitChecks(): HabitChecksMap {
  try {
    const raw = localStorage.getItem(HABIT_CHECKS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as HabitChecksMap) : {};
  } catch {
    return {};
  }
}

export function saveHabitChecks(map: HabitChecksMap): void {
  try {
    localStorage.setItem(HABIT_CHECKS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function loadGoalActionPlans(): GoalActionPlansMap {
  try {
    const raw = localStorage.getItem(GOAL_PLANS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as GoalActionPlansMap) : {};
  } catch {
    return {};
  }
}

export function saveGoalActionPlans(map: GoalActionPlansMap): void {
  try {
    localStorage.setItem(GOAL_PLANS_KEY, JSON.stringify(map));
    notifyLocalExtrasMutated();
  } catch {
    // ignore storage errors
  }
}

export function loadHabits(): HabitItem[] {
  try {
    const raw = localStorage.getItem(HABITS_LIST_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as HabitItem[]) : [];
  } catch {
    return [];
  }
}

export function saveHabits(list: HabitItem[]): void {
  try {
    localStorage.setItem(HABITS_LIST_KEY, JSON.stringify(list));
    notifyLocalExtrasMutated();
  } catch {
    // ignore storage errors
  }
}

// --- Editable & Selectable Units Store (for Habits & Goals) ---
interface UnitsStoreEntry {
  custom: string[];
  hiddenDefaults: string[];
  overrides: Record<string, string>;
}
type UnitsStore = Record<string, UnitsStoreEntry>;

function readUnitsEntry(scope: string): UnitsStoreEntry {
  try {
    const raw = localStorage.getItem(CUSTOM_UNITS_KEY);
    if (!raw) return { custom: [], hiddenDefaults: [], overrides: {} };
    const parsed = JSON.parse(raw) as UnitsStore;
    const entry = parsed?.[scope];
    if (!entry) return { custom: [], hiddenDefaults: [], overrides: {} };
    return {
      custom: Array.isArray(entry.custom) ? entry.custom : [],
      hiddenDefaults: Array.isArray(entry.hiddenDefaults) ? entry.hiddenDefaults : [],
      overrides: entry.overrides && typeof entry.overrides === 'object' ? entry.overrides : {},
    };
  } catch {
    return { custom: [], hiddenDefaults: [], overrides: {} };
  }
}

function writeUnitsEntry(scope: string, entry: UnitsStoreEntry): void {
  try {
    const raw = localStorage.getItem(CUSTOM_UNITS_KEY);
    const parsed: UnitsStore = raw ? (JSON.parse(raw) as UnitsStore) : {};
    parsed[scope] = entry;
    localStorage.setItem(CUSTOM_UNITS_KEY, JSON.stringify(parsed));
    notifyLocalExtrasMutated();
  } catch {
    // ignore
  }
}

export function useSectionUnits(scope: 'habits' | 'goals', defaultUnits: string[]) {
  const [entry, setEntry] = useState<UnitsStoreEntry>(() => readUnitsEntry(scope));

  useEffect(() => {
    const sync = () => setEntry(readUnitsEntry(scope));
    window.addEventListener(EXTRAS_UPDATED_EVENT, sync);
    return () => window.removeEventListener(EXTRAS_UPDATED_EVENT, sync);
  }, [scope]);

  const persist = useCallback(
    (next: UnitsStoreEntry) => {
      setEntry(next);
      writeUnitsEntry(scope, next);
    },
    [scope]
  );

  const visibleDefaults = defaultUnits.filter((u) => !entry.hiddenDefaults.includes(u));
  const units = [...visibleDefaults, ...entry.custom];

  const getUnitLabel = useCallback(
    (key: string) => entry.overrides[key] || key,
    [entry.overrides]
  );

  const addUnit = useCallback(
    (name: string): string | null => {
      const clean = name.trim();
      if (!clean) return null;
      if (defaultUnits.includes(clean) && entry.hiddenDefaults.includes(clean)) {
        persist({
          ...entry,
          hiddenDefaults: entry.hiddenDefaults.filter((d) => d !== clean),
        });
        return clean;
      }
      if (!units.some((u) => u.toLowerCase() === clean.toLowerCase())) {
        persist({
          ...entry,
          custom: [...entry.custom, clean],
        });
      }
      return clean;
    },
    [defaultUnits, entry, persist, units]
  );

  const renameUnit = useCallback(
    (key: string, newLabel: string): string | null => {
      const clean = newLabel.trim();
      if (!clean || !key) return null;
      if (entry.custom.includes(key)) {
        const nextCustom = entry.custom.map((c) => (c === key ? clean : c));
        persist({ ...entry, custom: nextCustom });
        return clean;
      }
      persist({
        ...entry,
        overrides: { ...entry.overrides, [key]: clean },
      });
      return clean;
    },
    [entry, persist]
  );

  const removeUnit = useCallback(
    (key: string) => {
      if (entry.custom.includes(key)) {
        persist({
          ...entry,
          custom: entry.custom.filter((c) => c !== key),
        });
      } else if (defaultUnits.includes(key) && !entry.hiddenDefaults.includes(key)) {
        persist({
          ...entry,
          hiddenDefaults: [...entry.hiddenDefaults, key],
        });
      }
    },
    [defaultUnits, entry, persist]
  );

  const restoreDefaultUnits = useCallback(() => {
    persist({ ...entry, hiddenDefaults: [] });
  }, [entry, persist]);

  return {
    units,
    customUnits: entry.custom,
    hiddenDefaultUnits: entry.hiddenDefaults,
    unitOverrides: entry.overrides,
    getUnitLabel,
    addUnit,
    renameUnit,
    removeUnit,
    restoreDefaultUnits,
  };
}

export function getLastNDays(daysCount: number): {
  iso: string;
  shortLabel: string;
  dayNum: number;
  isToday: boolean;
}[] {
  const letters = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
  const today = todayIso();
  const out: { iso: string; shortLabel: string; dayNum: number; isToday: boolean }[] = [];
  for (let i = daysCount - 1; i >= 0; i--) {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    out.push({
      iso,
      shortLabel: letters[d.getDay()],
      dayNum: d.getDate(),
      isToday: iso === today,
    });
  }
  return out;
}

export function getLast7Days() {
  return getLastNDays(7);
}

function parseIsoDay(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getIsoWeekRange(isoDate: string): { startIso: string; endIso: string } {
  const d = parseIsoDay(isoDate);
  const mondayOffset = (d.getDay() + 6) % 7;
  const start = new Date(d);
  start.setDate(d.getDate() - mondayOffset);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return { startIso: toIsoDate(start), endIso: toIsoDate(end) };
}

export function hasCheckedInSameWeek(habit: HabitItem, isoDate: string): boolean {
  const { startIso, endIso } = getIsoWeekRange(isoDate);
  return habit.checkedDates.some((d) => d >= startIso && d <= endIso);
}

export function isHabitScheduledOnDate(habit: HabitItem, isoDate: string): boolean {
  const startBoundary = habit.startDate || (habit.createdAt ? String(habit.createdAt).slice(0, 10) : '');
  const isOnce = habit.scheduleMode === 'once' || habit.frequency === 'once';
  if (isOnce) {
    const target = habit.onceDate || habit.startDate || startBoundary || todayIso();
    return isoDate === target;
  }

  if (habit.startDate && isoDate < habit.startDate) {
    return false;
  }

  const dt = parseIsoDay(isoDate);
  const dayOfWeek = dt.getDay();

  switch (habit.frequency) {
    case 'daily':
      return true;
    case 'weekdays':
      return dayOfWeek >= 1 && dayOfWeek <= 5;
    case 'weekly': {
      if (Array.isArray(habit.specificDays) && habit.specificDays.length > 0) {
        return habit.specificDays.includes(dayOfWeek);
      }
      const anchorIso = habit.startDate || startBoundary;
      if (anchorIso && /^\d{4}-\d{2}-\d{2}$/.test(anchorIso)) {
        return parseIsoDay(anchorIso).getDay() === dayOfWeek;
      }
      return dayOfWeek === 1;
    }
    case 'specific_days': {
      if (!Array.isArray(habit.specificDays) || habit.specificDays.length === 0) return true;
      return habit.specificDays.includes(dayOfWeek);
    }
    case 'monthly': {
      const targetDay = habit.monthDay || (habit.startDate ? parseIsoDay(habit.startDate).getDate() : 1);
      const lastDayOfMonth = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
      return dt.getDate() === Math.min(Math.max(1, targetDay), lastDayOfMonth);
    }
    case 'periodic': {
      const interval = Math.max(2, habit.intervalDays || 3);
      const anchorIso = habit.startDate || startBoundary || todayIso();
      const anchor = parseIsoDay(/^\d{4}-\d{2}-\d{2}$/.test(anchorIso) ? anchorIso : todayIso());
      const diff = Math.round((dt.getTime() - anchor.getTime()) / 86_400_000);
      return diff >= 0 && diff % interval === 0;
    }
    case 'annual': {
      const mmdd =
        habit.annualDate && /^\d{2}-\d{2}$/.test(habit.annualDate)
          ? habit.annualDate
          : habit.startDate && /^\d{4}-\d{2}-\d{2}$/.test(habit.startDate)
            ? habit.startDate.slice(5)
            : (startBoundary || todayIso()).slice(5);
      return isoDate.slice(5) === mmdd;
    }
    default:
      return true;
  }
}

export function formatHabitScheduleLabel(habit: HabitItem): string {
  const isOnce = habit.scheduleMode === 'once' || habit.frequency === 'once';
  if (isOnce) {
    const d = habit.onceDate || habit.startDate;
    return d ? `Une fois (${d.split('-').reverse().join('/')})` : 'Une fois';
  }
  switch (habit.frequency) {
    case 'daily':
      return 'Quotidien';
    case 'weekdays':
      return 'Lun–Ven';
    case 'weekly': {
      if (habit.specificDays && habit.specificDays.length > 0) {
        const names = habit.specificDays
          .map((d) => WEEKDAY_SHORT_LABELS.find((w) => w.day === d)?.short)
          .filter(Boolean);
        return `Hebdo (${names.join(', ')})`;
      }
      return 'Hebdomadaire';
    }
    case 'specific_days': {
      const names = (habit.specificDays || [])
        .map((d) => WEEKDAY_SHORT_LABELS.find((w) => w.day === d)?.short)
        .filter(Boolean);
      return names.length > 0 ? names.join(', ') : 'Jours spécifiques';
    }
    case 'monthly':
      return `Mensuel (le ${habit.monthDay || 1})`;
    case 'periodic':
      return `Tous les ${Math.max(2, habit.intervalDays || 3)} j`;
    case 'annual': {
      const mmdd = habit.annualDate || (habit.startDate ? habit.startDate.slice(5) : '');
      if (mmdd && /^\d{2}-\d{2}$/.test(mmdd)) {
        const [mm, dd] = mmdd.split('-');
        return `Annuel (${dd}/${mm})`;
      }
      return 'Annuel';
    }
    default:
      return HABIT_FREQUENCY_LABELS[habit.frequency] || 'Quotidien';
  }
}

export function computeGoalHabitStreak(dates: string[], habit?: HabitItem): number {
  const set = new Set(dates);
  if (set.size === 0) return 0;

  if (!habit || habit.frequency === 'daily') {
    let streak = 0;
    const cursor = new Date();
    cursor.setHours(12, 0, 0, 0);
    if (!set.has(toIsoDate(cursor))) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (set.has(toIsoDate(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }

  if (habit.frequency === 'weekly') {
    let streak = 0;
    const cursor = new Date();
    cursor.setHours(12, 0, 0, 0);
    if (!hasCheckedInSameWeek(habit, toIsoDate(cursor))) {
      cursor.setDate(cursor.getDate() - 7);
    }
    for (let w = 0; w < 104; w++) {
      if (hasCheckedInSameWeek(habit, toIsoDate(cursor))) {
        streak += 1;
        cursor.setDate(cursor.getDate() - 7);
      } else {
        break;
      }
    }
    return streak;
  }

  let streak = 0;
  const cursor = new Date();
  cursor.setHours(12, 0, 0, 0);
  const startLimit = habit.startDate || '';
  for (let i = 0; i < 400; i++) {
    const iso = toIsoDate(cursor);
    if (startLimit && iso < startLimit) break;
    if (set.has(iso)) {
      streak += 1;
    } else if (i > 0 && isHabitScheduledOnDate(habit, iso)) {
      break;
    }
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function computeLongestHabitStreak(dates: string[], habit?: HabitItem): number {
  if (dates.length === 0) return 0;
  const sorted = Array.from(new Set(dates)).sort();
  if (!habit || habit.frequency === 'daily') {
    let best = 1;
    let current = 1;
    for (let i = 1; i < sorted.length; i++) {
      const prev = parseIsoDay(sorted[i - 1]);
      const curr = parseIsoDay(sorted[i]);
      const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86_400_000);
      if (diffDays === 1) {
        current += 1;
        if (current > best) best = current;
      } else if (diffDays > 1) {
        current = 1;
      }
    }
    return best;
  }

  if (habit.frequency === 'weekly') {
    const weeks = Array.from(new Set(sorted.map((d) => getIsoWeekRange(d).startIso))).sort();
    let best = 1;
    let current = 1;
    for (let i = 1; i < weeks.length; i++) {
      const prev = parseIsoDay(weeks[i - 1]);
      const curr = parseIsoDay(weeks[i]);
      const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86_400_000);
      if (diffDays === 7) {
        current += 1;
        if (current > best) best = current;
      } else {
        current = 1;
      }
    }
    return best;
  }

  const firstIso = sorted[0];
  const lastIso = todayIso() > sorted[sorted.length - 1] ? todayIso() : sorted[sorted.length - 1];
  const checkedSet = new Set(sorted);
  const cursor = parseIsoDay(firstIso);
  const endDt = parseIsoDay(lastIso);
  let best = 0;
  let current = 0;
  for (let guard = 0; guard < 800 && cursor <= endDt; guard++) {
    const iso = toIsoDate(cursor);
    if (checkedSet.has(iso)) {
      current += 1;
      if (current > best) best = current;
    } else if (isHabitScheduledOnDate(habit, iso)) {
      current = 0;
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return Math.max(best, 1);
}

export function computeHabitAnalytics(
  habits: HabitItem[],
  sessions: { date: string; durationMinutes: number }[]
) {
  const last7 = getLastNDays(7);
  const last30 = getLastNDays(30);
  const last7Set = new Set(last7.map((d) => d.iso));
  const last30Set = new Set(last30.map((d) => d.iso));
  const today = todayIso();

  const totalCheckIns = habits.reduce((acc, h) => acc + h.checkedDates.length, 0);
  const currentBestStreak = habits.reduce(
    (max, h) => Math.max(max, computeGoalHabitStreak(h.checkedDates, h)),
    0
  );
  const bestLongestStreak = habits.reduce(
    (max, h) => Math.max(max, computeLongestHabitStreak(h.checkedDates, h)),
    0
  );

  let checks7 = 0;
  let due7 = 0;
  let checks30 = 0;
  let due30 = 0;
  let topHabit: { title: string; count30: number; pct30: number } | null = null;

  for (const h of habits) {
    const c7 = h.checkedDates.filter((d) => last7Set.has(d)).length;
    const c30 = h.checkedDates.filter((d) => last30Set.has(d)).length;
    const d7 =
      h.frequency === 'weekly'
        ? 1
        : Math.max(c7, last7.filter((d) => isHabitScheduledOnDate(h, d.iso)).length);
    const d30 =
      h.frequency === 'weekly'
        ? 4
        : Math.max(c30, last30.filter((d) => isHabitScheduledOnDate(h, d.iso)).length);
    checks7 += c7;
    due7 += d7;
    checks30 += c30;
    due30 += d30;
    const pct30 = d30 > 0 ? Math.min(100, Math.round((c30 / d30) * 100)) : 0;
    if (!topHabit || c30 > topHabit.count30) {
      topHabit = { title: h.title, count30: c30, pct30 };
    }
  }

  const rate7Days = due7 > 0 ? Math.min(100, Math.round((checks7 / due7) * 100)) : 0;
  const rate30Days = due30 > 0 ? Math.min(100, Math.round((checks30 / due30) * 100)) : 0;

  const daily7 = last7.map((d) => {
    const scheduledCount = habits.filter(
      (h) => isHabitScheduledOnDate(h, d.iso) || h.checkedDates.includes(d.iso)
    ).length;
    const doneCount = habits.filter((h) => h.checkedDates.includes(d.iso)).length;
    const denom = Math.max(scheduledCount, doneCount);
    const pct = denom > 0 ? Math.min(100, Math.round((doneCount / denom) * 100)) : 0;
    return { ...d, doneCount, totalCount: denom || habits.length, pct };
  });

  const byTimeOfDay = (['morning', 'afternoon', 'evening', 'anytime'] as HabitTimeOfDay[]).map(
    (slot) => {
      const list = habits.filter((h) => h.timeOfDay === slot);
      const doneToday = list.filter((h) => h.checkedDates.includes(today)).length;
      return {
        slot,
        label: HABIT_TIME_LABELS[slot],
        total: list.length,
        doneToday,
      };
    }
  );

  const focusTotalMinutes = sessions.reduce((acc, s) => acc + s.durationMinutes, 0);
  const focusWeekMinutes = sessions
    .filter((s) => last7Set.has(s.date))
    .reduce((acc, s) => acc + s.durationMinutes, 0);

  return {
    totalCheckIns,
    currentBestStreak,
    bestLongestStreak,
    rate7Days,
    rate30Days,
    daily7,
    topHabit,
    byTimeOfDay,
    focusTotalMinutes,
    focusWeekMinutes,
    focusSessionsCount: sessions.length,
  };
}

export function loadGoalLinks(): GoalLinksMap {
  try {
    const raw = localStorage.getItem(GOAL_LINKS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as GoalLinksMap) : {};
  } catch {
    return {};
  }
}

export function saveGoalLinks(map: GoalLinksMap): void {
  try {
    localStorage.setItem(GOAL_LINKS_KEY, JSON.stringify(map));
    notifyLocalExtrasMutated();
  } catch {
    // ignore storage errors
  }
}

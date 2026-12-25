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
export type HabitFrequency = 'daily' | 'weekdays' | 'weekly';
export type HabitTimeOfDay = 'morning' | 'afternoon' | 'evening' | 'anytime';

export interface HabitItem {
  id: string;
  title: string;
  icon?: string;
  category: string;
  frequency: HabitFrequency;
  timeOfDay: HabitTimeOfDay;
  targetValue?: number;
  unit?: string;
  linkedGoalId?: string;
  reminderTime?: string;
  notes?: string;
  checkedDates: string[];
  createdAt: string;
}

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
  daily: 'Chaque jour',
  weekdays: 'Jours de semaine',
  weekly: 'Hebdomadaire',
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

export function computeGoalHabitStreak(dates: string[]): number {
  const set = new Set(dates);
  if (set.size === 0) return 0;
  let streak = 0;
  const cursor = new Date();
  cursor.setHours(12, 0, 0, 0);
  const toIso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  if (!set.has(toIso(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (set.has(toIso(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function computeLongestHabitStreak(dates: string[]): number {
  if (dates.length === 0) return 0;
  const sorted = Array.from(new Set(dates)).sort();
  let best = 1;
  let current = 1;
  for (let i = 1; i < sorted.length; i++) {
    const prev = new Date(`${sorted[i - 1]}T12:00:00`);
    const curr = new Date(`${sorted[i]}T12:00:00`);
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
    (max, h) => Math.max(max, computeGoalHabitStreak(h.checkedDates)),
    0
  );
  const bestLongestStreak = habits.reduce(
    (max, h) => Math.max(max, computeLongestHabitStreak(h.checkedDates)),
    0
  );

  let checks7 = 0;
  let checks30 = 0;
  let topHabit: { title: string; count30: number; pct30: number } | null = null;

  for (const h of habits) {
    const c7 = h.checkedDates.filter((d) => last7Set.has(d)).length;
    const c30 = h.checkedDates.filter((d) => last30Set.has(d)).length;
    checks7 += c7;
    checks30 += c30;
    const pct30 = Math.round((c30 / 30) * 100);
    if (!topHabit || c30 > topHabit.count30) {
      topHabit = { title: h.title, count30: c30, pct30 };
    }
  }

  const rate7Days = habits.length > 0 ? Math.round((checks7 / (habits.length * 7)) * 100) : 0;
  const rate30Days = habits.length > 0 ? Math.round((checks30 / (habits.length * 30)) * 100) : 0;

  const daily7 = last7.map((d) => {
    const doneCount = habits.filter((h) => h.checkedDates.includes(d.iso)).length;
    const pct = habits.length > 0 ? Math.round((doneCount / habits.length) * 100) : 0;
    return { ...d, doneCount, totalCount: habits.length, pct };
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

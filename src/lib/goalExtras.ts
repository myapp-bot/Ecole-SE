import { todayIso } from './constants';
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

// --- Brian Tracy-inspired Goal Action Plan ---
export type GoalTaskPriority = 'high' | 'medium' | 'low';

export interface GoalTask {
  id: string;
  title: string;
  priority: GoalTaskPriority;
  dueDate?: string;
  done: boolean;
}

export interface GoalActionPlan {
  why?: string;
  obstacles?: string;
  accountability?: string;
  tasks: GoalTask[];
}

export type GoalActionPlansMap = Record<string, GoalActionPlan>;

// --- Dedicated Habits ---
export type HabitFrequency = 'daily' | 'weekdays' | 'weekly';
export type HabitTimeOfDay = 'morning' | 'afternoon' | 'evening' | 'anytime';

export interface HabitItem {
  id: string;
  title: string;
  category: string;
  frequency: HabitFrequency;
  timeOfDay: HabitTimeOfDay;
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
  } catch {
    // ignore storage errors
  }
}

export function getLast7Days(): {
  iso: string;
  shortLabel: string;
  dayNum: number;
  isToday: boolean;
}[] {
  const letters = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
  const today = todayIso();
  const out: { iso: string; shortLabel: string; dayNum: number; isToday: boolean }[] = [];
  for (let i = 6; i >= 0; i--) {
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
  } catch {
    // ignore storage errors
  }
}

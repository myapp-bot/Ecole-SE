import type {
  Affirmation,
  AffirmationKind,
  AiConversation,
  AiMessage,
  AppThemeId,
  BibleVerseAnnotation,
  BibleVersionMeta,
  BookAnalysis,
  BookAnnotation,
  BookMetadata,
  DivineInstruction,
  GratitudeEntry,
  MeditationSession,
  PrayerRequest,
  Sermon,
  SermonNote,
  SpiritualGoal,
  Testimony,
  TwoWayDialogue,
  UserProfile,
} from './types';
import {
  loadGoalActionPlans,
  loadGoalLinks,
  loadHabits,
  saveGoalActionPlans,
  saveGoalLinks,
  saveHabits,
  type GoalActionPlansMap,
  type GoalLinksMap,
  type HabitItem,
} from './goalExtras';
import {
  loadGoalSessions,
  saveGoalSessions,
  type GoalFocusSession,
} from '../components/GoalFocusTimer';
import { loadArticles, saveArticles, type ChristianArticle } from './articles';
import { loadBibleStudies, saveBibleStudies, type BibleStudyNotebook } from './bibleStudies';
import {
  loadReadingPlanProgress,
  saveReadingPlanProgress,
  type ReadingPlanProgress,
} from './readingPlans';
import {
  loadAffirmationPlaylists,
  saveAffirmationPlaylists,
  type AffirmationPlaylist,
} from './affirmationPlaylists';
import {
  loadMotivationBannerPrefs,
  saveMotivationBannerPrefs,
  type MotivationBannerPrefs,
} from './motivationVerses';
import {
  loadHeroBannerPrefs,
  saveHeroBannerPrefs,
  type HeroBannerPrefs,
} from './heroPrefs';
import {
  notifyExtrasUpdated,
  suppressExtraMutationEvents,
} from './extrasEvents';

const PREFIX = 'ese_local_v1_';
const CUSTOM_CATEGORIES_KEY = 'ese_custom_categories_v1';
const CUSTOM_UNITS_KEY = 'ese_custom_units_v1';

export interface LocalWorkspaceExtras {
  habits?: HabitItem[];
  goalActionPlans?: GoalActionPlansMap;
  goalLinks?: GoalLinksMap;
  goalSessions?: GoalFocusSession[];
  articles?: ChristianArticle[];
  bibleStudies?: BibleStudyNotebook[];
  readingPlanProgress?: ReadingPlanProgress;
  customCategories?: Record<string, unknown>;
  customUnits?: Record<string, unknown>;
  affirmationPlaylists?: AffirmationPlaylist[];
  motivationBanner?: MotivationBannerPrefs;
  heroPrefs?: HeroBannerPrefs;
}

export interface LocalWorkspaceSnapshot {
  profile: UserProfile | null;
  goals: SpiritualGoal[];
  gratitude: GratitudeEntry[];
  dialogues: TwoWayDialogue[];
  prayers: PrayerRequest[];
  testimonies: Testimony[];
  divineInstructions: DivineInstruction[];
  books: BookMetadata[];
  conversations: AiConversation[];
  bibles: BibleVersionMeta[];
  bibleNotes: BibleVerseAnnotation[];
  sermons: Sermon[];
  sermonNotes: SermonNote[];
  meditations: MeditationSession[];
  affirmations: Affirmation[];
  extras?: LocalWorkspaceExtras;
}

function readRawJsonObject(storageKey: string): Record<string, unknown> {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function loadLocalWorkspaceExtras(): LocalWorkspaceExtras {
  return {
    habits: loadHabits(),
    goalActionPlans: loadGoalActionPlans(),
    goalLinks: loadGoalLinks(),
    goalSessions: loadGoalSessions(),
    articles: loadArticles(),
    bibleStudies: loadBibleStudies(),
    readingPlanProgress: loadReadingPlanProgress(),
    customCategories: readRawJsonObject(CUSTOM_CATEGORIES_KEY),
    customUnits: readRawJsonObject(CUSTOM_UNITS_KEY),
    affirmationPlaylists: loadAffirmationPlaylists(),
    motivationBanner: loadMotivationBannerPrefs(),
    heroPrefs: loadHeroBannerPrefs(),
  };
}

function mergeHabitList(local: HabitItem[], incoming: HabitItem[]): HabitItem[] {
  const map = new Map<string, HabitItem>();
  for (const h of local) map.set(h.id, h);
  for (const h of incoming) {
    const existing = map.get(h.id);
    if (!existing) {
      map.set(h.id, h);
    } else {
      const mergedDates = Array.from(
        new Set([...(existing.checkedDates || []), ...(h.checkedDates || [])])
      )
        .filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))
        .sort()
        .slice(-730);
      map.set(h.id, { ...existing, ...h, checkedDates: mergedDates });
    }
  }
  return Array.from(map.values());
}

function mergeByIdWithUpdatedAt<T extends { id: string; updatedAt?: string }>(
  local: T[],
  incoming: T[]
): T[] {
  const map = new Map<string, T>();
  for (const item of local) map.set(item.id, item);
  for (const item of incoming) {
    const prev = map.get(item.id);
    if (!prev || String(item.updatedAt || '') >= String(prev.updatedAt || '')) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
}

function mergeGoalActionPlans(
  local: GoalActionPlansMap,
  incoming: GoalActionPlansMap
): GoalActionPlansMap {
  const out: GoalActionPlansMap = { ...local };
  for (const [goalId, plan] of Object.entries(incoming)) {
    const existing = out[goalId];
    if (!existing) {
      out[goalId] = plan;
      continue;
    }
    const taskMap = new Map((existing.tasks || []).map((t) => [t.id, t]));
    for (const t of plan.tasks || []) {
      const prevTask = taskMap.get(t.id);
      taskMap.set(t.id, prevTask ? { ...prevTask, ...t, done: prevTask.done || t.done } : t);
    }
    out[goalId] = {
      ...existing,
      ...plan,
      tasks: Array.from(taskMap.values()),
    };
  }
  return out;
}

function mergeGoalLinksMap(local: GoalLinksMap, incoming: GoalLinksMap): GoalLinksMap {
  const out: GoalLinksMap = { ...local };
  for (const [goalId, links] of Object.entries(incoming)) {
    const prev = out[goalId] || [];
    const seen = new Set(prev.map((l) => l.key));
    const merged = [...prev];
    for (const l of links) {
      if (!seen.has(l.key)) {
        seen.add(l.key);
        merged.push(l);
      }
    }
    out[goalId] = merged;
  }
  return out;
}

function mergeReadingPlanProg(
  local: ReadingPlanProgress,
  incoming: ReadingPlanProgress
): ReadingPlanProgress {
  const customMap = new Map((local.customPlans || []).map((p) => [p.id, p]));
  for (const p of incoming.customPlans || []) {
    if (!customMap.has(p.id)) customMap.set(p.id, p);
  }
  const completedDaysByPlan: Record<string, number[]> = { ...(local.completedDaysByPlan || {}) };
  for (const [planId, days] of Object.entries(incoming.completedDaysByPlan || {})) {
    completedDaysByPlan[planId] = Array.from(
      new Set([...(completedDaysByPlan[planId] || []), ...(Array.isArray(days) ? days : [])])
    ).sort((a, b) => a - b);
  }
  const checkDates = Array.from(
    new Set([...(local.checkDates || []), ...(incoming.checkDates || [])])
  )
    .filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort()
    .slice(-366);
  return {
    activePlanId: incoming.activePlanId || local.activePlanId || 'gospels-30',
    completedDaysByPlan,
    checkDates,
    customPlans: Array.from(customMap.values()),
  };
}

export function applyLocalWorkspaceExtras(
  extras: LocalWorkspaceExtras,
  mode: 'merge' | 'replace' = 'merge'
): void {
  suppressExtraMutationEvents(() => {
    if (Array.isArray(extras.habits)) {
      const next = mode === 'replace' ? extras.habits : mergeHabitList(loadHabits(), extras.habits);
      saveHabits(next);
    }

    if (extras.goalActionPlans && typeof extras.goalActionPlans === 'object') {
      const next =
        mode === 'replace'
          ? extras.goalActionPlans
          : mergeGoalActionPlans(loadGoalActionPlans(), extras.goalActionPlans);
      saveGoalActionPlans(next);
    }

    if (extras.goalLinks && typeof extras.goalLinks === 'object') {
      const next =
        mode === 'replace'
          ? extras.goalLinks
          : mergeGoalLinksMap(loadGoalLinks(), extras.goalLinks);
      saveGoalLinks(next);
    }

    if (Array.isArray(extras.goalSessions)) {
      let next = extras.goalSessions;
      if (mode === 'merge') {
        const sessionMap = new Map(loadGoalSessions().map((s) => [s.id, s]));
        for (const s of extras.goalSessions) {
          sessionMap.set(s.id, s);
        }
        next = Array.from(sessionMap.values())
          .sort((a, b) => String(b.completedAt || '').localeCompare(String(a.completedAt || '')))
          .slice(0, 200);
      }
      saveGoalSessions(next);
    }

    if (Array.isArray(extras.articles)) {
      const next =
        mode === 'replace'
          ? extras.articles
          : mergeByIdWithUpdatedAt(loadArticles(), extras.articles);
      saveArticles(next);
    }

    if (Array.isArray(extras.bibleStudies)) {
      const next =
        mode === 'replace'
          ? extras.bibleStudies
          : mergeByIdWithUpdatedAt(loadBibleStudies(), extras.bibleStudies);
      saveBibleStudies(next);
    }

    if (extras.readingPlanProgress && typeof extras.readingPlanProgress === 'object') {
      const next =
        mode === 'replace'
          ? extras.readingPlanProgress
          : mergeReadingPlanProg(loadReadingPlanProgress(), extras.readingPlanProgress);
      saveReadingPlanProgress(next);
    }

    if (extras.customCategories && typeof extras.customCategories === 'object') {
      try {
        const next =
          mode === 'replace'
            ? extras.customCategories
            : { ...readRawJsonObject(CUSTOM_CATEGORIES_KEY), ...extras.customCategories };
        localStorage.setItem(CUSTOM_CATEGORIES_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
    }

    if (extras.customUnits && typeof extras.customUnits === 'object') {
      try {
        const next =
          mode === 'replace'
            ? extras.customUnits
            : { ...readRawJsonObject(CUSTOM_UNITS_KEY), ...extras.customUnits };
        localStorage.setItem(CUSTOM_UNITS_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
    }

    if (Array.isArray(extras.affirmationPlaylists)) {
      const next =
        mode === 'replace'
          ? extras.affirmationPlaylists
          : mergeByIdWithUpdatedAt(loadAffirmationPlaylists(), extras.affirmationPlaylists);
      saveAffirmationPlaylists(next);
    }

    if (extras.motivationBanner && typeof extras.motivationBanner === 'object') {
      saveMotivationBannerPrefs(extras.motivationBanner);
    }

    if (extras.heroPrefs && typeof extras.heroPrefs === 'object') {
      saveHeroBannerPrefs(extras.heroPrefs);
    }
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ese:custom-categories-changed'));
  }
  notifyExtrasUpdated();
}

export function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeLocalJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Handle storage quota silently on restricted browsers
  }
}

export function loadLocalWorkspaceSnapshot(): LocalWorkspaceSnapshot {
  return {
    profile: readLocalJson<UserProfile | null>('profile', null),
    goals: readLocalJson<SpiritualGoal[]>('goals', []),
    gratitude: readLocalJson<GratitudeEntry[]>('gratitude', []),
    dialogues: readLocalJson<TwoWayDialogue[]>('dialogues', []),
    prayers: readLocalJson<PrayerRequest[]>('prayers', []),
    testimonies: readLocalJson<Testimony[]>('testimonies', []),
    divineInstructions: readLocalJson<DivineInstruction[]>('divineInstructions', []),
    books: readLocalJson<BookMetadata[]>('books', []),
    conversations: readLocalJson<AiConversation[]>('conversations', []),
    bibles: readLocalJson<BibleVersionMeta[]>('bibles', []),
    bibleNotes: readLocalJson<BibleVerseAnnotation[]>('bibleNotes', []),
    sermons: readLocalJson<Sermon[]>('sermons', []),
    sermonNotes: readLocalJson<SermonNote[]>('sermonNotes', []),
    meditations: readLocalJson<MeditationSession[]>('meditations', []),
    affirmations: readLocalJson<Affirmation[]>('affirmations', []),
  };
}

export function saveLocalCollection<T>(name: keyof LocalWorkspaceSnapshot, data: T): void {
  writeLocalJson(name, data);
}

export function loadLocalBookAnnotations(bookId: string): BookAnnotation[] {
  return readLocalJson<BookAnnotation[]>(`book_ann_${bookId}`, []);
}

export function saveLocalBookAnnotations(bookId: string, list: BookAnnotation[]): void {
  writeLocalJson(`book_ann_${bookId}`, list);
}

export function loadLocalBookAnalyses(bookId: string): BookAnalysis[] {
  return readLocalJson<BookAnalysis[]>(`book_ana_${bookId}`, []);
}

export function saveLocalBookAnalyses(bookId: string, list: BookAnalysis[]): void {
  writeLocalJson(`book_ana_${bookId}`, list);
}

export function loadLocalMessages(conversationId: string): AiMessage[] {
  return readLocalJson<AiMessage[]>(`conv_msg_${conversationId}`, []);
}

export function saveLocalMessages(conversationId: string, list: AiMessage[]): void {
  writeLocalJson(`conv_msg_${conversationId}`, list);
}

export function createDefaultLocalProfile(appTheme: AppThemeId = 'alabaster'): UserProfile {
  const isDark = appTheme === 'night' || appTheme === 'obsidian';
  return {
    uid: 'local',
    displayName: 'Voyageur',
    theme: isDark ? 'dark' : 'light',
    appTheme,
    readerTheme: isDark ? 'night' : 'alabaster',
    readerFont: 'lora',
    readerFontSize: 18,
    reminderPrayerEnabled: false,
    reminderPrayerTime: '07:30',
    reminderReadingEnabled: false,
    reminderReadingTime: '20:30',
    reminderGratitudeEnabled: false,
    reminderGratitudeTime: '21:15',
    aiAccessGoals: false,
    aiAccessGratitude: false,
    aiAccessDialogues: false,
    aiAccessPrayers: false,
    aiAccessTestimonies: false,
    aiAccessBooks: false,
    aiAccessDivineInstructions: false,
  };
}

export const AFFIRMATION_KIND_LABELS: Record<AffirmationKind, string> = {
  affirmation: 'Affirmation',
  declaration: 'Déclaration',
  visualization: 'Visualisation',
};

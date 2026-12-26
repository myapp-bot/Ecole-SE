import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, cleanPayload, db } from './firebase';
import type { LocalWorkspaceExtras } from './localStore';
import { isSafeArticleUrl, type ArticleReadStatus, type ArticleSourceType, type ChristianArticle } from './articles';
import type { BibleStudyNotebook, BibleStudyStatus } from './bibleStudies';
import type {
  GoalActionPlansMap,
  GoalLinksMap,
  HabitFrequency,
  HabitItem,
  HabitTimeOfDay,
} from './goalExtras';
import type { GoalFocusSession } from '../components/GoalFocusTimer';
import type { AffirmationPlaylist } from './affirmationPlaylists';
import type { MotivationBannerPrefs } from './motivationVerses';
import type { HeroBannerPrefs } from './heroPrefs';

export interface CloudExtrasTracker {
  habitIds: Set<string>;
  articleIds: Set<string>;
  studyIds: Set<string>;
}

export function createCloudExtrasTracker(): CloudExtrasTracker {
  return {
    habitIds: new Set(),
    articleIds: new Set(),
    studyIds: new Set(),
  };
}

export function canSyncExtras(uid?: string | null): boolean {
  if (!uid) return false;
  const user = auth.currentUser;
  return Boolean(user && user.uid === uid && user.emailVerified);
}

function sanitizeDocId(raw: string, fallback = 'item'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  return (cleaned || fallback).slice(0, 128);
}

function clampStr(v: unknown, maxLen: number): string {
  return typeof v === 'string' ? v.slice(0, maxLen) : '';
}

function clampOptStr(v: unknown, maxLen: number): string | undefined {
  if (typeof v !== 'string') return undefined;
  const s = v.slice(0, maxLen);
  return s.length > 0 ? s : undefined;
}

function validIsoDate(v: unknown, fallback: string): string {
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  return fallback;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function clampObjectKeys<T>(obj: Record<string, T> | undefined, maxKeys: number): Record<string, T> {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
  const entries = Object.entries(obj).slice(0, maxKeys);
  return stripUndefinedDeep(Object.fromEntries(entries));
}

function sanitizeHabitForCloud(uid: string, h: HabitItem) {
  const validFreqs: HabitFrequency[] = [
    'daily',
    'weekdays',
    'weekly',
    'specific_days',
    'monthly',
    'periodic',
    'annual',
    'once',
  ];
  const freq: HabitFrequency = validFreqs.includes(h.frequency) ? h.frequency : 'daily';
  const tod: HabitTimeOfDay =
    h.timeOfDay === 'morning' ||
    h.timeOfDay === 'afternoon' ||
    h.timeOfDay === 'evening'
      ? h.timeOfDay
      : 'anytime';
  const checkedDates = Array.isArray(h.checkedDates)
    ? Array.from(
        new Set(h.checkedDates.filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)))
      )
        .sort()
        .slice(-730)
    : [];
  const specificDays = Array.isArray(h.specificDays)
    ? Array.from(new Set(h.specificDays.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))).sort()
    : undefined;
  const tags = Array.isArray(h.tags)
    ? h.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).map((t) => t.trim().slice(0, 40)).slice(0, 16)
    : undefined;

  return cleanPayload({
    ownerId: uid,
    title: clampStr(h.title, 160).trim() || 'Habitude',
    icon: clampOptStr(h.icon, 40),
    category: clampStr(h.category, 80).trim() || 'Prière',
    scheduleMode: h.scheduleMode === 'once' || h.scheduleMode === 'recurring' ? h.scheduleMode : undefined,
    frequency: freq,
    specificDays: specificDays && specificDays.length > 0 ? specificDays : undefined,
    monthDay:
      typeof h.monthDay === 'number' && Number.isFinite(h.monthDay)
        ? Math.max(1, Math.min(31, Math.round(h.monthDay)))
        : undefined,
    intervalDays:
      typeof h.intervalDays === 'number' && Number.isFinite(h.intervalDays)
        ? Math.max(2, Math.min(365, Math.round(h.intervalDays)))
        : undefined,
    annualDate:
      typeof h.annualDate === 'string' && /^\d{2}-\d{2}$/.test(h.annualDate)
        ? h.annualDate
        : undefined,
    onceDate:
      typeof h.onceDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(h.onceDate)
        ? h.onceDate
        : undefined,
    startDate:
      typeof h.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(h.startDate)
        ? h.startDate
        : undefined,
    timeOfDay: tod,
    scheduledTime:
      typeof h.scheduledTime === 'string' && /^\d{2}:\d{2}$/.test(h.scheduledTime)
        ? h.scheduledTime
        : undefined,
    durationMinutes:
      typeof h.durationMinutes === 'number' && Number.isFinite(h.durationMinutes)
        ? Math.max(1, Math.min(480, Math.round(h.durationMinutes)))
        : undefined,
    tags: tags && tags.length > 0 ? tags : undefined,
    hasImage: typeof h.hasImage === 'boolean' ? h.hasImage : undefined,
    priority:
      h.priority === 'low' || h.priority === 'normal' || h.priority === 'high'
        ? h.priority
        : undefined,
    color: clampOptStr(h.color, 20),
    targetValue:
      typeof h.targetValue === 'number' && Number.isFinite(h.targetValue)
        ? Math.max(0, Math.min(100000, h.targetValue))
        : undefined,
    unit: clampOptStr(h.unit, 40),
    linkedGoalId: clampOptStr(h.linkedGoalId, 128),
    reminderTime:
      typeof h.reminderTime === 'string' && /^\d{2}:\d{2}$/.test(h.reminderTime)
        ? h.reminderTime
        : undefined,
    reminderEnabled: typeof h.reminderEnabled === 'boolean' ? h.reminderEnabled : undefined,
    googleCalendarEnabled:
      typeof h.googleCalendarEnabled === 'boolean' ? h.googleCalendarEnabled : undefined,
    googleCalendarEventId: clampOptStr(h.googleCalendarEventId, 200),
    notes: clampOptStr(h.notes, 2000),
    checkedDates,
  });
}

function sanitizeArticleForCloud(uid: string, a: ChristianArticle) {
  const today = new Date().toISOString().slice(0, 10);
  const validSource: ArticleSourceType = (
    ['social', 'web', 'newsletter', 'whatsapp', 'book', 'other'] as const
  ).includes(a.sourceType)
    ? a.sourceType
    : 'other';
  const validStatus: ArticleReadStatus = (['to_read', 'read', 'archived'] as const).includes(a.status)
    ? a.status
    : 'to_read';
  const safeUrl = isSafeArticleUrl(a.url) || undefined;

  return cleanPayload({
    ownerId: uid,
    title: clampStr(a.title, 240).trim() || 'Article',
    sourceType: validSource,
    platform: clampOptStr(a.platform, 80),
    author: clampOptStr(a.author, 120),
    url: safeUrl ? safeUrl.slice(0, 500) : undefined,
    category: clampStr(a.category, 80).trim() || 'Vie spirituelle',
    tags: clampOptStr(a.tags, 240),
    content: clampStr(a.content, 16000),
    scriptureRef: clampOptStr(a.scriptureRef, 200),
    status: validStatus,
    favorite: typeof a.favorite === 'boolean' ? a.favorite : undefined,
    date: validIsoDate(a.date, today),
  });
}

function sanitizeStudyForCloud(uid: string, s: BibleStudyNotebook) {
  const validStatus: BibleStudyStatus = (['draft', 'in_progress', 'completed', 'ready'] as const).includes(
    s.status
  )
    ? s.status
    : 'draft';
  const tags = Array.isArray(s.tags)
    ? s.tags
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t) => t.trim().slice(0, 40))
        .slice(0, 20)
    : [];
  const collectedSources = Array.isArray(s.collectedSources)
    ? stripUndefinedDeep(s.collectedSources.slice(0, 40))
    : [];

  return cleanPayload({
    ownerId: uid,
    title: clampStr(s.title, 240),
    status: validStatus,
    reference: clampOptStr(s.reference, 200),
    passageText: clampOptStr(s.passageText, 6000),
    bookNumber:
      typeof s.bookNumber === 'number' && s.bookNumber >= 1 && s.bookNumber <= 2000
        ? s.bookNumber
        : undefined,
    chapter:
      typeof s.chapter === 'number' && s.chapter >= 1 && s.chapter <= 200
        ? s.chapter
        : undefined,
    verseStart:
      typeof s.verseStart === 'number' && s.verseStart >= 1 && s.verseStart <= 250
        ? s.verseStart
        : undefined,
    verseEnd:
      typeof s.verseEnd === 'number' && s.verseEnd >= 1 && s.verseEnd <= 250
        ? s.verseEnd
        : undefined,
    theme: clampOptStr(s.theme, 160),
    tags,
    observation: clampOptStr(s.observation, 8000),
    interpretation: clampOptStr(s.interpretation, 8000),
    application: clampOptStr(s.application, 8000),
    prayer: clampOptStr(s.prayer, 4000),
    freeNotes: clampOptStr(s.freeNotes, 8000),
    collectedSources,
  });
}

function isoFromTimestamp(val: unknown, fallback: string): string {
  if (typeof val === 'string') return val;
  if (
    val &&
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return fallback;
}

export async function pullExtrasFromCloud(
  uid: string,
  tracker?: CloudExtrasTracker
): Promise<LocalWorkspaceExtras | null> {
  if (!canSyncExtras(uid) || !navigator.onLine) return null;

  try {
    const [habitsSnap, articlesSnap, studiesSnap, prefsSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'habits'), where('ownerId', '==', uid), limit(200))),
      getDocs(query(collection(db, 'users', uid, 'articles'), where('ownerId', '==', uid), limit(200))),
      getDocs(query(collection(db, 'users', uid, 'bibleStudies'), where('ownerId', '==', uid), limit(200))),
      getDocs(query(collection(db, 'users', uid, 'workspacePrefs'), where('ownerId', '==', uid), limit(10))),
    ]);

    const nowIso = new Date().toISOString();

    const habits: HabitItem[] = habitsSnap.docs.map((d) => {
      tracker?.habitIds.add(d.id);
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title || 'Habitude'),
        icon: typeof data.icon === 'string' ? data.icon : undefined,
        category: String(data.category || 'Prière'),
        scheduleMode:
          data.scheduleMode === 'once' || data.scheduleMode === 'recurring'
            ? data.scheduleMode
            : undefined,
        frequency: (data.frequency as HabitFrequency) || 'daily',
        specificDays: Array.isArray(data.specificDays) ? data.specificDays.map(Number) : undefined,
        monthDay: typeof data.monthDay === 'number' ? data.monthDay : undefined,
        intervalDays: typeof data.intervalDays === 'number' ? data.intervalDays : undefined,
        annualDate: typeof data.annualDate === 'string' ? data.annualDate : undefined,
        onceDate: typeof data.onceDate === 'string' ? data.onceDate : undefined,
        startDate: typeof data.startDate === 'string' ? data.startDate : undefined,
        timeOfDay: (data.timeOfDay as HabitTimeOfDay) || 'anytime',
        scheduledTime: typeof data.scheduledTime === 'string' ? data.scheduledTime : undefined,
        durationMinutes: typeof data.durationMinutes === 'number' ? data.durationMinutes : undefined,
        tags: Array.isArray(data.tags) ? data.tags.map(String) : undefined,
        hasImage: typeof data.hasImage === 'boolean' ? data.hasImage : undefined,
        priority:
          data.priority === 'low' || data.priority === 'normal' || data.priority === 'high'
            ? data.priority
            : undefined,
        color: typeof data.color === 'string' ? data.color : undefined,
        targetValue: typeof data.targetValue === 'number' ? data.targetValue : undefined,
        unit: typeof data.unit === 'string' ? data.unit : undefined,
        linkedGoalId: typeof data.linkedGoalId === 'string' ? data.linkedGoalId : undefined,
        reminderTime: typeof data.reminderTime === 'string' ? data.reminderTime : undefined,
        reminderEnabled: typeof data.reminderEnabled === 'boolean' ? data.reminderEnabled : undefined,
        googleCalendarEnabled:
          typeof data.googleCalendarEnabled === 'boolean' ? data.googleCalendarEnabled : undefined,
        googleCalendarEventId:
          typeof data.googleCalendarEventId === 'string' ? data.googleCalendarEventId : undefined,
        notes: typeof data.notes === 'string' ? data.notes : undefined,
        checkedDates: Array.isArray(data.checkedDates) ? data.checkedDates.map(String) : [],
        createdAt: isoFromTimestamp(data.createdAt, nowIso),
      };
    });

    const articles: ChristianArticle[] = articlesSnap.docs.map((d) => {
      tracker?.articleIds.add(d.id);
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title || 'Article'),
        sourceType: (data.sourceType as ArticleSourceType) || 'other',
        platform: typeof data.platform === 'string' ? data.platform : undefined,
        author: typeof data.author === 'string' ? data.author : undefined,
        url: typeof data.url === 'string' ? data.url : undefined,
        category: String(data.category || 'Vie spirituelle'),
        tags: typeof data.tags === 'string' ? data.tags : undefined,
        content: String(data.content || ''),
        scriptureRef: typeof data.scriptureRef === 'string' ? data.scriptureRef : undefined,
        status: (data.status as ArticleReadStatus) || 'to_read',
        favorite: Boolean(data.favorite),
        date: String(data.date || nowIso.slice(0, 10)),
        createdAt: isoFromTimestamp(data.createdAt, nowIso),
        updatedAt: isoFromTimestamp(data.updatedAt, nowIso),
      };
    });

    const bibleStudies: BibleStudyNotebook[] = studiesSnap.docs.map((d) => {
      tracker?.studyIds.add(d.id);
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title || ''),
        status: (data.status as BibleStudyStatus) || 'draft',
        reference: String(data.reference || ''),
        passageText: String(data.passageText || ''),
        bookNumber: typeof data.bookNumber === 'number' ? data.bookNumber : undefined,
        chapter: typeof data.chapter === 'number' ? data.chapter : undefined,
        verseStart: typeof data.verseStart === 'number' ? data.verseStart : undefined,
        verseEnd: typeof data.verseEnd === 'number' ? data.verseEnd : undefined,
        theme: String(data.theme || ''),
        tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
        observation: String(data.observation || ''),
        interpretation: String(data.interpretation || ''),
        application: String(data.application || ''),
        prayer: String(data.prayer || ''),
        freeNotes: String(data.freeNotes || ''),
        collectedSources: Array.isArray(data.collectedSources)
          ? (data.collectedSources as BibleStudyNotebook['collectedSources'])
          : [],
        createdAt: isoFromTimestamp(data.createdAt, nowIso),
        updatedAt: isoFromTimestamp(data.updatedAt, nowIso),
      };
    });

    const result: LocalWorkspaceExtras = {};
    if (habits.length > 0) result.habits = habits;
    if (articles.length > 0) result.articles = articles;
    if (bibleStudies.length > 0) result.bibleStudies = bibleStudies;

    prefsSnap.forEach((docSnap) => {
      const data = docSnap.data();
      if (docSnap.id === 'goalExtras' || data.bundleType === 'goalExtras') {
        if (data.goalActionPlans && typeof data.goalActionPlans === 'object') {
          result.goalActionPlans = data.goalActionPlans as GoalActionPlansMap;
        }
        if (data.goalLinks && typeof data.goalLinks === 'object') {
          result.goalLinks = data.goalLinks as GoalLinksMap;
        }
        if (Array.isArray(data.goalSessions)) {
          result.goalSessions = data.goalSessions as GoalFocusSession[];
        }
      } else if (docSnap.id === 'userCustomization' || data.bundleType === 'userCustomization') {
        if (data.customCategories && typeof data.customCategories === 'object') {
          result.customCategories = data.customCategories as Record<string, unknown>;
        }
        if (data.customUnits && typeof data.customUnits === 'object') {
          result.customUnits = data.customUnits as Record<string, unknown>;
        }
        if (Array.isArray(data.affirmationPlaylists)) {
          result.affirmationPlaylists = data.affirmationPlaylists as AffirmationPlaylist[];
        }
        if (data.motivationBanner && typeof data.motivationBanner === 'object') {
          result.motivationBanner = data.motivationBanner as MotivationBannerPrefs;
        }
        if (data.heroPrefs && typeof data.heroPrefs === 'object') {
          result.heroPrefs = data.heroPrefs as HeroBannerPrefs;
        }
      }
    });

    return result;
  } catch (err) {
    console.warn('[Firebase extras pull skipped]', err);
    return null;
  }
}

async function upsertDocWithTimestamps(
  docRef: ReturnType<typeof doc>,
  createFields: Record<string, unknown>,
  updateFields: Record<string, unknown>
): Promise<void> {
  const existing = await getDoc(docRef);
  if (existing.exists()) {
    await updateDoc(docRef, {
      ...updateFields,
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(docRef, {
      ...createFields,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
}

export async function pushExtrasToCloud(
  uid: string,
  extras: LocalWorkspaceExtras,
  tracker?: CloudExtrasTracker
): Promise<void> {
  if (!canSyncExtras(uid) || !navigator.onLine) return;

  try {
    // 1. Habits
    const habits = Array.isArray(extras.habits) ? extras.habits : [];
    const currentHabitIds = new Set<string>();
    for (const h of habits) {
      const id = sanitizeDocId(h.id, 'hab');
      currentHabitIds.add(id);
      const payload = sanitizeHabitForCloud(uid, h);
      const updateFields = { ...payload };
      delete updateFields.ownerId;
      await upsertDocWithTimestamps(
        doc(db, 'users', uid, 'habits', id),
        payload,
        updateFields
      );
      tracker?.habitIds.add(id);
    }
    if (tracker) {
      for (const oldId of Array.from(tracker.habitIds)) {
        if (!currentHabitIds.has(oldId)) {
          await deleteDoc(doc(db, 'users', uid, 'habits', oldId)).catch(() => {});
          tracker.habitIds.delete(oldId);
        }
      }
    }

    // 2. Articles
    const articles = Array.isArray(extras.articles) ? extras.articles : [];
    const currentArticleIds = new Set<string>();
    for (const a of articles) {
      const id = sanitizeDocId(a.id, 'art');
      currentArticleIds.add(id);
      const payload = sanitizeArticleForCloud(uid, a);
      const updateFields = { ...payload };
      delete updateFields.ownerId;
      await upsertDocWithTimestamps(
        doc(db, 'users', uid, 'articles', id),
        payload,
        updateFields
      );
      tracker?.articleIds.add(id);
    }
    if (tracker) {
      for (const oldId of Array.from(tracker.articleIds)) {
        if (!currentArticleIds.has(oldId)) {
          await deleteDoc(doc(db, 'users', uid, 'articles', oldId)).catch(() => {});
          tracker.articleIds.delete(oldId);
        }
      }
    }

    // 3. Bible Studies
    const studies = Array.isArray(extras.bibleStudies) ? extras.bibleStudies : [];
    const currentStudyIds = new Set<string>();
    for (const s of studies) {
      const id = sanitizeDocId(s.id, 'study');
      currentStudyIds.add(id);
      const payload = sanitizeStudyForCloud(uid, s);
      const updateFields = { ...payload };
      delete updateFields.ownerId;
      await upsertDocWithTimestamps(
        doc(db, 'users', uid, 'bibleStudies', id),
        payload,
        updateFields
      );
      tracker?.studyIds.add(id);
    }
    if (tracker) {
      for (const oldId of Array.from(tracker.studyIds)) {
        if (!currentStudyIds.has(oldId)) {
          await deleteDoc(doc(db, 'users', uid, 'bibleStudies', oldId)).catch(() => {});
          tracker.studyIds.delete(oldId);
        }
      }
    }

    // 4. Workspace Pref Bundle: goalExtras
    const goalExtrasUpdate = cleanPayload({
      goalActionPlans: clampObjectKeys(extras.goalActionPlans, 100),
      goalLinks: clampObjectKeys(extras.goalLinks, 100),
      goalSessions: Array.isArray(extras.goalSessions)
        ? stripUndefinedDeep(extras.goalSessions.slice(0, 200))
        : [],
    });
    await upsertDocWithTimestamps(
      doc(db, 'users', uid, 'workspacePrefs', 'goalExtras'),
      { ownerId: uid, bundleType: 'goalExtras', ...goalExtrasUpdate },
      goalExtrasUpdate
    );

    // 5. Workspace Pref Bundle: userCustomization
    const customUpdate = cleanPayload({
      customCategories: clampObjectKeys(extras.customCategories, 20),
      customUnits: clampObjectKeys(extras.customUnits, 10),
      affirmationPlaylists: Array.isArray(extras.affirmationPlaylists)
        ? stripUndefinedDeep(extras.affirmationPlaylists.slice(0, 40))
        : [],
      motivationBanner: extras.motivationBanner
        ? stripUndefinedDeep({
            enabled: Boolean(extras.motivationBanner.enabled),
            mode: extras.motivationBanner.mode === 'marquee' ? 'marquee' : 'rotate',
            intervalSec: Math.max(4, Math.min(60, Number(extras.motivationBanner.intervalSec) || 10)),
            verses: Array.isArray(extras.motivationBanner.verses)
              ? extras.motivationBanner.verses.slice(0, 50)
              : [],
          })
        : undefined,
      heroPrefs: extras.heroPrefs
        ? stripUndefinedDeep({
            showText: Boolean(extras.heroPrefs.showText),
            showGreeting: Boolean(extras.heroPrefs.showGreeting),
            showEncouragement: Boolean(extras.heroPrefs.showEncouragement),
            showVerse: Boolean(extras.heroPrefs.showVerse),
            greetingOverride: clampStr(extras.heroPrefs.greetingOverride, 120),
            subtitleOverride: clampStr(extras.heroPrefs.subtitleOverride, 300),
            verseTextOverride: clampStr(extras.heroPrefs.verseTextOverride, 400),
            verseRefOverride: clampStr(extras.heroPrefs.verseRefOverride, 100),
          })
        : undefined,
    });
    await upsertDocWithTimestamps(
      doc(db, 'users', uid, 'workspacePrefs', 'userCustomization'),
      { ownerId: uid, bundleType: 'userCustomization', ...customUpdate },
      customUpdate
    );
  } catch (err) {
    console.warn('[Firebase extras push skipped]', err);
  }
}

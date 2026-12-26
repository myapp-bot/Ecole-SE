import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, cleanPayload, db } from './firebase';
import {
  buildCustomReadingPlan,
  type ReadingPlan,
  type ReadingPlanDay,
  type ReadingPlanProgress,
} from './readingPlans';

export interface SavedAnswerFeedback {
  feedbacks: string[];
  encouragement: string;
}

export interface CloudReadingPlanBundle {
  activePlanId: string | null;
  completedDaysByPlan: Record<string, number[]>;
  checkDates: string[];
  customPlans: ReadingPlan[];
  notes: Record<string, string>;
  answers: Record<string, string[]>;
  feedbacks: Record<string, SavedAnswerFeedback>;
}

export function sanitizeFsId(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  return (cleaned || 'plan').slice(0, 110);
}

export function buildNoteKey(planId: string, day: number): string {
  return `${planId}__d${day}`;
}

export function buildNoteDocId(planId: string, day: number): string {
  return `${sanitizeFsId(planId)}__d${Math.max(1, Math.min(366, Math.round(day)))}`.slice(0, 128);
}

export function canSyncReadingPlans(uid?: string | null): boolean {
  if (!uid) return false;
  const user = auth.currentUser;
  return Boolean(user && user.uid === uid && user.emailVerified);
}

function clampString(val: unknown, maxLen: number): string {
  return typeof val === 'string' ? val.slice(0, maxLen) : '';
}

function clampStringArray(val: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(val)) return [];
  return val.slice(0, maxItems).map((item) => clampString(item, maxLen));
}

function serializePlanDays(days: ReadingPlanDay[]): ReadingPlanDay[] {
  return days.slice(0, 366).map((d, idx) => ({
    day: Math.max(1, Math.min(366, Number(d.day) || idx + 1)),
    title: clampString(d.title, 160),
    note: d.note ? clampString(d.note, 400) : '',
    passages: Array.isArray(d.passages)
      ? d.passages.slice(0, 12).map((p) => ({
          bookNumber: Number(p.bookNumber) || 230,
          label: clampString(p.label, 80),
          chapter: Math.max(1, Number(p.chapter) || 1),
        }))
      : [],
  }));
}

export async function pullReadingPlansFromCloud(
  uid: string
): Promise<CloudReadingPlanBundle | null> {
  if (!canSyncReadingPlans(uid)) return null;

  try {
    const [plansSnap, notesSnap] = await Promise.all([
      getDocs(collection(db, 'users', uid, 'readingPlans')),
      getDocs(collection(db, 'users', uid, 'readingPlanNotes')),
    ]);

    let activePlanId: string | null = null;
    let latestActiveTime = 0;
    const completedDaysByPlan: Record<string, number[]> = {};
    const checkDateSet = new Set<string>();
    const customPlans: ReadingPlan[] = [];

    plansSnap.forEach((docSnap) => {
      const data = docSnap.data();
      const planId = String(data.planId || docSnap.id);
      const completedDays = Array.isArray(data.completedDays)
        ? data.completedDays
            .map((n: unknown) => Number(n))
            .filter((n: number) => Number.isFinite(n) && n >= 1 && n <= 366)
        : [];
      if (completedDays.length > 0) {
        completedDaysByPlan[planId] = Array.from(new Set(completedDays)).sort((a, b) => a - b);
      }

      if (Array.isArray(data.checkDates)) {
        for (const dt of data.checkDates) {
          if (typeof dt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dt)) {
            checkDateSet.add(dt);
          }
        }
      }

      if (data.isActive) {
        const ts =
          typeof data.updatedAt?.toMillis === 'function' ? data.updatedAt.toMillis() : Date.now();
        if (!activePlanId || ts >= latestActiveTime) {
          activePlanId = planId;
          latestActiveTime = ts;
        }
      }

      if (data.isCustom) {
        const durationDays = Math.max(1, Math.min(366, Number(data.durationDays) || 7));
        const name = String(data.name || 'Plan personnalisé');
        const description = String(data.description || '');
        if (Array.isArray(data.days) && data.days.length > 0) {
          customPlans.push({
            id: planId,
            name,
            description,
            durationDays,
            isCustom: true,
            isAiGenerated: Boolean(data.isAiGenerated),
            themeId: typeof data.themeId === 'string' ? data.themeId : undefined,
            days: data.days as ReadingPlanDay[],
          });
        } else if (typeof data.customBookNumber === 'number') {
          const rebuilt = buildCustomReadingPlan(name, data.customBookNumber, durationDays);
          customPlans.push({
            ...rebuilt,
            id: planId,
            name,
            description: description || rebuilt.description,
          });
        }
      }
    });

    const notes: Record<string, string> = {};
    const answers: Record<string, string[]> = {};
    const feedbacks: Record<string, SavedAnswerFeedback> = {};

    notesSnap.forEach((docSnap) => {
      const data = docSnap.data();
      const planId = String(data.planId || '');
      const day = Number(data.day) || 0;
      if (!planId || day < 1) return;
      const key = buildNoteKey(planId, day);
      if (typeof data.note === 'string' && data.note.trim()) {
        notes[key] = data.note;
      }
      if (Array.isArray(data.answers) && data.answers.some((a: unknown) => typeof a === 'string' && a.trim())) {
        answers[key] = data.answers.map((a: unknown) => String(a ?? ''));
      }
      const fbList = Array.isArray(data.feedbacks)
        ? data.feedbacks.map((f: unknown) => String(f ?? ''))
        : [];
      const enc = typeof data.encouragement === 'string' ? data.encouragement : '';
      if (fbList.length > 0 || enc) {
        feedbacks[key] = { feedbacks: fbList, encouragement: enc };
      }
    });

    return {
      activePlanId,
      completedDaysByPlan,
      checkDates: Array.from(checkDateSet).sort().slice(-366),
      customPlans,
      notes,
      answers,
      feedbacks,
    };
  } catch (err) {
    console.warn('Reading plans pull skipped:', err);
    return null;
  }
}

export function mergeReadingPlanProgress(
  local: ReadingPlanProgress,
  cloud: CloudReadingPlanBundle
): ReadingPlanProgress {
  const customMap = new Map<string, ReadingPlan>();
  for (const p of local.customPlans) customMap.set(p.id, p);
  for (const p of cloud.customPlans) {
    if (!customMap.has(p.id)) customMap.set(p.id, p);
  }

  const completedDaysByPlan: Record<string, number[]> = { ...local.completedDaysByPlan };
  for (const [planId, cloudDays] of Object.entries(cloud.completedDaysByPlan)) {
    const merged = new Set([...(completedDaysByPlan[planId] || []), ...cloudDays]);
    completedDaysByPlan[planId] = Array.from(merged).sort((a, b) => a - b);
  }

  const checkDates = Array.from(new Set([...local.checkDates, ...cloud.checkDates]))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort()
    .slice(-366);

  return {
    activePlanId: cloud.activePlanId || local.activePlanId,
    completedDaysByPlan,
    checkDates,
    customPlans: Array.from(customMap.values()),
  };
}

export async function pushReadingPlanState(
  uid: string,
  plan: ReadingPlan,
  isActive: boolean,
  completedDays: number[],
  checkDates: string[]
): Promise<boolean> {
  if (!canSyncReadingPlans(uid)) return false;

  const docId = sanitizeFsId(plan.id);
  const ref = doc(db, 'users', uid, 'readingPlans', docId);
  const cleanDays = Array.from(
    new Set(completedDays.filter((n) => Number.isFinite(n) && n >= 1 && n <= 366).map((n) => Math.round(n)))
  )
    .sort((a, b) => a - b)
    .slice(0, 366);
  const cleanDates = Array.from(
    new Set(checkDates.filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)))
  )
    .sort()
    .slice(-366);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        name: clampString(plan.name, 160) || 'Plan de lecture',
        description: clampString(plan.description, 400),
        isActive,
        completedDays: cleanDays,
        checkDates: cleanDates,
        updatedAt: serverTimestamp(),
      });
    } else {
      const isSingleBookCustom = Boolean(plan.isCustom && !plan.isAiGenerated);
      const customBookNumber = isSingleBookCustom
        ? plan.days[0]?.passages[0]?.bookNumber
        : undefined;
      const aiDays = plan.isCustom && !isSingleBookCustom ? serializePlanDays(plan.days) : undefined;

      const payload = cleanPayload({
        ownerId: uid,
        planId: docId,
        name: clampString(plan.name, 160) || 'Plan de lecture',
        description: clampString(plan.description, 400),
        durationDays: Math.max(1, Math.min(366, Math.round(plan.durationDays || 1))),
        isCustom: Boolean(plan.isCustom),
        isAiGenerated: Boolean(plan.isAiGenerated),
        themeId: plan.themeId ? clampString(plan.themeId, 60) : undefined,
        customBookNumber:
          typeof customBookNumber === 'number' && customBookNumber >= 1 && customBookNumber <= 2000
            ? customBookNumber
            : undefined,
        isActive,
        completedDays: cleanDays,
        checkDates: cleanDates,
        days: aiDays,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(ref, payload);
    }
    return true;
  } catch (err) {
    console.warn('Reading plan push failed:', err);
    return false;
  }
}

export async function deleteReadingPlanInCloud(uid: string, planId: string): Promise<boolean> {
  if (!canSyncReadingPlans(uid)) return false;
  try {
    await deleteDoc(doc(db, 'users', uid, 'readingPlans', sanitizeFsId(planId)));
    return true;
  } catch (err) {
    console.warn('Reading plan delete failed:', err);
    return false;
  }
}

export async function pushReadingPlanNote(
  uid: string,
  planId: string,
  day: number,
  data: {
    note?: string;
    answers?: string[];
    feedbacks?: string[];
    encouragement?: string;
  }
): Promise<boolean> {
  if (!canSyncReadingPlans(uid)) return false;

  const cleanPlanId = sanitizeFsId(planId);
  const safeDay = Math.max(1, Math.min(366, Math.round(day)));
  const noteId = buildNoteDocId(cleanPlanId, safeDay);
  const ref = doc(db, 'users', uid, 'readingPlanNotes', noteId);

  const updateFields = cleanPayload({
    note: data.note !== undefined ? clampString(data.note, 4000) : undefined,
    answers:
      data.answers !== undefined ? clampStringArray(data.answers, 6, 2000) : undefined,
    feedbacks:
      data.feedbacks !== undefined ? clampStringArray(data.feedbacks, 6, 2000) : undefined,
    encouragement:
      data.encouragement !== undefined ? clampString(data.encouragement, 2000) : undefined,
    updatedAt: serverTimestamp(),
  });

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, updateFields);
    } else {
      await setDoc(ref, {
        ownerId: uid,
        planId: cleanPlanId,
        day: safeDay,
        ...updateFields,
        createdAt: serverTimestamp(),
      });
    }
    return true;
  } catch (err) {
    console.warn('Reading plan note push failed:', err);
    return false;
  }
}

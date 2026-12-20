import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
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
import {
  auth,
  cleanPayload,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from '../lib/firebase';
import { generateDocId, GOAL_CATEGORIES, PRAYER_STATUS_LABELS, todayIso } from '../lib/constants';
import { deleteEpubFile } from '../lib/epub';
import { deleteBibleData } from '../lib/bible';
import { deleteAudioBlob } from '../lib/audio';
import type {
  AiConversation,
  AiMessage,
  BibleVerseAnnotation,
  BibleVersionMeta,
  BookAnalysis,
  BookAnnotation,
  BookMetadata,
  GratitudeEntry,
  MeditationSession,
  PrayerRequest,
  Sermon,
  SermonNote,
  SermonStatus,
  SpiritualGoal,
  Testimony,
  TwoWayDialogue,
  UserProfile,
} from '../lib/types';

interface WorkspaceContextValue {
  authReady: boolean;
  user: User | null;
  loadingData: boolean;
  profile: UserProfile | null;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  updateProfileSettings: (patch: Partial<UserProfile>) => Promise<void>;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshAll: () => Promise<void>;
  toast: string | null;
  showToast: (msg: string) => void;

  goals: SpiritualGoal[];
  gratitude: GratitudeEntry[];
  dialogues: TwoWayDialogue[];
  prayers: PrayerRequest[];
  testimonies: Testimony[];
  books: BookMetadata[];
  conversations: AiConversation[];
  bibles: BibleVersionMeta[];
  bibleNotes: BibleVerseAnnotation[];
  sermons: Sermon[];
  sermonNotes: SermonNote[];
  meditations: MeditationSession[];

  saveGoal: (data: Omit<SpiritualGoal, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<string>;
  updateGoalProgress: (goal: SpiritualGoal, nextValue: number) => Promise<void>;
  removeGoal: (goalId: string) => Promise<void>;

  saveGratitude: (data: Omit<GratitudeEntry, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<string>;
  removeGratitude: (entryId: string) => Promise<void>;

  saveDialogue: (data: Omit<TwoWayDialogue, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<string>;
  updateDialogueAiReflection: (dialogueId: string, aiReflection: string) => Promise<void>;
  removeDialogue: (dialogueId: string) => Promise<void>;

  savePrayer: (data: Omit<PrayerRequest, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<string>;
  markPrayerAnswered: (prayerId: string, testimonyId?: string) => Promise<void>;
  removePrayer: (prayerId: string) => Promise<void>;

  saveTestimony: (data: Omit<Testimony, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<string>;
  removeTestimony: (testimonyId: string) => Promise<void>;

  createBookMeta: (data: Omit<BookMetadata, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, customId?: string) => Promise<string>;
  updateBookProgress: (bookId: string, chapterIndex: number, scrollRatio: number, progressPercent: number) => Promise<void>;
  updateBookDetails: (bookId: string, patch: Pick<BookMetadata, 'title' | 'author' | 'theme' | 'category' | 'isFavorite'>) => Promise<void>;
  toggleBookFavorite: (book: BookMetadata) => Promise<void>;
  removeBook: (bookId: string) => Promise<void>;

  loadBookAnnotations: (bookId: string) => Promise<BookAnnotation[]>;
  addBookAnnotation: (bookId: string, data: Omit<BookAnnotation, 'id' | 'ownerId' | 'createdAt'>) => Promise<BookAnnotation>;
  removeBookAnnotation: (bookId: string, annotationId: string) => Promise<void>;

  loadBookAnalyses: (bookId: string) => Promise<BookAnalysis[]>;
  addBookAnalysis: (bookId: string, data: Omit<BookAnalysis, 'id' | 'ownerId' | 'createdAt'>) => Promise<BookAnalysis>;
  removeBookAnalysis: (bookId: string, analysisId: string) => Promise<void>;

  createConversation: (title: string, topic?: string) => Promise<AiConversation>;
  renameConversation: (conversationId: string, title: string) => Promise<void>;
  removeConversation: (conversationId: string) => Promise<void>;
  loadMessages: (conversationId: string) => Promise<AiMessage[]>;
  addMessage: (conversationId: string, role: 'user' | 'assistant', content: string, sharedSources?: string[]) => Promise<AiMessage>;

  createBibleMeta: (data: Omit<BibleVersionMeta, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, customId?: string) => Promise<string>;
  updateBiblePosition: (bibleId: string, bookNumber: number, chapter: number) => Promise<void>;
  toggleBibleFavorite: (bible: BibleVersionMeta) => Promise<void>;
  removeBible: (bibleId: string) => Promise<void>;

  addBibleNote: (data: Omit<BibleVerseAnnotation, 'id' | 'ownerId' | 'createdAt'>) => Promise<BibleVerseAnnotation>;
  removeBibleNote: (noteId: string) => Promise<void>;

  saveSermon: (data: Omit<Sermon, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<string>;
  updateSermonStatus: (sermonId: string, status: SermonStatus) => Promise<void>;
  updateSermonAiSuggestions: (sermonId: string, aiSuggestions: string) => Promise<void>;
  removeSermon: (sermonId: string) => Promise<void>;

  saveSermonNote: (data: Omit<SermonNote, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<string>;
  updateSermonNoteAiSummary: (noteId: string, aiSummary: string) => Promise<void>;
  removeSermonNote: (noteId: string) => Promise<void>;

  saveMeditation: (data: Omit<MeditationSession, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<string>;
  updateMeditationAiGuide: (meditationId: string, aiGuide: string) => Promise<void>;
  removeMeditation: (meditationId: string) => Promise<void>;

  buildAuthorizedAiContext: () => { contextText: string; sharedSources: string[] };
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function sortByDateDesc<T extends { date?: string; createdAt?: unknown; updatedAt?: unknown }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    if (a.date && b.date && a.date !== b.date) {
      return b.date.localeCompare(a.date);
    }
    const ta = getTimeMillis(a.updatedAt ?? a.createdAt);
    const tb = getTimeMillis(b.updatedAt ?? b.createdAt);
    return tb - ta;
  });
}

function sortByTimeAsc<T extends { createdAt?: unknown }>(items: T[]): T[] {
  return [...items].sort((a, b) => getTimeMillis(a.createdAt) - getTimeMillis(b.createdAt));
}

function getTimeMillis(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'object' && val !== null && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'string') {
    const t = Date.parse(val);
    return Number.isNaN(t) ? 0 : t;
  }
  return 0;
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('ese_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore storage errors
    }
    return 'light';
  });
  const [toast, setToast] = useState<string | null>(null);

  const [goals, setGoals] = useState<SpiritualGoal[]>([]);
  const [gratitude, setGratitude] = useState<GratitudeEntry[]>([]);
  const [dialogues, setDialogues] = useState<TwoWayDialogue[]>([]);
  const [prayers, setPrayers] = useState<PrayerRequest[]>([]);
  const [testimonies, setTestimonies] = useState<Testimony[]>([]);
  const [books, setBooks] = useState<BookMetadata[]>([]);
  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [bibles, setBibles] = useState<BibleVersionMeta[]>([]);
  const [bibleNotes, setBibleNotes] = useState<BibleVerseAnnotation[]>([]);
  const [sermons, setSermons] = useState<Sermon[]>([]);
  const [sermonNotes, setSermonNotes] = useState<SermonNote[]>([]);
  const [meditations, setMeditations] = useState<MeditationSession[]>([]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // Sync Tailwind v4 `.dark` class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('ese_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Startup Firestore connectivity check
  useEffect(() => {
    testConnection();
  }, []);

  const loadUserWorkspace = useCallback(async (currentUser: User) => {
    const uid = currentUser.uid;
    setLoadingData(true);
    try {
      // Load or create private user profile
      const profileRef = doc(db, 'users', uid);
      let nextProfile: UserProfile;
      const snap = await getDoc(profileRef);
      if (snap.exists()) {
        nextProfile = snap.data() as UserProfile;
        if (nextProfile.theme === 'dark' || nextProfile.theme === 'light') {
          setTheme(nextProfile.theme);
        }
      } else {
        const displayName =
          (currentUser.displayName || currentUser.email?.split('@')[0] || 'Voyageur')
            .trim()
            .slice(0, 120) || 'Voyageur';
        const initial: Record<string, unknown> = {
          uid,
          displayName,
          theme: 'light',
          readerTheme: 'alabaster',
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
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        try {
          await setDoc(profileRef, initial);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
        }
        nextProfile = {
          uid,
          displayName,
          theme: 'light',
          readerTheme: 'alabaster',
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
        };
      }
      setProfile(nextProfile);

      // Load all bounded user collections in parallel
      const fetchCol = async <T,>(sub: string): Promise<T[]> => {
        const path = `users/${uid}/${sub}`;
        try {
          const q = query(collection(db, path), where('ownerId', '==', uid), limit(200));
          const res = await getDocs(q);
          return res.docs.map((d) => ({ id: d.id, ...d.data() } as T));
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, path);
        }
      };

      const [
        gList,
        grList,
        dList,
        pList,
        tList,
        bList,
        cList,
        biList,
        bnList,
        sList,
        snList,
        mList,
      ] = await Promise.all([
        fetchCol<SpiritualGoal>('goals'),
        fetchCol<GratitudeEntry>('gratitude'),
        fetchCol<TwoWayDialogue>('dialogues'),
        fetchCol<PrayerRequest>('prayers'),
        fetchCol<Testimony>('testimonies'),
        fetchCol<BookMetadata>('books'),
        fetchCol<AiConversation>('conversations'),
        fetchCol<BibleVersionMeta>('bibles'),
        fetchCol<BibleVerseAnnotation>('bibleNotes'),
        fetchCol<Sermon>('sermons'),
        fetchCol<SermonNote>('sermonNotes'),
        fetchCol<MeditationSession>('meditations'),
      ]);

      setGoals(sortByDateDesc(gList));
      setGratitude(sortByDateDesc(grList));
      setDialogues(sortByDateDesc(dList));
      setPrayers(sortByDateDesc(pList));
      setTestimonies(sortByDateDesc(tList));
      setBooks(sortByDateDesc(bList));
      setConversations(sortByDateDesc(cList));
      setBibles(sortByDateDesc(biList));
      setBibleNotes(sortByDateDesc(bnList));
      setSermons(sortByDateDesc(sList));
      setSermonNotes(sortByDateDesc(snList));
      setMeditations(sortByDateDesc(mList));
    } catch (err) {
      console.error('Failed loading workspace:', err);
      showToast('Impossible de charger vos données pour le moment.');
    } finally {
      setLoadingData(false);
    }
  }, [showToast]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
      if (fbUser) {
        loadUserWorkspace(fbUser);
      } else {
        setProfile(null);
        setGoals([]);
        setGratitude([]);
        setDialogues([]);
        setPrayers([]);
        setTestimonies([]);
        setBooks([]);
        setConversations([]);
        setBibles([]);
        setBibleNotes([]);
        setSermons([]);
        setSermonNotes([]);
        setMeditations([]);
      }
    });
    return unsubscribe;
  }, [loadUserWorkspace]);

  const refreshAll = useCallback(async () => {
    if (user) await loadUserWorkspace(user);
  }, [user, loadUserWorkspace]);

  const updateProfileSettings = useCallback(
    async (patch: Partial<UserProfile>) => {
      if (!user) return;
      const path = `users/${user.uid}`;
      const sanitizedPatch: Record<string, unknown> = cleanPayload({
        displayName:
          typeof patch.displayName === 'string' && patch.displayName.trim().length > 0
            ? patch.displayName.trim().slice(0, 120)
            : undefined,
        theme: patch.theme === 'light' || patch.theme === 'dark' ? patch.theme : undefined,
        readerTheme:
          patch.readerTheme === 'alabaster' ||
          patch.readerTheme === 'sepia' ||
          patch.readerTheme === 'night'
            ? patch.readerTheme
            : undefined,
        readerFont:
          patch.readerFont === 'lora' ||
          patch.readerFont === 'cormorant' ||
          patch.readerFont === 'manrope'
            ? patch.readerFont
            : undefined,
        readerFontSize:
          typeof patch.readerFontSize === 'number' && Number.isFinite(patch.readerFontSize)
            ? Math.max(12, Math.min(32, Math.round(patch.readerFontSize)))
            : undefined,
        reminderPrayerEnabled:
          typeof patch.reminderPrayerEnabled === 'boolean' ? patch.reminderPrayerEnabled : undefined,
        reminderPrayerTime:
          typeof patch.reminderPrayerTime === 'string'
            ? patch.reminderPrayerTime.trim().slice(0, 5)
            : undefined,
        reminderReadingEnabled:
          typeof patch.reminderReadingEnabled === 'boolean' ? patch.reminderReadingEnabled : undefined,
        reminderReadingTime:
          typeof patch.reminderReadingTime === 'string'
            ? patch.reminderReadingTime.trim().slice(0, 5)
            : undefined,
        reminderGratitudeEnabled:
          typeof patch.reminderGratitudeEnabled === 'boolean'
            ? patch.reminderGratitudeEnabled
            : undefined,
        reminderGratitudeTime:
          typeof patch.reminderGratitudeTime === 'string'
            ? patch.reminderGratitudeTime.trim().slice(0, 5)
            : undefined,
        aiAccessGoals: typeof patch.aiAccessGoals === 'boolean' ? patch.aiAccessGoals : undefined,
        aiAccessGratitude:
          typeof patch.aiAccessGratitude === 'boolean' ? patch.aiAccessGratitude : undefined,
        aiAccessDialogues:
          typeof patch.aiAccessDialogues === 'boolean' ? patch.aiAccessDialogues : undefined,
        aiAccessPrayers:
          typeof patch.aiAccessPrayers === 'boolean' ? patch.aiAccessPrayers : undefined,
        aiAccessTestimonies:
          typeof patch.aiAccessTestimonies === 'boolean' ? patch.aiAccessTestimonies : undefined,
        aiAccessBooks: typeof patch.aiAccessBooks === 'boolean' ? patch.aiAccessBooks : undefined,
      });

      const localPatch: Partial<UserProfile> = { ...sanitizedPatch } as Partial<UserProfile>;
      if (Object.keys(sanitizedPatch).length === 0) return;

      const profileRef = doc(db, path);
      try {
        const snap = await getDoc(profileRef);
        if (!snap.exists()) {
          const fallbackName =
            (user.displayName || user.email?.split('@')[0] || 'Voyageur')
              .trim()
              .slice(0, 120) || 'Voyageur';
          const createdDoc: Record<string, unknown> = {
            uid: user.uid,
            displayName: fallbackName,
            theme,
            readerTheme: 'alabaster',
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
            ...sanitizedPatch,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(profileRef, createdDoc);
          setProfile((prev) => ({
            ...(prev || {
              uid: user.uid,
              displayName: fallbackName,
              theme,
            }),
            ...localPatch,
          }));
        } else {
          await updateDoc(profileRef, {
            ...sanitizedPatch,
            updatedAt: serverTimestamp(),
          });
          setProfile((prev) => (prev ? { ...prev, ...localPatch } : prev));
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, theme]
  );

  const toggleTheme = useCallback(() => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    if (user) {
      updateProfileSettings({ theme: next }).catch(() => {});
    }
  }, [theme, user, updateProfileSettings]);

  const signIn = useCallback(async () => {
    await signInWithGoogle();
  }, []);

  const signOut = useCallback(async () => {
    await signOutUser();
  }, []);

  // --- GOALS ---
  const saveGoal = useCallback(
    async (data: Omit<SpiritualGoal, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
      if (!user) throw new Error('Non connecté');
      const id = existingId || generateDocId('goal');
      const path = `users/${user.uid}/goals/${id}`;
      const payload = cleanPayload({
        title: data.title.trim().slice(0, 160),
        category: data.category,
        description: (data.description || '').slice(0, 1000),
        targetValue: Math.max(1, Math.min(10000, Number(data.targetValue) || 1)),
        currentValue: Math.max(0, Math.min(10000, Number(data.currentValue) || 0)),
        unit: (data.unit || '').slice(0, 40),
        deadline: (data.deadline || '').slice(0, 10),
        reminderTime: (data.reminderTime || '').slice(0, 5),
        status: data.status,
        updatedAt: serverTimestamp(),
      });
      try {
        if (existingId) {
          await updateDoc(doc(db, path), payload);
          setGoals((prev) =>
            sortByDateDesc(
              prev.map((g) => (g.id === id ? { ...g, ...data, id, ownerId: user.uid } : g))
            )
          );
        } else {
          await setDoc(doc(db, path), {
            ...payload,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
          });
          setGoals((prev) =>
            [{ ...data, id, ownerId: user.uid, updatedAt: new Date().toISOString() }, ...prev]
          );
        }
        return id;
      } catch (err) {
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [user]
  );

  const updateGoalProgress = useCallback(
    async (goal: SpiritualGoal, nextValue: number) => {
      if (!user) return;
      const clamped = Math.max(0, Math.min(10000, nextValue));
      const nextStatus = clamped >= goal.targetValue ? 'completed' : 'active';
      const path = `users/${user.uid}/goals/${goal.id}`;
      try {
        await updateDoc(doc(db, path), {
          currentValue: clamped,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
        setGoals((prev) =>
          prev.map((g) =>
            g.id === goal.id ? { ...g, currentValue: clamped, status: nextStatus } : g
          )
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const removeGoal = useCallback(
    async (goalId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/goals/${goalId}`;
      try {
        await deleteDoc(doc(db, path));
        setGoals((prev) => prev.filter((g) => g.id !== goalId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  // --- GRATITUDE ---
  const saveGratitude = useCallback(
    async (data: Omit<GratitudeEntry, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
      if (!user) throw new Error('Non connecté');
      const id = existingId || generateDocId('grat');
      const path = `users/${user.uid}/gratitude/${id}`;
      const payload = cleanPayload({
        date: data.date.slice(0, 10),
        thanks: data.thanks.trim().slice(0, 2000),
        blessings: (data.blessings || '').slice(0, 2000),
        positiveEvents: (data.positiveEvents || '').slice(0, 2000),
        answeredPrayers: (data.answeredPrayers || '').slice(0, 2000),
        lessonsLearned: (data.lessonsLearned || '').slice(0, 2000),
        personalNote: (data.personalNote || '').slice(0, 2000),
        updatedAt: serverTimestamp(),
      });
      try {
        if (existingId) {
          await updateDoc(doc(db, path), payload);
          setGratitude((prev) =>
            sortByDateDesc(
              prev.map((g) => (g.id === id ? { ...g, ...data, id, ownerId: user.uid } : g))
            )
          );
        } else {
          await setDoc(doc(db, path), {
            ...payload,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
          });
          setGratitude((prev) =>
            sortByDateDesc([{ ...data, id, ownerId: user.uid, updatedAt: new Date().toISOString() }, ...prev])
          );
        }
        return id;
      } catch (err) {
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [user]
  );

  const removeGratitude = useCallback(
    async (entryId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/gratitude/${entryId}`;
      try {
        await deleteDoc(doc(db, path));
        setGratitude((prev) => prev.filter((g) => g.id !== entryId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  // --- DIALOGUES (TWO-WAY JOURNALING) ---
  const saveDialogue = useCallback(
    async (data: Omit<TwoWayDialogue, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
      if (!user) throw new Error('Non connecté');
      const id = existingId || generateDocId('dlg');
      const path = `users/${user.uid}/dialogues/${id}`;
      const payload = cleanPayload({
        title: data.title.trim().slice(0, 160),
        date: data.date.slice(0, 10),
        scriptureRef: (data.scriptureRef || '').slice(0, 160),
        prayerPart: data.prayerPart.trim().slice(0, 5000),
        worries: (data.worries || '').slice(0, 3000),
        impressions: (data.impressions || '').slice(0, 3000),
        understanding: (data.understanding || '').slice(0, 5000),
        principles: (data.principles || '').slice(0, 3000),
        actions: (data.actions || '').slice(0, 3000),
        deeperQuestions: (data.deeperQuestions || '').slice(0, 3000),
        aiReflection: (data.aiReflection || '').slice(0, 6000),
        updatedAt: serverTimestamp(),
      });
      try {
        if (existingId) {
          await updateDoc(doc(db, path), payload);
          setDialogues((prev) =>
            sortByDateDesc(
              prev.map((d) => (d.id === id ? { ...d, ...data, id, ownerId: user.uid } : d))
            )
          );
        } else {
          await setDoc(doc(db, path), {
            ...payload,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
          });
          setDialogues((prev) =>
            sortByDateDesc([{ ...data, id, ownerId: user.uid, updatedAt: new Date().toISOString() }, ...prev])
          );
        }
        return id;
      } catch (err) {
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [user]
  );

  const updateDialogueAiReflection = useCallback(
    async (dialogueId: string, aiReflection: string) => {
      if (!user) return;
      const path = `users/${user.uid}/dialogues/${dialogueId}`;
      try {
        await updateDoc(doc(db, path), {
          aiReflection: aiReflection.slice(0, 6000),
          updatedAt: serverTimestamp(),
        });
        setDialogues((prev) =>
          prev.map((d) => (d.id === dialogueId ? { ...d, aiReflection: aiReflection.slice(0, 6000) } : d))
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const removeDialogue = useCallback(
    async (dialogueId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/dialogues/${dialogueId}`;
      try {
        await deleteDoc(doc(db, path));
        setDialogues((prev) => prev.filter((d) => d.id !== dialogueId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  // --- PRAYERS ---
  const savePrayer = useCallback(
    async (data: Omit<PrayerRequest, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
      if (!user) throw new Error('Non connecté');
      const id = existingId || generateDocId('pray');
      const path = `users/${user.uid}/prayers/${id}`;
      const payload = cleanPayload({
        title: data.title.trim().slice(0, 160),
        category: data.category.trim().slice(0, 60),
        description: (data.description || '').slice(0, 3000),
        priority: data.priority,
        status: data.status,
        reminderDate: (data.reminderDate || '').slice(0, 10),
        answeredDate: (data.answeredDate || '').slice(0, 10),
        testimonyId: (data.testimonyId || '').slice(0, 128),
        updatedAt: serverTimestamp(),
      });
      try {
        if (existingId) {
          await updateDoc(doc(db, path), payload);
          setPrayers((prev) =>
            sortByDateDesc(
              prev.map((p) => (p.id === id ? { ...p, ...data, id, ownerId: user.uid } : p))
            )
          );
        } else {
          await setDoc(doc(db, path), {
            ...payload,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
          });
          setPrayers((prev) =>
            [{ ...data, id, ownerId: user.uid, updatedAt: new Date().toISOString() }, ...prev]
          );
        }
        return id;
      } catch (err) {
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [user]
  );

  const markPrayerAnswered = useCallback(
    async (prayerId: string, testimonyId?: string) => {
      if (!user) return;
      const path = `users/${user.uid}/prayers/${prayerId}`;
      const answeredDate = todayIso();
      const patch = cleanPayload({
        status: 'answered',
        answeredDate,
        testimonyId: testimonyId ? testimonyId.slice(0, 128) : undefined,
        updatedAt: serverTimestamp(),
      });
      try {
        await updateDoc(doc(db, path), patch);
        setPrayers((prev) =>
          prev.map((p) =>
            p.id === prayerId
              ? { ...p, status: 'answered', answeredDate, ...(testimonyId ? { testimonyId } : {}) }
              : p
          )
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const removePrayer = useCallback(
    async (prayerId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/prayers/${prayerId}`;
      try {
        await deleteDoc(doc(db, path));
        setPrayers((prev) => prev.filter((p) => p.id !== prayerId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  // --- TESTIMONIES ---
  const saveTestimony = useCallback(
    async (data: Omit<Testimony, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
      if (!user) throw new Error('Non connecté');
      const id = existingId || generateDocId('test');
      const path = `users/${user.uid}/testimonies/${id}`;
      const payload = cleanPayload({
        title: data.title.trim().slice(0, 160),
        category: data.category.trim().slice(0, 60),
        date: data.date.slice(0, 10),
        content: data.content.trim().slice(0, 8000),
        scriptureRef: (data.scriptureRef || '').slice(0, 160),
        prayerId: (data.prayerId || '').slice(0, 128),
        attachmentName: (data.attachmentName || '').slice(0, 160),
        updatedAt: serverTimestamp(),
      });
      try {
        if (existingId) {
          await updateDoc(doc(db, path), payload);
          setTestimonies((prev) =>
            sortByDateDesc(
              prev.map((t) => (t.id === id ? { ...t, ...data, id, ownerId: user.uid } : t))
            )
          );
        } else {
          await setDoc(doc(db, path), {
            ...payload,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
          });
          setTestimonies((prev) =>
            sortByDateDesc([{ ...data, id, ownerId: user.uid, updatedAt: new Date().toISOString() }, ...prev])
          );
        }
        return id;
      } catch (err) {
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [user]
  );

  const removeTestimony = useCallback(
    async (testimonyId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/testimonies/${testimonyId}`;
      try {
        await deleteDoc(doc(db, path));
        setTestimonies((prev) => prev.filter((t) => t.id !== testimonyId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  // --- BOOKS ---
  const createBookMeta = useCallback(
    async (data: Omit<BookMetadata, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, customId?: string) => {
      if (!user) throw new Error('Non connecté');
      const id = customId || generateDocId('book');
      const path = `users/${user.uid}/books/${id}`;
      const safeTitle = (data.title || '').trim().slice(0, 240) || 'Livre sans titre';
      const safeAuthor = (data.author || '').trim().slice(0, 160) || 'Auteur inconnu';
      const safeRatio =
        typeof data.lastScrollRatio === 'number' && Number.isFinite(data.lastScrollRatio)
          ? Math.max(0, Math.min(1, data.lastScrollRatio))
          : 0;
      const safeChapterCount = Math.max(1, Math.min(2000, Math.round(data.chapterCount || 1)));
      const safeLastChapter = Math.max(0, Math.min(2000, Math.round(data.lastChapterIndex || 0)));
      const safeProgress = Math.max(0, Math.min(100, Math.round(data.progressPercent || 0)));
      const payload = cleanPayload({
        ownerId: user.uid,
        title: safeTitle,
        author: safeAuthor,
        theme: (data.theme || '').trim().slice(0, 80),
        category: (data.category || '').trim().slice(0, 80),
        chapterCount: safeChapterCount,
        lastChapterIndex: safeLastChapter,
        lastScrollRatio: safeRatio,
        progressPercent: safeProgress,
        isFavorite: Boolean(data.isFavorite),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      try {
        await setDoc(doc(db, path), payload);
        setBooks((prev) =>
          [{ ...data, id, ownerId: user.uid, updatedAt: new Date().toISOString() }, ...prev]
        );
        return id;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user]
  );

  const updateBookProgress = useCallback(
    async (bookId: string, chapterIndex: number, scrollRatio: number, progressPercent: number) => {
      if (!user) return;
      const path = `users/${user.uid}/books/${bookId}`;
      const chIdx = Math.max(0, Math.min(2000, Math.round(chapterIndex)));
      const ratio = Math.max(0, Math.min(1, Number(scrollRatio.toFixed(3))));
      const pct = Math.max(0, Math.min(100, Math.round(progressPercent)));
      try {
        await updateDoc(doc(db, path), {
          lastChapterIndex: chIdx,
          lastScrollRatio: ratio,
          progressPercent: pct,
          updatedAt: serverTimestamp(),
        });
        setBooks((prev) =>
          prev.map((b) =>
            b.id === bookId
              ? { ...b, lastChapterIndex: chIdx, lastScrollRatio: ratio, progressPercent: pct }
              : b
          )
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const updateBookDetails = useCallback(
    async (
      bookId: string,
      patch: Pick<BookMetadata, 'title' | 'author' | 'theme' | 'category' | 'isFavorite'>
    ) => {
      if (!user) return;
      const path = `users/${user.uid}/books/${bookId}`;
      try {
        await updateDoc(
          doc(db, path),
          cleanPayload({
            title: (patch.title || '').trim().slice(0, 240) || 'Livre sans titre',
            author: (patch.author || '').trim().slice(0, 160) || 'Auteur inconnu',
            theme: (patch.theme || '').trim().slice(0, 80),
            category: (patch.category || '').trim().slice(0, 80),
            isFavorite: Boolean(patch.isFavorite),
            updatedAt: serverTimestamp(),
          })
        );
        setBooks((prev) => prev.map((b) => (b.id === bookId ? { ...b, ...patch } : b)));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const toggleBookFavorite = useCallback(
    async (book: BookMetadata) => {
      if (!user) return;
      const next = !book.isFavorite;
      const path = `users/${user.uid}/books/${book.id}`;
      try {
        await updateDoc(doc(db, path), { isFavorite: next, updatedAt: serverTimestamp() });
        setBooks((prev) => prev.map((b) => (b.id === book.id ? { ...b, isFavorite: next } : b)));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const removeBook = useCallback(
    async (bookId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/books/${bookId}`;
      try {
        await deleteDoc(doc(db, path));
        await deleteEpubFile(bookId).catch(() => {});
        setBooks((prev) => prev.filter((b) => b.id !== bookId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  // --- ANNOTATIONS ---
  const loadBookAnnotations = useCallback(
    async (bookId: string): Promise<BookAnnotation[]> => {
      if (!user) return [];
      const path = `users/${user.uid}/books/${bookId}/annotations`;
      try {
        const q = query(collection(db, path), where('ownerId', '==', user.uid), limit(200));
        const res = await getDocs(q);
        return sortByDateDesc(res.docs.map((d) => ({ id: d.id, ...d.data() } as BookAnnotation)));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    },
    [user]
  );

  const addBookAnnotation = useCallback(
    async (bookId: string, data: Omit<BookAnnotation, 'id' | 'ownerId' | 'createdAt'>): Promise<BookAnnotation> => {
      if (!user) throw new Error('Non connecté');
      const id = generateDocId('ann');
      const path = `users/${user.uid}/books/${bookId}/annotations/${id}`;
      const payload = cleanPayload({
        ownerId: user.uid,
        type: data.type,
        chapterIndex: Math.max(0, Math.min(2000, Math.round(data.chapterIndex))),
        chapterTitle: data.chapterTitle.trim().slice(0, 200),
        quote: (data.quote || '').slice(0, 2000),
        note: (data.note || '').slice(0, 3000),
        color: data.color || 'amber',
        createdAt: serverTimestamp(),
      });
      try {
        await setDoc(doc(db, path), payload);
        return { ...data, id, ownerId: user.uid, createdAt: new Date().toISOString() };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user]
  );

  const removeBookAnnotation = useCallback(
    async (bookId: string, annotationId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/books/${bookId}/annotations/${annotationId}`;
      try {
        await deleteDoc(doc(db, path));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  // --- ANALYSES ---
  const loadBookAnalyses = useCallback(
    async (bookId: string): Promise<BookAnalysis[]> => {
      if (!user) return [];
      const path = `users/${user.uid}/books/${bookId}/analyses`;
      try {
        const q = query(collection(db, path), where('ownerId', '==', user.uid), limit(100));
        const res = await getDocs(q);
        return sortByDateDesc(res.docs.map((d) => ({ id: d.id, ...d.data() } as BookAnalysis)));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    },
    [user]
  );

  const addBookAnalysis = useCallback(
    async (bookId: string, data: Omit<BookAnalysis, 'id' | 'ownerId' | 'createdAt'>): Promise<BookAnalysis> => {
      if (!user) throw new Error('Non connecté');
      const id = generateDocId('anl');
      const path = `users/${user.uid}/books/${bookId}/analyses/${id}`;
      const payload = cleanPayload({
        ownerId: user.uid,
        kind: data.kind,
        chapterIndex: data.chapterIndex !== undefined ? Math.max(0, Math.round(data.chapterIndex)) : undefined,
        chapterTitle: data.chapterTitle ? data.chapterTitle.slice(0, 200) : undefined,
        authorIdeas: data.authorIdeas.slice(0, 8000),
        bibleReferences: data.bibleReferences.slice(0, 5000),
        aiInsights: data.aiInsights.slice(0, 8000),
        createdAt: serverTimestamp(),
      });
      try {
        await setDoc(doc(db, path), payload);
        return { ...data, id, ownerId: user.uid, createdAt: new Date().toISOString() };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user]
  );

  const removeBookAnalysis = useCallback(
    async (bookId: string, analysisId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/books/${bookId}/analyses/${analysisId}`;
      try {
        await deleteDoc(doc(db, path));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  // --- CONVERSATIONS & MESSAGES ---
  const createConversation = useCallback(
    async (title: string, topic?: string): Promise<AiConversation> => {
      if (!user) throw new Error('Non connecté');
      const id = generateDocId('conv');
      const path = `users/${user.uid}/conversations/${id}`;
      const cleanTitle = title.trim().slice(0, 160) || 'Nouvelle réflexion';
      try {
        await setDoc(
          doc(db, path),
          cleanPayload({
            ownerId: user.uid,
            title: cleanTitle,
            topic: topic ? topic.slice(0, 80) : undefined,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
        const conv: AiConversation = {
          id,
          ownerId: user.uid,
          title: cleanTitle,
          topic,
          updatedAt: new Date().toISOString(),
        };
        setConversations((prev) => [conv, ...prev]);
        return conv;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user]
  );

  const renameConversation = useCallback(
    async (conversationId: string, title: string) => {
      if (!user) return;
      const path = `users/${user.uid}/conversations/${conversationId}`;
      const cleanTitle = title.trim().slice(0, 160);
      try {
        await updateDoc(doc(db, path), { title: cleanTitle, updatedAt: serverTimestamp() });
        setConversations((prev) => prev.map((c) => (c.id === conversationId ? { ...c, title: cleanTitle } : c)));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const removeConversation = useCallback(
    async (conversationId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/conversations/${conversationId}`;
      try {
        await deleteDoc(doc(db, path));
        setConversations((prev) => prev.filter((c) => c.id !== conversationId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const loadMessages = useCallback(
    async (conversationId: string): Promise<AiMessage[]> => {
      if (!user) return [];
      const path = `users/${user.uid}/conversations/${conversationId}/messages`;
      try {
        const q = query(collection(db, path), where('ownerId', '==', user.uid), limit(150));
        const res = await getDocs(q);
        return sortByTimeAsc(res.docs.map((d) => ({ id: d.id, ...d.data() } as AiMessage)));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    },
    [user]
  );

  const addMessage = useCallback(
    async (
      conversationId: string,
      role: 'user' | 'assistant',
      content: string,
      sharedSources?: string[]
    ): Promise<AiMessage> => {
      if (!user) throw new Error('Non connecté');
      const id = generateDocId('msg');
      const path = `users/${user.uid}/conversations/${conversationId}/messages/${id}`;
      const safeSources = (sharedSources || []).slice(0, 8).map((s) => s.slice(0, 40));
      try {
        await setDoc(
          doc(db, path),
          cleanPayload({
            ownerId: user.uid,
            role,
            content: content.slice(0, 16000),
            sharedSources: safeSources.length > 0 ? safeSources : undefined,
            createdAt: serverTimestamp(),
          })
        );
        return {
          id,
          ownerId: user.uid,
          role,
          content: content.slice(0, 16000),
          sharedSources: safeSources,
          createdAt: new Date().toISOString(),
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user]
  );

  // --- BIBLES ---
  const createBibleMeta = useCallback(
    async (
      data: Omit<BibleVersionMeta, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
      customId?: string
    ) => {
      if (!user) throw new Error('Non connecté');
      const id = customId || generateDocId('bible');
      const path = `users/${user.uid}/bibles/${id}`;
      const safeName = (data.name || '').trim().slice(0, 120) || 'Bible importée';
      const safeFormat = (data.format || 'JSON').trim().slice(0, 40) || 'JSON';
      const safeLang = (data.language || 'fr').trim().slice(0, 20) || 'fr';
      const safeBookCount = Math.max(1, Math.min(200, Math.round(data.bookCount || 1)));
      const safeVerseCount = Math.max(1, Math.min(60000, Math.round(data.verseCount || 1)));
      const payload = cleanPayload({
        ownerId: user.uid,
        name: safeName,
        description: (data.description || '').trim().slice(0, 400),
        language: safeLang,
        format: safeFormat,
        bookCount: safeBookCount,
        verseCount: safeVerseCount,
        isFavorite: Boolean(data.isFavorite),
        lastBookNumber:
          typeof data.lastBookNumber === 'number' && Number.isFinite(data.lastBookNumber)
            ? Math.max(1, Math.min(2000, Math.round(data.lastBookNumber)))
            : undefined,
        lastChapter:
          typeof data.lastChapter === 'number' && Number.isFinite(data.lastChapter)
            ? Math.max(1, Math.min(200, Math.round(data.lastChapter)))
            : undefined,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      try {
        await setDoc(doc(db, path), payload);
        setBibles((prev) => [
          {
            ...data,
            name: safeName,
            format: safeFormat,
            language: safeLang,
            bookCount: safeBookCount,
            verseCount: safeVerseCount,
            id,
            ownerId: user.uid,
            updatedAt: new Date().toISOString(),
          },
          ...prev,
        ]);
        return id;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user]
  );

  const updateBiblePosition = useCallback(
    async (bibleId: string, bookNumber: number, chapter: number) => {
      if (!user) return;
      const path = `users/${user.uid}/bibles/${bibleId}`;
      const safeBook = Math.max(1, Math.min(2000, Math.round(bookNumber)));
      const safeCh = Math.max(1, Math.min(200, Math.round(chapter)));
      try {
        await updateDoc(doc(db, path), {
          lastBookNumber: safeBook,
          lastChapter: safeCh,
          updatedAt: serverTimestamp(),
        });
        setBibles((prev) =>
          prev.map((b) =>
            b.id === bibleId ? { ...b, lastBookNumber: safeBook, lastChapter: safeCh } : b
          )
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const toggleBibleFavorite = useCallback(
    async (bible: BibleVersionMeta) => {
      if (!user) return;
      const next = !bible.isFavorite;
      const path = `users/${user.uid}/bibles/${bible.id}`;
      try {
        await updateDoc(doc(db, path), { isFavorite: next, updatedAt: serverTimestamp() });
        setBibles((prev) => prev.map((b) => (b.id === bible.id ? { ...b, isFavorite: next } : b)));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const removeBible = useCallback(
    async (bibleId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/bibles/${bibleId}`;
      try {
        await deleteDoc(doc(db, path));
        await deleteBibleData(bibleId).catch(() => {});
        setBibles((prev) => prev.filter((b) => b.id !== bibleId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  // --- BIBLE VERSE ANNOTATIONS ---
  const addBibleNote = useCallback(
    async (data: Omit<BibleVerseAnnotation, 'id' | 'ownerId' | 'createdAt'>): Promise<BibleVerseAnnotation> => {
      if (!user) throw new Error('Non connecté');
      const id = generateDocId('bn');
      const path = `users/${user.uid}/bibleNotes/${id}`;
      const safeStart = Math.max(1, Math.min(250, Math.round(data.verseStart)));
      const safeEnd = Math.max(safeStart, Math.min(250, Math.round(data.verseEnd)));
      const payload = cleanPayload({
        ownerId: user.uid,
        bibleId: data.bibleId.trim().slice(0, 128),
        bibleName: data.bibleName.trim().slice(0, 120) || 'Bible',
        bookNumber: Math.max(1, Math.min(2000, Math.round(data.bookNumber))),
        chapter: Math.max(1, Math.min(200, Math.round(data.chapter))),
        verseStart: safeStart,
        verseEnd: safeEnd,
        refLabel: data.refLabel.trim().slice(0, 160),
        textSnapshot: (data.textSnapshot || '').slice(0, 4000),
        type: data.type,
        color: data.color || 'amber',
        note: (data.note || '').slice(0, 3000),
        createdAt: serverTimestamp(),
      });
      try {
        await setDoc(doc(db, path), payload);
        const created: BibleVerseAnnotation = {
          ...data,
          id,
          ownerId: user.uid,
          verseStart: safeStart,
          verseEnd: safeEnd,
          createdAt: new Date().toISOString(),
        };
        setBibleNotes((prev) => [created, ...prev]);
        return created;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user]
  );

  const removeBibleNote = useCallback(
    async (noteId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/bibleNotes/${noteId}`;
      try {
        await deleteDoc(doc(db, path));
        setBibleNotes((prev) => prev.filter((n) => n.id !== noteId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  // --- PREACHING SERMONS ---
  const saveSermon = useCallback(
    async (
      data: Omit<Sermon, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
      existingId?: string
    ) => {
      if (!user) throw new Error('Non connecté');
      const id = existingId || generateDocId('serm');
      const path = `users/${user.uid}/sermons/${id}`;
      const safeTitle = (data.title || '').trim().slice(0, 200) || 'Prédication sans titre';
      const safeMinutes = Math.max(1, Math.min(240, Math.round(Number(data.targetMinutes) || 30)));
      const payload = cleanPayload({
        title: safeTitle,
        status: data.status,
        date: (data.date || '').slice(0, 10),
        location: (data.location || '').slice(0, 160),
        series: (data.series || '').slice(0, 120),
        audience: (data.audience || '').slice(0, 120),
        targetMinutes: safeMinutes,
        scriptureRef: (data.scriptureRef || '').slice(0, 240),
        scriptureText: (data.scriptureText || '').slice(0, 6000),
        centralIdea: (data.centralIdea || '').slice(0, 1000),
        introduction: (data.introduction || '').slice(0, 6000),
        development: (data.development || '').slice(0, 16000),
        illustrations: (data.illustrations || '').slice(0, 6000),
        applications: (data.applications || '').slice(0, 6000),
        conclusion: (data.conclusion || '').slice(0, 4000),
        pulpitNotes: (data.pulpitNotes || '').slice(0, 4000),
        aiSuggestions: (data.aiSuggestions || '').slice(0, 8000),
        updatedAt: serverTimestamp(),
      });
      try {
        if (existingId) {
          await updateDoc(doc(db, path), payload);
          setSermons((prev) =>
            sortByDateDesc(
              prev.map((s) =>
                s.id === id
                  ? { ...s, ...data, title: safeTitle, targetMinutes: safeMinutes, id, ownerId: user.uid, updatedAt: new Date().toISOString() }
                  : s
              )
            )
          );
        } else {
          await setDoc(doc(db, path), {
            ...payload,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
          });
          setSermons((prev) =>
            sortByDateDesc([
              { ...data, title: safeTitle, targetMinutes: safeMinutes, id, ownerId: user.uid, updatedAt: new Date().toISOString() },
              ...prev,
            ])
          );
        }
        return id;
      } catch (err) {
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [user]
  );

  const updateSermonStatus = useCallback(
    async (sermonId: string, status: SermonStatus) => {
      if (!user) return;
      const path = `users/${user.uid}/sermons/${sermonId}`;
      try {
        await updateDoc(doc(db, path), { status, updatedAt: serverTimestamp() });
        setSermons((prev) => prev.map((s) => (s.id === sermonId ? { ...s, status } : s)));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const updateSermonAiSuggestions = useCallback(
    async (sermonId: string, aiSuggestions: string) => {
      if (!user) return;
      const path = `users/${user.uid}/sermons/${sermonId}`;
      const safe = aiSuggestions.slice(0, 8000);
      try {
        await updateDoc(doc(db, path), { aiSuggestions: safe, updatedAt: serverTimestamp() });
        setSermons((prev) =>
          prev.map((s) => (s.id === sermonId ? { ...s, aiSuggestions: safe } : s))
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const removeSermon = useCallback(
    async (sermonId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/sermons/${sermonId}`;
      try {
        await deleteDoc(doc(db, path));
        setSermons((prev) => prev.filter((s) => s.id !== sermonId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  // --- SERMON LISTENING NOTES ---
  const saveSermonNote = useCallback(
    async (
      data: Omit<SermonNote, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
      existingId?: string
    ) => {
      if (!user) throw new Error('Non connecté');
      const id = existingId || generateDocId('sn');
      const path = `users/${user.uid}/sermonNotes/${id}`;
      const safeTitle = (data.title || '').trim().slice(0, 200) || 'Note de sermon';
      const safeCategory = (data.category || 'Culte dominical').trim().slice(0, 80) || 'Culte dominical';
      const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(data.date || '') ? data.date : todayIso();
      const safeMarkers = (data.markers || [])
        .map((m) => String(m).trim().slice(0, 160))
        .filter(Boolean)
        .slice(0, 30);
      const safeDur = Math.max(0, Math.min(43200, Math.round(Number(data.audioDurationSec) || 0)));
      const safeSize = Math.max(0, Math.min(524288000, Math.round(Number(data.audioSizeBytes) || 0)));
      const payload = cleanPayload({
        title: safeTitle,
        speaker: (data.speaker || '').slice(0, 120),
        church: (data.church || '').slice(0, 160),
        series: (data.series || '').slice(0, 120),
        category: safeCategory,
        date: safeDate,
        scriptureRef: (data.scriptureRef || '').slice(0, 200),
        tags: (data.tags || '').slice(0, 240),
        notes: (data.notes || '').slice(0, 16000),
        aiSummary: (data.aiSummary || '').slice(0, 6000),
        hasAudio: Boolean(data.hasAudio),
        audioDurationSec: safeDur,
        audioSizeBytes: safeSize,
        audioMimeType: (data.audioMimeType || '').slice(0, 80),
        markers: safeMarkers.length > 0 ? safeMarkers : undefined,
        updatedAt: serverTimestamp(),
      });
      try {
        if (existingId) {
          await updateDoc(doc(db, path), payload);
          setSermonNotes((prev) =>
            sortByDateDesc(
              prev.map((n) =>
                n.id === id
                  ? {
                      ...n,
                      ...data,
                      title: safeTitle,
                      category: safeCategory,
                      date: safeDate,
                      audioDurationSec: safeDur,
                      audioSizeBytes: safeSize,
                      markers: safeMarkers,
                      id,
                      ownerId: user.uid,
                      updatedAt: new Date().toISOString(),
                    }
                  : n
              )
            )
          );
        } else {
          await setDoc(doc(db, path), {
            ...payload,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
          });
          setSermonNotes((prev) =>
            sortByDateDesc([
              {
                ...data,
                title: safeTitle,
                category: safeCategory,
                date: safeDate,
                audioDurationSec: safeDur,
                audioSizeBytes: safeSize,
                markers: safeMarkers,
                id,
                ownerId: user.uid,
                updatedAt: new Date().toISOString(),
              },
              ...prev,
            ])
          );
        }
        return id;
      } catch (err) {
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [user]
  );

  const updateSermonNoteAiSummary = useCallback(
    async (noteId: string, aiSummary: string) => {
      if (!user) return;
      const path = `users/${user.uid}/sermonNotes/${noteId}`;
      const safe = aiSummary.slice(0, 6000);
      try {
        await updateDoc(doc(db, path), { aiSummary: safe, updatedAt: serverTimestamp() });
        setSermonNotes((prev) =>
          prev.map((n) => (n.id === noteId ? { ...n, aiSummary: safe } : n))
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const removeSermonNote = useCallback(
    async (noteId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/sermonNotes/${noteId}`;
      try {
        await deleteDoc(doc(db, path));
        await deleteAudioBlob(`sermon_audio_${noteId}`).catch(() => {});
        setSermonNotes((prev) => prev.filter((n) => n.id !== noteId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  // --- DEEP MEDITATION SESSIONS ---
  const saveMeditation = useCallback(
    async (
      data: Omit<MeditationSession, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
      existingId?: string
    ) => {
      if (!user) throw new Error('Non connecté');
      const id = existingId || generateDocId('med');
      const path = `users/${user.uid}/meditations/${id}`;
      const safeTitle = (data.title || '').trim().slice(0, 160) || 'Temps de méditation';
      const safeDurMin = Math.max(1, Math.min(180, Math.round(Number(data.durationMin) || 10)));
      const safePause = Math.max(0, Math.min(120, Math.round(Number(data.pauseBetweenSec) || 0)));
      const safeVoiceDur = Math.max(0, Math.min(14400, Math.round(Number(data.voiceDurationSec) || 0)));
      const safeVoiceSize = Math.max(0, Math.min(209715200, Math.round(Number(data.voiceSizeBytes) || 0)));
      const payload = cleanPayload({
        title: safeTitle,
        scriptureRef: (data.scriptureRef || '').slice(0, 200),
        scriptureText: (data.scriptureText || '').slice(0, 4000),
        intention: (data.intention || '').slice(0, 1000),
        durationMin: safeDurMin,
        bgTrack: data.bgTrack,
        customAudioName: (data.customAudioName || '').slice(0, 160),
        loopMode: (data.loopMode || '1').slice(0, 20),
        pauseBetweenSec: safePause,
        hasVoice: Boolean(data.hasVoice),
        voiceDurationSec: safeVoiceDur,
        voiceSizeBytes: safeVoiceSize,
        voiceMimeType: (data.voiceMimeType || '').slice(0, 80),
        aiGuide: (data.aiGuide || '').slice(0, 5000),
        updatedAt: serverTimestamp(),
      });
      try {
        if (existingId) {
          await updateDoc(doc(db, path), payload);
          setMeditations((prev) =>
            sortByDateDesc(
              prev.map((m) =>
                m.id === id
                  ? {
                      ...m,
                      ...data,
                      title: safeTitle,
                      durationMin: safeDurMin,
                      pauseBetweenSec: safePause,
                      voiceDurationSec: safeVoiceDur,
                      voiceSizeBytes: safeVoiceSize,
                      id,
                      ownerId: user.uid,
                      updatedAt: new Date().toISOString(),
                    }
                  : m
              )
            )
          );
        } else {
          await setDoc(doc(db, path), {
            ...payload,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
          });
          setMeditations((prev) =>
            sortByDateDesc([
              {
                ...data,
                title: safeTitle,
                durationMin: safeDurMin,
                pauseBetweenSec: safePause,
                voiceDurationSec: safeVoiceDur,
                voiceSizeBytes: safeVoiceSize,
                id,
                ownerId: user.uid,
                updatedAt: new Date().toISOString(),
              },
              ...prev,
            ])
          );
        }
        return id;
      } catch (err) {
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [user]
  );

  const updateMeditationAiGuide = useCallback(
    async (meditationId: string, aiGuide: string) => {
      if (!user) return;
      const path = `users/${user.uid}/meditations/${meditationId}`;
      const safe = aiGuide.slice(0, 5000);
      try {
        await updateDoc(doc(db, path), { aiGuide: safe, updatedAt: serverTimestamp() });
        setMeditations((prev) =>
          prev.map((m) => (m.id === meditationId ? { ...m, aiGuide: safe } : m))
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const removeMeditation = useCallback(
    async (meditationId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/meditations/${meditationId}`;
      try {
        await deleteDoc(doc(db, path));
        await deleteAudioBlob(`meditation_voice_${meditationId}`).catch(() => {});
        await deleteAudioBlob(`meditation_bg_${meditationId}`).catch(() => {});
        setMeditations((prev) => prev.filter((m) => m.id !== meditationId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  // Explicit opt-in AI context builder (respects privacy switches)
  const buildAuthorizedAiContext = useCallback(() => {
    const blocks: string[] = [];
    const sharedSources: string[] = [];

    if (profile?.aiAccessGoals && goals.length > 0) {
      sharedSources.push('Objectifs');
      blocks.push(
        `Objectifs spirituels actifs :\n` +
          goals
            .slice(0, 10)
            .map((g) => `- ${g.title} (${GOAL_CATEGORIES[g.category]}) : ${g.currentValue}/${g.targetValue} ${g.unit || ''}`)
            .join('\n')
      );
    }

    if (profile?.aiAccessGratitude && gratitude.length > 0) {
      sharedSources.push('Gratitude');
      blocks.push(
        `Dernières notes de gratitude :\n` +
          gratitude
            .slice(0, 5)
            .map((g) => `- ${g.date} : ${g.thanks.slice(0, 260)}`)
            .join('\n')
      );
    }

    if (profile?.aiAccessDialogues && dialogues.length > 0) {
      sharedSources.push('Dialogue à deux voies');
      blocks.push(
        `Dernières réflexions (Dialogue à deux voies) :\n` +
          dialogues
            .slice(0, 3)
            .map((d) => `- ${d.title} (${d.date})${d.scriptureRef ? ` [${d.scriptureRef}]` : ''} : ${d.prayerPart.slice(0, 320)}`)
            .join('\n')
      );
    }

    if (profile?.aiAccessPrayers && prayers.length > 0) {
      sharedSources.push('Prières');
      blocks.push(
        `Sujets de prière :\n` +
          prayers
            .slice(0, 10)
            .map((p) => `- ${p.title} (${PRAYER_STATUS_LABELS[p.status]}, ${p.category})`)
            .join('\n')
      );
    }

    if (profile?.aiAccessTestimonies && testimonies.length > 0) {
      sharedSources.push('Témoignages');
      blocks.push(
        `Témoignages récents :\n` +
          testimonies
            .slice(0, 4)
            .map((t) => `- ${t.title} (${t.date}) : ${t.content.slice(0, 260)}`)
            .join('\n')
      );
    }

    if (profile?.aiAccessBooks && books.length > 0) {
      sharedSources.push('Bibliothèque EPUB');
      blocks.push(
        `Livres dans ma bibliothèque :\n` +
          books
            .slice(0, 12)
            .map((b) => `- « ${b.title} » de ${b.author} (${b.progressPercent}% lu)`)
            .join('\n')
      );
    }

    return {
      contextText: blocks.join('\n\n').slice(0, 20000),
      sharedSources,
    };
  }, [profile, goals, gratitude, dialogues, prayers, testimonies, books]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      authReady,
      user,
      loadingData,
      profile,
      theme,
      toggleTheme,
      updateProfileSettings,
      signIn,
      signOut,
      refreshAll,
      toast,
      showToast,
      goals,
      gratitude,
      dialogues,
      prayers,
      testimonies,
      books,
      conversations,
      bibles,
      bibleNotes,
      sermons,
      sermonNotes,
      meditations,
      saveGoal,
      updateGoalProgress,
      removeGoal,
      saveGratitude,
      removeGratitude,
      saveDialogue,
      updateDialogueAiReflection,
      removeDialogue,
      savePrayer,
      markPrayerAnswered,
      removePrayer,
      saveTestimony,
      removeTestimony,
      createBookMeta,
      updateBookProgress,
      updateBookDetails,
      toggleBookFavorite,
      removeBook,
      loadBookAnnotations,
      addBookAnnotation,
      removeBookAnnotation,
      loadBookAnalyses,
      addBookAnalysis,
      removeBookAnalysis,
      createConversation,
      renameConversation,
      removeConversation,
      loadMessages,
      addMessage,
      createBibleMeta,
      updateBiblePosition,
      toggleBibleFavorite,
      removeBible,
      addBibleNote,
      removeBibleNote,
      saveSermon,
      updateSermonStatus,
      updateSermonAiSuggestions,
      removeSermon,
      saveSermonNote,
      updateSermonNoteAiSummary,
      removeSermonNote,
      saveMeditation,
      updateMeditationAiGuide,
      removeMeditation,
      buildAuthorizedAiContext,
    }),
    [
      authReady,
      user,
      loadingData,
      profile,
      theme,
      toggleTheme,
      updateProfileSettings,
      signIn,
      signOut,
      refreshAll,
      toast,
      showToast,
      goals,
      gratitude,
      dialogues,
      prayers,
      testimonies,
      books,
      conversations,
      bibles,
      bibleNotes,
      sermons,
      sermonNotes,
      meditations,
      saveGoal,
      updateGoalProgress,
      removeGoal,
      saveGratitude,
      removeGratitude,
      saveDialogue,
      updateDialogueAiReflection,
      removeDialogue,
      savePrayer,
      markPrayerAnswered,
      removePrayer,
      saveTestimony,
      removeTestimony,
      createBookMeta,
      updateBookProgress,
      updateBookDetails,
      toggleBookFavorite,
      removeBook,
      loadBookAnnotations,
      addBookAnnotation,
      removeBookAnnotation,
      loadBookAnalyses,
      addBookAnalysis,
      removeBookAnalysis,
      createConversation,
      renameConversation,
      removeConversation,
      loadMessages,
      addMessage,
      createBibleMeta,
      updateBiblePosition,
      toggleBibleFavorite,
      removeBible,
      addBibleNote,
      removeBibleNote,
      saveSermon,
      updateSermonStatus,
      updateSermonAiSuggestions,
      removeSermon,
      saveSermonNote,
      updateSermonNoteAiSummary,
      removeSermonNote,
      saveMeditation,
      updateMeditationAiGuide,
      removeMeditation,
      buildAuthorizedAiContext,
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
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
  signInWithGoogle,
  signOutUser,
  testConnection,
} from '../lib/firebase';
import {
  applyLocalWorkspaceExtras,
  createDefaultLocalProfile,
  loadLocalBookAnalyses,
  loadLocalBookAnnotations,
  loadLocalMessages,
  loadLocalWorkspaceExtras,
  loadLocalWorkspaceSnapshot,
  saveLocalBookAnalyses,
  saveLocalBookAnnotations,
  saveLocalCollection,
  saveLocalMessages,
  type LocalWorkspaceSnapshot,
} from '../lib/localStore';
import {
  LOCAL_EXTRAS_MUTATED_EVENT,
  notifyExtrasUpdated,
  suppressExtraMutationEvents,
} from '../lib/extrasEvents';
import {
  createCloudExtrasTracker,
  pullExtrasFromCloud,
  pushExtrasToCloud,
} from '../lib/extrasSync';
import { loadReadingPlanProgress, saveReadingPlanProgress } from '../lib/readingPlans';
import { mergeReadingPlanProgress, pullReadingPlansFromCloud } from '../lib/readingPlanSync';
import type { ParsedBackupData } from '../lib/exportData';
import {
  activateCloudflareLicense,
  fetchCloudflareQuota,
  getCloudflareCloudUrl,
  getCloudflareLicenseUrl,
  getCloudflareProductId,
  loadSavedCloudflareLicense,
  pullCloudflareSync,
  pushCloudflareSync,
  saveCloudflareLicense,
  setCloudflareCloudUrl,
  setCloudflareLicenseUrl,
  setCloudflareProductId,
  startCloudflareTrial,
  verifyCloudflareStatus,
  type CloudflareQuotaInfo,
} from '../lib/cloudflare';
import { generateDocId, GOAL_CATEGORIES, PRAYER_STATUS_LABELS, todayIso } from '../lib/constants';
import { deleteEpubFile } from '../lib/epub';
import { deleteBibleData } from '../lib/bible';
import { deleteAudioBlob } from '../lib/audio';
import { applyCustomThemeVars, loadCustomThemePrefs } from '../lib/themePrefs';
import type {
  Affirmation,
  AiConversation,
  AiMessage,
  AppThemeId,
  BibleVerseAnnotation,
  BibleVersionMeta,
  BookAnalysis,
  BookAnnotation,
  BookMetadata,
  CloudflareLicenseState,
  DivineInstruction,
  GoalCategory,
  GratitudeEntry,
  MeditationSession,
  PrayerRequest,
  Sermon,
  SermonNote,
  SermonStatus,
  SpiritualGoal,
  SyncMode,
  Testimony,
  TwoWayDialogue,
  UserProfile,
} from '../lib/types';

const APP_THEME_KEY = 'ese_app_theme';
const SYNC_MODE_KEY = 'ese_sync_mode';
const LAST_SYNC_KEY = 'ese_last_synced_at';
const LAST_LIGHT_KEY = 'ese_last_light_theme';
const LAST_DARK_KEY = 'ese_last_dark_theme';

const VALID_THEMES: AppThemeId[] = ['alabaster', 'ivory', 'sage', 'night', 'obsidian'];

function isDarkAppTheme(t: AppThemeId): boolean {
  return t === 'night' || t === 'obsidian';
}

function readInitialAppTheme(): AppThemeId {
  try {
    const saved = localStorage.getItem(APP_THEME_KEY) as AppThemeId | null;
    if (saved && VALID_THEMES.includes(saved)) return saved;
    const legacy = localStorage.getItem('ese_theme');
    if (legacy === 'dark') return 'night';
  } catch {
    // ignore storage errors
  }
  return 'alabaster';
}

function readInitialSyncMode(): SyncMode {
  try {
    const saved = localStorage.getItem(SYNC_MODE_KEY) as SyncMode | null;
    if (saved === 'local' || saved === 'firebase' || saved === 'cloudflare') return saved;
  } catch {
    // ignore
  }
  return 'local';
}

function readInitialLastSynced(): string | null {
  try {
    return localStorage.getItem(LAST_SYNC_KEY);
  } catch {
    return null;
  }
}

function yesterdayIso(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function normalizeAffirmationForToday(a: Affirmation, today = todayIso()): Affirmation {
  if (a.todayDate === today) return a;
  return {
    ...a,
    todayDate: today,
    todayCount: 0,
  };
}

interface WorkspaceContextValue {
  authReady: boolean;
  user: User | null;
  loadingData: boolean;
  profile: UserProfile | null;
  theme: 'light' | 'dark';
  appTheme: AppThemeId;
  setAppTheme: (next: AppThemeId) => void;
  toggleTheme: () => void;
  syncMode: SyncMode;
  setSyncMode: (mode: SyncMode) => void;
  cfWorkerUrl: string;
  setCfWorkerUrlState: (url: string) => void;
  cfLicenseUrl: string;
  setCfLicenseUrlState: (url: string) => void;
  cfCloudUrl: string;
  setCfCloudUrlState: (url: string) => void;
  cfProductId: string;
  setCfProductIdState: (pid: string) => void;
  cfLicense: CloudflareLicenseState | null;
  cfSyncBusy: boolean;
  cfQuota: CloudflareQuotaInfo | null;
  cfConflict: { remoteRevision: number; remoteSnapshot: Partial<LocalWorkspaceSnapshot> | null; updatedAt: string } | null;
  lastSyncedAt: string | null;
  startCfTrial: (licenseUrl: string, productId?: string) => Promise<void>;
  activateCfLicense: (licenseUrl: string, code: string, productId?: string) => Promise<void>;
  verifyCfStatus: () => Promise<void>;
  refreshCfQuota: () => Promise<void>;
  clearCfLicense: () => void;
  pushToCloudflare: (overrideExpectedRevision?: number) => Promise<void>;
  pullFromCloudflare: () => Promise<void>;
  resolveCfConflictUseRemote: () => void;
  resolveCfConflictForceLocal: () => Promise<void>;
  dismissCfConflict: () => void;
  updateProfileSettings: (patch: Partial<UserProfile>) => Promise<void>;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshAll: () => Promise<void>;
  toast: string | null;
  showToast: (msg: string) => void;

  goals: SpiritualGoal[];
  gratitude: GratitudeEntry[];
  dialogues: TwoWayDialogue[];
  divineInstructions: DivineInstruction[];
  prayers: PrayerRequest[];
  testimonies: Testimony[];
  books: BookMetadata[];
  conversations: AiConversation[];
  bibles: BibleVersionMeta[];
  bibleNotes: BibleVerseAnnotation[];
  sermons: Sermon[];
  sermonNotes: SermonNote[];
  meditations: MeditationSession[];
  affirmations: Affirmation[];

  saveGoal: (data: Omit<SpiritualGoal, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<string>;
  updateGoalProgress: (goal: SpiritualGoal, nextValue: number) => Promise<void>;
  removeGoal: (goalId: string) => Promise<void>;

  saveGratitude: (data: Omit<GratitudeEntry, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<string>;
  removeGratitude: (entryId: string) => Promise<void>;

  saveDialogue: (data: Omit<TwoWayDialogue, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<string>;
  updateDialogueAiReflection: (dialogueId: string, aiReflection: string) => Promise<void>;
  removeDialogue: (dialogueId: string) => Promise<void>;

  saveDivineInstruction: (data: Omit<DivineInstruction, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<string>;
  removeDivineInstruction: (instructionId: string) => Promise<void>;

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

  saveAffirmation: (
    data: Omit<Affirmation, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<string>;
  incrementAffirmation: (affirmationId: string) => Promise<void>;
  resetAffirmationToday: (affirmationId: string) => Promise<void>;
  toggleAffirmationFavorite: (affirmation: Affirmation) => Promise<void>;
  removeAffirmation: (affirmationId: string) => Promise<void>;

  restoreWorkspaceBackup: (backup: ParsedBackupData, mode: 'merge' | 'replace') => Promise<void>;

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
  const initialSnap = useMemo(() => loadLocalWorkspaceSnapshot(), []);
  const [appTheme, setAppThemeState] = useState<AppThemeId>(() => readInitialAppTheme());
  const theme: 'light' | 'dark' = isDarkAppTheme(appTheme) ? 'dark' : 'light';

  const [syncMode, setSyncModeState] = useState<SyncMode>(() => readInitialSyncMode());
  const [cfLicenseUrl, setCfLicenseUrlState] = useState<string>(() => getCloudflareLicenseUrl());
  const [cfCloudUrl, setCfCloudUrlState] = useState<string>(() => getCloudflareCloudUrl());
  const [cfProductId, setCfProductIdState] = useState<string>(() => getCloudflareProductId());
  const cfWorkerUrl = cfCloudUrl;
  const [cfLicense, setCfLicense] = useState<CloudflareLicenseState | null>(() => loadSavedCloudflareLicense());
  const [cfSyncBusy, setCfSyncBusy] = useState(false);
  const [cfQuota, setCfQuota] = useState<CloudflareQuotaInfo | null>(null);
  const [cfConflict, setCfConflict] = useState<{
    remoteRevision: number;
    remoteSnapshot: Partial<LocalWorkspaceSnapshot> | null;
    updatedAt: string;
  } | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => readInitialLastSynced());

  const [authReady, setAuthReady] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(
    () => initialSnap.profile || createDefaultLocalProfile(readInitialAppTheme())
  );
  const [toast, setToast] = useState<string | null>(null);

  const [goals, setGoals] = useState<SpiritualGoal[]>(() => sortByDateDesc(initialSnap.goals));
  const [gratitude, setGratitude] = useState<GratitudeEntry[]>(() => sortByDateDesc(initialSnap.gratitude));
  const [dialogues, setDialogues] = useState<TwoWayDialogue[]>(() => sortByDateDesc(initialSnap.dialogues));
  const [divineInstructions, setDivineInstructions] = useState<DivineInstruction[]>(() =>
    sortByDateDesc(initialSnap.divineInstructions || [])
  );
  const [prayers, setPrayers] = useState<PrayerRequest[]>(() => sortByDateDesc(initialSnap.prayers));
  const [testimonies, setTestimonies] = useState<Testimony[]>(() => sortByDateDesc(initialSnap.testimonies));
  const [books, setBooks] = useState<BookMetadata[]>(() => sortByDateDesc(initialSnap.books));
  const [conversations, setConversations] = useState<AiConversation[]>(() => sortByDateDesc(initialSnap.conversations));
  const [bibles, setBibles] = useState<BibleVersionMeta[]>(() => sortByDateDesc(initialSnap.bibles));
  const [bibleNotes, setBibleNotes] = useState<BibleVerseAnnotation[]>(() => sortByDateDesc(initialSnap.bibleNotes));
  const [sermons, setSermons] = useState<Sermon[]>(() => sortByDateDesc(initialSnap.sermons));
  const [sermonNotes, setSermonNotes] = useState<SermonNote[]>(() => sortByDateDesc(initialSnap.sermonNotes));
  const [meditations, setMeditations] = useState<MeditationSession[]>(() => sortByDateDesc(initialSnap.meditations));
  const [affirmations, setAffirmations] = useState<Affirmation[]>(() =>
    sortByDateDesc(initialSnap.affirmations.map((a) => normalizeAffirmationForToday(a)))
  );

  const hydratedRef = useRef(false);
  const cloudExtrasTrackerRef = useRef(createCloudExtrasTracker());

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // Apply theme attribute and `.dark` class on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', appTheme);
    if (isDarkAppTheme(appTheme)) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    applyCustomThemeVars(loadCustomThemePrefs(), isDarkAppTheme(appTheme));
    try {
      localStorage.setItem(APP_THEME_KEY, appTheme);
      localStorage.setItem('ese_theme', isDarkAppTheme(appTheme) ? 'dark' : 'light');
      if (isDarkAppTheme(appTheme)) {
        localStorage.setItem(LAST_DARK_KEY, appTheme);
      } else {
        localStorage.setItem(LAST_LIGHT_KEY, appTheme);
      }
    } catch {
      // ignore
    }
  }, [appTheme]);

  // Persist local metadata collections automatically (offline-first)
  useEffect(() => {
    if (!hydratedRef.current) {
      hydratedRef.current = true;
      return;
    }
    saveLocalCollection('profile', profile);
  }, [profile]);
  useEffect(() => { saveLocalCollection('goals', goals); }, [goals]);
  useEffect(() => { saveLocalCollection('gratitude', gratitude); }, [gratitude]);
  useEffect(() => { saveLocalCollection('dialogues', dialogues); }, [dialogues]);
  useEffect(() => { saveLocalCollection('divineInstructions', divineInstructions); }, [divineInstructions]);
  useEffect(() => { saveLocalCollection('prayers', prayers); }, [prayers]);
  useEffect(() => { saveLocalCollection('testimonies', testimonies); }, [testimonies]);
  useEffect(() => { saveLocalCollection('books', books); }, [books]);
  useEffect(() => { saveLocalCollection('conversations', conversations); }, [conversations]);
  useEffect(() => { saveLocalCollection('bibles', bibles); }, [bibles]);
  useEffect(() => { saveLocalCollection('bibleNotes', bibleNotes); }, [bibleNotes]);
  useEffect(() => { saveLocalCollection('sermons', sermons); }, [sermons]);
  useEffect(() => { saveLocalCollection('sermonNotes', sermonNotes); }, [sermonNotes]);
  useEffect(() => { saveLocalCollection('meditations', meditations); }, [meditations]);
  useEffect(() => { saveLocalCollection('affirmations', affirmations); }, [affirmations]);

  const ownerId = user?.uid || 'local';
  const useFirebaseRemote = syncMode === 'firebase' && Boolean(user);

  const safeCloudOp = useCallback(async (label: string, fn: () => Promise<void>) => {
    if (!useFirebaseRemote) return;
    try {
      await fn();
    } catch (err) {
      console.warn(`[Firebase sync offline/skipped: ${label}]`, err);
    }
  }, [useFirebaseRemote]);

  // Persist sync mode
  const setSyncMode = useCallback((mode: SyncMode) => {
    setSyncModeState(mode);
    try {
      localStorage.setItem(SYNC_MODE_KEY, mode);
    } catch {
      // ignore
    }
  }, []);

  const setCfLicenseUrlPersisted = useCallback((url: string) => {
    const clean = url.trim().replace(/\/+$/, '');
    setCfLicenseUrlState(clean);
    setCloudflareLicenseUrl(clean);
  }, []);

  const setCfCloudUrlPersisted = useCallback((url: string) => {
    const clean = url.trim().replace(/\/+$/, '');
    setCfCloudUrlState(clean);
    setCloudflareCloudUrl(clean);
  }, []);

  const setCfProductIdPersisted = useCallback((pid: string) => {
    const clean = pid.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 40);
    setCfProductIdState(clean);
    setCloudflareProductId(clean);
  }, []);

  const setCfWorkerUrlPersisted = setCfCloudUrlPersisted;

  const saveLastSynced = useCallback((iso: string) => {
    setLastSyncedAt(iso);
    try {
      localStorage.setItem(LAST_SYNC_KEY, iso);
    } catch {
      // ignore
    }
  }, []);

  // Optional startup connectivity test only when Firebase sync is active
  useEffect(() => {
    if (syncMode === 'firebase' && navigator.onLine) {
      testConnection();
    }
  }, [syncMode]);

  const loadUserWorkspaceFromFirebase = useCallback(async (currentUser: User) => {
    if (!navigator.onLine) return;
    const uid = currentUser.uid;
    setLoadingData(true);
    try {
      const profileRef = doc(db, 'users', uid);
      let nextProfile: UserProfile | null = null;
      const snap = await getDoc(profileRef);
      if (snap.exists()) {
        nextProfile = snap.data() as UserProfile;
        if (nextProfile.appTheme && VALID_THEMES.includes(nextProfile.appTheme)) {
          setAppThemeState(nextProfile.appTheme);
        } else if (nextProfile.theme === 'dark' || nextProfile.theme === 'light') {
          setAppThemeState(nextProfile.theme === 'dark' ? 'night' : 'alabaster');
        }
      } else {
        const displayName =
          (currentUser.displayName || currentUser.email?.split('@')[0] || 'Voyageur')
            .trim()
            .slice(0, 120) || 'Voyageur';
        const initial: Record<string, unknown> = {
          uid,
          displayName,
          theme: isDarkAppTheme(appTheme) ? 'dark' : 'light',
          appTheme,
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
          aiAccessDivineInstructions: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(profileRef, initial).catch(() => {});
        nextProfile = createDefaultLocalProfile(appTheme);
        nextProfile.uid = uid;
        nextProfile.displayName = displayName;
      }
      if (nextProfile) setProfile(nextProfile);

      const fetchCol = async <T,>(sub: string): Promise<T[] | null> => {
        try {
          const q = query(collection(db, `users/${uid}/${sub}`), where('ownerId', '==', uid), limit(200));
          const res = await getDocs(q);
          return res.docs.map((d) => ({ id: d.id, ...d.data() } as T));
        } catch (err) {
          console.warn(`[Firebase fetch skipped: ${sub}]`, err);
          return null;
        }
      };

      const [
        gList, grList, dList, diList, pList, tList, bList, cList, biList, bnList, sList, snList, mList, aList,
        cloudExtras, cloudReadingPlans,
      ] = await Promise.all([
        fetchCol<SpiritualGoal>('goals'),
        fetchCol<GratitudeEntry>('gratitude'),
        fetchCol<TwoWayDialogue>('dialogues'),
        fetchCol<DivineInstruction>('divineInstructions'),
        fetchCol<PrayerRequest>('prayers'),
        fetchCol<Testimony>('testimonies'),
        fetchCol<BookMetadata>('books'),
        fetchCol<AiConversation>('conversations'),
        fetchCol<BibleVersionMeta>('bibles'),
        fetchCol<BibleVerseAnnotation>('bibleNotes'),
        fetchCol<Sermon>('sermons'),
        fetchCol<SermonNote>('sermonNotes'),
        fetchCol<MeditationSession>('meditations'),
        fetchCol<Affirmation>('affirmations'),
        pullExtrasFromCloud(uid, cloudExtrasTrackerRef.current),
        pullReadingPlansFromCloud(uid),
      ]);

      // Merge remote collections without wiping existing local-only data when remote is empty
      const mergeById = <T extends { id: string }>(local: T[], remote: T[] | null): T[] => {
        if (!remote) return local;
        const map = new Map<string, T>();
        for (const item of local) map.set(item.id, item);
        for (const item of remote) map.set(item.id, item);
        return Array.from(map.values());
      };

      setGoals((prev) => sortByDateDesc(mergeById(prev, gList)));
      setGratitude((prev) => sortByDateDesc(mergeById(prev, grList)));
      setDialogues((prev) => sortByDateDesc(mergeById(prev, dList)));
      setDivineInstructions((prev) => sortByDateDesc(mergeById(prev, diList)));
      setPrayers((prev) => sortByDateDesc(mergeById(prev, pList)));
      setTestimonies((prev) => sortByDateDesc(mergeById(prev, tList)));
      setBooks((prev) => sortByDateDesc(mergeById(prev, bList)));
      setConversations((prev) => sortByDateDesc(mergeById(prev, cList)));
      setBibles((prev) => sortByDateDesc(mergeById(prev, biList)));
      setBibleNotes((prev) => sortByDateDesc(mergeById(prev, bnList)));
      setSermons((prev) => sortByDateDesc(mergeById(prev, sList)));
      setSermonNotes((prev) => sortByDateDesc(mergeById(prev, snList)));
      setMeditations((prev) => sortByDateDesc(mergeById(prev, mList)));
      setAffirmations((prev) =>
        sortByDateDesc(mergeById(prev, aList).map((a) => normalizeAffirmationForToday(a)))
      );

      if (cloudExtras) {
        applyLocalWorkspaceExtras(cloudExtras, 'merge');
      }
      if (cloudReadingPlans) {
        const mergedProg = mergeReadingPlanProgress(loadReadingPlanProgress(), cloudReadingPlans);
        suppressExtraMutationEvents(() => saveReadingPlanProgress(mergedProg));
        notifyExtrasUpdated();
      }
      saveLastSynced(new Date().toISOString());
    } catch (err) {
      console.warn('Cloud sync unavailable, keeping local workspace:', err);
    } finally {
      setLoadingData(false);
    }
  }, [appTheme, saveLastSynced]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
      if (fbUser && syncMode === 'firebase') {
        loadUserWorkspaceFromFirebase(fbUser);
      }
    });
    return unsubscribe;
  }, [syncMode, loadUserWorkspaceFromFirebase]);

  useEffect(() => {
    if (!useFirebaseRemote || !user) return;
    let timer: number | null = null;
    const handleExtrasMutated = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void pushExtrasToCloud(
          user.uid,
          loadLocalWorkspaceExtras(),
          cloudExtrasTrackerRef.current
        ).then(() => {
          saveLastSynced(new Date().toISOString());
        });
      }, 700);
    };
    window.addEventListener(LOCAL_EXTRAS_MUTATED_EVENT, handleExtrasMutated);
    return () => {
      window.removeEventListener(LOCAL_EXTRAS_MUTATED_EVENT, handleExtrasMutated);
      if (timer) window.clearTimeout(timer);
    };
  }, [useFirebaseRemote, user, saveLastSynced]);

  const applySnapshot = useCallback((snap: Partial<LocalWorkspaceSnapshot>) => {
    if (snap.profile) setProfile(snap.profile);
    if (Array.isArray(snap.goals)) setGoals(sortByDateDesc(snap.goals));
    if (Array.isArray(snap.gratitude)) setGratitude(sortByDateDesc(snap.gratitude));
    if (Array.isArray(snap.dialogues)) setDialogues(sortByDateDesc(snap.dialogues));
    if (Array.isArray(snap.divineInstructions)) setDivineInstructions(sortByDateDesc(snap.divineInstructions));
    if (Array.isArray(snap.prayers)) setPrayers(sortByDateDesc(snap.prayers));
    if (Array.isArray(snap.testimonies)) setTestimonies(sortByDateDesc(snap.testimonies));
    if (Array.isArray(snap.books)) setBooks(sortByDateDesc(snap.books));
    if (Array.isArray(snap.conversations)) setConversations(sortByDateDesc(snap.conversations));
    if (Array.isArray(snap.bibles)) setBibles(sortByDateDesc(snap.bibles));
    if (Array.isArray(snap.bibleNotes)) setBibleNotes(sortByDateDesc(snap.bibleNotes));
    if (Array.isArray(snap.sermons)) setSermons(sortByDateDesc(snap.sermons));
    if (Array.isArray(snap.sermonNotes)) setSermonNotes(sortByDateDesc(snap.sermonNotes));
    if (Array.isArray(snap.meditations)) setMeditations(sortByDateDesc(snap.meditations));
    if (Array.isArray(snap.affirmations)) {
      setAffirmations(sortByDateDesc(snap.affirmations.map((a) => normalizeAffirmationForToday(a))));
    }
    if (snap.extras && typeof snap.extras === 'object') {
      applyLocalWorkspaceExtras(snap.extras, 'replace');
    }
  }, []);

  const refreshAll = useCallback(async () => {
    if (syncMode === 'firebase' && user) {
      await loadUserWorkspaceFromFirebase(user);
      showToast('Synchronisation Firebase terminée.');
    } else if (syncMode === 'cloudflare' && cfLicense?.token && cfLicenseUrl) {
      setCfSyncBusy(true);
      try {
        const res = await pullCloudflareSync(cfLicenseUrl, cfLicense);
        setCfLicense(res.license);
        if (res.snapshot) {
          applySnapshot(res.snapshot);
        }
        saveLastSynced(res.syncedAt);
        showToast('Synchronisation Cloudflare terminée.');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Synchronisation impossible.');
      } finally {
        setCfSyncBusy(false);
      }
    } else {
      showToast('Mode hors ligne actif — données enregistrées localement.');
    }
  }, [syncMode, user, cfLicense, cfLicenseUrl, applySnapshot, loadUserWorkspaceFromFirebase, saveLastSynced, showToast]);

  const buildSnapshot = useCallback((): LocalWorkspaceSnapshot => ({
    profile,
    goals,
    gratitude,
    dialogues,
    divineInstructions,
    prayers,
    testimonies,
    books,
    conversations,
    bibles,
    bibleNotes,
    sermons,
    sermonNotes,
    meditations,
    affirmations,
    extras: loadLocalWorkspaceExtras(),
  }), [
    profile, goals, gratitude, dialogues, divineInstructions, prayers, testimonies,
    books, conversations, bibles, bibleNotes, sermons, sermonNotes, meditations, affirmations,
  ]);

  // --- CLOUDFLARE APPFORGE V3 LICENSE & SYNC ---
  const startCfTrial = useCallback(
    async (licenseUrl: string, productId?: string) => {
      setCfSyncBusy(true);
      try {
        const state = await startCloudflareTrial(licenseUrl, productId || cfProductId);
        setCfLicenseUrlState(licenseUrl.trim().replace(/\/+$/, ''));
        if (state.productId) setCfProductIdState(state.productId);
        setCfLicense(state);
        setCfConflict(null);
        setSyncMode('cloudflare');
        showToast('Essai 7 jours activé via AppForge V3.');
      } finally {
        setCfSyncBusy(false);
      }
    },
    [cfProductId, setSyncMode, showToast]
  );

  const activateCfLicense = useCallback(
    async (licenseUrl: string, code: string, productId?: string) => {
      setCfSyncBusy(true);
      try {
        const state = await activateCloudflareLicense(licenseUrl, code, productId || cfProductId);
        setCfLicenseUrlState(licenseUrl.trim().replace(/\/+$/, ''));
        if (state.productId) setCfProductIdState(state.productId);
        setCfLicense(state);
        setCfConflict(null);
        setSyncMode('cloudflare');
        showToast('Licence AppForge V3 activée.');
      } finally {
        setCfSyncBusy(false);
      }
    },
    [cfProductId, setSyncMode, showToast]
  );

  const verifyCfStatus = useCallback(async () => {
    if (!cfLicenseUrl || !cfLicense?.token) {
      throw new Error('Aucune licence ou essai actif.');
    }
    setCfSyncBusy(true);
    try {
      const updated = await verifyCloudflareStatus(cfLicenseUrl, cfLicense);
      setCfLicense(updated);
      showToast(updated.active ? 'Licence active et vérifiée.' : 'Licence expirée ou inactive.');
    } finally {
      setCfSyncBusy(false);
    }
  }, [cfLicenseUrl, cfLicense, showToast]);

  const refreshCfQuota = useCallback(async () => {
    if (!cfLicenseUrl || !cfLicense?.token) {
      throw new Error('Activez d’abord une licence ou un essai.');
    }
    setCfSyncBusy(true);
    try {
      const { quota, license: updated } = await fetchCloudflareQuota(cfLicenseUrl, cfLicense);
      setCfLicense(updated);
      setCfQuota(quota);
      showToast('Quota Cloud actualisé.');
    } finally {
      setCfSyncBusy(false);
    }
  }, [cfLicenseUrl, cfLicense, showToast]);

  const clearCfLicense = useCallback(() => {
    saveCloudflareLicense(null);
    setCfLicense(null);
    setCfQuota(null);
    setCfConflict(null);
    if (syncMode === 'cloudflare') {
      setSyncMode('local');
    }
    showToast('Licence retirée de cet appareil.');
  }, [syncMode, setSyncMode, showToast]);

  const pushToCloudflare = useCallback(
    async (overrideExpectedRevision?: number) => {
      if (!cfLicenseUrl || !cfLicense?.token) {
        throw new Error('Activez d’abord votre licence ou essai Cloudflare.');
      }
      setCfSyncBusy(true);
      try {
        const res = await pushCloudflareSync(
          cfLicenseUrl,
          cfLicense,
          buildSnapshot(),
          overrideExpectedRevision
        );
        setCfLicense(res.license);
        if (res.conflict) {
          setCfConflict({
            remoteRevision: res.revision,
            remoteSnapshot: res.remoteSnapshot || null,
            updatedAt: res.syncedAt,
          });
          showToast('Conflit de version détecté (409). Choisissez la version à conserver.');
          return;
        }
        setCfConflict(null);
        saveLastSynced(res.syncedAt);
        showToast(`Sauvegarde envoyée (révision ${res.revision}).`);
      } finally {
        setCfSyncBusy(false);
      }
    },
    [cfLicenseUrl, cfLicense, buildSnapshot, saveLastSynced, showToast]
  );

  const pullFromCloudflare = useCallback(async () => {
    if (!cfLicenseUrl || !cfLicense?.token) {
      throw new Error('Activez d’abord votre licence ou essai Cloudflare.');
    }
    setCfSyncBusy(true);
    try {
      const res = await pullCloudflareSync(cfLicenseUrl, cfLicense);
      setCfLicense(res.license);
      setCfConflict(null);
      if (res.snapshot) {
        applySnapshot(res.snapshot);
        saveLastSynced(res.syncedAt);
        showToast(`Données récupérées (révision ${res.revision}).`);
      } else {
        showToast('Aucune sauvegarde distante trouvée sur ce compte.');
      }
    } finally {
      setCfSyncBusy(false);
    }
  }, [cfLicenseUrl, cfLicense, applySnapshot, saveLastSynced, showToast]);

  const resolveCfConflictUseRemote = useCallback(() => {
    if (!cfConflict) return;
    if (cfConflict.remoteSnapshot) {
      applySnapshot(cfConflict.remoteSnapshot);
    }
    saveLastSynced(cfConflict.updatedAt);
    if (cfLicense) {
      const updated = { ...cfLicense, revision: cfConflict.remoteRevision };
      saveCloudflareLicense(updated);
      setCfLicense(updated);
    }
    setCfConflict(null);
    showToast(`Version Cloud (rév. ${cfConflict.remoteRevision}) appliquée.`);
  }, [cfConflict, cfLicense, applySnapshot, saveLastSynced, showToast]);

  const resolveCfConflictForceLocal = useCallback(async () => {
    if (!cfConflict) return;
    await pushToCloudflare(cfConflict.remoteRevision);
  }, [cfConflict, pushToCloudflare]);

  const dismissCfConflict = useCallback(() => setCfConflict(null), []);

  // --- PROFILE & THEMES ---
  const updateProfileSettings = useCallback(
    async (patch: Partial<UserProfile>) => {
      const sanitizedPatch: Record<string, unknown> = cleanPayload({
        displayName:
          typeof patch.displayName === 'string' && patch.displayName.trim().length > 0
            ? patch.displayName.trim().slice(0, 120)
            : undefined,
        theme: patch.theme === 'light' || patch.theme === 'dark' ? patch.theme : undefined,
        appTheme:
          patch.appTheme && VALID_THEMES.includes(patch.appTheme) ? patch.appTheme : undefined,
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
        aiAccessGratitude: typeof patch.aiAccessGratitude === 'boolean' ? patch.aiAccessGratitude : undefined,
        aiAccessDialogues: typeof patch.aiAccessDialogues === 'boolean' ? patch.aiAccessDialogues : undefined,
        aiAccessPrayers: typeof patch.aiAccessPrayers === 'boolean' ? patch.aiAccessPrayers : undefined,
        aiAccessTestimonies: typeof patch.aiAccessTestimonies === 'boolean' ? patch.aiAccessTestimonies : undefined,
        aiAccessBooks: typeof patch.aiAccessBooks === 'boolean' ? patch.aiAccessBooks : undefined,
        aiAccessDivineInstructions:
          typeof patch.aiAccessDivineInstructions === 'boolean' ? patch.aiAccessDivineInstructions : undefined,
      });

      if (Object.keys(sanitizedPatch).length === 0) return;

      const localPatch = sanitizedPatch as Partial<UserProfile>;
      setProfile((prev) => ({ ...(prev || createDefaultLocalProfile(appTheme)), ...localPatch }));

      await safeCloudOp('profile', async () => {
        if (!user) return;
        const profileRef = doc(db, `users/${user.uid}`);
        const snap = await getDoc(profileRef);
        if (!snap.exists()) {
          await setDoc(profileRef, {
            uid: user.uid,
            displayName: profile?.displayName || 'Voyageur',
            theme,
            appTheme,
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
            aiAccessDivineInstructions: false,
            ...sanitizedPatch,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(profileRef, { ...sanitizedPatch, updatedAt: serverTimestamp() });
        }
      });
    },
    [appTheme, profile?.displayName, safeCloudOp, theme, user]
  );

  const setAppTheme = useCallback(
    (next: AppThemeId) => {
      if (!VALID_THEMES.includes(next)) return;
      setAppThemeState(next);
      const isDark = isDarkAppTheme(next);
      updateProfileSettings({
        appTheme: next,
        theme: isDark ? 'dark' : 'light',
      }).catch(() => {});
    },
    [updateProfileSettings]
  );

  const toggleTheme = useCallback(() => {
    let next: AppThemeId;
    if (isDarkAppTheme(appTheme)) {
      const savedLight = localStorage.getItem(LAST_LIGHT_KEY) as AppThemeId | null;
      next = savedLight && VALID_THEMES.includes(savedLight) && !isDarkAppTheme(savedLight) ? savedLight : 'alabaster';
    } else {
      const savedDark = localStorage.getItem(LAST_DARK_KEY) as AppThemeId | null;
      next = savedDark && VALID_THEMES.includes(savedDark) && isDarkAppTheme(savedDark) ? savedDark : 'night';
    }
    setAppTheme(next);
  }, [appTheme, setAppTheme]);

  const signIn = useCallback(async () => {
    const logged = await signInWithGoogle();
    if (logged?.user) {
      setSyncMode('firebase');
      await loadUserWorkspaceFromFirebase(logged.user);
    }
  }, [setSyncMode, loadUserWorkspaceFromFirebase]);

  const signOut = useCallback(async () => {
    await signOutUser();
    setSyncMode('local');
    showToast('Déconnecté — vos données locales restent disponibles.');
  }, [setSyncMode, showToast]);

  // --- GOALS ---
  const saveGoal = useCallback(
    async (data: Omit<SpiritualGoal, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
      const id = existingId || generateDocId('goal');
      const nowIso = new Date().toISOString();
      const entry: SpiritualGoal = { ...data, id, ownerId, updatedAt: nowIso };
      if (existingId) {
        setGoals((prev) => sortByDateDesc(prev.map((g) => (g.id === id ? { ...g, ...entry } : g))));
      } else {
        setGoals((prev) => [{ ...entry, createdAt: nowIso }, ...prev]);
      }
      await safeCloudOp('goal', async () => {
        if (!user) return;
        const path = `users/${user.uid}/goals/${id}`;
        const payload = cleanPayload({
          title: data.title.trim().slice(0, 160),
          category: (data.category || 'bible').trim().slice(0, 60),
          description: (data.description || '').slice(0, 1000),
          targetValue: Math.max(1, Math.min(10000, Number(data.targetValue) || 1)),
          currentValue: Math.max(0, Math.min(10000, Number(data.currentValue) || 0)),
          unit: (data.unit || '').slice(0, 40),
          startDate: (data.startDate || '').slice(0, 10),
          deadline: (data.deadline || '').slice(0, 10),
          reminderTime: (data.reminderTime || '').slice(0, 5),
          status: data.status,
          googleCalendarEnabled:
            typeof data.googleCalendarEnabled === 'boolean' ? data.googleCalendarEnabled : undefined,
          googleCalendarEventId:
            typeof data.googleCalendarEventId === 'string' && data.googleCalendarEventId.trim()
              ? data.googleCalendarEventId.trim().slice(0, 200)
              : undefined,
          updatedAt: serverTimestamp(),
        });
        if (existingId) await updateDoc(doc(db, path), payload);
        else await setDoc(doc(db, path), { ...payload, ownerId: user.uid, createdAt: serverTimestamp() });
      });
      return id;
    },
    [ownerId, safeCloudOp, user]
  );

  const updateGoalProgress = useCallback(
    async (goal: SpiritualGoal, nextValue: number) => {
      const clamped = Math.max(0, Math.min(10000, nextValue));
      const nextStatus = clamped >= goal.targetValue ? 'completed' : 'active';
      setGoals((prev) =>
        prev.map((g) => (g.id === goal.id ? { ...g, currentValue: clamped, status: nextStatus } : g))
      );
      await safeCloudOp('goalProgress', async () => {
        if (!user) return;
        await updateDoc(doc(db, `users/${user.uid}/goals/${goal.id}`), {
          currentValue: clamped,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [safeCloudOp, user]
  );

  const removeGoal = useCallback(
    async (goalId: string) => {
      setGoals((prev) => prev.filter((g) => g.id !== goalId));
      await safeCloudOp('removeGoal', async () => {
        if (!user) return;
        await deleteDoc(doc(db, `users/${user.uid}/goals/${goalId}`));
      });
    },
    [safeCloudOp, user]
  );

  // --- GRATITUDE ---
  const saveGratitude = useCallback(
    async (data: Omit<GratitudeEntry, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
      const id = existingId || generateDocId('grat');
      const nowIso = new Date().toISOString();
      const entry: GratitudeEntry = { ...data, id, ownerId, updatedAt: nowIso };
      if (existingId) {
        setGratitude((prev) => sortByDateDesc(prev.map((g) => (g.id === id ? { ...g, ...entry } : g))));
      } else {
        setGratitude((prev) => sortByDateDesc([{ ...entry, createdAt: nowIso }, ...prev]));
      }
      await safeCloudOp('gratitude', async () => {
        if (!user) return;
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
        if (existingId) await updateDoc(doc(db, path), payload);
        else await setDoc(doc(db, path), { ...payload, ownerId: user.uid, createdAt: serverTimestamp() });
      });
      return id;
    },
    [ownerId, safeCloudOp, user]
  );

  const removeGratitude = useCallback(
    async (entryId: string) => {
      setGratitude((prev) => prev.filter((g) => g.id !== entryId));
      await safeCloudOp('removeGratitude', async () => {
        if (!user) return;
        await deleteDoc(doc(db, `users/${user.uid}/gratitude/${entryId}`));
      });
    },
    [safeCloudOp, user]
  );

  // --- DIALOGUES ---
  const saveDialogue = useCallback(
    async (data: Omit<TwoWayDialogue, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
      const id = existingId || generateDocId('dlg');
      const nowIso = new Date().toISOString();
      const entry: TwoWayDialogue = { ...data, id, ownerId, updatedAt: nowIso };
      if (existingId) {
        setDialogues((prev) => sortByDateDesc(prev.map((d) => (d.id === id ? { ...d, ...entry } : d))));
      } else {
        setDialogues((prev) => sortByDateDesc([{ ...entry, createdAt: nowIso }, ...prev]));
      }
      await safeCloudOp('dialogue', async () => {
        if (!user) return;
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
        if (existingId) await updateDoc(doc(db, path), payload);
        else await setDoc(doc(db, path), { ...payload, ownerId: user.uid, createdAt: serverTimestamp() });
      });
      return id;
    },
    [ownerId, safeCloudOp, user]
  );

  const updateDialogueAiReflection = useCallback(
    async (dialogueId: string, aiReflection: string) => {
      const safe = aiReflection.slice(0, 6000);
      setDialogues((prev) => prev.map((d) => (d.id === dialogueId ? { ...d, aiReflection: safe } : d)));
      await safeCloudOp('dialogueAi', async () => {
        if (!user) return;
        await updateDoc(doc(db, `users/${user.uid}/dialogues/${dialogueId}`), {
          aiReflection: safe,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [safeCloudOp, user]
  );

  const removeDialogue = useCallback(
    async (dialogueId: string) => {
      setDialogues((prev) => prev.filter((d) => d.id !== dialogueId));
      await safeCloudOp('removeDialogue', async () => {
        if (!user) return;
        await deleteDoc(doc(db, `users/${user.uid}/dialogues/${dialogueId}`));
      });
    },
    [safeCloudOp, user]
  );

  // --- DIVINE INSTRUCTIONS ---
  const saveDivineInstruction = useCallback(
    async (data: Omit<DivineInstruction, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
      const id = existingId || generateDocId('dir');
      const nowIso = new Date().toISOString();
      const safeTitle = (data.title || '').trim().slice(0, 160) || 'Instruction divine';
      const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(data.date || '') ? data.date : todayIso();
      const entry: DivineInstruction = {
        ...data,
        title: safeTitle,
        date: safeDate,
        id,
        ownerId,
        updatedAt: nowIso,
      };
      if (existingId) {
        setDivineInstructions((prev) => sortByDateDesc(prev.map((d) => (d.id === id ? { ...d, ...entry } : d))));
      } else {
        setDivineInstructions((prev) => sortByDateDesc([{ ...entry, createdAt: nowIso }, ...prev]));
      }
      await safeCloudOp('divineInstruction', async () => {
        if (!user) return;
        const path = `users/${user.uid}/divineInstructions/${id}`;
        const payload = cleanPayload({
          title: safeTitle,
          date: safeDate,
          source: data.source || 'prayer',
          status: data.status || 'discern',
          instruction: (data.instruction || '').trim().slice(0, 6000) || safeTitle,
          scriptureRef: (data.scriptureRef || '').slice(0, 160),
          confirmation: (data.confirmation || '').slice(0, 3000),
          obedienceSteps: (data.obedienceSteps || '').slice(0, 3000),
          updatedAt: serverTimestamp(),
        });
        if (existingId) await updateDoc(doc(db, path), payload);
        else await setDoc(doc(db, path), { ...payload, ownerId: user.uid, createdAt: serverTimestamp() });
      });
      return id;
    },
    [ownerId, safeCloudOp, user]
  );

  const removeDivineInstruction = useCallback(
    async (instructionId: string) => {
      setDivineInstructions((prev) => prev.filter((d) => d.id !== instructionId));
      await safeCloudOp('removeDivineInstruction', async () => {
        if (!user) return;
        await deleteDoc(doc(db, `users/${user.uid}/divineInstructions/${instructionId}`));
      });
    },
    [safeCloudOp, user]
  );

  // --- PRAYERS ---
  const savePrayer = useCallback(
    async (data: Omit<PrayerRequest, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
      const id = existingId || generateDocId('pray');
      const nowIso = new Date().toISOString();
      const entry: PrayerRequest = { ...data, id, ownerId, updatedAt: nowIso };
      if (existingId) {
        setPrayers((prev) => sortByDateDesc(prev.map((p) => (p.id === id ? { ...p, ...entry } : p))));
      } else {
        setPrayers((prev) => [{ ...entry, createdAt: nowIso }, ...prev]);
      }
      await safeCloudOp('prayer', async () => {
        if (!user) return;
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
          linkedGoalId: (data.linkedGoalId || '').slice(0, 128),
          updatedAt: serverTimestamp(),
        });
        if (existingId) await updateDoc(doc(db, path), payload);
        else await setDoc(doc(db, path), { ...payload, ownerId: user.uid, createdAt: serverTimestamp() });
      });
      return id;
    },
    [ownerId, safeCloudOp, user]
  );

  const markPrayerAnswered = useCallback(
    async (prayerId: string, testimonyId?: string) => {
      const answeredDate = todayIso();
      setPrayers((prev) =>
        prev.map((p) =>
          p.id === prayerId
            ? { ...p, status: 'answered', answeredDate, ...(testimonyId ? { testimonyId } : {}) }
            : p
        )
      );
      await safeCloudOp('prayerAnswered', async () => {
        if (!user) return;
        await updateDoc(
          doc(db, `users/${user.uid}/prayers/${prayerId}`),
          cleanPayload({
            status: 'answered',
            answeredDate,
            testimonyId: testimonyId ? testimonyId.slice(0, 128) : undefined,
            updatedAt: serverTimestamp(),
          })
        );
      });
    },
    [safeCloudOp, user]
  );

  const removePrayer = useCallback(
    async (prayerId: string) => {
      setPrayers((prev) => prev.filter((p) => p.id !== prayerId));
      await safeCloudOp('removePrayer', async () => {
        if (!user) return;
        await deleteDoc(doc(db, `users/${user.uid}/prayers/${prayerId}`));
      });
    },
    [safeCloudOp, user]
  );

  // --- TESTIMONIES ---
  const saveTestimony = useCallback(
    async (data: Omit<Testimony, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
      const id = existingId || generateDocId('test');
      const nowIso = new Date().toISOString();
      const entry: Testimony = { ...data, id, ownerId, updatedAt: nowIso };
      if (existingId) {
        setTestimonies((prev) => sortByDateDesc(prev.map((t) => (t.id === id ? { ...t, ...entry } : t))));
      } else {
        setTestimonies((prev) => sortByDateDesc([{ ...entry, createdAt: nowIso }, ...prev]));
      }
      await safeCloudOp('testimony', async () => {
        if (!user) return;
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
        if (existingId) await updateDoc(doc(db, path), payload);
        else await setDoc(doc(db, path), { ...payload, ownerId: user.uid, createdAt: serverTimestamp() });
      });
      return id;
    },
    [ownerId, safeCloudOp, user]
  );

  const removeTestimony = useCallback(
    async (testimonyId: string) => {
      setTestimonies((prev) => prev.filter((t) => t.id !== testimonyId));
      await safeCloudOp('removeTestimony', async () => {
        if (!user) return;
        await deleteDoc(doc(db, `users/${user.uid}/testimonies/${testimonyId}`));
      });
    },
    [safeCloudOp, user]
  );

  // --- BOOKS ---
  const createBookMeta = useCallback(
    async (data: Omit<BookMetadata, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, customId?: string) => {
      const id = customId || generateDocId('book');
      const nowIso = new Date().toISOString();
      const safeTitle = (data.title || '').trim().slice(0, 240) || 'Livre sans titre';
      const safeAuthor = (data.author || '').trim().slice(0, 160) || 'Auteur inconnu';
      const safeRatio =
        typeof data.lastScrollRatio === 'number' && Number.isFinite(data.lastScrollRatio)
          ? Math.max(0, Math.min(1, data.lastScrollRatio))
          : 0;
      const safeChapterCount = Math.max(1, Math.min(2000, Math.round(data.chapterCount || 1)));
      const safeLastChapter = Math.max(0, Math.min(2000, Math.round(data.lastChapterIndex || 0)));
      const safeProgress = Math.max(0, Math.min(100, Math.round(data.progressPercent || 0)));
      setBooks((prev) => [
        {
          ...data,
          id,
          ownerId,
          title: safeTitle,
          author: safeAuthor,
          chapterCount: safeChapterCount,
          lastChapterIndex: safeLastChapter,
          lastScrollRatio: safeRatio,
          progressPercent: safeProgress,
          updatedAt: nowIso,
          createdAt: nowIso,
        },
        ...prev,
      ]);
      await safeCloudOp('createBook', async () => {
        if (!user) return;
        await setDoc(
          doc(db, `users/${user.uid}/books/${id}`),
          cleanPayload({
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
          })
        );
      });
      return id;
    },
    [ownerId, safeCloudOp, user]
  );

  const updateBookProgress = useCallback(
    async (bookId: string, chapterIndex: number, scrollRatio: number, progressPercent: number) => {
      const chIdx = Math.max(0, Math.min(2000, Math.round(chapterIndex)));
      const ratio = Math.max(0, Math.min(1, Number(scrollRatio.toFixed(3))));
      const pct = Math.max(0, Math.min(100, Math.round(progressPercent)));
      setBooks((prev) =>
        prev.map((b) =>
          b.id === bookId ? { ...b, lastChapterIndex: chIdx, lastScrollRatio: ratio, progressPercent: pct } : b
        )
      );
      await safeCloudOp('bookProgress', async () => {
        if (!user) return;
        await updateDoc(doc(db, `users/${user.uid}/books/${bookId}`), {
          lastChapterIndex: chIdx,
          lastScrollRatio: ratio,
          progressPercent: pct,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [safeCloudOp, user]
  );

  const updateBookDetails = useCallback(
    async (bookId: string, patch: Pick<BookMetadata, 'title' | 'author' | 'theme' | 'category' | 'isFavorite'>) => {
      setBooks((prev) => prev.map((b) => (b.id === bookId ? { ...b, ...patch } : b)));
      await safeCloudOp('bookDetails', async () => {
        if (!user) return;
        await updateDoc(
          doc(db, `users/${user.uid}/books/${bookId}`),
          cleanPayload({
            title: (patch.title || '').trim().slice(0, 240) || 'Livre sans titre',
            author: (patch.author || '').trim().slice(0, 160) || 'Auteur inconnu',
            theme: (patch.theme || '').trim().slice(0, 80),
            category: (patch.category || '').trim().slice(0, 80),
            isFavorite: Boolean(patch.isFavorite),
            updatedAt: serverTimestamp(),
          })
        );
      });
    },
    [safeCloudOp, user]
  );

  const toggleBookFavorite = useCallback(
    async (book: BookMetadata) => {
      const next = !book.isFavorite;
      setBooks((prev) => prev.map((b) => (b.id === book.id ? { ...b, isFavorite: next } : b)));
      await safeCloudOp('bookFav', async () => {
        if (!user) return;
        await updateDoc(doc(db, `users/${user.uid}/books/${book.id}`), {
          isFavorite: next,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [safeCloudOp, user]
  );

  const removeBook = useCallback(
    async (bookId: string) => {
      setBooks((prev) => prev.filter((b) => b.id !== bookId));
      await deleteEpubFile(bookId).catch(() => {});
      await safeCloudOp('removeBook', async () => {
        if (!user) return;
        await deleteDoc(doc(db, `users/${user.uid}/books/${bookId}`));
      });
    },
    [safeCloudOp, user]
  );

  // --- ANNOTATIONS ---
  const loadBookAnnotations = useCallback(
    async (bookId: string): Promise<BookAnnotation[]> => {
      const local = loadLocalBookAnnotations(bookId);
      if (!useFirebaseRemote || !user || !navigator.onLine) return sortByDateDesc(local);
      try {
        const q = query(
          collection(db, `users/${user.uid}/books/${bookId}/annotations`),
          where('ownerId', '==', user.uid),
          limit(200)
        );
        const res = await getDocs(q);
        const remote = res.docs.map((d) => ({ id: d.id, ...d.data() } as BookAnnotation));
        const map = new Map<string, BookAnnotation>();
        local.forEach((a) => map.set(a.id, a));
        remote.forEach((a) => map.set(a.id, a));
        const merged = sortByDateDesc(Array.from(map.values()));
        saveLocalBookAnnotations(bookId, merged);
        return merged;
      } catch {
        return sortByDateDesc(local);
      }
    },
    [useFirebaseRemote, user]
  );

  const addBookAnnotation = useCallback(
    async (bookId: string, data: Omit<BookAnnotation, 'id' | 'ownerId' | 'createdAt'>): Promise<BookAnnotation> => {
      const id = generateDocId('ann');
      const created: BookAnnotation = { ...data, id, ownerId, createdAt: new Date().toISOString() };
      const local = loadLocalBookAnnotations(bookId);
      saveLocalBookAnnotations(bookId, [created, ...local]);
      await safeCloudOp('bookAnn', async () => {
        if (!user) return;
        await setDoc(
          doc(db, `users/${user.uid}/books/${bookId}/annotations/${id}`),
          cleanPayload({
            ownerId: user.uid,
            type: data.type,
            chapterIndex: Math.max(0, Math.min(2000, Math.round(data.chapterIndex))),
            chapterTitle: data.chapterTitle.trim().slice(0, 200),
            quote: (data.quote || '').slice(0, 2000),
            note: (data.note || '').slice(0, 3000),
            color: data.color || 'amber',
            createdAt: serverTimestamp(),
          })
        );
      });
      return created;
    },
    [ownerId, safeCloudOp, user]
  );

  const removeBookAnnotation = useCallback(
    async (bookId: string, annotationId: string) => {
      const local = loadLocalBookAnnotations(bookId).filter((a) => a.id !== annotationId);
      saveLocalBookAnnotations(bookId, local);
      await safeCloudOp('removeBookAnn', async () => {
        if (!user) return;
        await deleteDoc(doc(db, `users/${user.uid}/books/${bookId}/annotations/${annotationId}`));
      });
    },
    [safeCloudOp, user]
  );

  // --- ANALYSES ---
  const loadBookAnalyses = useCallback(
    async (bookId: string): Promise<BookAnalysis[]> => {
      const local = loadLocalBookAnalyses(bookId);
      if (!useFirebaseRemote || !user || !navigator.onLine) return sortByDateDesc(local);
      try {
        const q = query(
          collection(db, `users/${user.uid}/books/${bookId}/analyses`),
          where('ownerId', '==', user.uid),
          limit(100)
        );
        const res = await getDocs(q);
        const remote = res.docs.map((d) => ({ id: d.id, ...d.data() } as BookAnalysis));
        const map = new Map<string, BookAnalysis>();
        local.forEach((a) => map.set(a.id, a));
        remote.forEach((a) => map.set(a.id, a));
        const merged = sortByDateDesc(Array.from(map.values()));
        saveLocalBookAnalyses(bookId, merged);
        return merged;
      } catch {
        return sortByDateDesc(local);
      }
    },
    [useFirebaseRemote, user]
  );

  const addBookAnalysis = useCallback(
    async (bookId: string, data: Omit<BookAnalysis, 'id' | 'ownerId' | 'createdAt'>): Promise<BookAnalysis> => {
      const id = generateDocId('anl');
      const created: BookAnalysis = { ...data, id, ownerId, createdAt: new Date().toISOString() };
      const local = loadLocalBookAnalyses(bookId);
      saveLocalBookAnalyses(bookId, [created, ...local]);
      await safeCloudOp('bookAna', async () => {
        if (!user) return;
        await setDoc(
          doc(db, `users/${user.uid}/books/${bookId}/analyses/${id}`),
          cleanPayload({
            ownerId: user.uid,
            kind: data.kind,
            chapterIndex: data.chapterIndex !== undefined ? Math.max(0, Math.round(data.chapterIndex)) : undefined,
            chapterTitle: data.chapterTitle ? data.chapterTitle.slice(0, 200) : undefined,
            authorIdeas: data.authorIdeas.slice(0, 8000),
            bibleReferences: data.bibleReferences.slice(0, 5000),
            aiInsights: data.aiInsights.slice(0, 8000),
            createdAt: serverTimestamp(),
          })
        );
      });
      return created;
    },
    [ownerId, safeCloudOp, user]
  );

  const removeBookAnalysis = useCallback(
    async (bookId: string, analysisId: string) => {
      const local = loadLocalBookAnalyses(bookId).filter((a) => a.id !== analysisId);
      saveLocalBookAnalyses(bookId, local);
      await safeCloudOp('removeBookAna', async () => {
        if (!user) return;
        await deleteDoc(doc(db, `users/${user.uid}/books/${bookId}/analyses/${analysisId}`));
      });
    },
    [safeCloudOp, user]
  );

  // --- CONVERSATIONS & MESSAGES ---
  const createConversation = useCallback(
    async (title: string, topic?: string): Promise<AiConversation> => {
      const id = generateDocId('conv');
      const cleanTitle = title.trim().slice(0, 160) || 'Nouvelle réflexion';
      const nowIso = new Date().toISOString();
      const conv: AiConversation = { id, ownerId, title: cleanTitle, topic, createdAt: nowIso, updatedAt: nowIso };
      setConversations((prev) => [conv, ...prev]);
      await safeCloudOp('createConv', async () => {
        if (!user) return;
        await setDoc(
          doc(db, `users/${user.uid}/conversations/${id}`),
          cleanPayload({
            ownerId: user.uid,
            title: cleanTitle,
            topic: topic ? topic.slice(0, 80) : undefined,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      });
      return conv;
    },
    [ownerId, safeCloudOp, user]
  );

  const renameConversation = useCallback(
    async (conversationId: string, title: string) => {
      const cleanTitle = title.trim().slice(0, 160);
      setConversations((prev) => prev.map((c) => (c.id === conversationId ? { ...c, title: cleanTitle } : c)));
      await safeCloudOp('renameConv', async () => {
        if (!user) return;
        await updateDoc(doc(db, `users/${user.uid}/conversations/${conversationId}`), {
          title: cleanTitle,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [safeCloudOp, user]
  );

  const removeConversation = useCallback(
    async (conversationId: string) => {
      setConversations((prev) => prev.filter((c) => c.id !== conversationId));
      saveLocalMessages(conversationId, []);
      await safeCloudOp('removeConv', async () => {
        if (!user) return;
        await deleteDoc(doc(db, `users/${user.uid}/conversations/${conversationId}`));
      });
    },
    [safeCloudOp, user]
  );

  const loadMessages = useCallback(
    async (conversationId: string): Promise<AiMessage[]> => {
      const local = loadLocalMessages(conversationId);
      if (!useFirebaseRemote || !user || !navigator.onLine) return sortByTimeAsc(local);
      try {
        const q = query(
          collection(db, `users/${user.uid}/conversations/${conversationId}/messages`),
          where('ownerId', '==', user.uid),
          limit(150)
        );
        const res = await getDocs(q);
        const remote = res.docs.map((d) => ({ id: d.id, ...d.data() } as AiMessage));
        const map = new Map<string, AiMessage>();
        local.forEach((m) => map.set(m.id, m));
        remote.forEach((m) => map.set(m.id, m));
        const merged = sortByTimeAsc(Array.from(map.values()));
        saveLocalMessages(conversationId, merged);
        return merged;
      } catch {
        return sortByTimeAsc(local);
      }
    },
    [useFirebaseRemote, user]
  );

  const addMessage = useCallback(
    async (
      conversationId: string,
      role: 'user' | 'assistant',
      content: string,
      sharedSources?: string[]
    ): Promise<AiMessage> => {
      const id = generateDocId('msg');
      const safeSources = (sharedSources || []).slice(0, 8).map((s) => s.slice(0, 40));
      const msg: AiMessage = {
        id,
        ownerId,
        role,
        content: content.slice(0, 16000),
        sharedSources: safeSources,
        createdAt: new Date().toISOString(),
      };
      const local = loadLocalMessages(conversationId);
      saveLocalMessages(conversationId, [...local, msg]);
      await safeCloudOp('addMsg', async () => {
        if (!user) return;
        await setDoc(
          doc(db, `users/${user.uid}/conversations/${conversationId}/messages/${id}`),
          cleanPayload({
            ownerId: user.uid,
            role,
            content: content.slice(0, 16000),
            sharedSources: safeSources.length > 0 ? safeSources : undefined,
            createdAt: serverTimestamp(),
          })
        );
      });
      return msg;
    },
    [ownerId, safeCloudOp, user]
  );

  // --- BIBLES ---
  const createBibleMeta = useCallback(
    async (
      data: Omit<BibleVersionMeta, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
      customId?: string
    ) => {
      const id = customId || generateDocId('bible');
      const safeName = (data.name || '').trim().slice(0, 120) || 'Bible importée';
      const safeFormat = (data.format || 'JSON').trim().slice(0, 40) || 'JSON';
      const safeLang = (data.language || 'fr').trim().slice(0, 20) || 'fr';
      const safeBookCount = Math.max(1, Math.min(200, Math.round(data.bookCount || 1)));
      const safeVerseCount = Math.max(1, Math.min(60000, Math.round(data.verseCount || 1)));
      const nowIso = new Date().toISOString();
      setBibles((prev) => [
        {
          ...data,
          name: safeName,
          format: safeFormat,
          language: safeLang,
          bookCount: safeBookCount,
          verseCount: safeVerseCount,
          id,
          ownerId,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        ...prev.filter((b) => b.id !== id),
      ]);
      await safeCloudOp('createBible', async () => {
        if (!user) return;
        await setDoc(
          doc(db, `users/${user.uid}/bibles/${id}`),
          cleanPayload({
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
          })
        );
      });
      return id;
    },
    [ownerId, safeCloudOp, user]
  );

  const updateBiblePosition = useCallback(
    async (bibleId: string, bookNumber: number, chapter: number) => {
      const safeBook = Math.max(1, Math.min(2000, Math.round(bookNumber)));
      const safeCh = Math.max(1, Math.min(200, Math.round(chapter)));
      setBibles((prev) =>
        prev.map((b) => (b.id === bibleId ? { ...b, lastBookNumber: safeBook, lastChapter: safeCh } : b))
      );
      await safeCloudOp('biblePos', async () => {
        if (!user) return;
        await updateDoc(doc(db, `users/${user.uid}/bibles/${bibleId}`), {
          lastBookNumber: safeBook,
          lastChapter: safeCh,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [safeCloudOp, user]
  );

  const toggleBibleFavorite = useCallback(
    async (bible: BibleVersionMeta) => {
      const next = !bible.isFavorite;
      setBibles((prev) => prev.map((b) => (b.id === bible.id ? { ...b, isFavorite: next } : b)));
      await safeCloudOp('bibleFav', async () => {
        if (!user) return;
        await updateDoc(doc(db, `users/${user.uid}/bibles/${bible.id}`), {
          isFavorite: next,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [safeCloudOp, user]
  );

  const removeBible = useCallback(
    async (bibleId: string) => {
      setBibles((prev) => prev.filter((b) => b.id !== bibleId));
      await deleteBibleData(bibleId).catch(() => {});
      await safeCloudOp('removeBible', async () => {
        if (!user) return;
        await deleteDoc(doc(db, `users/${user.uid}/bibles/${bibleId}`));
      });
    },
    [safeCloudOp, user]
  );

  // --- BIBLE NOTES ---
  const addBibleNote = useCallback(
    async (data: Omit<BibleVerseAnnotation, 'id' | 'ownerId' | 'createdAt'>): Promise<BibleVerseAnnotation> => {
      const id = generateDocId('bn');
      const safeStart = Math.max(1, Math.min(250, Math.round(data.verseStart)));
      const safeEnd = Math.max(safeStart, Math.min(250, Math.round(data.verseEnd)));
      const safeTags = Array.isArray(data.tags)
        ? Array.from(
            new Set(
              data.tags
                .map((t) => String(t || '').trim().slice(0, 32))
                .filter(Boolean)
            )
          ).slice(0, 12)
        : [];
      const created: BibleVerseAnnotation = {
        ...data,
        id,
        ownerId,
        verseStart: safeStart,
        verseEnd: safeEnd,
        tags: safeTags,
        createdAt: new Date().toISOString(),
      };
      setBibleNotes((prev) => [created, ...prev]);
      await safeCloudOp('bibleNote', async () => {
        if (!user) return;
        await setDoc(
          doc(db, `users/${user.uid}/bibleNotes/${id}`),
          cleanPayload({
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
            ...(safeTags.length > 0 ? { tags: safeTags } : {}),
            createdAt: serverTimestamp(),
          })
        );
      });
      return created;
    },
    [ownerId, safeCloudOp, user]
  );

  const removeBibleNote = useCallback(
    async (noteId: string) => {
      setBibleNotes((prev) => prev.filter((n) => n.id !== noteId));
      await safeCloudOp('removeBibleNote', async () => {
        if (!user) return;
        await deleteDoc(doc(db, `users/${user.uid}/bibleNotes/${noteId}`));
      });
    },
    [safeCloudOp, user]
  );

  // --- SERMONS ---
  const saveSermon = useCallback(
    async (data: Omit<Sermon, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
      const id = existingId || generateDocId('serm');
      const nowIso = new Date().toISOString();
      const safeTitle = (data.title || '').trim().slice(0, 200) || 'Prédication sans titre';
      const safeMinutes = Math.max(1, Math.min(240, Math.round(Number(data.targetMinutes) || 30)));
      const entry: Sermon = { ...data, title: safeTitle, targetMinutes: safeMinutes, id, ownerId, updatedAt: nowIso };
      if (existingId) {
        setSermons((prev) => sortByDateDesc(prev.map((s) => (s.id === id ? { ...s, ...entry } : s))));
      } else {
        setSermons((prev) => sortByDateDesc([{ ...entry, createdAt: nowIso }, ...prev]));
      }
      await safeCloudOp('sermon', async () => {
        if (!user) return;
        const path = `users/${user.uid}/sermons/${id}`;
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
          structuredPoints: (data.structuredPoints || '').slice(0, 16000),
          updatedAt: serverTimestamp(),
        });
        if (existingId) await updateDoc(doc(db, path), payload);
        else await setDoc(doc(db, path), { ...payload, ownerId: user.uid, createdAt: serverTimestamp() });
      });
      return id;
    },
    [ownerId, safeCloudOp, user]
  );

  const updateSermonStatus = useCallback(
    async (sermonId: string, status: SermonStatus) => {
      setSermons((prev) => prev.map((s) => (s.id === sermonId ? { ...s, status } : s)));
      await safeCloudOp('sermonStatus', async () => {
        if (!user) return;
        await updateDoc(doc(db, `users/${user.uid}/sermons/${sermonId}`), {
          status,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [safeCloudOp, user]
  );

  const updateSermonAiSuggestions = useCallback(
    async (sermonId: string, aiSuggestions: string) => {
      const safe = aiSuggestions.slice(0, 8000);
      setSermons((prev) => prev.map((s) => (s.id === sermonId ? { ...s, aiSuggestions: safe } : s)));
      await safeCloudOp('sermonAi', async () => {
        if (!user) return;
        await updateDoc(doc(db, `users/${user.uid}/sermons/${sermonId}`), {
          aiSuggestions: safe,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [safeCloudOp, user]
  );

  const removeSermon = useCallback(
    async (sermonId: string) => {
      setSermons((prev) => prev.filter((s) => s.id !== sermonId));
      await safeCloudOp('removeSermon', async () => {
        if (!user) return;
        await deleteDoc(doc(db, `users/${user.uid}/sermons/${sermonId}`));
      });
    },
    [safeCloudOp, user]
  );

  // --- SERMON NOTES ---
  const saveSermonNote = useCallback(
    async (data: Omit<SermonNote, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
      const id = existingId || generateDocId('sn');
      const nowIso = new Date().toISOString();
      const safeTitle = (data.title || '').trim().slice(0, 200) || 'Note de sermon';
      const safeCategory = (data.category || 'Culte dominical').trim().slice(0, 80) || 'Culte dominical';
      const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(data.date || '') ? data.date : todayIso();
      const safeMarkers = (data.markers || [])
        .map((m) => String(m).trim().slice(0, 160))
        .filter(Boolean)
        .slice(0, 30);
      const safeDur = Math.max(0, Math.min(43200, Math.round(Number(data.audioDurationSec) || 0)));
      const safeSize = Math.max(0, Math.min(524288000, Math.round(Number(data.audioSizeBytes) || 0)));
      const entry: SermonNote = {
        ...data,
        title: safeTitle,
        category: safeCategory,
        date: safeDate,
        audioDurationSec: safeDur,
        audioSizeBytes: safeSize,
        markers: safeMarkers,
        id,
        ownerId,
        updatedAt: nowIso,
      };
      if (existingId) {
        setSermonNotes((prev) => sortByDateDesc(prev.map((n) => (n.id === id ? { ...n, ...entry } : n))));
      } else {
        setSermonNotes((prev) => sortByDateDesc([{ ...entry, createdAt: nowIso }, ...prev]));
      }
      await safeCloudOp('sermonNote', async () => {
        if (!user) return;
        const path = `users/${user.uid}/sermonNotes/${id}`;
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
          personalWord: (data.personalWord || '').slice(0, 6000),
          aiSummary: (data.aiSummary || '').slice(0, 6000),
          noteType: data.noteType === 'structured' ? 'structured' : 'classic',
          centralIdea: (data.centralIdea || '').slice(0, 1000),
          introduction: (data.introduction || '').slice(0, 6000),
          structuredPoints: (data.structuredPoints || '').slice(0, 16000),
          illustrations: (data.illustrations || '').slice(0, 6000),
          applications: (data.applications || '').slice(0, 6000),
          conclusion: (data.conclusion || '').slice(0, 4000),
          hasAudio: Boolean(data.hasAudio),
          audioDurationSec: safeDur,
          audioSizeBytes: safeSize,
          audioMimeType: (data.audioMimeType || '').slice(0, 80),
          markers: safeMarkers.length > 0 ? safeMarkers : undefined,
          updatedAt: serverTimestamp(),
        });
        if (existingId) await updateDoc(doc(db, path), payload);
        else await setDoc(doc(db, path), { ...payload, ownerId: user.uid, createdAt: serverTimestamp() });
      });
      return id;
    },
    [ownerId, safeCloudOp, user]
  );

  const updateSermonNoteAiSummary = useCallback(
    async (noteId: string, aiSummary: string) => {
      const safe = aiSummary.slice(0, 6000);
      setSermonNotes((prev) => prev.map((n) => (n.id === noteId ? { ...n, aiSummary: safe } : n)));
      await safeCloudOp('sermonNoteAi', async () => {
        if (!user) return;
        await updateDoc(doc(db, `users/${user.uid}/sermonNotes/${noteId}`), {
          aiSummary: safe,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [safeCloudOp, user]
  );

  const removeSermonNote = useCallback(
    async (noteId: string) => {
      setSermonNotes((prev) => prev.filter((n) => n.id !== noteId));
      await deleteAudioBlob(`sermon_audio_${noteId}`).catch(() => {});
      await safeCloudOp('removeSermonNote', async () => {
        if (!user) return;
        await deleteDoc(doc(db, `users/${user.uid}/sermonNotes/${noteId}`));
      });
    },
    [safeCloudOp, user]
  );

  // --- MEDITATIONS ---
  const saveMeditation = useCallback(
    async (data: Omit<MeditationSession, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
      const id = existingId || generateDocId('med');
      const nowIso = new Date().toISOString();
      const safeTitle = (data.title || '').trim().slice(0, 160) || 'Temps de méditation';
      const safeDurMin = Math.max(1, Math.min(180, Math.round(Number(data.durationMin) || 10)));
      const safePause = Math.max(0, Math.min(120, Math.round(Number(data.pauseBetweenSec) || 0)));
      const safeVoiceDur = Math.max(0, Math.min(14400, Math.round(Number(data.voiceDurationSec) || 0)));
      const safeVoiceSize = Math.max(0, Math.min(209715200, Math.round(Number(data.voiceSizeBytes) || 0)));
      const entry: MeditationSession = {
        ...data,
        title: safeTitle,
        durationMin: safeDurMin,
        pauseBetweenSec: safePause,
        voiceDurationSec: safeVoiceDur,
        voiceSizeBytes: safeVoiceSize,
        id,
        ownerId,
        updatedAt: nowIso,
      };
      if (existingId) {
        setMeditations((prev) => sortByDateDesc(prev.map((m) => (m.id === id ? { ...m, ...entry } : m))));
      } else {
        setMeditations((prev) => sortByDateDesc([{ ...entry, createdAt: nowIso }, ...prev]));
      }
      await safeCloudOp('meditation', async () => {
        if (!user) return;
        const path = `users/${user.uid}/meditations/${id}`;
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
        if (existingId) await updateDoc(doc(db, path), payload);
        else await setDoc(doc(db, path), { ...payload, ownerId: user.uid, createdAt: serverTimestamp() });
      });
      return id;
    },
    [ownerId, safeCloudOp, user]
  );

  const updateMeditationAiGuide = useCallback(
    async (meditationId: string, aiGuide: string) => {
      const safe = aiGuide.slice(0, 5000);
      setMeditations((prev) => prev.map((m) => (m.id === meditationId ? { ...m, aiGuide: safe } : m)));
      await safeCloudOp('meditationAi', async () => {
        if (!user) return;
        await updateDoc(doc(db, `users/${user.uid}/meditations/${meditationId}`), {
          aiGuide: safe,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [safeCloudOp, user]
  );

  const removeMeditation = useCallback(
    async (meditationId: string) => {
      setMeditations((prev) => prev.filter((m) => m.id !== meditationId));
      await deleteAudioBlob(`meditation_voice_${meditationId}`).catch(() => {});
      await deleteAudioBlob(`meditation_bg_${meditationId}`).catch(() => {});
      await safeCloudOp('removeMeditation', async () => {
        if (!user) return;
        await deleteDoc(doc(db, `users/${user.uid}/meditations/${meditationId}`));
      });
    },
    [safeCloudOp, user]
  );

  // --- AFFIRMATIONS / DECLARATIONS / VISUALISATIONS ---
  const saveAffirmation = useCallback(
    async (data: Omit<Affirmation, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
      const id = existingId || generateDocId('aff');
      const nowIso = new Date().toISOString();
      const today = todayIso();
      const safeTitle = (data.title || '').trim().slice(0, 160) || 'Déclaration';
      const safeStatement = (data.statement || '').trim().slice(0, 2000);
      const safeVisualization = (data.visualization || '').trim().slice(0, 2000);
      const safeKind = data.kind || 'declaration';
      const safeCategory = (data.category || 'Foi & identité').trim().slice(0, 80);
      const safeTarget = Math.max(1, Math.min(200, Math.round(Number(data.dailyTarget) || 3)));
      const entry: Affirmation = {
        ...data,
        id,
        ownerId,
        title: safeTitle,
        statement: safeStatement,
        visualization: safeVisualization || undefined,
        kind: safeKind,
        category: safeCategory,
        dailyTarget: safeTarget,
        todayDate: data.todayDate || today,
        todayCount: Math.max(0, Math.min(1000, Math.round(Number(data.todayCount) || 0))),
        totalCount: Math.max(0, Math.min(1000000, Math.round(Number(data.totalCount) || 0))),
        streakDays: Math.max(0, Math.min(10000, Math.round(Number(data.streakDays) || 0))),
        updatedAt: nowIso,
      };
      if (existingId) {
        setAffirmations((prev) => sortByDateDesc(prev.map((a) => (a.id === id ? { ...a, ...entry } : a))));
      } else {
        setAffirmations((prev) => [{ ...entry, createdAt: nowIso }, ...prev]);
      }
      await safeCloudOp('affirmation', async () => {
        if (!user) return;
        const path = `users/${user.uid}/affirmations/${id}`;
        const payload = cleanPayload({
          title: safeTitle,
          statement: safeStatement,
          visualization: safeVisualization,
          kind: safeKind,
          category: safeCategory,
          scriptureRef: (data.scriptureRef || '').slice(0, 200),
          scriptureText: (data.scriptureText || '').slice(0, 4000),
          dailyTarget: safeTarget,
          todayCount: entry.todayCount,
          todayDate: entry.todayDate,
          totalCount: entry.totalCount,
          streakDays: entry.streakDays,
          lastPracticedDate: (data.lastPracticedDate || '').slice(0, 10),
          isFavorite: Boolean(data.isFavorite),
          linkedGoalId: (data.linkedGoalId || '').slice(0, 128),
          linkedPrayerId: (data.linkedPrayerId || '').slice(0, 128),
          linkedMeditationId: (data.linkedMeditationId || '').slice(0, 128),
          linkedSermonId: (data.linkedSermonId || '').slice(0, 128),
          updatedAt: serverTimestamp(),
        });
        if (existingId) await updateDoc(doc(db, path), payload);
        else await setDoc(doc(db, path), { ...payload, ownerId: user.uid, createdAt: serverTimestamp() });
      });
      return id;
    },
    [ownerId, safeCloudOp, user]
  );

  const incrementAffirmation = useCallback(
    async (affirmationId: string) => {
      const today = todayIso();
      const yday = yesterdayIso();
      let updated: Affirmation | null = null;
      setAffirmations((prev) =>
        prev.map((a) => {
          if (a.id !== affirmationId) return a;
          const baseCount = a.todayDate === today ? a.todayCount : 0;
          const nextToday = Math.min(1000, baseCount + 1);
          const nextTotal = Math.min(1000000, (a.totalCount || 0) + 1);
          let nextStreak = a.streakDays || 0;
          if (a.lastPracticedDate !== today) {
            nextStreak = a.lastPracticedDate === yday ? nextStreak + 1 : 1;
          }
          updated = {
            ...a,
            todayDate: today,
            todayCount: nextToday,
            totalCount: nextTotal,
            streakDays: nextStreak,
            lastPracticedDate: today,
            updatedAt: new Date().toISOString(),
          };
          return updated;
        })
      );
      await safeCloudOp('affirmationInc', async () => {
        if (!user || !updated) return;
        const u = updated as Affirmation;
        await updateDoc(doc(db, `users/${user.uid}/affirmations/${affirmationId}`), {
          todayDate: u.todayDate,
          todayCount: u.todayCount,
          totalCount: u.totalCount,
          streakDays: u.streakDays,
          lastPracticedDate: u.lastPracticedDate,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [safeCloudOp, user]
  );

  const resetAffirmationToday = useCallback(
    async (affirmationId: string) => {
      const today = todayIso();
      setAffirmations((prev) =>
        prev.map((a) =>
          a.id === affirmationId ? { ...a, todayDate: today, todayCount: 0, updatedAt: new Date().toISOString() } : a
        )
      );
      await safeCloudOp('affirmationReset', async () => {
        if (!user) return;
        await updateDoc(doc(db, `users/${user.uid}/affirmations/${affirmationId}`), {
          todayDate: today,
          todayCount: 0,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [safeCloudOp, user]
  );

  const toggleAffirmationFavorite = useCallback(
    async (affirmation: Affirmation) => {
      const next = !affirmation.isFavorite;
      setAffirmations((prev) =>
        prev.map((a) => (a.id === affirmation.id ? { ...a, isFavorite: next } : a))
      );
      await safeCloudOp('affirmationFav', async () => {
        if (!user) return;
        await updateDoc(doc(db, `users/${user.uid}/affirmations/${affirmation.id}`), {
          isFavorite: next,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [safeCloudOp, user]
  );

  const removeAffirmation = useCallback(
    async (affirmationId: string) => {
      setAffirmations((prev) => prev.filter((a) => a.id !== affirmationId));
      await deleteAudioBlob(`affirmation_voice_${affirmationId}`).catch(() => {});
      await safeCloudOp('removeAffirmation', async () => {
        if (!user) return;
        await deleteDoc(doc(db, `users/${user.uid}/affirmations/${affirmationId}`));
      });
    },
    [safeCloudOp, user]
  );

  // Explicit opt-in AI context builder
  const buildAuthorizedAiContext = useCallback(() => {
    const blocks: string[] = [];
    const sharedSources: string[] = [];

    if (profile?.aiAccessGoals && goals.length > 0) {
      sharedSources.push('Objectifs');
      blocks.push(
        `Objectifs spirituels actifs :\n` +
          goals
            .slice(0, 10)
            .map((g) => `- ${g.title} (${GOAL_CATEGORIES[g.category as GoalCategory] || g.category}) : ${g.currentValue}/${g.targetValue} ${g.unit || ''}`)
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

    if (profile?.aiAccessDivineInstructions && divineInstructions.length > 0) {
      sharedSources.push('Instructions & Directives divines');
      blocks.push(
        `Instructions & Directives divines reçues :\n` +
          divineInstructions
            .slice(0, 6)
            .map((d) => `- ${d.title} (${d.date}, ${d.status})${d.scriptureRef ? ` [${d.scriptureRef}]` : ''} : ${d.instruction.slice(0, 280)}`)
            .join('\n')
      );
    }

    return {
      contextText: blocks.join('\n\n').slice(0, 20000),
      sharedSources,
    };
  }, [profile, goals, gratitude, dialogues, divineInstructions, prayers, testimonies, books]);

  const restoreWorkspaceBackup = useCallback(
    async (backup: ParsedBackupData, mode: 'merge' | 'replace') => {
      const mergeOrReplace = <T extends { id: string }>(
        current: T[],
        incoming: T[] | undefined
      ): T[] => {
        if (!incoming) return mode === 'replace' ? [] : current;
        const normalized = incoming.map((item) => ({ ...item, ownerId }));
        if (mode === 'replace') return sortByDateDesc(normalized as (T & { date?: string })[]);
        const map = new Map<string, T>();
        for (const item of current) map.set(item.id, item);
        for (const item of normalized) map.set(item.id, item);
        return sortByDateDesc(Array.from(map.values()) as (T & { date?: string })[]);
      };

      setGoals((prev) => mergeOrReplace(prev, backup.goals));
      setGratitude((prev) => mergeOrReplace(prev, backup.gratitude));
      setDialogues((prev) => mergeOrReplace(prev, backup.dialogues));
      setDivineInstructions((prev) => mergeOrReplace(prev, backup.divineInstructions));
      setPrayers((prev) => mergeOrReplace(prev, backup.prayers));
      setTestimonies((prev) => mergeOrReplace(prev, backup.testimonies));
      setBooks((prev) => mergeOrReplace(prev, backup.books));
      setBibles((prev) => mergeOrReplace(prev, backup.bibles));
      setBibleNotes((prev) => mergeOrReplace(prev, backup.bibleNotes));
      setSermons((prev) => mergeOrReplace(prev, backup.sermons));
      setSermonNotes((prev) => mergeOrReplace(prev, backup.sermonNotes));
      setMeditations((prev) => mergeOrReplace(prev, backup.meditations));
      setAffirmations((prev) =>
        mergeOrReplace(prev, backup.affirmations).map((a) => normalizeAffirmationForToday(a))
      );

      if (backup.profile && typeof backup.profile.displayName === 'string') {
        const cleanName = backup.profile.displayName.trim().slice(0, 120);
        if (cleanName) {
          setProfile((prev) => (prev ? { ...prev, displayName: cleanName } : prev));
        }
      }

      applyLocalWorkspaceExtras(backup.extras, mode);

      if (useFirebaseRemote && user) {
        await pushExtrasToCloud(user.uid, loadLocalWorkspaceExtras(), cloudExtrasTrackerRef.current);
      }

      showToast(
        mode === 'replace'
          ? 'Sauvegarde restaurée (remplacement complet).'
          : 'Sauvegarde fusionnée avec vos données existantes.'
      );
    },
    [ownerId, useFirebaseRemote, user, showToast]
  );

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      authReady,
      user,
      loadingData,
      profile,
      theme,
      appTheme,
      setAppTheme,
      toggleTheme,
      syncMode,
      setSyncMode,
      cfWorkerUrl,
      setCfWorkerUrlState: setCfWorkerUrlPersisted,
      cfLicenseUrl,
      setCfLicenseUrlState: setCfLicenseUrlPersisted,
      cfCloudUrl,
      setCfCloudUrlState: setCfCloudUrlPersisted,
      cfProductId,
      setCfProductIdState: setCfProductIdPersisted,
      cfLicense,
      cfSyncBusy,
      cfQuota,
      cfConflict,
      lastSyncedAt,
      startCfTrial,
      activateCfLicense,
      verifyCfStatus,
      refreshCfQuota,
      clearCfLicense,
      pushToCloudflare,
      pullFromCloudflare,
      resolveCfConflictUseRemote,
      resolveCfConflictForceLocal,
      dismissCfConflict,
      updateProfileSettings,
      signIn,
      signOut,
      refreshAll,
      toast,
      showToast,
      goals,
      gratitude,
      dialogues,
      divineInstructions,
      prayers,
      testimonies,
      books,
      conversations,
      bibles,
      bibleNotes,
      sermons,
      sermonNotes,
      meditations,
      affirmations,
      saveGoal,
      updateGoalProgress,
      removeGoal,
      saveGratitude,
      removeGratitude,
      saveDialogue,
      updateDialogueAiReflection,
      removeDialogue,
      saveDivineInstruction,
      removeDivineInstruction,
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
      saveAffirmation,
      incrementAffirmation,
      resetAffirmationToday,
      toggleAffirmationFavorite,
      removeAffirmation,
      restoreWorkspaceBackup,
      buildAuthorizedAiContext,
    }),
    [
      authReady, user, loadingData, profile, theme, appTheme, setAppTheme, toggleTheme,
      syncMode, setSyncMode, cfWorkerUrl, setCfWorkerUrlPersisted,
      cfLicenseUrl, setCfLicenseUrlPersisted, cfCloudUrl, setCfCloudUrlPersisted,
      cfProductId, setCfProductIdPersisted,
      cfLicense, cfSyncBusy, cfQuota, cfConflict,
      lastSyncedAt, startCfTrial, activateCfLicense, verifyCfStatus, refreshCfQuota,
      clearCfLicense, pushToCloudflare, pullFromCloudflare,
      resolveCfConflictUseRemote, resolveCfConflictForceLocal, dismissCfConflict,
      updateProfileSettings, signIn, signOut, refreshAll, toast, showToast,
      goals, gratitude, dialogues, divineInstructions, prayers, testimonies, books, conversations, bibles,
      bibleNotes, sermons, sermonNotes, meditations, affirmations,
      saveGoal, updateGoalProgress, removeGoal, saveGratitude, removeGratitude,
      saveDialogue, updateDialogueAiReflection, removeDialogue, saveDivineInstruction, removeDivineInstruction, savePrayer,
      markPrayerAnswered, removePrayer, saveTestimony, removeTestimony,
      createBookMeta, updateBookProgress, updateBookDetails, toggleBookFavorite, removeBook,
      loadBookAnnotations, addBookAnnotation, removeBookAnnotation,
      loadBookAnalyses, addBookAnalysis, removeBookAnalysis,
      createConversation, renameConversation, removeConversation, loadMessages, addMessage,
      createBibleMeta, updateBiblePosition, toggleBibleFavorite, removeBible,
      addBibleNote, removeBibleNote, saveSermon, updateSermonStatus, updateSermonAiSuggestions,
      removeSermon, saveSermonNote, updateSermonNoteAiSummary, removeSermonNote,
      saveMeditation, updateMeditationAiGuide, removeMeditation,
      saveAffirmation, incrementAffirmation, resetAffirmationToday, toggleAffirmationFavorite,
      removeAffirmation, restoreWorkspaceBackup, buildAuthorizedAiContext,
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}

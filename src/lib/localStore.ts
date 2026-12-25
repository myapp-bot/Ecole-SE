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

const PREFIX = 'ese_local_v1_';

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

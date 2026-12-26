export type AppSection =
  | 'dashboard'
  | 'bible'
  | 'bibleStudies'
  | 'readingPlans'
  | 'affirmations'
  | 'meditation'
  | 'prayers'
  | 'preaching'
  | 'sermonNotes'
  | 'journals'
  | 'goals'
  | 'habits'
  | 'library'
  | 'articles'
  | 'mediaLibrary'
  | 'assistant'
  | 'guide'
  | 'settings';

export type BookReadingStatus = 'to_read' | 'reading' | 'finished' | 'paused';

export type JournalTab = 'gratitude' | 'dialogue' | 'instructions' | 'testimonies';

export type AppThemeId = 'alabaster' | 'ivory' | 'sage' | 'night' | 'obsidian';
export type SyncMode = 'local' | 'firebase' | 'cloudflare';

export type AffirmationKind = 'affirmation' | 'declaration' | 'visualization';

export type GoalCategory =
  | 'bible'
  | 'prayer'
  | 'theme'
  | 'books'
  | 'character'
  | 'teaching';

export type GoalStatus = 'active' | 'completed' | 'paused';
export type PrayerPriority = 'high' | 'medium' | 'low';
export type PrayerStatus = 'active' | 'waiting' | 'answered';
export type ReaderTheme = 'alabaster' | 'sepia' | 'night';
export type ReaderFont = 'lora' | 'cormorant' | 'manrope';
export type AnnotationType = 'bookmark' | 'highlight' | 'note';
export type HighlightColor =
  | 'amber'
  | 'sage'
  | 'slate'
  | 'rose'
  | 'lavender'
  | 'coral'
  | 'teal'
  | 'stone';
export type SermonStatus = 'draft' | 'review' | 'ready' | 'preached';
export type SermonAiTask = 'outline' | 'context' | 'illustrations' | 'applications' | 'review';
export type AmbientSoundId = 'none' | 'rain' | 'forest' | 'pad' | 'ocean' | 'custom';

export type BookAnalysisKind =
  | 'global'
  | 'chapter'
  | 'themes'
  | 'concepts'
  | 'scriptures'
  | 'questions'
  | 'practical'
  | 'study_plan'
  | 'comparison'
  | 'infographic'
  | 'mindmap'
  | 'quiz';

export interface CloudflareLicenseState {
  active: boolean;
  kind?: 'trial' | 'license';
  plan?: string;
  keyMask?: string;
  email?: string;
  productId?: string;
  installationId?: string;
  expiresAt?: string;
  graceUntil?: string;
  token?: string;
  cloudToken?: string;
  cloudExpiresAt?: string;
  cloudEnabled?: boolean;
  revision?: number;
  lastVerifiedAt?: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  theme: 'light' | 'dark';
  appTheme?: AppThemeId;
  readerTheme?: ReaderTheme;
  readerFont?: ReaderFont;
  readerFontSize?: number;
  reminderPrayerEnabled?: boolean;
  reminderPrayerTime?: string;
  reminderReadingEnabled?: boolean;
  reminderReadingTime?: string;
  reminderGratitudeEnabled?: boolean;
  reminderGratitudeTime?: string;
  aiAccessGoals?: boolean;
  aiAccessGratitude?: boolean;
  aiAccessDialogues?: boolean;
  aiAccessPrayers?: boolean;
  aiAccessTestimonies?: boolean;
  aiAccessBooks?: boolean;
  aiAccessDivineInstructions?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Affirmation {
  id: string;
  ownerId: string;
  title: string;
  statement: string;
  visualization?: string;
  kind?: AffirmationKind;
  category: string;
  scriptureRef?: string;
  scriptureText?: string;
  dailyTarget: number;
  todayCount: number;
  todayDate: string;
  totalCount: number;
  streakDays: number;
  lastPracticedDate?: string;
  isFavorite?: boolean;
  linkedGoalId?: string;
  linkedPrayerId?: string;
  linkedMeditationId?: string;
  linkedSermonId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SpiritualGoal {
  id: string;
  ownerId: string;
  title: string;
  category: GoalCategory | string;
  description?: string;
  targetValue: number;
  currentValue: number;
  unit?: string;
  startDate?: string;
  deadline?: string;
  reminderTime?: string;
  status: GoalStatus;
  googleCalendarEnabled?: boolean;
  googleCalendarEventId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GratitudeEntry {
  id: string;
  ownerId: string;
  date: string;
  thanks: string;
  blessings?: string;
  positiveEvents?: string;
  answeredPrayers?: string;
  lessonsLearned?: string;
  personalNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TwoWayDialogue {
  id: string;
  ownerId: string;
  title: string;
  date: string;
  scriptureRef?: string;
  prayerPart: string;
  worries?: string;
  impressions?: string;
  understanding?: string;
  principles?: string;
  actions?: string;
  deeperQuestions?: string;
  aiReflection?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PrayerRequest {
  id: string;
  ownerId: string;
  title: string;
  category: string;
  description?: string;
  priority: PrayerPriority;
  status: PrayerStatus;
  reminderDate?: string;
  answeredDate?: string;
  testimonyId?: string;
  linkedGoalId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Testimony {
  id: string;
  ownerId: string;
  title: string;
  category: string;
  date: string;
  content: string;
  scriptureRef?: string;
  prayerId?: string;
  attachmentName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type DivineInstructionSource =
  | 'prayer'
  | 'word'
  | 'dream_vision'
  | 'counsel'
  | 'circumstance'
  | 'other';

export type DivineInstructionStatus = 'discern' | 'applying' | 'fulfilled' | 'archived';

export interface DivineInstruction {
  id: string;
  ownerId: string;
  title: string;
  date: string;
  source: DivineInstructionSource;
  status: DivineInstructionStatus;
  instruction: string;
  scriptureRef?: string;
  confirmation?: string;
  obedienceSteps?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BookMetadata {
  id: string;
  ownerId: string;
  title: string;
  author: string;
  theme?: string;
  category?: string;
  chapterCount: number;
  lastChapterIndex: number;
  lastScrollRatio?: number;
  progressPercent: number;
  isFavorite?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BookAnnotation {
  id: string;
  ownerId: string;
  type: AnnotationType;
  chapterIndex: number;
  chapterTitle: string;
  quote?: string;
  note?: string;
  color?: HighlightColor;
  createdAt?: unknown;
}

export interface BookAnalysis {
  id: string;
  ownerId: string;
  kind: BookAnalysisKind;
  chapterIndex?: number;
  chapterTitle?: string;
  authorIdeas: string;
  bibleReferences: string;
  aiInsights: string;
  createdAt?: unknown;
}

export interface AiConversation {
  id: string;
  ownerId: string;
  title: string;
  topic?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AiMessage {
  id: string;
  ownerId: string;
  role: 'user' | 'assistant';
  content: string;
  sharedSources?: string[];
  createdAt?: unknown;
}

export interface ParsedTocEntry {
  label: string;
  chapterIndex: number;
  href?: string;
  anchor?: string;
  level?: number;
}

export interface ParsedEpubChapter {
  index: number;
  title: string;
  href: string;
  html: string;
  text: string;
}

export interface ParsedEpubBook {
  title: string;
  author: string;
  language?: string;
  chapters: ParsedEpubChapter[];
  toc?: ParsedTocEntry[];
}

// --- BIBLE MODULE ---
export interface BibleVersionMeta {
  id: string;
  ownerId: string;
  name: string;
  description?: string;
  language?: string;
  format: string;
  bookCount: number;
  verseCount: number;
  isFavorite?: boolean;
  lastBookNumber?: number;
  lastChapter?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BibleVerseAnnotation {
  id: string;
  ownerId: string;
  bibleId: string;
  bibleName: string;
  bookNumber: number;
  chapter: number;
  verseStart: number;
  verseEnd: number;
  refLabel: string;
  textSnapshot: string;
  type: AnnotationType;
  color: HighlightColor;
  note?: string;
  tags?: string[];
  createdAt?: unknown;
}

export interface ParsedBibleBook {
  bookNumber: number;
  shortName: string;
  longName: string;
  testament: 'OT' | 'NT';
  chapterCount: number;
}

export interface ParsedBibleVerse {
  bookNumber: number;
  chapter: number;
  verse: number;
  text: string;
  rawText?: string;
  heading?: string;
}

export interface ParsedBibleData {
  name: string;
  description: string;
  language: string;
  format: string;
  books: ParsedBibleBook[];
  verses: ParsedBibleVerse[];
}

export interface StrongLexiconEntry {
  term: string;
  originalWord: string;
  language: string;
  strongRef: string;
  transliteration: string;
  definition: string;
  theologicalSignificance: string;
  keyVerses: string;
  isCustom?: boolean;
  dateMillis?: number;
}

// --- PREACHING WORKSHOP ---
export interface SermonPoint {
  id: string;
  title: string;
  verseRef?: string;
  verseText?: string;
  content?: string;
  illustrationType?: 'bible' | 'quotidien';
  illustration?: string;
}

export interface Sermon {
  id: string;
  ownerId: string;
  title: string;
  status: SermonStatus;
  date?: string;
  location?: string;
  series?: string;
  audience?: string;
  targetMinutes: number;
  scriptureRef?: string;
  scriptureText?: string;
  centralIdea?: string;
  introduction?: string;
  development?: string;
  structuredPoints?: string;
  illustrations?: string;
  applications?: string;
  conclusion?: string;
  pulpitNotes?: string;
  aiSuggestions?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

// --- SERMON NOTES & AUDIO ---
export type SermonNoteType = 'classic' | 'structured';

export interface SermonNote {
  id: string;
  ownerId: string;
  title: string;
  speaker?: string;
  church?: string;
  series?: string;
  category: string;
  date: string;
  scriptureRef?: string;
  tags?: string;
  noteType?: SermonNoteType;
  notes?: string;
  centralIdea?: string;
  introduction?: string;
  structuredPoints?: string;
  illustrations?: string;
  applications?: string;
  conclusion?: string;
  personalWord?: string;
  aiSummary?: string;
  hasAudio: boolean;
  audioDurationSec: number;
  audioSizeBytes: number;
  audioMimeType?: string;
  markers?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SermonTransferPayload {
  title: string;
  speaker?: string;
  church?: string;
  series?: string;
  scriptureRef?: string;
  centralIdea?: string;
  introduction?: string;
  development?: string;
  structuredPoints?: string;
  illustrations?: string;
  applications?: string;
  conclusion?: string;
  pulpitNotes?: string;
}

// --- DEEP MEDITATION STUDIO ---
export interface MeditationSession {
  id: string;
  ownerId: string;
  title: string;
  scriptureRef?: string;
  scriptureText?: string;
  intention?: string;
  durationMin: number;
  bgTrack: AmbientSoundId;
  customAudioName?: string;
  loopMode: string;
  pauseBetweenSec: number;
  hasVoice: boolean;
  voiceDurationSec: number;
  voiceSizeBytes: number;
  voiceMimeType?: string;
  aiGuide?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VerseHandoff {
  reference: string;
  text: string;
  versionName?: string;
  insertMode?: 'full' | 'ref_only';
  bookNumber?: number;
  chapter?: number;
  verseStart?: number;
  verseEnd?: number;
}

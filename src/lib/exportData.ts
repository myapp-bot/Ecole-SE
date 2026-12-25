import type {
  Affirmation,
  BibleVerseAnnotation,
  BibleVersionMeta,
  BookMetadata,
  DivineInstruction,
  GoalCategory,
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
  formatFrenchDate,
  GOAL_CATEGORIES,
  PRAYER_STATUS_LABELS,
  SERMON_STATUS_LABELS,
} from './constants';
import {
  HABIT_FREQUENCY_LABELS,
  HABIT_TIME_LABELS,
  type GoalActionPlansMap,
  type GoalLinksMap,
  type HabitItem,
} from './goalExtras';
import type { GoalFocusSession } from '../components/GoalFocusTimer';
import { isSafeArticleUrl, type ChristianArticle } from './articles';
import type { BibleStudyNotebook } from './bibleStudies';
import type { ReadingPlanProgress } from './readingPlans';
import type { AffirmationPlaylist } from './affirmationPlaylists';
import type { MotivationBannerPrefs } from './motivationVerses';
import type { HeroBannerPrefs } from './heroPrefs';
import type { LocalWorkspaceExtras } from './localStore';

function downloadBlob(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export interface FullExportPayload extends LocalWorkspaceExtras {
  displayName: string;
  profile?: UserProfile | null;
  goals: SpiritualGoal[];
  gratitude: GratitudeEntry[];
  dialogues: TwoWayDialogue[];
  divineInstructions?: DivineInstruction[];
  prayers: PrayerRequest[];
  testimonies: Testimony[];
  books: BookMetadata[];
  bibles?: BibleVersionMeta[];
  bibleNotes?: BibleVerseAnnotation[];
  sermons?: Sermon[];
  sermonNotes?: SermonNote[];
  meditations?: MeditationSession[];
  affirmations?: Affirmation[];
}

export function exportAllAsJson(data: FullExportPayload) {
  const payload = {
    application: 'École du Saint-Esprit',
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    ...data,
  };
  const dateStamp = new Date().toISOString().slice(0, 10);
  downloadBlob(
    JSON.stringify(payload, null, 2),
    `ecole-saint-esprit-export-${dateStamp}.json`,
    'application/json;charset=utf-8'
  );
}

export function exportAllAsMarkdown(data: FullExportPayload) {
  const lines: string[] = [
    `# École du Saint-Esprit — Archive personnelle`,
    `Exporté le ${new Date().toLocaleDateString('fr-FR')} pour ${data.displayName || 'utilisateur'}`,
    '',
    `## Objectifs spirituels (${data.goals.length})`,
  ];

  for (const g of data.goals) {
    lines.push(
      `- **${g.title}** (${GOAL_CATEGORIES[g.category as GoalCategory] || g.category}) — ${g.currentValue}/${g.targetValue} ${g.unit || ''}`
    );
    if (g.description) lines.push(`  ${g.description}`);
  }

  if (data.habits && data.habits.length > 0) {
    lines.push('', `## Habitudes & Discipline (${data.habits.length})`);
    for (const h of data.habits) {
      const freq = HABIT_FREQUENCY_LABELS[h.frequency] || h.frequency;
      const tod = HABIT_TIME_LABELS[h.timeOfDay] || h.timeOfDay;
      lines.push(
        `- **${h.title}** (${h.category} · ${freq} · ${tod}) — ${h.checkedDates.length} validation(s)`
      );
      if (h.notes) lines.push(`  ${h.notes}`);
    }
  }

  lines.push('', `## Journal de gratitude (${data.gratitude.length})`);
  for (const e of data.gratitude) {
    lines.push(`### ${formatFrenchDate(e.date)}`);
    lines.push(`- **Reconnaissance :** ${e.thanks}`);
    if (e.blessings) lines.push(`- **Bénédictions :** ${e.blessings}`);
    if (e.answeredPrayers) lines.push(`- **Prières exaucées :** ${e.answeredPrayers}`);
    if (e.lessonsLearned) lines.push(`- **Leçons apprises :** ${e.lessonsLearned}`);
    lines.push('');
  }

  lines.push(`## Dialogue à deux voies (${data.dialogues.length})`);
  for (const d of data.dialogues) {
    lines.push(`### ${d.title} (${formatFrenchDate(d.date)})`);
    if (d.scriptureRef) lines.push(`*Passage : ${d.scriptureRef}*`);
    lines.push(`**1. Ma prière et mes réflexions :**\n${d.prayerPart}`);
    if (d.understanding) lines.push(`**2. Réflexion et discernement :**\n${d.understanding}`);
    if (d.actions) lines.push(`**Actions :** ${d.actions}`);
    lines.push('');
  }

  if (data.divineInstructions && data.divineInstructions.length > 0) {
    lines.push(`## Instructions & Directives divines (${data.divineInstructions.length})`);
    for (const di of data.divineInstructions) {
      lines.push(`### ${di.title} (${formatFrenchDate(di.date)} · ${di.status})`);
      if (di.scriptureRef) lines.push(`*Appui biblique : ${di.scriptureRef}*`);
      lines.push(di.instruction);
      if (di.confirmation) lines.push(`**Confirmations :** ${di.confirmation}`);
      if (di.obedienceSteps) lines.push(`**Pas d'obéissance :** ${di.obedienceSteps}`);
      lines.push('');
    }
  }

  lines.push(`## Prières & Intercession (${data.prayers.length})`);
  for (const p of data.prayers) {
    lines.push(`- **${p.title}** [${PRAYER_STATUS_LABELS[p.status]}] — ${p.category}`);
    if (p.description) lines.push(`  ${p.description}`);
  }

  lines.push('', `## Témoignages (${data.testimonies.length})`);
  for (const t of data.testimonies) {
    lines.push(`### ${t.title} (${formatFrenchDate(t.date)})`);
    lines.push(`*Catégorie : ${t.category}*`);
    lines.push(t.content, '');
  }

  lines.push(`## Bibliothèque EPUB (${data.books.length})`);
  for (const b of data.books) {
    lines.push(`- **${b.title}** — ${b.author} (${b.progressPercent}%)`);
  }

  if (data.articles && data.articles.length > 0) {
    lines.push('', `## Articles chrétiens (${data.articles.length})`);
    for (const art of data.articles) {
      lines.push(`### ${art.title} (${formatFrenchDate(art.date)})`);
      lines.push(
        `*${[art.author, art.platform, art.category].filter(Boolean).join(' · ')}*`
      );
      if (art.scriptureRef) lines.push(`*Passage : ${art.scriptureRef}*`);
      const safeUrl = isSafeArticleUrl(art.url);
      if (safeUrl) lines.push(`Lien : ${safeUrl}`);
      if (art.content) lines.push(art.content);
      lines.push('');
    }
  }

  if (data.bibleStudies && data.bibleStudies.length > 0) {
    lines.push('', `## Études bibliques (${data.bibleStudies.length})`);
    for (const st of data.bibleStudies) {
      lines.push(`### ${st.title || 'Étude sans titre'}`);
      if (st.reference) lines.push(`*Passage : ${st.reference}*`);
      if (st.theme) lines.push(`*Thème : ${st.theme}*`);
      if (st.observation) lines.push(`**Observation :** ${st.observation}`);
      if (st.interpretation) lines.push(`**Interprétation :** ${st.interpretation}`);
      if (st.application) lines.push(`**Application :** ${st.application}`);
      if (st.prayer) lines.push(`**Prière :** ${st.prayer}`);
      if (st.freeNotes) lines.push(st.freeNotes);
      lines.push('');
    }
  }

  if (data.bibles && data.bibles.length > 0) {
    lines.push('', `## Bibles importées (${data.bibles.length})`);
    for (const bi of data.bibles) {
      lines.push(`- **${bi.name}** (${bi.bookCount} livres, ${bi.verseCount} versets)`);
    }
  }

  if (data.bibleNotes && data.bibleNotes.length > 0) {
    lines.push('', `## Notes & signets bibliques (${data.bibleNotes.length})`);
    for (const bn of data.bibleNotes) {
      lines.push(
        `- **${bn.refLabel}** (${bn.bibleName}) : ${bn.note || bn.textSnapshot.slice(0, 140)}`
      );
    }
  }

  if (data.sermons && data.sermons.length > 0) {
    lines.push('', `## Prédications (${data.sermons.length})`);
    for (const s of data.sermons) {
      lines.push(`### ${s.title} [${SERMON_STATUS_LABELS[s.status]}]`);
      if (s.scriptureRef) lines.push(`*Passage : ${s.scriptureRef}*`);
      if (s.centralIdea) lines.push(`**Idée centrale :** ${s.centralIdea}`);
      if (s.development) lines.push(s.development);
      lines.push('');
    }
  }

  if (data.sermonNotes && data.sermonNotes.length > 0) {
    lines.push('', `## Notes de sermons (${data.sermonNotes.length})`);
    for (const sn of data.sermonNotes) {
      lines.push(`### ${sn.title} (${formatFrenchDate(sn.date)})`);
      lines.push(`*${[sn.speaker, sn.church, sn.category].filter(Boolean).join(' · ')}*`);
      if (sn.notes) lines.push(sn.notes);
      lines.push('');
    }
  }

  if (data.meditations && data.meditations.length > 0) {
    lines.push('', `## Sessions de méditation (${data.meditations.length})`);
    for (const m of data.meditations) {
      lines.push(
        `- **${m.title}** (${m.durationMin} min)${m.scriptureRef ? ` · ${m.scriptureRef}` : ''}`
      );
    }
  }

  if (data.affirmations && data.affirmations.length > 0) {
    lines.push('', `## Affirmations & Déclarations (${data.affirmations.length})`);
    for (const a of data.affirmations) {
      lines.push(
        `- **${a.title}** (${a.category} · Total: ${a.totalCount})${a.scriptureRef ? ` [${a.scriptureRef}]` : ''}`
      );
      lines.push(`  « ${a.statement} »`);
    }
  }

  const dateStamp = new Date().toISOString().slice(0, 10);
  downloadBlob(
    lines.join('\n'),
    `ecole-saint-esprit-archive-${dateStamp}.md`,
    'text/markdown;charset=utf-8'
  );
}

export function exportTestimonyMarkdown(t: Testimony) {
  const lines = [
    `# ${t.title}`,
    `*${t.category} · ${formatFrenchDate(t.date)}${t.scriptureRef ? ` · ${t.scriptureRef}` : ''}*`,
    '',
    t.content,
    '',
    '— École du Saint-Esprit',
  ];
  const slug =
    t.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'temoignage';
  downloadBlob(lines.join('\n'), `${slug}.md`, 'text/markdown;charset=utf-8');
}

export interface ParsedBackupSummary {
  goals: number;
  habits: number;
  gratitude: number;
  dialogues: number;
  divineInstructions: number;
  prayers: number;
  testimonies: number;
  sermons: number;
  sermonNotes: number;
  meditations: number;
  affirmations: number;
  bibleNotes: number;
  articles: number;
  bibleStudies: number;
  readingDays: number;
  books: number;
  bibles: number;
  totalItems: number;
}

export interface ParsedBackupData {
  profile?: Partial<UserProfile>;
  goals?: SpiritualGoal[];
  gratitude?: GratitudeEntry[];
  dialogues?: TwoWayDialogue[];
  divineInstructions?: DivineInstruction[];
  prayers?: PrayerRequest[];
  testimonies?: Testimony[];
  books?: BookMetadata[];
  bibles?: BibleVersionMeta[];
  bibleNotes?: BibleVerseAnnotation[];
  sermons?: Sermon[];
  sermonNotes?: SermonNote[];
  meditations?: MeditationSession[];
  affirmations?: Affirmation[];
  extras: LocalWorkspaceExtras;
}

export type BackupParseResult =
  | { ok: true; data: ParsedBackupData; summary: ParsedBackupSummary; exportedAt?: string; displayName?: string }
  | { ok: false; error: string };

const MAX_IMPORT_CHARS = 15 * 1024 * 1024;

function isRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

function asArrayOfObjects<T extends { id?: unknown }>(raw: unknown, maxItems = 1000): T[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw
    .slice(0, maxItems)
    .filter((item): item is T => isRecord(item) && typeof item.id === 'string' && item.id.trim().length > 0);
}

export function parseAndValidateBackupJson(rawText: string): BackupParseResult {
  if (!rawText || rawText.length > MAX_IMPORT_CHARS) {
    return { ok: false, error: 'Le fichier est vide ou dépasse la limite autorisée (15 Mo).' };
  }

  let parsedUnknown: unknown;
  try {
    parsedUnknown = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Le fichier JSON est malformé et ne peut pas être lu.' };
  }

  if (!isRecord(parsedUnknown)) {
    return { ok: false, error: 'Format JSON invalide : un objet racine est attendu.' };
  }

  // Support direct exports and nested { snapshot: ... } formats
  const root = isRecord(parsedUnknown.snapshot) ? parsedUnknown.snapshot : parsedUnknown;
  const extrasSrc = isRecord(root.extras) ? root.extras : root;

  const goals = asArrayOfObjects<SpiritualGoal>(root.goals);
  const gratitude = asArrayOfObjects<GratitudeEntry>(root.gratitude);
  const dialogues = asArrayOfObjects<TwoWayDialogue>(root.dialogues);
  const divineInstructions = asArrayOfObjects<DivineInstruction>(root.divineInstructions);
  const prayers = asArrayOfObjects<PrayerRequest>(root.prayers);
  const testimonies = asArrayOfObjects<Testimony>(root.testimonies);
  const books = asArrayOfObjects<BookMetadata>(root.books);
  const bibles = asArrayOfObjects<BibleVersionMeta>(root.bibles);
  const bibleNotes = asArrayOfObjects<BibleVerseAnnotation>(root.bibleNotes);
  const sermons = asArrayOfObjects<Sermon>(root.sermons);
  const sermonNotes = asArrayOfObjects<SermonNote>(root.sermonNotes);
  const meditations = asArrayOfObjects<MeditationSession>(root.meditations);
  const affirmations = asArrayOfObjects<Affirmation>(root.affirmations);

  const rawHabits = asArrayOfObjects<HabitItem>(extrasSrc.habits);
  const habits = rawHabits?.map((h) => ({
    ...h,
    title: String(h.title || 'Habitude').slice(0, 160),
    category: String(h.category || 'Prière').slice(0, 80),
    checkedDates: Array.isArray(h.checkedDates)
      ? h.checkedDates.filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)).slice(-730)
      : [],
  }));

  const rawArticles = asArrayOfObjects<ChristianArticle>(extrasSrc.articles);
  const articles = rawArticles?.map((a) => ({
    ...a,
    title: String(a.title || 'Article').slice(0, 240),
    content: String(a.content || '').slice(0, 16000),
    url: isSafeArticleUrl(a.url) || undefined,
  }));

  const rawStudies = asArrayOfObjects<BibleStudyNotebook>(extrasSrc.bibleStudies);
  const bibleStudies = rawStudies?.map((s) => ({
    ...s,
    title: String(s.title || '').slice(0, 240),
    tags: Array.isArray(s.tags) ? s.tags.map(String).slice(0, 20) : [],
    collectedSources: Array.isArray(s.collectedSources) ? s.collectedSources.slice(0, 40) : [],
  }));

  const goalSessions = asArrayOfObjects<GoalFocusSession>(extrasSrc.goalSessions, 200);
  const affirmationPlaylists = asArrayOfObjects<AffirmationPlaylist>(extrasSrc.affirmationPlaylists, 40);

  const goalActionPlans = isRecord(extrasSrc.goalActionPlans)
    ? (extrasSrc.goalActionPlans as GoalActionPlansMap)
    : undefined;
  const goalLinks = isRecord(extrasSrc.goalLinks) ? (extrasSrc.goalLinks as GoalLinksMap) : undefined;
  const readingPlanProgress = isRecord(extrasSrc.readingPlanProgress)
    ? (extrasSrc.readingPlanProgress as unknown as ReadingPlanProgress)
    : undefined;
  const customCategories = isRecord(extrasSrc.customCategories) ? extrasSrc.customCategories : undefined;
  const customUnits = isRecord(extrasSrc.customUnits) ? extrasSrc.customUnits : undefined;
  const motivationBanner = isRecord(extrasSrc.motivationBanner)
    ? (extrasSrc.motivationBanner as unknown as MotivationBannerPrefs)
    : undefined;
  const heroPrefs = isRecord(extrasSrc.heroPrefs)
    ? (extrasSrc.heroPrefs as unknown as HeroBannerPrefs)
    : undefined;

  const extras: LocalWorkspaceExtras = {
    habits,
    goalActionPlans,
    goalLinks,
    goalSessions,
    articles,
    bibleStudies,
    readingPlanProgress,
    customCategories,
    customUnits,
    affirmationPlaylists,
    motivationBanner,
    heroPrefs,
  };

  const readingDays = readingPlanProgress?.completedDaysByPlan
    ? Object.values(readingPlanProgress.completedDaysByPlan).reduce(
        (acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0),
        0
      )
    : 0;

  const summary: ParsedBackupSummary = {
    goals: goals?.length || 0,
    habits: habits?.length || 0,
    gratitude: gratitude?.length || 0,
    dialogues: dialogues?.length || 0,
    divineInstructions: divineInstructions?.length || 0,
    prayers: prayers?.length || 0,
    testimonies: testimonies?.length || 0,
    sermons: sermons?.length || 0,
    sermonNotes: sermonNotes?.length || 0,
    meditations: meditations?.length || 0,
    affirmations: affirmations?.length || 0,
    bibleNotes: bibleNotes?.length || 0,
    articles: articles?.length || 0,
    bibleStudies: bibleStudies?.length || 0,
    readingDays,
    books: books?.length || 0,
    bibles: bibles?.length || 0,
    totalItems: 0,
  };
  summary.totalItems =
    summary.goals +
    summary.habits +
    summary.gratitude +
    summary.dialogues +
    summary.divineInstructions +
    summary.prayers +
    summary.testimonies +
    summary.sermons +
    summary.sermonNotes +
    summary.meditations +
    summary.affirmations +
    summary.bibleNotes +
    summary.articles +
    summary.bibleStudies +
    summary.readingDays +
    summary.books +
    summary.bibles;

  const hasAnyExtrasConfig = Boolean(
    goalActionPlans ||
      goalLinks ||
      goalSessions?.length ||
      customCategories ||
      customUnits ||
      affirmationPlaylists?.length ||
      motivationBanner ||
      heroPrefs
  );

  if (summary.totalItems === 0 && !hasAnyExtrasConfig && !isRecord(root.profile)) {
    return {
      ok: false,
      error: 'Aucune donnée compatible « École du Saint-Esprit » détectée dans ce fichier.',
    };
  }

  return {
    ok: true,
    data: {
      profile: isRecord(root.profile) ? (root.profile as Partial<UserProfile>) : undefined,
      goals,
      gratitude,
      dialogues,
      divineInstructions,
      prayers,
      testimonies,
      books,
      bibles,
      bibleNotes,
      sermons,
      sermonNotes,
      meditations,
      affirmations,
      extras,
    },
    summary,
    exportedAt: typeof parsedUnknown.exportedAt === 'string' ? parsedUnknown.exportedAt : undefined,
    displayName:
      typeof root.displayName === 'string'
        ? root.displayName
        : isRecord(root.profile) && typeof root.profile.displayName === 'string'
          ? root.profile.displayName
          : undefined,
  };
}

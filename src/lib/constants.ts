import type {
  BookAnalysisKind,
  GoalCategory,
  GoalStatus,
  PrayerPriority,
  PrayerStatus,
} from './types';

export const ASSETS = {
  heroMorning: '/src/assets/images/hero_sanctuary_morning_1797705013620.jpg',
  journalStill: '/src/assets/images/journal_contemplation_1797705014332.jpg',
  libraryRoom: '/src/assets/images/library_archive_1797705013113.jpg',
  authWindow: '/src/assets/images/auth_light_window_1797705013152.jpg',
} as const;

export const GOAL_CATEGORIES: Record<GoalCategory, string> = {
  bible: 'Lecture biblique',
  prayer: 'Vie de prière',
  theme: 'Thème biblique',
  books: 'Livres chrétiens',
  character: 'Qualités spirituelles',
  teaching: 'Enseignements & prédications',
};

export const GOAL_STATUS_LABELS: Record<GoalStatus, string> = {
  active: 'En cours',
  completed: 'Atteint',
  paused: 'En pause',
};

export const PRAYER_PRIORITIES: Record<PrayerPriority, string> = {
  high: 'Haute',
  medium: 'Normale',
  low: 'Paisible',
};

export const PRAYER_STATUS_LABELS: Record<PrayerStatus, string> = {
  active: 'Active',
  waiting: 'En attente',
  answered: 'Exaucée',
};

export const PRAYER_CATEGORIES = [
  'Vie spirituelle',
  'Famille & proches',
  'Santé & paix',
  'Travail & vocation',
  'Église & service',
  'Sagesse & discernement',
  'Reconnaissance',
  'Autre',
];

export const TESTIMONY_CATEGORIES = [
  'Prière exaucée',
  'Expérience spirituelle',
  'Transformation personnelle',
  'Bénédiction reçue',
  'Paix dans l’épreuve',
  'Direction & foi',
];

export const BOOK_THEMES = [
  'Vie intérieure',
  'Prière & méditation',
  'Étude biblique',
  'Théologie',
  'Discipulat',
  'Histoire de la foi',
  'Service & leadership',
  'Autre',
];

export const ANALYSIS_KIND_LABELS: Record<BookAnalysisKind, string> = {
  global: 'Résumé global',
  chapter: 'Résumé du chapitre',
  themes: 'Idées & thèmes',
  concepts: 'Concepts expliqués',
  scriptures: 'Références bibliques',
  questions: 'Questions d’étude',
  practical: 'Leçons pratiques',
  study_plan: 'Plan d’étude',
  comparison: 'Comparaison',
};

export const SERMON_STATUS_LABELS: Record<'draft' | 'review' | 'ready' | 'preached', string> = {
  draft: 'Brouillon',
  review: 'En révision',
  ready: 'Prêt',
  preached: 'Prêché',
};

export const SERMON_AI_TASKS: { id: 'outline' | 'context' | 'illustrations' | 'applications' | 'review'; label: string }[] = [
  { id: 'outline', label: 'Plan structuré' },
  { id: 'context', label: 'Contexte & références' },
  { id: 'illustrations', label: 'Illustrations' },
  { id: 'applications', label: 'Applications & questions' },
  { id: 'review', label: 'Relecture & minutage' },
];

export const SERMON_NOTE_CATEGORIES = [
  'Culte dominical',
  'Étude biblique',
  'Conférence / Séminaire',
  'Podcast / Audio',
  'Groupe de maison',
  'Retraite spirituelle',
  'Enseignement doctrinal',
  'Autre',
];

export const AMBIENT_SOUNDS: { id: 'none' | 'rain' | 'forest' | 'pad' | 'ocean' | 'custom'; label: string; description: string }[] = [
  { id: 'none', label: 'Silence', description: 'Recueillement pur sans fond sonore' },
  { id: 'rain', label: 'Pluie douce', description: 'Averse apaisante continue' },
  { id: 'forest', label: 'Vent léger', description: 'Souffle doux en pleine nature' },
  { id: 'pad', label: 'Accord contemplatif', description: 'Nappe harmonique chaleureuse' },
  { id: 'ocean', label: 'Mer lointaine', description: 'Respiration lente des vagues' },
  { id: 'custom', label: 'Mon fichier audio', description: 'MP3, M4A ou WAV importé' },
];

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 Ko';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export interface DailyVerse {
  text: string;
  reference: string;
  encouragement: string;
}

export const DAILY_VERSES: DailyVerse[] = [
  {
    text: 'Une lumière pour guider chaque pas du chemin.',
    reference: 'Psaume 119:105',
    encouragement: 'Accordez-vous quelques minutes de silence aujourd’hui pour méditer ce passage et éclairer une décision concrète.',
  },
  {
    text: 'L’amour, la joie, la paix, la patience et la douceur comme fruits d’une vie renouvelée.',
    reference: 'Galates 5:22-23',
    encouragement: 'La croissance spirituelle se cultive dans la constance du cœur plutôt que dans la précipitation.',
  },
  {
    text: 'Présenter ses besoins avec gratitude et laisser la paix garder le cœur.',
    reference: 'Philippiens 4:6-7',
    encouragement: 'Déposez ce qui pèse sur votre esprit et prenez un instant pour nommer une reconnaissance simple.',
  },
  {
    text: 'Demander avec confiance, chercher avec persévérance et frapper avec foi.',
    reference: 'Matthieu 7:7',
    encouragement: 'Votre fidélité dans l’étude et la prière façonne une écoute plus profonde et paisible.',
  },
  {
    text: 'Laisser la paix régner dans les cœurs et cultiver la reconnaissance.',
    reference: 'Colossiens 3:15',
    encouragement: 'Choisir la reconnaissance au début ou à la fin de la journée transforme durablement le regard.',
  },
  {
    text: 'Demander la sagesse avec humilité à celui qui la donne généreusement.',
    reference: 'Jacques 1:5',
    encouragement: 'N’hésitez pas à noter vos questions ouvertes dans votre journal : le discernement mûrit dans la patience.',
  },
  {
    text: 'Faire silence et reconnaître la grandeur de Dieu.',
    reference: 'Psaume 46:11',
    encouragement: 'Avant d’agir ou de décider, offrez un espace de calme intérieur à votre âme.',
  },
  {
    text: 'Avancer avec confiance et humilité, en remettant ses projets entre les mains de Dieu.',
    reference: 'Proverbes 3:5-6',
    encouragement: 'La foi grandit lorsqu’on avance simplement avec la lumière reçue aujourd’hui.',
  },
  {
    text: 'Trouver un repos véritable pour l’âme fatiguée.',
    reference: 'Matthieu 11:28',
    encouragement: 'Ce sanctuaire est un lieu de ressourcement et de paix, jamais une charge de performance.',
  },
  {
    text: 'Renouveler ses forces dans la patience et la confiance.',
    reference: 'Ésaïe 40:31',
    encouragement: 'Même les petites habitudes fidèles portent des fruits profonds au fil des saisons.',
  },
];

export function getDailyVerse(date = new Date()): DailyVerse {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff = date.getTime() - start.getTime();
  const oneDay = 1000 * 60 * 60 * 24;
  const dayOfYear = Math.floor(diff / oneDay);
  return DAILY_VERSES[dayOfYear % DAILY_VERSES.length];
}

export function todayIso(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatFrenchDate(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function computeGratitudeStreak(dates: string[]): number {
  const unique = new Set(dates.filter(Boolean));
  if (unique.size === 0) return 0;

  let streak = 0;
  const cursor = new Date();
  const todayStr = todayIso();
  if (!unique.has(todayStr)) {
    cursor.setDate(cursor.getDate() - 1);
  }

  while (true) {
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, '0');
    const d = String(cursor.getDate()).padStart(2, '0');
    const key = `${y}-${m}-${d}`;
    if (unique.has(key)) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }

  return streak;
}

import { notifyLocalExtrasMutated } from './extrasEvents';

export type ArticleSourceType =
  | 'social'
  | 'web'
  | 'newsletter'
  | 'whatsapp'
  | 'book'
  | 'other';

export type ArticleReadStatus = 'to_read' | 'read' | 'archived';

export interface ChristianArticle {
  id: string;
  title: string;
  sourceType: ArticleSourceType;
  platform?: string;
  author?: string;
  url?: string;
  category: string;
  tags?: string;
  content: string;
  scriptureRef?: string;
  status: ArticleReadStatus;
  favorite?: boolean;
  date: string; // YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
}

export const ARTICLE_SOURCE_LABELS: Record<ArticleSourceType, string> = {
  social: 'Réseaux sociaux',
  web: 'Web / Blog',
  newsletter: 'Newsletter',
  whatsapp: 'WhatsApp / Partage',
  book: 'Extrait de livre',
  other: 'Autre',
};

export const ARTICLE_STATUS_LABELS: Record<ArticleReadStatus, string> = {
  to_read: 'À lire',
  read: 'Lu',
  archived: 'Archivé',
};

export const DEFAULT_ARTICLE_CATEGORIES = [
  'Foi & Grâce',
  'Prière & Intercession',
  'Vie spirituelle',
  'Famille & Relations',
  'Leadership & Ministère',
  'Théologie & Bible',
  'Témoignage',
];

const STORAGE_KEY = 'ese_christian_articles_v1';

export function loadArticles(): ChristianArticle[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as ChristianArticle[]) : [];
  } catch {
    return [];
  }
}

export function saveArticles(list: ChristianArticle[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    notifyLocalExtrasMutated();
  } catch {
    // ignore storage quota errors
  }
}

export function isSafeArticleUrl(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

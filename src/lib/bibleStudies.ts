import { getCanonicalBook, resolveBookNumberByName } from './bible';
import { notifyLocalExtrasMutated } from './extrasEvents';

export type BibleStudyStatus = 'draft' | 'in_progress' | 'completed' | 'ready';

export type StudySourceSection =
  | 'bibleNote'
  | 'sermon'
  | 'sermonNote'
  | 'bookNote'
  | 'bookAnalysis'
  | 'dialogue'
  | 'divineInstruction'
  | 'prayer'
  | 'testimony'
  | 'gratitude'
  | 'meditation'
  | 'affirmation'
  | 'goal';

export interface CollectedStudySource {
  id: string;
  section: StudySourceSection;
  sectionLabel: string;
  title: string;
  reference?: string;
  excerpt: string;
  date?: string;
  addedAt: string;
}

export interface BibleStudyNotebook {
  id: string;
  title: string;
  status: BibleStudyStatus;
  reference: string;
  passageText: string;
  bookNumber?: number;
  chapter?: number;
  verseStart?: number;
  verseEnd?: number;
  theme: string;
  tags: string[];
  observation: string;
  interpretation: string;
  application: string;
  prayer: string;
  freeNotes: string;
  collectedSources: CollectedStudySource[];
  createdAt: string;
  updatedAt: string;
}

const STUDIES_STORAGE_KEY = 'ese_bible_studies_v1';

export function loadBibleStudies(): BibleStudyNotebook[] {
  try {
    const raw = localStorage.getItem(STUDIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as BibleStudyNotebook[];
    if (!Array.isArray(parsed)) return [];
    return parsed.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  } catch {
    return [];
  }
}

export function saveBibleStudies(studies: BibleStudyNotebook[]): void {
  try {
    localStorage.setItem(STUDIES_STORAGE_KEY, JSON.stringify(studies));
    notifyLocalExtrasMutated();
  } catch {
    // ignore storage quota errors
  }
}

export function parseBibleReferenceString(raw: string): {
  bookNumber: number;
  bookName: string;
  chapter: number;
  verseStart?: number;
  verseEnd?: number;
} | null {
  const clean = (raw || '').trim();
  if (!clean) return null;
  const m = clean.match(/^(.+?)\s+(\d+)(?:[:.,](\d+)(?:\s*[-–]\s*(\d+))?)?/);
  if (!m) return null;
  const bookPart = m[1].trim();
  const chapter = Math.max(1, Number(m[2]));
  const verseStart = m[3] ? Math.max(1, Number(m[3])) : undefined;
  const verseEnd = m[4] ? Math.max(verseStart || 1, Number(m[4])) : verseStart;

  const bookNumber = resolveBookNumberByName(bookPart);
  if (bookNumber >= 1000) return null;
  const canon = getCanonicalBook(bookNumber);
  return {
    bookNumber,
    bookName: canon?.longName || bookPart,
    chapter,
    verseStart,
    verseEnd,
  };
}

export function createEmptyBibleStudy(
  partial?: Partial<BibleStudyNotebook>
): BibleStudyNotebook {
  const now = new Date().toISOString();
  return {
    id: `study_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: '',
    status: 'draft',
    reference: '',
    passageText: '',
    theme: '',
    tags: [],
    observation: '',
    interpretation: '',
    application: '',
    prayer: '',
    freeNotes: '',
    collectedSources: [],
    createdAt: now,
    updatedAt: now,
    ...partial,
  };
}

export function exportBibleStudyMarkdown(study: BibleStudyNotebook): string {
  const lines: string[] = [];
  lines.push(`# ${study.title || 'Étude biblique'}`);
  if (study.reference) lines.push(`**Passage :** ${study.reference}`);
  if (study.theme) lines.push(`**Thème :** ${study.theme}`);
  if (study.tags.length > 0) lines.push(`**Mots-clés :** ${study.tags.join(', ')}`);
  lines.push('');

  if (study.passageText.trim()) {
    lines.push('## Texte biblique');
    lines.push(`> ${study.passageText.trim().replace(/\n/g, '\n> ')}`);
    lines.push('');
  }

  if (study.observation.trim()) {
    lines.push('## 1. Observation');
    lines.push(study.observation.trim());
    lines.push('');
  }
  if (study.interpretation.trim()) {
    lines.push('## 2. Interprétation');
    lines.push(study.interpretation.trim());
    lines.push('');
  }
  if (study.application.trim()) {
    lines.push('## 3. Application');
    lines.push(study.application.trim());
    lines.push('');
  }
  if (study.prayer.trim()) {
    lines.push('## 4. Prière');
    lines.push(study.prayer.trim());
    lines.push('');
  }
  if (study.freeNotes.trim()) {
    lines.push('## Synthèse & notes libres');
    lines.push(study.freeNotes.trim());
    lines.push('');
  }
  if (study.collectedSources.length > 0) {
    lines.push('## Éléments collectés dans l’application');
    for (const s of study.collectedSources) {
      lines.push(
        `- **[${s.sectionLabel}] ${s.title}**${s.reference ? ` (${s.reference})` : ''} : ${s.excerpt}`
      );
    }
    lines.push('');
  }
  return lines.join('\n');
}

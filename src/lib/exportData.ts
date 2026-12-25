import type {
  Affirmation,
  BibleVerseAnnotation,
  BibleVersionMeta,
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
} from './types';
import { formatFrenchDate, GOAL_CATEGORIES, PRAYER_STATUS_LABELS, SERMON_STATUS_LABELS } from './constants';
import type { GoalCategory } from './types';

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

export interface FullExportPayload {
  displayName: string;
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
    lines.push(`- **${g.title}** (${GOAL_CATEGORIES[g.category as GoalCategory] || g.category}) — ${g.currentValue}/${g.targetValue} ${g.unit || ''}`);
    if (g.description) lines.push(`  ${g.description}`);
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

  if (data.bibles && data.bibles.length > 0) {
    lines.push('', `## Bibles importées (${data.bibles.length})`);
    for (const bi of data.bibles) {
      lines.push(`- **${bi.name}** (${bi.bookCount} livres, ${bi.verseCount} versets)`);
    }
  }

  if (data.bibleNotes && data.bibleNotes.length > 0) {
    lines.push('', `## Notes & signets bibliques (${data.bibleNotes.length})`);
    for (const bn of data.bibleNotes) {
      lines.push(`- **${bn.refLabel}** (${bn.bibleName}) : ${bn.note || bn.textSnapshot.slice(0, 140)}`);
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
      lines.push(`- **${m.title}** (${m.durationMin} min)${m.scriptureRef ? ` · ${m.scriptureRef}` : ''}`);
    }
  }

  if (data.affirmations && data.affirmations.length > 0) {
    lines.push('', `## Affirmations & Déclarations (${data.affirmations.length})`);
    for (const a of data.affirmations) {
      lines.push(`- **${a.title}** (${a.category} · Total: ${a.totalCount})${a.scriptureRef ? ` [${a.scriptureRef}]` : ''}`);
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
  const slug = t.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'temoignage';
  downloadBlob(lines.join('\n'), `${slug}.md`, 'text/markdown;charset=utf-8');
}

import { getCanonicalBook, resolveBookNumberByName } from './bible';
import { todayIso } from './constants';
import { notifyLocalExtrasMutated } from './extrasEvents';

export interface PlanPassage {
  bookNumber: number;
  label: string;
  chapter: number;
}

export interface ReadingPlanDay {
  day: number;
  title: string;
  note?: string;
  passages: PlanPassage[];
}

export interface ReadingPlan {
  id: string;
  name: string;
  description: string;
  durationDays: number;
  isCustom?: boolean;
  isAiGenerated?: boolean;
  themeId?: string;
  days: ReadingPlanDay[];
}

export interface ReadingPlanProgress {
  activePlanId: string;
  completedDaysByPlan: Record<string, number[]>;
  checkDates: string[]; // ISO dates YYYY-MM-DD for streak
  customPlans: ReadingPlan[];
}

export type PlanPace = 'gentle' | 'balanced' | 'deep';

export interface AiPlanTheme {
  id: string;
  label: string;
  subtitle: string;
  gradient: string;
  emoji: string;
  focusSuggestions: string[];
  curatedPool: [number, number, string][]; // [bookNumber, chapter, shortNote]
}

const STORAGE_KEY = 'ese_reading_plans_v1';

// Canonical chapter counts (66 books) — strictly aligned with CANONICAL_BOOKS in bible.ts
export const BOOK_CHAPTER_COUNTS: [number, number][] = [
  [10, 50], [20, 40], [30, 27], [40, 36], [50, 34], [60, 24], [70, 21], [80, 4],
  [90, 31], [100, 24], [110, 22], [120, 25], [130, 29], [140, 36], [150, 10], [160, 13],
  [190, 10], [220, 42], [230, 150], [240, 31], [250, 12], [260, 8], [290, 66], [300, 52],
  [310, 5], [330, 48], [340, 12], [350, 14], [360, 3], [370, 9], [380, 1], [390, 4],
  [400, 7], [410, 3], [420, 3], [430, 3], [440, 2], [450, 14], [460, 4],
  [470, 28], [480, 16], [490, 24], [500, 21], [510, 28], [520, 16], [530, 16], [540, 13],
  [550, 6], [560, 6], [570, 4], [580, 4], [590, 5], [600, 3], [610, 6], [620, 4],
  [630, 3], [640, 1], [650, 13], [660, 5], [670, 5], [680, 3], [690, 5], [700, 1],
  [710, 1], [720, 1], [730, 22],
];

const CHAPTER_COUNT_MAP = new Map<number, number>(BOOK_CHAPTER_COUNTS);

export function getBookMaxChapter(bookNumber: number): number {
  return CHAPTER_COUNT_MAP.get(bookNumber) ?? 1;
}

export const AI_PLAN_THEMES: AiPlanTheme[] = [
  {
    id: 'emotions',
    label: 'Émotions & cœur',
    subtitle: 'Paix face à l’anxiété, la tristesse et les fardeaux intérieurs.',
    gradient: 'from-[#F6E6CE] via-[#F2D5B8] to-[#E9C1A4]',
    emoji: '🌅',
    focusSuggestions: ['Apaiser l’anxiété', 'Retrouver la joie', 'Surmonter la fatigue', 'Consolation et paix'],
    curatedPool: [
      [230, 23, 'Le Berger qui restaure l’âme et guide près des eaux paisibles.'],
      [570, 4, 'Déposer toute inquiétude dans la prière pour recevoir la paix de Dieu.'],
      [230, 34, 'Le Seigneur est proche de ceux qui ont le cœur brisé.'],
      [290, 41, 'Ne crains rien, car je suis avec toi et je te fortifie.'],
      [470, 11, 'Venez à moi, vous tous qui êtes fatigués, et je vous donnerai du repos.'],
      [230, 46, 'Dieu est un refuge et un appui, un secours toujours présent.'],
      [230, 42, 'Espérer en Dieu même au milieu de l’abattement intérieur.'],
      [500, 14, 'La paix de Jésus dépasse celle que le monde propose.'],
      [230, 91, 'Habiter à l’abri du Très-Haut et trouver un repos profond.'],
      [670, 5, 'Déchargez-vous sur lui de tous vos soucis, car il prend soin de vous.'],
      [230, 121, 'Lever les yeux vers le Créateur qui veille sans relâche.'],
      [290, 40, 'Ceux qui espèrent en l’Éternel renouvellent leur force.'],
      [540, 1, 'Le Dieu de toute consolation nous encourage dans l’épreuve.'],
      [230, 139, 'Être connu pleinement et aimé personnellement par Dieu.'],
    ],
  },
  {
    id: 'love',
    label: 'Amour & mariage',
    subtitle: 'Sagesse pour aimer, bâtir le couple et prendre soin des relations.',
    gradient: 'from-[#EBD7CC] via-[#DFC1B4] to-[#D4ADA0]',
    emoji: '🤝',
    focusSuggestions: ['Renforcer notre couple', 'Pardon et réconciliation', 'Mieux communiquer', 'Attendre avec sagesse'],
    curatedPool: [
      [530, 13, 'Les traits concrets de l’amour véritable : patient, humble, fidèle.'],
      [560, 5, 'Vivre dans le respect mutuel, la tendresse et le don de soi.'],
      [260, 2, 'La beauté et la valeur d’un amour attentif et fidèle.'],
      [240, 3, 'La bienveillance et la vérité comme fondements des relations.'],
      [580, 3, 'Se supporter les uns les autres et cultiver le pardon.'],
      [250, 4, 'Deux valent mieux qu’un : l’alliance qui relève dans l’épreuve.'],
      [690, 4, 'Aimer concrètement parce que Dieu nous a aimés le premier.'],
      [10, 2, 'L’intention originelle de Dieu pour la communion et le couple.'],
      [520, 12, 'Honorer l’autre et vivre un amour sincère sans hypocrisie.'],
      [80, 1, 'La fidélité désintéressée au cœur d’une alliance solide.'],
      [240, 15, 'Une réponse douce calme la colère et bâtit la paix.'],
      [670, 3, 'La douceur, la bienveillance et l’écoute au sein du foyer.'],
      [500, 15, 'Demeurer dans l’amour du Christ pour aimer les autres.'],
      [260, 8, 'La force durable d’un amour authentique.'],
    ],
  },
  {
    id: 'parenting',
    label: 'Parentalité',
    subtitle: 'Encouragement et sagesse pour accompagner et éduquer ses enfants.',
    gradient: 'from-[#E8E2D2] via-[#DCD6C2] to-[#CFC7AE]',
    emoji: '📖',
    focusSuggestions: ['Patience au quotidien', 'Transmettre la foi', 'Sagesse pour éduquer', 'Protéger nos enfants'],
    curatedPool: [
      [50, 6, 'Transmettre la Parole avec naturel dans le quotidien du foyer.'],
      [240, 22, 'Former et orienter un enfant avec constance et bienveillance.'],
      [230, 127, 'Les enfants sont un héritage et une bénédiction confiés par Dieu.'],
      [560, 6, 'Encourager sans irriter et élever dans la sagesse du Seigneur.'],
      [240, 4, 'Écouter l’instruction et nourrir un cœur attentif.'],
      [480, 10, 'Jésus accueille et bénit les petits enfants avec tendresse.'],
      [660, 1, 'Demander la sagesse à Dieu pour chaque décision éducative.'],
      [580, 3, 'La douceur et la paix dans nos paroles familiales.'],
      [240, 1, 'Les premiers pas vers la sagesse et le discernement.'],
      [550, 5, 'Cultiver le fruit de l’Esprit à la maison : patience et douceur.'],
      [90, 1, 'La prière persévérante d’Anne pour son enfant.'],
      [620, 1, 'La foi transmise de génération en génération dans la famille.'],
      [230, 78, 'Raconter aux enfants la fidélité et les merveilles de Dieu.'],
      [490, 2, 'Grandir en sagesse, en stature et en grâce devant Dieu.'],
    ],
  },
  {
    id: 'family',
    label: 'Famille',
    subtitle: 'Unité, pardon, protection et bénédiction sur votre maison.',
    gradient: 'from-[#F1E8D5] via-[#E5D5B6] to-[#D8C19A]',
    emoji: '🏡',
    focusSuggestions: ['Restaurer l’unité', 'Prier pour mes proches', 'Pardonner en famille', 'Bâtir la paix'],
    curatedPool: [
      [60, 24, 'Moi et ma maison, nous servirons le Seigneur.'],
      [230, 128, 'La joie et la paix d’un foyer qui marche avec Dieu.'],
      [230, 133, 'Combien il est bon de demeurer unis dans l’harmonie.'],
      [510, 16, 'Le salut et la transformation pour toute la maison.'],
      [10, 50, 'Choisir le pardon et voir Dieu transformer le mal en bien.'],
      [490, 15, 'Le cœur du Père qui accueille et restaure les siens.'],
      [240, 24, 'Une maison se bâtit par la sagesse et l’intelligence.'],
      [550, 6, 'Porter les fardeaux les uns des autres avec humilité.'],
      [240, 17, 'Un cœur joyeux est un remède pour toute la famille.'],
      [520, 15, 'Accueillir les autres comme le Christ nous a accueillis.'],
      [530, 12, 'Chaque membre compte et enrichit l’ensemble.'],
      [230, 103, 'La bonté de Dieu qui se transmet aux générations.'],
      [80, 2, 'La générosité et la bienveillance au cœur d’un foyer.'],
      [560, 4, 'Conserver l’unité par le lien de la paix et de l’humilité.'],
    ],
  },
  {
    id: 'faith',
    label: 'Foi & croissance',
    subtitle: 'Affermir sa relation avec Christ et enraciner sa vie dans la Parole.',
    gradient: 'from-[#DCE8E0] via-[#C6DDD0] to-[#AFCFC0]',
    emoji: '🌱',
    focusSuggestions: ['Découvrir Jésus', 'Approfondir ma foi', 'Vaincre le doute', 'Marcher chaque jour'],
    curatedPool: [
      [500, 1, 'Jésus, la Parole vivante et la lumière qui éclaire tout homme.'],
      [650, 11, 'Les témoins de la foi qui ont marché avec confiance.'],
      [520, 8, 'Aucune condamnation et rien ne nous sépare de l’amour de Dieu.'],
      [500, 15, 'Demeurer attaché au cep véritable pour porter du fruit.'],
      [560, 2, 'Sauvés par grâce, créés pour marcher dans de bonnes œuvres.'],
      [660, 2, 'Une foi vivante qui s’exprime avec authenticité et amour.'],
      [520, 5, 'La foi produit la paix, la persévérance et l’espérance.'],
      [470, 5, 'Le cœur du Royaume : les Béatitudes et la lumière du monde.'],
      [570, 3, 'Connaître Christ et tendre vers le but de son appel.'],
      [500, 3, 'Naître de nouveau et découvrir l’amour immense du Père.'],
      [580, 2, 'Être enraciné et affermi dans la vérité en Christ.'],
      [650, 12, 'Garder les yeux fixés sur Jésus qui perfectionne notre foi.'],
      [680, 1, 'Grandir chaque jour dans la grâce et la connaissance de Jésus.'],
      [230, 119, 'La Parole comme une lampe devant chacun de nos pas.'],
    ],
  },
  {
    id: 'prayer',
    label: 'Prière & discernement',
    subtitle: 'Développer une écoute paisible, constante et ancrée dans la Bible.',
    gradient: 'from-[#DEE4EE] via-[#CBD6E6] to-[#B7C7DE]',
    emoji: '🕊️',
    focusSuggestions: ['Persévérer en prière', 'Apprendre à écouter', 'Combattre la distraction', 'Intercéder avec foi'],
    curatedPool: [
      [470, 6, 'Le silence du lieu secret et la prière du Notre Père.'],
      [490, 11, 'Demander avec confiance et recevoir l’Esprit Saint.'],
      [490, 18, 'Prier sans se décourager et demeurer humble devant Dieu.'],
      [590, 5, 'Prier sans cesse et rendre grâce en toute circonstance.'],
      [560, 6, 'Veiller dans la prière avec l’armure spirituelle.'],
      [230, 5, 'Offrir dès le matin sa prière et rester en attente.'],
      [230, 27, 'Une seule chose demandée : contempler la beauté du Seigneur.'],
      [230, 63, 'Chercher la présence de Dieu avec soif et confiance.'],
      [340, 6, 'La constance quotidienne de Daniel dans la prière.'],
      [500, 17, 'La prière de Jésus pour l’unité et la protection des siens.'],
      [660, 5, 'La prière sincère du juste a une grande efficacité.'],
      [520, 8, 'L’Esprit vient au secours de notre faiblesse dans la prière.'],
      [230, 145, 'L’Éternel est proche de tous ceux qui l’invoquent avec vérité.'],
      [510, 4, 'La puissance d’une communauté unie dans la prière.'],
    ],
  },
  {
    id: 'direction',
    label: 'Direction & décisions',
    subtitle: 'Clarté et sagesse biblique avant un choix ou une nouvelle saison.',
    gradient: 'from-[#EAE3F2] via-[#D9CCE8] to-[#C8B7DC]',
    emoji: '🧭',
    focusSuggestions: ['Prendre une décision', 'Trouver mon appel', 'Changer de saison', 'Sagesse professionnelle'],
    curatedPool: [
      [240, 3, 'Se confier en l’Éternel de tout son cœur pour aplanir ses sentiers.'],
      [230, 32, 'Dieu promet d’instruire et de montrer la voie à suivre.'],
      [230, 25, 'Fais-moi connaître tes chemins et conduis-moi dans ta vérité.'],
      [660, 1, 'Si quelqu’un manque de sagesse, qu’il la demande avec foi.'],
      [290, 30, 'Une voix de sagesse qui indique le chemin droit.'],
      [300, 29, 'Des projets de paix et d’espérance confiés à Dieu.'],
      [240, 16, 'Recommande tes œuvres au Seigneur et tes projets s’affermiront.'],
      [60, 1, 'Avancer avec force et courage dans la nouvelle saison.'],
      [230, 37, 'Faire ses délices de l’Éternel et lui remettre son sort.'],
      [290, 43, 'Dieu ouvre un chemin même au milieu du désert.'],
      [520, 12, 'Le renouvellement de l’intelligence pour discerner le bon choix.'],
      [500, 10, 'Reconnaître la voix du Bon Berger qui appelle ses brebis.'],
      [240, 2, 'La sagesse protège et guide ceux qui la recherchent.'],
      [230, 16, 'Le Seigneur montre le sentier de la vie et la joie en sa présence.'],
    ],
  },
  {
    id: 'work',
    label: 'Travail & finances',
    subtitle: 'Intégrité, sérénité matérielle, générosité et équilibre quotidien.',
    gradient: 'from-[#E5E8DC] via-[#D4D9C4] to-[#C3C9AC]',
    emoji: '🌾',
    focusSuggestions: ['Sérénité financière', 'Exceller au travail', 'Sortir des dettes', 'Générosité et sagesse'],
    curatedPool: [
      [470, 6, 'Chercher d’abord le Royaume : Dieu connaît tous vos besoins.'],
      [240, 10, 'La bénédiction de Dieu enrichit sans ajouter de chagrin.'],
      [580, 3, 'Tout faire de bon cœur, comme pour le Seigneur.'],
      [240, 21, 'Des plans réfléchis et honnêtes mènent à la stabilité.'],
      [610, 6, 'La paix du contentement et la liberté face à l’inquiétude matérielle.'],
      [540, 9, 'Une générosité joyeuse qui produit la reconnaissance.'],
      [240, 3, 'Honorer le Seigneur avec ses premiers fruits et sa sagesse.'],
      [490, 16, 'La fidélité dans les petites choses prépare de plus grandes responsabilités.'],
      [250, 5, 'Goûter avec paix le fruit de son travail quotidien.'],
      [50, 8, 'Reconnaître que Dieu donne la force pour accomplir son œuvre.'],
      [460, 3, 'Apprendre la confiance dans le domaine de la générosité.'],
      [650, 13, 'Être rassuré : Dieu ne délaisse ni n’abandonne jamais.'],
      [240, 6, 'Constance, prévoyance et discipline dans l’effort quotidien.'],
      [230, 1, 'Porter du fruit en sa saison grâce à des racines solides.'],
    ],
  },
];

function flattenChapters(filterFn: (bookNumber: number) => boolean): PlanPassage[] {
  const out: PlanPassage[] = [];
  for (const [bookNum, count] of BOOK_CHAPTER_COUNTS) {
    if (!filterFn(bookNum)) continue;
    const canon = getCanonicalBook(bookNum);
    const label = canon?.longName || `Livre ${bookNum}`;
    for (let ch = 1; ch <= count; ch++) {
      out.push({ bookNumber: bookNum, label: `${label} ${ch}`, chapter: ch });
    }
  }
  return out;
}

function distributeAcrossDays(passages: PlanPassage[], daysCount: number): ReadingPlanDay[] {
  const days: ReadingPlanDay[] = [];
  const total = passages.length;
  for (let d = 0; d < daysCount; d++) {
    const start = Math.floor((d * total) / daysCount);
    const end = Math.floor(((d + 1) * total) / daysCount);
    const slice = passages.slice(start, Math.max(start + 1, end));
    const first = slice[0]?.label || '';
    const last = slice[slice.length - 1]?.label || '';
    const title = slice.length > 1 ? `${first} — ${last}` : first;
    days.push({ day: d + 1, title, passages: slice });
  }
  return days;
}

export function getPresetReadingPlans(): ReadingPlan[] {
  const psalmsProverbsDays: ReadingPlanDay[] = [];
  const psPerDay = Math.ceil(150 / 31);
  for (let d = 1; d <= 31; d++) {
    const passages: PlanPassage[] = [];
    const startPs = (d - 1) * psPerDay + 1;
    for (let p = startPs; p < startPs + psPerDay && p <= 150; p++) {
      passages.push({ bookNumber: 230, label: `Psaumes ${p}`, chapter: p });
    }
    passages.push({ bookNumber: 240, label: `Proverbes ${d}`, chapter: d });
    const title =
      passages.length > 1
        ? `Psaumes ${startPs}-${Math.min(150, startPs + psPerDay - 1)} & Prov. ${d}`
        : `Proverbes ${d}`;
    psalmsProverbsDays.push({ day: d, title, passages });
  }

  const gospels = flattenChapters((bn) => bn >= 470 && bn <= 500);
  const nt = flattenChapters((bn) => bn >= 470);
  const full = flattenChapters(() => true);

  return [
    {
      id: 'gospels-30',
      name: 'Les Évangiles en 30 jours',
      description: 'Parcourez Matthieu, Marc, Luc et Jean pour contempler la vie de Jésus-Christ (~3 chap./jour).',
      durationDays: 30,
      days: distributeAcrossDays(gospels, 30),
    },
    {
      id: 'psalms-proverbs-31',
      name: 'Psaumes & Proverbes (31 jours)',
      description: 'Sagesse et louange quotidienne inspirées du rythme mensuel classique.',
      durationDays: 31,
      days: psalmsProverbsDays,
    },
    {
      id: 'nt-90',
      name: 'Nouveau Testament en 90 jours',
      description: 'Une lecture équilibrée des 260 chapitres du Nouveau Testament (~3 chap./jour).',
      durationDays: 90,
      days: distributeAcrossDays(nt, 90),
    },
    {
      id: 'bible-365',
      name: 'Toute la Bible en 1 an',
      description: 'Les 1 189 chapitres de la Genèse à l’Apocalypse répartis sur 365 jours.',
      durationDays: 365,
      days: distributeAcrossDays(full, 365),
    },
  ];
}

export function loadReadingPlanProgress(): ReadingPlanProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ReadingPlanProgress>;
      return {
        activePlanId: parsed.activePlanId || 'gospels-30',
        completedDaysByPlan: parsed.completedDaysByPlan || {},
        checkDates: Array.isArray(parsed.checkDates) ? parsed.checkDates : [],
        customPlans: Array.isArray(parsed.customPlans) ? parsed.customPlans : [],
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    activePlanId: 'gospels-30',
    completedDaysByPlan: {},
    checkDates: [],
    customPlans: [],
  };
}

export function saveReadingPlanProgress(next: ReadingPlanProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    notifyLocalExtrasMutated();
  } catch {
    // ignore storage errors
  }
}

export function togglePlanDay(
  prev: ReadingPlanProgress,
  planId: string,
  dayNum: number
): ReadingPlanProgress {
  const existing = new Set(prev.completedDaysByPlan[planId] || []);
  const checkDates = new Set(prev.checkDates);
  if (existing.has(dayNum)) {
    existing.delete(dayNum);
  } else {
    existing.add(dayNum);
    checkDates.add(todayIso());
  }
  const next: ReadingPlanProgress = {
    ...prev,
    completedDaysByPlan: {
      ...prev.completedDaysByPlan,
      [planId]: Array.from(existing).sort((a, b) => a - b),
    },
    checkDates: Array.from(checkDates).sort(),
  };
  saveReadingPlanProgress(next);
  return next;
}

export function computeReadingStreak(dates: string[]): number {
  const set = new Set(dates.filter(Boolean));
  if (set.size === 0) return 0;
  let streak = 0;
  const cursor = new Date();
  if (!set.has(todayIso())) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (true) {
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
    if (set.has(key)) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

export function buildCustomReadingPlan(
  name: string,
  bookNumbers: number | number[],
  durationDays: number
): ReadingPlan {
  const rawList = Array.isArray(bookNumbers) ? bookNumbers : [bookNumbers];
  const uniqueSet = new Set(rawList.filter((bn) => CHAPTER_COUNT_MAP.has(bn)));
  if (uniqueSet.size === 0) uniqueSet.add(500);
  const selectedIds = Array.from(uniqueSet).sort((a, b) => a - b);
  const selectedNames = selectedIds.map((bn) => getCanonicalBook(bn)?.longName || 'Livre');
  const chapterCount = selectedIds.reduce((sum, bn) => sum + getBookMaxChapter(bn), 0);
  const safeDays = Math.max(1, Math.min(durationDays, Math.max(1, chapterCount)));
  const passages = flattenChapters((bn) => uniqueSet.has(bn));
  const summaryLabel =
    selectedNames.length === 1
      ? selectedNames[0]
      : selectedNames.length <= 3
        ? selectedNames.join(', ')
        : `${selectedNames.slice(0, 2).join(', ')} +${selectedNames.length - 2} autres`;
  const defaultTitle =
    selectedNames.length === 1
      ? `${selectedNames[0]} en ${safeDays} j`
      : `${selectedNames.length} livres en ${safeDays} j`;
  return {
    id: `custom_${Date.now().toString(36)}`,
    name: name.trim() || defaultTitle,
    description: `Plan personnalisé sur ${summaryLabel} (${chapterCount} chapitres).`,
    durationDays: safeDays,
    isCustom: true,
    days: distributeAcrossDays(passages, safeDays),
  };
}

/** Curated offline fallback so the 4-step Ethan Bible wizard always succeeds. */
export function buildCuratedThemePlan(
  themeId: string,
  focusDetail: string,
  durationDays: number,
  pace: PlanPace
): ReadingPlan {
  const theme = AI_PLAN_THEMES.find((t) => t.id === themeId) || AI_PLAN_THEMES[0];
  const safeDays = Math.max(3, Math.min(30, durationDays));
  const chaptersPerDay = pace === 'deep' ? 2 : 1;
  const pool = theme.curatedPool;
  const days: ReadingPlanDay[] = [];

  for (let d = 0; d < safeDays; d++) {
    const passages: PlanPassage[] = [];
    const primary = pool[d % pool.length];
    const pCanon = getCanonicalBook(primary[0]);
    const pCh = Math.max(1, Math.min(primary[1], getBookMaxChapter(primary[0])));
    passages.push({
      bookNumber: primary[0],
      label: `${pCanon?.longName || 'Psaumes'} ${pCh}`,
      chapter: pCh,
    });

    if (chaptersPerDay > 1) {
      const secondary = pool[(d + 7) % pool.length];
      const sCanon = getCanonicalBook(secondary[0]);
      const sCh = Math.max(1, Math.min(secondary[1], getBookMaxChapter(secondary[0])));
      if (!(secondary[0] === primary[0] && sCh === pCh)) {
        passages.push({
          bookNumber: secondary[0],
          label: `${sCanon?.longName || 'Proverbes'} ${sCh}`,
          chapter: sCh,
        });
      }
    }

    days.push({
      day: d + 1,
      title: passages.map((p) => p.label).join(' & '),
      note: primary[2],
      passages,
    });
  }

  return {
    id: `ai_${Date.now().toString(36)}`,
    name: `${theme.label} (${safeDays} j)`,
    description: focusDetail.trim()
      ? `Parcours personnalisé autour de : ${focusDetail.trim()}`
      : theme.subtitle,
    durationDays: safeDays,
    isCustom: true,
    isAiGenerated: true,
    themeId: theme.id,
    days,
  };
}

interface RawAiPlanDay {
  day?: number;
  title?: string;
  bookName?: string;
  chapter?: number;
  note?: string;
}

interface RawAiPlanResponse {
  name?: string;
  description?: string;
  days?: RawAiPlanDay[];
}

export function normalizeAiPlanResponse(
  raw: RawAiPlanResponse,
  themeId: string,
  focusDetail: string,
  durationDays: number
): ReadingPlan {
  const theme = AI_PLAN_THEMES.find((t) => t.id === themeId) || AI_PLAN_THEMES[0];
  const rawDays = Array.isArray(raw.days) ? raw.days : [];
  if (rawDays.length === 0) {
    return buildCuratedThemePlan(themeId, focusDetail, durationDays, 'balanced');
  }

  const days: ReadingPlanDay[] = rawDays.slice(0, 30).map((item, idx) => {
    const resolvedBook = resolveBookNumberByName(String(item.bookName || ''), -1);
    const fallback = theme.curatedPool[idx % theme.curatedPool.length];
    const bookNumber = resolvedBook < 1000 ? resolvedBook : fallback[0];
    const maxCh = getBookMaxChapter(bookNumber);
    const chNum = Math.max(1, Math.min(Number(item.chapter) || fallback[1], maxCh));
    const canon = getCanonicalBook(bookNumber);
    const label = `${canon?.longName || 'Psaumes'} ${chNum}`;
    return {
      day: idx + 1,
      title: String(item.title || '').trim() || label,
      note: String(item.note || '').trim() || fallback[2],
      passages: [{ bookNumber, label, chapter: chNum }],
    };
  });

  return {
    id: `ai_${Date.now().toString(36)}`,
    name: String(raw.name || '').trim().slice(0, 80) || `${theme.label} (${days.length} j)`,
    description:
      String(raw.description || '').trim().slice(0, 260) ||
      focusDetail.trim() ||
      theme.subtitle,
    durationDays: days.length,
    isCustom: true,
    isAiGenerated: true,
    themeId: theme.id,
    days,
  };
}

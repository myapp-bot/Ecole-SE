import { getCanonicalBook } from './bible';
import type { ParsedBibleVerse } from './types';

export interface CrossRefEntry {
  bookNumber: number;
  bookName: string;
  chapter: number;
  verse: number;
  reference: string;
  excerpt: string;
  note: string;
}

export interface OfflineConcordanceResult {
  theme: string;
  definition: string;
  strongHint?: string;
  entries: CrossRefEntry[];
  source: 'offline';
}

type RefTuple = [bookNumber: number, chapter: number, verse: number, note: string];

function toEntry(
  [bookNumber, chapter, verse, note]: RefTuple,
  versesLookup?: Map<string, string>
): CrossRefEntry {
  const canon = getCanonicalBook(bookNumber);
  const bookName = canon?.longName || `Livre ${bookNumber}`;
  const reference = `${bookName} ${chapter}:${verse}`;
  const liveText = versesLookup?.get(`${bookNumber}:${chapter}:${verse}`) || '';
  return {
    bookNumber,
    bookName,
    chapter,
    verse,
    reference,
    excerpt: liveText ? liveText.slice(0, 220) : '',
    note,
  };
}

function buildVerseMap(verses?: ParsedBibleVerse[]): Map<string, string> | undefined {
  if (!verses || verses.length === 0) return undefined;
  const map = new Map<string, string>();
  for (const v of verses) {
    map.set(`${v.bookNumber}:${v.chapter}:${v.verse}`, v.text);
  }
  return map;
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

interface ThemeRecord {
  label: string;
  aliases: string[];
  definition: string;
  strongHint?: string;
  refs: RefTuple[];
}

const OFFLINE_THEMES: ThemeRecord[] = [
  {
    label: 'Grâce',
    aliases: ['grace', 'faveur', 'fahasoavana', 'misericorde', 'mercy'],
    definition: 'Faveur imméritée de Dieu offerte librement par Jésus-Christ, source du salut et de la force quotidienne.',
    strongHint: 'G5485 charis · H2580 chen',
    refs: [
      [560, 2, 8, 'Le salut est un don de la grâce par la foi, non par les œuvres.'],
      [540, 12, 9, 'La grâce de Dieu suffit et sa puissance s’accomplit dans la faiblesse.'],
      [520, 3, 24, 'Justifiés gratuitement par sa grâce grâce à la rédemption en Christ.'],
      [500, 1, 16, 'De sa plénitude nous avons tous reçu grâce sur grâce.'],
      [600, 2, 11, 'La grâce de Dieu source de salut a été manifestée à tous.'],
      [650, 4, 16, 'Approchons-nous avec assurance du trône de la grâce.'],
    ],
  },
  {
    label: 'Pardon',
    aliases: ['pardon', 'pardonner', 'famela-keloka', 'forgiveness', 'forgive', 'culpabilite'],
    definition: 'Libération de la dette morale et restauration de la communion avec Dieu et avec son prochain.',
    strongHint: 'G859 aphesis · H5545 salach',
    refs: [
      [690, 1, 9, 'Si nous confessons nos péchés, Dieu est fidèle et juste pour pardonner.'],
      [230, 103, 12, 'Autant l’orient est éloigné de l’occident, autant il éloigne nos transgressions.'],
      [230, 32, 1, 'Heureux celui à qui la transgression est remise et le péché pardonné.'],
      [580, 3, 13, 'Pardonnez-vous réciproquement comme le Seigneur vous a pardonné.'],
      [560, 4, 32, 'Soyez bons, compatissants, vous pardonnant comme Dieu vous a pardonné en Christ.'],
      [470, 6, 14, 'Le lien entre le pardon reçu de Dieu et celui que nous accordons.'],
    ],
  },
  {
    label: 'Repentance',
    aliases: ['repentance', 'repentir', 'conversion', 'fibebahana', 'contrition', 'peche'],
    definition: 'Changement profond de pensée, de cœur et de direction qui ramène vers la miséricorde de Dieu.',
    strongHint: 'G3341 metanoia · H7725 shuv',
    refs: [
      [230, 51, 17, 'Le vrai sacrifice agréable à Dieu est un esprit brisé et un cœur contrit.'],
      [510, 3, 19, 'Repentez-vous et convertissez-vous afin que vos péchés soient effacés.'],
      [100, 12, 13, 'La confession immédiate de David face au prophète Nathan.'],
      [140, 7, 14, 'S’humilier, prier, chercher la face de Dieu et se détourner de ses mauvaises voies.'],
      [490, 15, 7, 'La joie dans le ciel pour un seul pécheur qui se repent.'],
      [670, 5, 6, 'S’humilier sous la puissante main de Dieu afin qu’il nous élève.'],
    ],
  },
  {
    label: 'Paix',
    aliases: ['paix', 'fiadanana', 'peace', 'anxiete', 'inquietude', 'repos', 'stress'],
    definition: 'Shalom biblique : plénitude intérieure, réconciliation avec Dieu et sérénité au cœur des tempêtes.',
    strongHint: 'G1515 eirene · H7965 shalom',
    refs: [
      [500, 14, 27, 'Jésus donne une paix différente de celle du monde.'],
      [570, 4, 7, 'La paix de Dieu, qui surpasse toute intelligence, garde le cœur et les pensées.'],
      [290, 26, 3, 'À celui qui est ferme dans ses sentiments, tu assures la paix.'],
      [520, 5, 1, 'Étant justifiés par la foi, nous avons la paix avec Dieu.'],
      [230, 4, 8, 'Je me couche et je m’endors en paix grâce à la garde du Seigneur.'],
      [580, 3, 15, 'Que la paix de Christ règne dans vos cœurs.'],
    ],
  },
  {
    label: 'Foi',
    aliases: ['foi', 'finoana', 'faith', 'confiance', 'croire', 'doute'],
    definition: 'Confiance active et persévérante dans la personne, le caractère et les promesses de Dieu.',
    strongHint: 'G4102 pistis · H530 emunah',
    refs: [
      [650, 11, 1, 'La foi est une ferme assurance des choses qu’on espère.'],
      [520, 10, 17, 'La foi vient de ce qu’on entend, et ce qu’on entend vient de la parole de Christ.'],
      [540, 5, 7, 'Nous marchons par la foi et non par la vue.'],
      [480, 11, 22, 'Jésus invite à avoir foi en Dieu face aux montagnes.'],
      [660, 2, 17, 'La foi authentique s’exprime et vit par les œuvres.'],
      [240, 3, 5, 'Se confier en l’Éternel de tout son cœur sans s’appuyer sur sa seule sagesse.'],
    ],
  },
  {
    label: 'Amour',
    aliases: ['amour', 'fitiavana', 'love', 'charite', 'bienveillance', 'aimer'],
    definition: 'Agapè : amour fidèle, désintéressé et actif dont Dieu lui-même est la source et le modèle.',
    strongHint: 'G26 agape · H160 ahabah',
    refs: [
      [530, 13, 4, 'L’amour est patient, plein de bonté, humble et persévérant.'],
      [690, 4, 8, 'Dieu est amour ; aimer révèle que nous le connaissons.'],
      [500, 3, 16, 'Dieu a tant aimé le monde qu’il a donné son Fils unique.'],
      [520, 8, 38, 'Rien ne peut nous séparer de l’amour de Dieu en Jésus-Christ.'],
      [500, 13, 34, 'Le commandement nouveau : s’aimer comme Jésus a aimé.'],
      [580, 3, 14, 'Par-dessus tout, revêtez-vous de l’amour, le lien de la perfection.'],
    ],
  },
  {
    label: 'Mariage',
    aliases: ['mariage', 'couple', 'fanambadiana', 'marriage', 'epoux', 'epouse', 'alliance', 'fiancailles'],
    definition: 'Alliance sacrée voulue par Dieu, fondée sur la fidélité, le respect mutuel, la vérité et le don de soi.',
    strongHint: 'G1062 gamos · H1285 berith',
    refs: [
      [10, 2, 24, 'L’homme quittera père et mère et s’attachera à sa femme : une seule chair.'],
      [560, 5, 25, 'Aimer sa femme comme Christ a aimé l’Église et s’est livré pour elle.'],
      [530, 13, 7, 'L’amour excuse tout, croit tout, espère tout, supporte tout.'],
      [250, 4, 9, 'Deux valent mieux qu’un : l’alliance qui relève dans l’épreuve.'],
      [580, 3, 19, 'Bienveillance et absence d’amertume au cœur de la relation conjugale.'],
      [670, 3, 7, 'Honorer et comprendre son conjoint afin que rien ne fasse obstacle aux prières.'],
    ],
  },
  {
    label: 'Famille',
    aliases: ['famille', 'foyer', 'maison', 'fianakaviana', 'family', 'enfants', 'parents'],
    definition: 'Lieu premier de transmission de la foi, de protection, de pardon et de croissance partagée.',
    strongHint: 'H1004 bayith · G3624 oikos',
    refs: [
      [60, 24, 15, 'Moi et ma maison, nous servirons l’Éternel.'],
      [50, 6, 7, 'Transmettre la Parole avec naturel dans le quotidien familial.'],
      [230, 127, 1, 'Si l’Éternel ne bâtit la maison, ceux qui la bâtissent travaillent en vain.'],
      [240, 22, 6, 'Instruire l’enfant selon la voie qu’il doit suivre.'],
      [560, 6, 4, 'Élever ses enfants avec douceur, patience et instruction du Seigneur.'],
      [230, 133, 1, 'La bénédiction de l’unité et de la concorde entre frères.'],
    ],
  },
  {
    label: 'Prière',
    aliases: ['priere', 'prier', 'vavaka', 'prayer', 'intercession', 'supplication'],
    definition: 'Dialogue confiant avec le Père céleste : adoration, confession, demande et reconnaissance.',
    strongHint: 'G4335 proseuche · H8605 tephillah',
    refs: [
      [470, 6, 6, 'La prière dans le secret où le Père voit et répond.'],
      [570, 4, 6, 'Ne vous inquiétez de rien, exposez vos besoins par des prières avec actions de grâces.'],
      [590, 5, 17, 'Priez sans cesse et rendez grâce en toutes choses.'],
      [660, 5, 16, 'La prière fervente du juste a une grande efficacité.'],
      [520, 8, 26, 'L’Esprit vient au secours de notre faiblesse dans la prière.'],
      [300, 33, 3, 'Invoque-moi et je te répondrai, je t’annoncerai de grandes choses.'],
    ],
  },
  {
    label: 'Sagesse',
    aliases: ['sagesse', 'fahendrena', 'wisdom', 'discernement', 'conseil', 'decision'],
    definition: 'Intelligence spirituelle venue d’en haut pour marcher avec droiture et discerner les choix de la vie.',
    strongHint: 'G4678 sophia · H2451 chokmah',
    refs: [
      [660, 1, 5, 'Si quelqu’un manque de sagesse, qu’il la demande à Dieu qui donne libéralement.'],
      [240, 1, 7, 'La crainte de l’Éternel est le commencement de la science et de la sagesse.'],
      [240, 3, 13, 'Heureux l’homme qui a trouvé la sagesse et l’intelligence.'],
      [230, 119, 105, 'La Parole est une lampe à nos pieds et une lumière sur notre sentier.'],
      [580, 3, 16, 'Que la parole de Christ habite abondamment en vous en toute sagesse.'],
      [660, 3, 17, 'La sagesse d’en haut est pure, pacifique, modérée et pleine de miséricorde.'],
    ],
  },
  {
    label: 'Saint-Esprit',
    aliases: ['saint-esprit', 'saint esprit', 'esprit', 'fanahy masina', 'holy spirit', 'paraclet', 'consolateur'],
    definition: 'Troisième personne de la Trinité, consolateur, guide dans la vérité et puissance de sanctification.',
    strongHint: 'G4151 pneuma · H7307 ruach',
    refs: [
      [500, 14, 26, 'Le Consolateur enseigne toutes choses et rappelle les paroles de Jésus.'],
      [510, 1, 8, 'Vous recevrez une puissance, le Saint-Esprit survenant sur vous.'],
      [550, 5, 22, 'Le fruit de l’Esprit : amour, joie, paix, patience, bonté, douceur.'],
      [520, 8, 14, 'Ceux qui sont conduits par l’Esprit de Dieu sont fils de Dieu.'],
      [500, 16, 13, 'L’Esprit de vérité vous conduira dans toute la vérité.'],
      [230, 51, 11, 'Ne me retire pas ton Esprit saint — prière de dépendance totale.'],
    ],
  },
  {
    label: 'Espérance',
    aliases: ['esperance', 'espoir', 'fanantenana', 'hope', 'avenir', 'decouragement'],
    definition: 'Attente ferme et joyeuse appuyée sur la fidélité de Dieu et la promesse de la vie éternelle.',
    strongHint: 'G1680 elpis · H8615 tiqvah',
    refs: [
      [300, 29, 11, 'Des projets de paix et non de malheur, afin de vous donner un avenir et de l’espérance.'],
      [520, 15, 13, 'Le Dieu de l’espérance nous remplit de joie et de paix par la puissance de l’Esprit.'],
      [230, 42, 11, 'Espère en Dieu, car je le louerai encore : il est mon salut.'],
      [290, 40, 31, 'Ceux qui se confient en l’Éternel renouvellent leur force.'],
      [650, 6, 19, 'Cette espérance est comme une ancre sûre et solide pour l’âme.'],
      [310, 3, 22, 'Les bontés de l’Éternel se renouvellent chaque matin.'],
    ],
  },
  {
    label: 'Courage',
    aliases: ['courage', 'force', 'peur', 'crainte', 'faherezana', 'fear', 'strength'],
    definition: 'Assurance qui naît non de nos propres forces, mais de la présence fidèle du Seigneur avec nous.',
    strongHint: 'H2388 chazaq · G2292 tharreo',
    refs: [
      [60, 1, 9, 'Fortifie-toi et prends courage : l’Éternel est avec toi partout.'],
      [290, 41, 10, 'Ne crains rien, je suis avec toi, je te fortifie et je te soutiens.'],
      [230, 27, 1, 'L’Éternel est ma lumière et mon salut : de qui aurais-je crainte ?'],
      [620, 1, 7, 'Dieu nous a donné un Esprit de force, d’amour et de sagesse.'],
      [570, 4, 13, 'Je puis tout par celui qui me fortifie.'],
      [230, 46, 1, 'Dieu est pour nous un refuge et un appui, un secours toujours présent.'],
    ],
  },
  {
    label: 'Humilité',
    aliases: ['humilite', 'humble', 'douceur', 'fanetren-tena', 'humility', 'orgueil'],
    definition: 'Attitude juste du cœur qui reconnaît sa dépendance envers Dieu et valorise les autres avant soi.',
    strongHint: 'G5012 tapeinophrosyne · H6038 anavah',
    refs: [
      [570, 2, 3, 'Par humilité, regardez les autres comme étant au-dessus de vous-mêmes.'],
      [470, 11, 29, 'Jésus est doux et humble de cœur : nous trouvons le repos en lui.'],
      [660, 4, 6, 'Dieu résiste aux orgueilleux, mais il fait grâce aux humbles.'],
      [460, 6, 8, 'Pratiquer la justice, aimer la miséricorde et marcher humblement avec Dieu.'],
      [240, 22, 4, 'Le fruit de l’humilité et de la crainte de Dieu : vie et honneur.'],
      [670, 5, 5, 'Revêtez-vous d’humilité dans vos rapports mutuels.'],
    ],
  },
  {
    label: 'Guérison',
    aliases: ['guerison', 'sante', 'maladie', 'fanasitranana', 'healing', 'consolation'],
    definition: 'Restauration du corps, de l’âme et du cœur par la compassion et la présence vivifiante de Dieu.',
    strongHint: 'H7495 rapha · G2390 iaomai',
    refs: [
      [230, 147, 3, 'Il guérit ceux qui ont le cœur brisé et panse leurs blessures.'],
      [230, 103, 3, 'C’est lui qui pardonne toutes tes iniquités et guérit toutes tes maladies.'],
      [290, 53, 5, 'C’est par ses meurtrissures que nous sommes guéris.'],
      [300, 17, 14, 'Guéris-moi, Éternel, et je serai guéri ; sauve-moi et je serai sauvé.'],
      [660, 5, 14, 'La prière de la foi dans la communauté pour le malade.'],
      [730, 21, 4, 'Promesse finale : il essuiera toute larme et il n’y aura plus de douleur.'],
    ],
  },
  {
    label: 'Travail',
    aliases: ['travail', 'finances', 'argent', 'asa', 'work', 'provisions', 'generosite'],
    definition: 'Vocation quotidienne exercée avec intégrité, excellence et confiance en la provision divine.',
    strongHint: 'H4399 melakah · G2041 ergon',
    refs: [
      [580, 3, 23, 'Tout ce que vous faites, faites-le de bon cœur, comme pour le Seigneur.'],
      [470, 6, 33, 'Cherchez premièrement le royaume de Dieu, le reste sera donné par-dessus.'],
      [240, 16, 3, 'Recommande à l’Éternel tes œuvres et tes projets réussiront.'],
      [540, 9, 7, 'Que chacun donne comme il l’a résolu, car Dieu aime celui qui donne avec joie.'],
      [610, 6, 6, 'La piété avec le contentement est une grande source de gain.'],
      [230, 90, 17, 'Affermis sur nous l’ouvrage de nos mains.'],
    ],
  },
  {
    label: 'Joie',
    aliases: ['joie', 'fifaliana', 'joy', 'louange', 'reconnaissance', 'gratitude'],
    definition: 'Allégresse profonde enracinée dans la présence du Seigneur et plus stable que les circonstances.',
    strongHint: 'G5479 chara · H8057 simchah',
    refs: [
      [570, 4, 4, 'Réjouissez-vous toujours dans le Seigneur.'],
      [160, 8, 10, 'La joie de l’Éternel sera votre force.'],
      [230, 16, 11, 'Il y a d’abondantes joies devant ta face.'],
      [500, 15, 11, 'Jésus partage sa parole afin que notre joie soit parfaite.'],
      [590, 5, 16, 'Soyez toujours joyeux, priez sans cesse, rendez grâce.'],
      [230, 126, 5, 'Ceux qui sèment avec larmes moissonneront avec chants d’allégresse.'],
    ],
  },
  {
    label: 'Vérité',
    aliases: ['verite', 'fahamarinana', 'truth', 'lumiere', 'parole', 'bible'],
    definition: 'Fidélité et réalité révélées en Dieu, incarnées par Jésus-Christ et attestées par l’Écriture.',
    strongHint: 'G225 aletheia · H571 emeth',
    refs: [
      [500, 14, 6, 'Je suis le chemin, la vérité et la vie.'],
      [500, 8, 32, 'Vous connaîtrez la vérité, et la vérité vous affranchira.'],
      [500, 17, 17, 'Sanctifie-les par ta vérité : ta parole est la vérité.'],
      [230, 25, 5, 'Conduis-moi dans ta vérité et instruis-moi.'],
      [620, 3, 16, 'Toute Écriture est inspirée de Dieu et utile pour enseigner.'],
      [650, 4, 12, 'La parole de Dieu est vivante et efficace.'],
    ],
  },
  {
    label: 'Salut',
    aliases: ['salut', 'famonjena', 'salvation', 'redemption', 'vie eternelle', 'jesus'],
    definition: 'Délivrance du péché et réconciliation définitive avec Dieu par la mort et la résurrection du Christ.',
    strongHint: 'G4991 soteria · H3444 yeshuah',
    refs: [
      [500, 3, 16, 'La promesse centrale de la vie éternelle en Jésus-Christ.'],
      [520, 10, 9, 'Confesser Jésus comme Seigneur et croire en sa résurrection.'],
      [510, 4, 12, 'Il n’y a de salut en aucun autre nom sous le ciel.'],
      [560, 2, 8, 'Sauvés par grâce au moyen de la foi.'],
      [520, 6, 23, 'Le don gratuit de Dieu, c’est la vie éternelle en Jésus-Christ.'],
      [520, 8, 1, 'Il n’y a maintenant aucune condamnation pour ceux qui sont en Jésus-Christ.'],
    ],
  },
  {
    label: 'Persévérance',
    aliases: ['perseverance', 'patience', 'endurance', 'faharetana', 'epreuve', 'fidelite'],
    definition: 'Constance spirituelle qui tient ferme dans la foi au milieu des épreuves et de l’attente.',
    strongHint: 'G5281 hupomone',
    refs: [
      [660, 1, 2, 'L’épreuve de la foi produit la patience et la maturité.'],
      [650, 12, 1, 'Courons avec persévérance la course les yeux fixés sur Jésus.'],
      [520, 5, 3, 'La tribulation produit la persévérance, la victoire et l’espérance.'],
      [550, 6, 9, 'Ne nous lassons pas de faire le bien : nous moissonnerons au temps convenable.'],
      [520, 12, 12, 'Réjouissez-vous en espérance, soyez patients dans l’affliction.'],
      [470, 24, 13, 'Celui qui persévérera jusqu’à la fin sera sauvé.'],
    ],
  },
];

// Key passages map: key is "bookNumber:chapter" or "bookNumber:chapter:verse"
const VERSE_CROSS_REFS: Record<string, { title: string; summary: string; refs: RefTuple[] }> = {
  '10:1:1': {
    title: 'Genèse 1:1 — Création',
    summary: 'La souveraineté du Créateur reprise dans tout le Nouveau Testament.',
    refs: [
      [500, 1, 1, 'Parallèle direct : « Au commencement était la Parole ».'],
      [230, 33, 6, 'Les cieux ont été faits par la parole de l’Éternel.'],
      [580, 1, 16, 'Toutes choses ont été créées en Christ et pour lui.'],
      [650, 11, 3, 'Par la foi nous reconnaissons que le monde a été formé par la parole de Dieu.'],
      [730, 21, 1, 'Un nouveau ciel et une nouvelle terre achèvent la création.'],
    ],
  },
  '10:2:24': {
    title: 'Genèse 2:24 — Alliance du mariage',
    summary: 'Fondement biblique de l’unité conjugale.',
    refs: [
      [470, 19, 5, 'Jésus cite directement ce verset pour affirmer l’unité du couple.'],
      [560, 5, 31, 'Paul relie cette union au mystère de Christ et de l’Église.'],
      [250, 4, 9, 'La force d’avancer à deux plutôt que seul.'],
      [240, 18, 22, 'Celui qui trouve une femme trouve le bonheur.'],
    ],
  },
  '20:12': {
    title: 'Exode 12 — La Pâque',
    summary: 'L’agneau sans défaut préfigure la délivrance en Jésus-Christ.',
    refs: [
      [230, 51, 7, 'L’hysope utilisée pour la purification spirituelle.'],
      [500, 1, 29, 'Voici l’Agneau de Dieu qui ôte le péché du monde.'],
      [530, 5, 7, 'Christ, notre Pâque, a été immolé.'],
      [650, 9, 19, 'L’aspersion de l’ancienne alliance accomplie par le sang de Christ.'],
    ],
  },
  '50:6': {
    title: 'Deutéronome 6 — Le Shema',
    summary: 'Aimer Dieu de tout son cœur et transmettre sa Parole en famille.',
    refs: [
      [470, 22, 37, 'Jésus rappelle que c’est le premier et le plus grand commandement.'],
      [240, 22, 6, 'Former l’enfant dans les voies de la sagesse.'],
      [560, 6, 4, 'L’éducation empreinte de patience et d’instruction du Seigneur.'],
      [230, 119, 11, 'Garder la Parole serrée dans son cœur.'],
    ],
  },
  '60:1:8': {
    title: 'Josué 1:8-9 — Méditer & avoir courage',
    summary: 'La constance dans la Parole soutient le courage face aux défis.',
    refs: [
      [230, 1, 2, 'Trouver son plaisir et sa méditation jour et nuit dans la loi de l’Éternel.'],
      [290, 41, 10, 'Ne crains rien, je suis avec toi.'],
      [570, 4, 13, 'Puiser sa force en Christ en toute situation.'],
      [620, 1, 7, 'Un esprit de force, d’amour et de sagesse.'],
    ],
  },
  '230:1': {
    title: 'Psaume 1 — Les deux chemins',
    summary: 'L’arbre planté près des eaux vives symbolise une vie enracinée en Dieu.',
    refs: [
      [300, 17, 7, 'Celui qui se confie en l’Éternel est comme un arbre près des eaux.'],
      [60, 1, 8, 'La méditation constante de la Parole.'],
      [470, 7, 24, 'Bâtir sa maison sur le roc en mettant la Parole en pratique.'],
      [500, 15, 5, 'Demeurer en Christ pour porter beaucoup de fruit.'],
    ],
  },
  '230:23': {
    title: 'Psaume 23 — Le Bon Berger',
    summary: 'Direction, consolation et repos en la présence du Seigneur.',
    refs: [
      [500, 10, 11, 'Jésus s’identifie explicitement comme le Bon Berger.'],
      [330, 34, 11, 'Dieu lui-même prend soin de ses brebis.'],
      [290, 40, 11, 'Comme un berger, il porte les agneaux près de son cœur.'],
      [670, 5, 4, 'Le souverain Berger qui récompense les siens.'],
      [730, 7, 17, 'L’Agneau les conduira aux sources des eaux de la vie.'],
    ],
  },
  '230:32': {
    title: 'Psaume 32 — Joie du pardon',
    summary: 'Complète le Psaume 51 en célébrant la liberté de la confession sincère.',
    refs: [
      [230, 51, 12, 'La joie du salut restaurée après la repentance.'],
      [520, 4, 7, 'Paul cite ce psaume pour illustrer la justification par la foi.'],
      [690, 1, 9, 'Fidélité de Dieu pour pardonner et purifier.'],
      [240, 28, 13, 'Celui qui avoue et délaisse obtient miséricorde.'],
    ],
  },
  '230:34': {
    title: 'Psaume 34 — Dieu proche du cœur brisé',
    summary: 'Goûter et voir combien l’Éternel est bon au cœur de l’épreuve.',
    refs: [
      [230, 51, 17, 'Dieu ne méprise jamais un cœur brisé et contrit.'],
      [670, 2, 3, 'Goûter que le Seigneur est bon.'],
      [290, 57, 15, 'Dieu demeure auprès de l’esprit humilié et contrit.'],
      [500, 19, 36, 'Accomplissement prophétique : aucun de ses os ne fut brisé.'],
    ],
  },
  '230:46': {
    title: 'Psaume 46 — Dieu notre refuge',
    summary: 'Rester calme et confiant au milieu des bouleversements.',
    refs: [
      [230, 91, 2, 'Tu es mon refuge et ma forteresse.'],
      [480, 4, 39, 'Jésus apaise la tempête : « Silence, tais-toi ».'],
      [570, 4, 7, 'La paix de Dieu qui garde les cœurs.'],
      [290, 43, 2, 'Quand tu traverseras les eaux, je serai avec toi.'],
    ],
  },
  '230:51': {
    title: 'Psaume 51 — Repentance & cœur pur',
    summary: 'La grande prière de confession et de renouvellement de David.',
    refs: [
      [100, 12, 13, 'Contexte historique : confrontation de Nathan et confession « J’ai péché contre l’Éternel ».'],
      [520, 3, 4, 'Paul cite Psaume 51:4 sur la justice et la vérité de Dieu.'],
      [650, 9, 19, 'L’hysope dans les rites de purification de l’ancienne alliance.'],
      [230, 32, 1, 'Psaume pénitentiel jumeau célébrant la joie du pardon reçu.'],
      [460, 6, 6, 'La miséricorde et l’humilité préférées aux simples rituels.'],
      [330, 36, 26, 'Promesse de Dieu : « Je vous donnerai un cœur nouveau ».'],
    ],
  },
  '230:91': {
    title: 'Psaume 91 — À l’abri du Très-Haut',
    summary: 'Confiance et protection sous les ailes de Dieu.',
    refs: [
      [230, 121, 7, 'L’Éternel te gardera de tout mal.'],
      [230, 46, 1, 'Un refuge et un secours toujours présent.'],
      [470, 4, 6, 'Passage cité dans la tentation au désert : confiance juste sans tenter Dieu.'],
      [490, 10, 19, 'Autorité spirituelle accordée aux disciples.'],
    ],
  },
  '230:103': {
    title: 'Psaume 103 — Bénédictions & miséricorde',
    summary: 'Louange pour le pardon, la guérison et la tendresse du Père.',
    refs: [
      [20, 34, 6, 'L’Éternel compatissant, lent à la colère et riche en bonté.'],
      [230, 145, 8, 'Même proclamation de la grâce divine.'],
      [310, 3, 22, 'Ses compassions se renouvellent chaque matin.'],
      [560, 1, 7, 'La rédemption et le pardon des péchés en Christ.'],
    ],
  },
  '230:119': {
    title: 'Psaume 119 — Amour de la Parole',
    summary: 'La Parole comme lampe, sagesse et source de vie.',
    refs: [
      [240, 6, 23, 'Le commandement est une lampe et l’enseignement une lumière.'],
      [620, 3, 16, 'Toute Écriture est inspirée de Dieu et utile.'],
      [650, 4, 12, 'La parole vivante qui pénètre jusqu’au cœur.'],
      [500, 17, 17, 'Sanctifiés par la vérité de ta Parole.'],
    ],
  },
  '230:121': {
    title: 'Psaume 121 — Le secours vient de l’Éternel',
    summary: 'Dieu veille sans sommeiller sur ses enfants.',
    refs: [
      [230, 124, 8, 'Notre secours est dans le nom de l’Éternel.'],
      [230, 91, 11, 'La garde bienveillante du Seigneur sur tous nos chemins.'],
      [290, 40, 28, 'Le Créateur ne se fatigue point et soutient celui qui espère.'],
      [500, 10, 28, 'Personne ne les ravira de la main du Père.'],
    ],
  },
  '230:139': {
    title: 'Psaume 139 — Connu & sondé par Dieu',
    summary: 'Omniscience, présence constante et amour personnel du Créateur.',
    refs: [
      [300, 1, 5, 'Avant de te former, je te connaissais.'],
      [230, 51, 6, 'Dieu désire la vérité au fond du cœur.'],
      [520, 8, 39, 'Aucune distance ne nous sépare de son amour.'],
      [510, 17, 27, 'Il n’est pas loin de chacun de nous.'],
    ],
  },
  '240:3:5': {
    title: 'Proverbes 3:5-6 — Confier sa voie',
    summary: 'Marcher par la confiance plutôt que par le seul raisonnement humain.',
    refs: [
      [230, 37, 5, 'Recommande ton sort à l’Éternel, mets ta confiance en lui.'],
      [660, 1, 5, 'Demander la sagesse à Dieu avec foi.'],
      [240, 16, 9, 'Le cœur projette sa voie, mais l’Éternel dirige ses pas.'],
      [520, 12, 2, 'Le renouvellement de l’intelligence pour discerner la volonté de Dieu.'],
    ],
  },
  '290:40:31': {
    title: 'Ésaïe 40:31 — Renouveler ses forces',
    summary: 'L’espérance en Dieu donne une vigueur nouvelle.',
    refs: [
      [230, 103, 5, 'Il rassasie ta vieillesse et ta jeunesse se renouvelle comme l’aigle.'],
      [540, 12, 9, 'Ma grâce te suffit, ma puissance s’accomplit dans la faiblesse.'],
      [470, 11, 28, 'Venez à moi, vous tous qui êtes fatigués, je vous donnerai du repos.'],
      [570, 4, 13, 'Puiser sa force en Christ.'],
    ],
  },
  '290:41:10': {
    title: 'Ésaïe 41:10 — Ne crains rien',
    summary: 'Promesse de présence et de soutien fidèle.',
    refs: [
      [60, 1, 9, 'Prends courage : l’Éternel ton Dieu est avec toi.'],
      [520, 8, 31, 'Si Dieu est pour nous, qui sera contre nous ?'],
      [230, 27, 1, 'L’Éternel est le soutien de ma vie.'],
      [650, 13, 5, 'Je ne te délaisserai point et ne t’abandonnerai point.'],
    ],
  },
  '290:53': {
    title: 'Ésaïe 53 — Le Serviteur souffrant',
    summary: 'Prophétie majeure de la croix et de la rédemption.',
    refs: [
      [510, 8, 32, 'Philippe explique ce chapitre à l’eunuque en lui annonçant Jésus.'],
      [670, 2, 24, 'Il a porté lui-même nos péchés sur le bois.'],
      [540, 5, 21, 'Celui qui n’a point connu le péché a été fait péché pour nous.'],
      [500, 1, 29, 'L’Agneau de Dieu qui ôte le péché du monde.'],
    ],
  },
  '300:29:11': {
    title: 'Jérémie 29:11 — Projets de paix',
    summary: 'Espérance fidèle même au cœur d’une saison d’exil ou d’attente.',
    refs: [
      [520, 8, 28, 'Toutes choses concourent au bien de ceux qui aiment Dieu.'],
      [290, 55, 8, 'Les pensées de Dieu dépassent nos pensées.'],
      [230, 138, 8, 'L’Éternel agira en ma faveur.'],
      [560, 2, 10, 'Des œuvres bonnes préparées d’avance par Dieu.'],
    ],
  },
  '470:5': {
    title: 'Matthieu 5 — Les Béatitudes',
    summary: 'Le cœur du Royaume de Dieu : humilité, miséricorde, pureté et paix.',
    refs: [
      [490, 6, 20, 'Version parallèle des Béatitudes dans l’Évangile de Luc.'],
      [230, 51, 10, 'Un cœur pur : promesse de voir Dieu.'],
      [550, 5, 22, 'Le fruit de l’Esprit qui incarne ce caractère.'],
      [520, 12, 18, 'Chercher la paix et vaincre le mal par le bien.'],
    ],
  },
  '470:6': {
    title: 'Matthieu 6 — Prière & confiance',
    summary: 'Le Notre Père et la liberté face à l’inquiétude matérielle.',
    refs: [
      [490, 11, 1, 'Les disciples demandent : « Seigneur, enseigne-nous à prier ».'],
      [570, 4, 6, 'Déposer ses inquiétudes dans la prière.'],
      [670, 5, 7, 'Déchargez-vous sur lui de tous vos soucis.'],
      [230, 37, 4, 'Fais de l’Éternel tes délices.'],
    ],
  },
  '470:11:28': {
    title: 'Matthieu 11:28-30 — Le repos en Jésus',
    summary: 'Invitation pleine de douceur pour les cœurs chargés et fatigués.',
    refs: [
      [230, 23, 2, 'Il restaure mon âme près des eaux paisibles.'],
      [230, 55, 22, 'Remets ton sort à l’Éternel et il te soutiendra.'],
      [650, 4, 9, 'Il reste un repos pour le peuple de Dieu.'],
      [300, 6, 16, 'Trouvez du repos pour vos âmes dans le bon chemin.'],
    ],
  },
  '470:28:18': {
    title: 'Matthieu 28:18-20 — Grande Mission',
    summary: 'Toute autorité donnée à Christ et promesse de sa présence permanente.',
    refs: [
      [510, 1, 8, 'Vous serez mes témoins jusqu’aux extrémités de la terre.'],
      [480, 16, 15, 'Allez par tout le monde et prêchez la bonne nouvelle.'],
      [340, 7, 14, 'La domination éternelle donnée au Fils de l’homme.'],
      [650, 13, 5, 'Il ne nous délaisse jamais.'],
    ],
  },
  '490:15': {
    title: 'Luc 15 — Le Père miséricordieux',
    summary: 'La joie du ciel face à chaque retour sincère vers Dieu.',
    refs: [
      [230, 51, 17, 'Un cœur contrit accueilli sans rejet.'],
      [520, 5, 8, 'Dieu prouve son amour alors que nous étions encore pécheurs.'],
      [560, 2, 4, 'Dieu, riche en miséricorde, nous a fait revivre avec Christ.'],
      [690, 1, 9, 'Accueil et purification promis à celui qui confesse.'],
    ],
  },
  '500:1:1': {
    title: 'Jean 1:1-14 — Le Verbe fait chair',
    summary: 'Jésus, la Parole éternelle et la lumière du monde.',
    refs: [
      [10, 1, 1, 'Écho volontaire à la création du monde.'],
      [580, 1, 15, 'Image du Dieu invisible et premier-né de la création.'],
      [650, 1, 3, 'Il soutient toutes choses par sa parole puissante.'],
      [690, 1, 1, 'La Parole de vie entendue, vue et touchée.'],
    ],
  },
  '500:3:16': {
    title: 'Jean 3:16 — L’amour du Père',
    summary: 'Le cœur de l’Évangile : don gratuit et vie éternelle.',
    refs: [
      [520, 5, 8, 'Preuve de l’amour de Dieu par la croix.'],
      [690, 4, 9, 'L’amour de Dieu manifesté en nous envoyant son Fils unique.'],
      [560, 2, 4, 'Grand amour et riche miséricorde.'],
      [500, 10, 10, 'Je suis venu afin que les brebis aient la vie en abondance.'],
    ],
  },
  '500:14:6': {
    title: 'Jean 14:6 — Chemin, Vérité, Vie',
    summary: 'Jésus est l’accès vivant au Père.',
    refs: [
      [510, 4, 12, 'Le seul nom donné pour être sauvé.'],
      [500, 10, 9, 'Je suis la porte : si quelqu’un entre par moi, il sera sauvé.'],
      [650, 10, 20, 'La route nouvelle et vivante ouverte par le sang de Jésus.'],
      [500, 8, 32, 'La vérité qui affranchit véritablement.'],
    ],
  },
  '500:14:27': {
    title: 'Jean 14:27 — La paix de Jésus',
    summary: 'Une paix offerte que les circonstances ne peuvent enlever.',
    refs: [
      [570, 4, 7, 'La paix de Dieu qui surpasse toute intelligence.'],
      [500, 16, 33, 'Avoir la paix en Jésus malgré les tribulations du monde.'],
      [290, 26, 3, 'Un esprit ferme gardé dans une paix parfaite.'],
      [580, 3, 15, 'Laisser la paix de Christ arbitrer dans nos cœurs.'],
    ],
  },
  '500:15': {
    title: 'Jean 15 — Le cep et les sarments',
    summary: 'Demeurer en Christ pour porter un fruit durable et aimer.',
    refs: [
      [550, 5, 22, 'Le fruit de l’Esprit né de la communion avec Christ.'],
      [230, 1, 3, 'Porter son fruit en sa saison grâce à de profondes racines.'],
      [570, 1, 11, 'Remplis du fruit de justice par Jésus-Christ.'],
      [690, 4, 16, 'Demeurer dans l’amour, c’est demeurer en Dieu.'],
    ],
  },
  '520:8': {
    title: 'Romains 8 — Aucune condamnation & victoire',
    summary: 'La vie selon l’Esprit et l’assurance absolue de l’amour de Dieu.',
    refs: [
      [500, 3, 17, 'Jésus est venu non pour condamner mais pour sauver.'],
      [500, 14, 16, 'Le Consolateur demeure éternellement avec nous.'],
      [230, 139, 7, 'Impossible de fuir la présence aimante de Dieu.'],
      [550, 4, 6, 'L’Esprit qui crie en nos cœurs : « Abba ! Père ! »'],
      [300, 29, 11, 'Des projets d’espérance au cœur de toute saison.'],
    ],
  },
  '520:12': {
    title: 'Romains 12 — Offrande vivante',
    summary: 'Transformation intérieure et amour authentique envers tous.',
    refs: [
      [560, 4, 23, 'Être renouvelé dans l’esprit de son intelligence.'],
      [530, 13, 4, 'Portrait concret de l’amour sans hypocrisie.'],
      [470, 5, 44, 'Répondre au mal par la prière et la bonté.'],
      [230, 51, 17, 'Le vrai sacrifice agréable à Dieu : un cœur entièrement donné.'],
    ],
  },
  '530:13': {
    title: '1 Corinthiens 13 — Hymne à l’amour',
    summary: 'Les caractéristiques durables de l’amour agapè.',
    refs: [
      [690, 4, 8, 'Dieu est amour.'],
      [580, 3, 14, 'L’amour comme lien de la perfection.'],
      [560, 5, 2, 'Marcher dans l’amour à l’exemple du Christ.'],
      [500, 13, 35, 'C’est à l’amour mutuel qu’on reconnaît les disciples de Jésus.'],
    ],
  },
  '540:5:17': {
    title: '2 Corinthiens 5:17 — Nouvelle création',
    summary: 'La transformation radicale opérée en Christ.',
    refs: [
      [550, 6, 15, 'Ce qui importe, c’est d’être une nouvelle créature.'],
      [330, 36, 26, 'Un cœur nouveau et un esprit nouveau.'],
      [560, 4, 24, 'Revêtir l’homme nouveau créé selon Dieu.'],
      [730, 21, 5, 'Voici, je fais toutes choses nouvelles.'],
    ],
  },
  '550:5:22': {
    title: 'Galates 5:22-23 — Le fruit de l’Esprit',
    summary: 'La croissance du caractère de Christ dans le croyant.',
    refs: [
      [500, 15, 5, 'Porter du fruit en demeurant attaché à Christ.'],
      [580, 3, 12, 'Se revêtir de compassion, bonté, humilité, douceur et patience.'],
      [560, 4, 2, 'Marcher avec humilité, douceur et support mutuel.'],
      [530, 13, 4, 'Les traits concrets de l’amour.'],
    ],
  },
  '560:2:8': {
    title: 'Éphésiens 2:8-10 — Sauvés par grâce',
    summary: 'Le salut gratuit mène à une vie féconde de bonnes œuvres.',
    refs: [
      [520, 3, 24, 'Justifiés gratuitement par sa grâce.'],
      [600, 3, 5, 'Sauvés non par justice accomplie, mais par miséricorde.'],
      [660, 2, 17, 'Une foi vraie porte un fruit concret.'],
      [520, 11, 6, 'Si c’est par grâce, ce n’est plus par les œuvres.'],
    ],
  },
  '560:5': {
    title: 'Éphésiens 5 — Marcher dans la lumière & le couple',
    summary: 'Amour mutuel, sagesse et reflet de l’alliance de Christ avec l’Église.',
    refs: [
      [580, 3, 18, 'Conseils parallèles pour l’harmonie familiale.'],
      [670, 3, 7, 'Respect et délicatesse au sein du mariage.'],
      [10, 2, 24, 'L’unité originelle des deux époux.'],
      [530, 13, 4, 'La patience et la fidélité dans l’amour.'],
    ],
  },
  '560:6': {
    title: 'Éphésiens 6 — L’armure spirituelle',
    summary: 'Tenir ferme dans le Seigneur par la vérité, la foi, la Parole et la prière.',
    refs: [
      [290, 59, 17, 'L’image vétérotestamentaire de la cuirasse de justice et du casque du salut.'],
      [650, 4, 12, 'L’épée de l’Esprit : la parole de Dieu.'],
      [590, 5, 8, 'La cuirasse de la foi et de l’amour.'],
      [660, 4, 7, 'Se soumettre à Dieu et résister avec fermeté.'],
    ],
  },
  '570:4:6': {
    title: 'Philippiens 4:6-7 — Prière & paix',
    summary: 'Transformer l’inquiétude en reconnaissance et recevoir la paix de Dieu.',
    refs: [
      [670, 5, 7, 'Déchargez-vous sur lui de tous vos soucis.'],
      [470, 6, 25, 'Ne vous inquiétez pas pour votre vie.'],
      [500, 14, 27, 'La paix de Jésus qui calme le cœur.'],
      [230, 55, 22, 'Remets ton sort à l’Éternel.'],
    ],
  },
  '650:11': {
    title: 'Hébreux 11 — La galerie de la foi',
    summary: 'Les témoins de l’Ancien Testament qui ont marché en regardant à la promesse.',
    refs: [
      [520, 4, 20, 'La foi inébranlable d’Abraham.'],
      [650, 12, 1, 'Cette nuée de témoins nous encourage à persévérer.'],
      [540, 5, 7, 'Marcher par la foi, non par la vue.'],
      [10, 15, 6, 'Il eut confiance en l’Éternel, qui lui imputa à justice.'],
    ],
  },
  '660:1:5': {
    title: 'Jacques 1:5 — Demander la sagesse',
    summary: 'Dieu répond généreusement à celui qui demande discernement avec foi.',
    refs: [
      [240, 2, 6, 'L’Éternel donne la sagesse, de sa bouche sort la connaissance.'],
      [240, 3, 5, 'Confiance totale dans la direction du Seigneur.'],
      [470, 7, 7, 'Demandez et l’on vous donnera.'],
      [110, 3, 9, 'La prière de Salomon demandant un cœur intelligent.'],
    ],
  },
  '670:5:7': {
    title: '1 Pierre 5:7 — Déposer ses soucis',
    summary: 'L’humilité confiante devant un Père qui veille personnellement.',
    refs: [
      [230, 55, 22, 'Source vétérotestamentaire : « Remets ton sort à l’Éternel ».'],
      [570, 4, 6, 'Présenter chaque besoin à Dieu dans la prière.'],
      [470, 6, 26, 'Votre Père céleste prend soin de vous.'],
      [500, 10, 14, 'Le Bon Berger connaît ses brebis.'],
    ],
  },
  '690:1:9': {
    title: '1 Jean 1:9 — Confession & purification',
    summary: 'Promesse sûre de pardon et de restauration pour celui qui se confie en Christ.',
    refs: [
      [230, 51, 2, 'Lave-moi complètement de mon iniquité et purifie-moi.'],
      [230, 32, 5, 'Je t’ai fait connaître mon péché et tu as effacé ma faute.'],
      [240, 28, 13, 'Celui qui confesse et délaisse obtient miséricorde.'],
      [520, 8, 1, 'Aucune condamnation pour ceux qui sont en Christ.'],
    ],
  },
  '690:4': {
    title: '1 Jean 4 — Dieu est amour',
    summary: 'L’amour parfait chasse la crainte et nous pousse à aimer concrètement.',
    refs: [
      [500, 3, 16, 'Le don suprême de l’amour du Père.'],
      [530, 13, 4, 'Les traits pratiques de l’amour véritable.'],
      [520, 5, 5, 'L’amour de Dieu répandu dans nos cœurs par l’Esprit.'],
      [500, 13, 34, 'Le commandement nouveau de Jésus.'],
    ],
  },
};

export function getOfflineThemeSuggestions(): string[] {
  return OFFLINE_THEMES.map((t) => t.label);
}

export function findOfflineThemeCrossRefs(
  query: string,
  verses?: ParsedBibleVerse[]
): OfflineConcordanceResult | null {
  const q = norm(query);
  if (!q) return null;
  const lookup = buildVerseMap(verses);

  const exact = OFFLINE_THEMES.find(
    (t) => norm(t.label) === q || t.aliases.some((a) => norm(a) === q)
  );
  if (exact) {
    return {
      theme: exact.label,
      definition: exact.definition,
      strongHint: exact.strongHint,
      entries: exact.refs.map((r) => toEntry(r, lookup)),
      source: 'offline',
    };
  }

  const partial = OFFLINE_THEMES.find(
    (t) =>
      norm(t.label).includes(q) ||
      q.includes(norm(t.label)) ||
      t.aliases.some((a) => norm(a).includes(q) || q.includes(norm(a)))
  );
  if (partial) {
    return {
      theme: partial.label,
      definition: partial.definition,
      strongHint: partial.strongHint,
      entries: partial.refs.map((r) => toEntry(r, lookup)),
      source: 'offline',
    };
  }

  return null;
}

export function findOfflineVerseCrossRefs(
  bookNumber: number,
  chapter: number,
  verse?: number,
  verses?: ParsedBibleVerse[]
): OfflineConcordanceResult | null {
  const lookup = buildVerseMap(verses);
  const exactKey = verse ? `${bookNumber}:${chapter}:${verse}` : '';
  const chapterKey = `${bookNumber}:${chapter}`;

  const matched = (exactKey && VERSE_CROSS_REFS[exactKey]) || VERSE_CROSS_REFS[chapterKey];
  if (matched) {
    return {
      theme: matched.title,
      definition: matched.summary,
      entries: matched.refs.map((r) => toEntry(r, lookup)),
      source: 'offline',
    };
  }

  // Fallback: scan if this verse/chapter is cited inside any theme's curated cross-refs
  const relatedThemes = OFFLINE_THEMES.filter((t) =>
    t.refs.some(([bn, ch]) => bn === bookNumber && ch === chapter)
  );
  if (relatedThemes.length > 0) {
    const primary = relatedThemes[0];
    const entries = primary.refs
      .filter(([bn, ch, v]) => !(bn === bookNumber && ch === chapter && (!verse || v === verse)))
      .map((r) => toEntry(r, lookup));
    if (entries.length > 0) {
      return {
        theme: `Thème lié : ${primary.label}`,
        definition: primary.definition,
        strongHint: primary.strongHint,
        entries,
        source: 'offline',
      };
    }
  }

  return null;
}

import { useMemo, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  BookOpenCheck,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Compass,
  Feather,
  Flame,
  HandHeart,
  Headphones,
  HelpCircle,
  Home,
  Link2,
  MessageSquare,
  Mic,
  Newspaper,
  Palette,
  Repeat,
  Search,
  Sparkles,
  Tag,
  Timer,
} from 'lucide-react';
import type { AppSection, JournalTab } from '../lib/types';

type GuideGroup = 'all' | 'demarrer' | 'parole' | 'vie' | 'ministere' | 'preferences';

interface GuideItem {
  id: string;
  group: Exclude<GuideGroup, 'all'>;
  title: string;
  subtitle: string;
  icon: typeof BookOpen;
  targetSection?: AppSection;
  targetJournalTab?: JournalTab;
  steps: { heading: string; body: string }[];
  difference?: { label: string; text: string };
  tip?: string;
}

const QUICK_COMPARISONS: {
  title: string;
  leftTitle: string;
  leftDesc: string;
  rightTitle: string;
  rightDesc: string;
  section: AppSection;
  journalTab?: JournalTab;
}[] = [
  {
    title: 'Gratitude ou Témoignage ?',
    leftTitle: 'Gratitude',
    leftDesc:
      'Pour noter chaque jour les bienfaits simples du quotidien et cultiver un cœur reconnaissant.',
    rightTitle: 'Témoignage',
    rightDesc:
      'Pour raconter une intervention marquante, une prière exaucée ou une transformation précise, datée et partageable pour édifier.',
    section: 'journals',
    journalTab: 'gratitude',
  },
  {
    title: 'Dialogue ou Instructions divines ?',
    leftTitle: 'Dialogue à deux voies',
    leftDesc:
      'Pour échanger librement dans la prière, poser vos questions et noter ce que vous ressentez sur le moment.',
    rightTitle: 'Instructions divines',
    rightDesc:
      'Pour consigner une directive précise reçue (source, versets de confirmation, étapes d’obéissance et suivi d’accomplissement).',
    section: 'journals',
    journalTab: 'instructions',
  },
  {
    title: 'Notes de sermon ou Prédication ?',
    leftTitle: 'Notes de sermon',
    leftDesc:
      'Quand vous écoutez un message : prise de notes libre ou structurée, enregistrement audio léger et repères chronologiques.',
    rightTitle: 'Prédication',
    rightDesc:
      'Quand vous préparez et prêchez votre propre message : plan complet, illustrations, applications et Mode Chaire.',
    section: 'sermonNotes',
  },
  {
    title: 'Objectif, Habitude ou Pomodoro ?',
    leftTitle: 'Objectif & Plan d’action',
    leftDesc:
      'Pour atteindre un but précis avec son « Pourquoi », ses tâches prioritaires ordonnées, ses obstacles prévus, son soutien et ses ressources liées.',
    rightTitle: 'Habitude & Pomodoro',
    rightDesc:
      'L’espace Habitudes sert à cocher vos routines chaque jour (optionnellement liées à un objectif) ; le Pomodoro lance des sessions concentrées avec musique ou ambiance de fond.',
    section: 'goals',
  },
];

const GUIDE_ITEMS: GuideItem[] = [
  {
    id: 'accueil-parcours',
    group: 'demarrer',
    title: 'Accueil & prise en main quotidienne',
    subtitle: 'Votre point de départ chaque matin et chaque soir',
    icon: Home,
    targetSection: 'dashboard',
    steps: [
      {
        heading: 'Personnaliser le bloc d’accueil',
        body: 'Vous pouvez personnaliser le texte et l’image de fond du bloc d’accueil dans Réglages pour créer un espace qui vous ressemble.',
      },
      {
        heading: 'Revenir facilement en arrière',
        body: 'Le bouton Retour (de votre téléphone ou de l’écran) ferme d’abord les fenêtres ouvertes, puis revient à l’écran précédent que vous consultiez.',
      },
      {
        heading: 'Votre espace fonctionne aussi hors ligne',
        body: 'Vos notes, Bibles locales, livres importés, audios et images restent accessibles même sans connexion internet.',
      },
    ],
  },
  {
    id: 'categories-gestion',
    group: 'demarrer',
    title: 'Créer, renommer ou supprimer vos catégories',
    subtitle: 'Adaptez l’organisation à votre propre vocabulaire',
    icon: Tag,
    targetSection: 'goals',
    steps: [
      {
        heading: 'Ajouter une catégorie (+)',
        body: 'Dans Objectifs, Habitudes, Déclarations, Notes de sermon, Prières, Témoignages, Articles chrétiens, Bibliothèque ou Médiathèque, cliquez sur « + » à côté du menu Catégorie pour en créer une nouvelle.',
      },
      {
        heading: 'Renommer ou retirer une catégorie existante',
        body: 'Sélectionnez la catégorie concernée puis utilisez l’icône crayon pour la renommer (cela s’applique aussi aux catégories par défaut) ou l’icône corbeille pour la retirer de la liste.',
      },
      {
        heading: 'Restaurer les catégories masquées',
        body: 'Si vous avez retiré une catégorie par défaut, une petite icône de restauration apparaît à côté du champ pour la réafficher en un clic.',
      },
    ],
  },
  {
    id: 'bible-references',
    group: 'parole',
    title: 'Sainte Bible & références cliquables',
    subtitle: 'Lire, annoter, illustrer et lier vos notes aux Écritures',
    icon: BookMarked,
    targetSection: 'bible',
    steps: [
      {
        heading: 'Lire, comparer et surligner',
        body: 'Naviguez par livre, chapitre et verset, comparez vos versions côte à côte, surlignez un ou plusieurs versets, copiez une plage étendue et ajoutez vos propres notes.',
      },
      {
        heading: 'Commentaires, dictionnaires & illustrations',
        body: 'Touchez les liens de commentaires ou de dictionnaires affichés sous les versets pour approfondir. Les illustrations liées aux versets peuvent être affichées ou masquées dans Réglages.',
      },
      {
        heading: 'Insérer un verset complet ou juste une référence cliquable',
        body: 'Dans n’importe quelle note, journal ou prédication, ouvrez le sélecteur de verset puis choisissez « Texte + réf. » (cite tout le verset avec lien) ou « Réf. cliquable » (insère uniquement le lien court).',
      },
      {
        heading: 'Revenir exactement à votre note',
        body: 'Lorsque vous touchez une référence cliquable dans une note, la Bible s’ouvre sur le passage exact avec un bandeau « Retour à… » en haut pour revenir aussitôt à votre note.',
      },
    ],
    tip: 'Vous pouvez aussi envoyer directement un verset depuis la Bible vers une Déclaration, une Méditation, un Dialogue ou une Prédication.',
  },
  {
    id: 'etudes-bibliques',
    group: 'parole',
    title: 'Espace d’Études Bibliques',
    subtitle: 'Observer, comprendre, appliquer et rassembler vos découvertes',
    icon: BookOpenCheck,
    targetSection: 'bibleStudies',
    steps: [
      {
        heading: 'Méthode progressive en 4 étapes',
        body: 'Créez un carnet d’étude pour un passage précis et avancez pas à pas : Observation, Interprétation, Application personnelle et Prière.',
      },
      {
        heading: 'Rassembler tout ce que vous avez déjà noté',
        body: 'Depuis l’étude, récupérez facilement vos versets annotés, prières, notes de sermon, instructions divines ou extraits de livres liés au même thème.',
      },
      {
        heading: 'Passer de l’étude à l’enseignement',
        body: 'Quand votre étude est mûre, transférez-la en un clic vers l’atelier de Prédication.',
      },
    ],
  },
  {
    id: 'plans-lecture',
    group: 'parole',
    title: 'Plans de lecture biblique',
    subtitle: 'Avancer avec régularité à votre rythme',
    icon: CalendarDays,
    targetSection: 'readingPlans',
    steps: [
      {
        heading: 'Choisir ou créer un plan',
        body: 'Suivez un plan prêt à l’emploi ou créez un programme personnalisé selon la durée et les thèmes que vous souhaitez approfondir.',
      },
      {
        heading: 'Ouvrir les lectures du jour',
        body: 'Chaque référence s’ouvre directement dans la Bible. Cochez vos jours lus pour voir progresser votre régularité et recevoir un rappel quotidien doux.',
      },
    ],
  },
  {
    id: 'objectifs-habitudes-pomodoro',
    group: 'vie',
    title: 'Objectifs, Plan d’action & Pomodoro',
    subtitle: 'Passer d’une vision claire à une exécution quotidienne',
    icon: Timer,
    targetSection: 'goals',
    steps: [
      {
        heading: 'Construire un plan d’action détaillé',
        body: 'Sur chaque objectif, ouvrez le Plan d’action pour clarifier votre « Pourquoi » profond, ordonner vos tâches (Essentiel, Important, Plus tard) avec échéances, anticiper les obstacles avec vos solutions et noter vos soutiens.',
      },
      {
        heading: 'Mettre en avant la prochaine action',
        body: 'La tâche prioritaire suivante s’affiche en haut de la carte avec un bouton Focus pour lancer immédiatement une session dédiée.',
      },
      {
        heading: 'Pomodoro avec musique ou ambiance de fond',
        body: 'Dans l’onglet Pomodoro & Ambiance, lancez un minuteur (15/3, 25/5, 50/10 min ou durée libre) accompagné d’une ambiance hors ligne (pluie, forêt, vagues, pad) ou d’un fichier audio de votre appareil, avec réglage du volume.',
      },
      {
        heading: 'Relier un objectif à toutes vos ressources',
        body: 'Cliquez sur « + Lier une ressource » pour associer prières, déclarations, études bibliques, prédications, notes, articles chrétiens, livres, méditations, instructions, dialogues, témoignages ou plans de lecture.',
      },
    ],
  },
  {
    id: 'habitudes-quotidiennes',
    group: 'vie',
    title: 'Habitudes quotidiennes',
    subtitle: 'Un espace dédié pour entretenir vos routines et vos séries',
    icon: Repeat,
    targetSection: 'habits',
    steps: [
      {
        heading: 'Suivre vos routines sur 7 jours',
        body: 'Créez des habitudes avec fréquence et moment de la journée (matin, midi, soir…), puis cochez chaque jour accompli directement dans la grille hebdomadaire pour voir progresser votre série.',
      },
      {
        heading: 'Relier une habitude à un objectif',
        body: 'Vous pouvez associer une habitude à un objectif précis : la cocher aujourd’hui fait alors avancer automatiquement votre objectif lié.',
      },
      {
        heading: 'Lancer une session concentrée',
        body: 'Chaque habitude dispose aussi d’un raccourci Focus ouvrant le minuteur Pomodoro avec musique ou ambiance de fond.',
      },
    ],
  },
  {
    id: 'declarations-visualisation',
    group: 'vie',
    title: 'Déclarations & Visualisation',
    subtitle: 'Proclamer la Parole avec voix, image et régularité',
    icon: Flame,
    targetSection: 'affirmations',
    steps: [
      {
        heading: 'Construire une déclaration',
        body: 'Notez votre déclaration fondée sur un verset, ajoutez une phrase de visualisation intérieure, et reliez-la à vos objectifs ou sujets de prière.',
      },
      {
        heading: 'Proclamer avec compteur et série',
        body: 'Touchez « +1 » à chaque répétition pour suivre votre progression quotidienne et votre constance.',
      },
      {
        heading: 'Voix personnelle, image & playlists',
        body: 'Ajoutez une image inspirante (importée ou générée hors ligne), enregistrez votre propre voix et regroupez vos déclarations en playlists audio.',
      },
    ],
  },
  {
    id: 'meditation-profonde',
    group: 'vie',
    title: 'Méditation profonde',
    subtitle: 'Ralentir, respirer et demeurer dans la Parole',
    icon: Sparkles,
    targetSection: 'meditation',
    steps: [
      {
        heading: 'Respiration guidée & minuteur',
        body: 'Choisissez la durée (5 à 30 min) et un rythme respiratoire apaisant pour recentrer votre attention.',
      },
      {
        heading: 'Ambiance sonore, voix en boucle & visuel',
        body: 'Associez un son d’ambiance (ou votre musique), votre voix enregistrée en boucle avec pause entre répétitions, et une image contemplative.',
      },
    ],
  },
  {
    id: 'gratitude-vs-temoignage',
    group: 'vie',
    title: 'Journal de Gratitude & Témoignages',
    subtitle: 'Reconnaître les bienfaits du jour et garder mémoire des exaucements',
    icon: Feather,
    targetSection: 'journals',
    targetJournalTab: 'gratitude',
    difference: {
      label: 'En résumé',
      text: 'Gratitude = reconnaissance quotidienne pour les petites et grandes grâces du jour. Témoignage = récit structuré d’une prière exaucée, d’une délivrance ou d’une transformation marquante, daté et partageable pour encourager.',
    },
    steps: [
      {
        heading: 'Gratitude quotidienne',
        body: 'Écrivez quelques lignes chaque soir : ce pour quoi vous remerciez Dieu, les belles surprises du jour et les leçons apprises.',
      },
      {
        heading: 'Témoignages',
        body: 'Classez vos témoignages par catégorie, associez un verset cliquable et exportez-les facilement si vous souhaitez les partager. Un sujet de prière exaucé peut devenir un témoignage en un clic.',
      },
    ],
  },
  {
    id: 'dialogue-vs-instructions',
    group: 'vie',
    title: 'Dialogue à deux voies & Instructions divines',
    subtitle: 'Écouter, discerner et mettre en pratique avec fidélité',
    icon: Feather,
    targetSection: 'journals',
    targetJournalTab: 'instructions',
    difference: {
      label: 'En résumé',
      text: 'Dialogue = journal intime de conversation et d’écoute dans la prière. Instructions divines = registre structuré des directives précises reçues afin de les vérifier par la Parole, les confirmer et suivre votre obéissance.',
    },
    steps: [
      {
        heading: 'Dialogue à deux voies',
        body: 'Notez votre prière d’un côté et ce que vous percevez dans la paix de l’autre, avec appui biblique cliquable.',
      },
      {
        heading: 'Instructions & Directives divines',
        body: 'Précisez le titre, la source (prière, rêve, parole, prédication…), les confirmations bibliques, l’action concrète attendue et son statut (à discerner, confirmée, en cours, accomplie).',
      },
    ],
  },
  {
    id: 'intercession',
    group: 'ministere',
    title: 'Prières & Intercession',
    subtitle: 'Porter les sujets avec persévérance jusqu’à l’exaucement',
    icon: HandHeart,
    targetSection: 'prayers',
    steps: [
      {
        heading: 'Organiser vos sujets',
        body: 'Classez vos requêtes par catégorie et priorité, suivez leur statut (en cours, en attente, exaucé) et reliez-les à vos objectifs spirituels.',
      },
      {
        heading: 'Transformer un exaucement en témoignage',
        body: 'Quand une prière est exaucée, cliquez sur l’action dédiée pour ouvrir directement un témoignage pré-rempli et garder mémoire de la fidélité de Dieu.',
      },
    ],
  },
  {
    id: 'notes-sermon',
    group: 'ministere',
    title: 'Notes de sermon & enregistrement audio',
    subtitle: 'Capter un enseignement entendu et le réutiliser facilement',
    icon: Headphones,
    targetSection: 'sermonNotes',
    steps: [
      {
        heading: 'Deux modes de prise de notes',
        body: 'Choisissez le mode Classique (notes libres mises en forme) ou le mode Structuré (introduction, points clés, versets, illustrations et applications).',
      },
      {
        heading: 'Enregistrement audio léger (32 kbps économique)',
        body: 'Enregistrez un sermon avec un mode économique très léger pour préserver la mémoire de votre téléphone, avec pause/reprise et repères chronologiques.',
      },
      {
        heading: 'Transférer vers Prédication en un clic',
        body: 'Une note structurée peut être transférée directement dans l’atelier de Prédication comme base de votre propre message.',
      },
    ],
  },
  {
    id: 'predication-chaire',
    group: 'ministere',
    title: 'Atelier de Prédication & Mode Chaire',
    subtitle: 'Construire un message clair et le lire confortablement',
    icon: Mic,
    targetSection: 'preaching',
    steps: [
      {
        heading: 'Préparer ou importer une note',
        body: 'Partez de zéro, importez une note de sermon enregistrée ou transférez une étude biblique. Insérez vos versets en texte complet ou en référence cliquable.',
      },
      {
        heading: 'Mode Chaire pour prêcher sereinement',
        body: 'Affichez votre message en plein écran, étape par étape, avec une taille de texte confortable et une navigation simple précédent / suivant.',
      },
    ],
  },
  {
    id: 'bibliotheque-mediatheque',
    group: 'ministere',
    title: 'Bibliothèque numérique & Médiathèque',
    subtitle: 'Lire vos livres et écouter vos audios/vidéos au même endroit',
    icon: BookOpen,
    targetSection: 'library',
    steps: [
      {
        heading: 'Coffret bibliothèque & suivi de lecture',
        body: 'Importez vos livres (EPUB, PDF, TXT, Markdown…), organisez-les par thème et suivez votre statut : à lire, en cours ou lu.',
      },
      {
        heading: 'Lecture confortable et audio',
        body: 'Naviguez page par page horizontalement, accédez à la table des matières, choisissez le thème de page, annotez et utilisez la lecture audio.',
      },
      {
        heading: 'Médiathèque personnelle',
        body: 'Centralisez vos audios et vidéos d’enseignements ou de louange dans la section Médiathèque pour les retrouver et les classer facilement.',
      },
    ],
  },
  {
    id: 'articles-chretiens',
    group: 'ministere',
    title: 'Articles chrétiens & posts sauvegardés',
    subtitle: 'Garder et relire les enseignements trouvés en ligne ou sur les réseaux',
    icon: Newspaper,
    targetSection: 'articles',
    steps: [
      {
        heading: 'Enregistrer depuis les réseaux ou le web',
        body: 'Conservez des articles, publications ou citations vus sur Facebook, YouTube, Instagram, WhatsApp, un blog ou une newsletter, avec le lien source et le nom de l’auteur.',
      },
      {
        heading: 'Classer, filtrer et marquer comme lu',
        body: 'Triez vos sauvegardes par catégorie, source, favoris ou statut de lecture (à lire, en cours, lu) pour ne rien perdre de ce qui vous édifie.',
      },
      {
        heading: 'Relier aux versets et à vos objectifs',
        body: 'Insérez des références bibliques cliquables dans le résumé ou les notes personnelles de chaque article, puis liez-le si besoin à un objectif.',
      },
    ],
  },
  {
    id: 'assistant-confidentialite',
    group: 'ministere',
    title: 'Assistant d’étude & confidentialité',
    subtitle: 'Une aide à la compréhension respectueuse de vos carnets',
    icon: MessageSquare,
    targetSection: 'assistant',
    steps: [
      {
        heading: 'Vos journaux restent privés par défaut',
        body: 'L’assistant n’accède jamais à vos notes personnelles sans votre accord. Dans Réglages, choisissez exactement les sources que vous acceptez de partager.',
      },
      {
        heading: 'Copier et insérer dans vos sections',
        body: 'Les réponses peuvent être copiées ou envoyées directement vers vos études, notes, prédications ou journaux.',
      },
      {
        heading: 'Si l’assistant est momentanément indisponible',
        body: 'Vérifiez votre connexion internet ou réessayez un peu plus tard : toutes vos Bibles locales, notes, études, audios et livres restent pleinement utilisables hors ligne.',
      },
    ],
  },
  {
    id: 'themes-sauvegarde',
    group: 'preferences',
    title: 'Confort visuel, langue & sauvegarde personnelle',
    subtitle: 'Thèmes, typographie, installation mobile et export',
    icon: Palette,
    targetSection: 'settings',
    steps: [
      {
        heading: 'Thèmes, typographie & langue',
        body: 'Personnalisez l’ambiance visuelle (clair, ivoire, sauge, nuit…), la police et la taille de lecture, ainsi que la langue de l’interface.',
      },
      {
        heading: 'Installer sur l’écran d’accueil',
        body: 'Utilisez le bouton « Installer » depuis votre navigateur pour ouvrir l’application comme une app mobile classique.',
      },
      {
        heading: 'Garder une copie de vos notes',
        body: 'Dans Réglages → Sauvegarde & export, téléchargez régulièrement une copie de vos écrits pour les conserver en toute sécurité ou les transférer vers un autre appareil.',
      },
      {
        heading: 'Statistiques d’utilisation de l’assistant',
        body: 'Dans Réglages, suivez le nombre de demandes effectuées (jour, mois et total), le volume estimé et le détail par espace, avec un bouton pour réinitialiser le compteur.',
      },
    ],
  },
];

interface GuideViewProps {
  onNavigate?: (section: AppSection, journalTab?: JournalTab) => void;
}

export function GuideView({ onNavigate }: GuideViewProps) {
  const [query, setQuery] = useState('');
  const [activeGroup, setActiveGroup] = useState<GuideGroup>('all');
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({
    'gratitude-vs-temoignage': true,
    'dialogue-vs-instructions': true,
    'bible-references': true,
    'objectifs-habitudes-pomodoro': true,
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GUIDE_ITEMS.filter((item) => {
      if (activeGroup !== 'all' && item.group !== activeGroup) return false;
      if (!q) return true;
      const haystack = [
        item.title,
        item.subtitle,
        item.tip || '',
        item.difference?.text || '',
        ...item.steps.flatMap((s) => [s.heading, s.body]),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [query, activeGroup]);

  const toggle = (id: string) =>
    setOpenIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 pb-10">
      <div className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-[0.14em] text-[var(--app-gold)]">
          Aide & repères pratiques
        </p>
        <h1 className="font-serif text-3xl font-medium tracking-tight text-[var(--app-ink)] sm:text-4xl">
          Guide d’utilisation
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-[var(--app-ink-muted)]">
          Découvrez le rôle de chaque espace, la différence entre les carnets et comment relier vos lectures, prières, objectifs et prédications au quotidien.
        </p>
      </div>

      {/* Quick comparisons: clear user guidance */}
      <section className="space-y-3">
        <h2 className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--app-ink-muted)]">
          <Link2 className="h-3.5 w-3.5 text-[var(--app-gold)]" />
          Repères rapides : quelle section choisir ?
        </h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {QUICK_COMPARISONS.map((card) => (
            <div
              key={card.title}
              className="app-surface flex flex-col justify-between gap-3 rounded-2xl p-4"
            >
              <div className="space-y-2">
                <h3 className="font-serif text-lg font-medium text-[var(--app-ink)]">
                  {card.title}
                </h3>
                <div className="space-y-1.5 text-xs leading-relaxed">
                  <p className="text-[var(--app-ink)]">
                    <span className="font-semibold text-[var(--app-accent)]">
                      {card.leftTitle} :
                    </span>{' '}
                    <span className="text-[var(--app-ink-muted)]">{card.leftDesc}</span>
                  </p>
                  <p className="text-[var(--app-ink)]">
                    <span className="font-semibold text-[var(--app-gold)]">
                      {card.rightTitle} :
                    </span>{' '}
                    <span className="text-[var(--app-ink-muted)]">{card.rightDesc}</span>
                  </p>
                </div>
              </div>
              {onNavigate && (
                <div>
                  <button
                    type="button"
                    onClick={() => onNavigate(card.section, card.journalTab)}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[var(--app-accent)] hover:underline"
                  >
                    <Compass className="h-3.5 w-3.5" />
                    Ouvrir cet espace
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Search & Group Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--app-ink-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher : témoignage, gratitude, pomodoro, référence, sermon…"
            className="min-h-[42px] w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] pr-4 pl-10 text-sm text-[var(--app-ink)]"
          />
        </div>
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              ['all', 'Tout'],
              ['demarrer', 'Démarrer'],
              ['parole', 'Parole'],
              ['vie', 'Vie & Journaux'],
              ['ministere', 'Ministère'],
              ['preferences', 'Préférences'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveGroup(id)}
              className={`min-h-[38px] shrink-0 cursor-pointer rounded-lg px-3 text-xs font-medium transition ${
                activeGroup === id
                  ? 'app-accent-btn'
                  : 'border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Collapsible Guide Cards */}
      {filtered.length === 0 ? (
        <div className="app-surface flex flex-col items-center justify-center rounded-2xl px-6 py-12 text-center">
          <HelpCircle className="mb-2 h-8 w-8 text-[var(--app-ink-muted)]" />
          <p className="text-sm text-[var(--app-ink-muted)]">
            Aucun sujet ne correspond à « {query} ».
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const Icon = item.icon;
            const expanded = Boolean(openIds[item.id]) || Boolean(query.trim());
            return (
              <section
                key={item.id}
                className="app-surface overflow-hidden rounded-2xl transition"
              >
                <button
                  type="button"
                  onClick={() => toggle(item.id)}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-4 text-left hover:bg-[var(--app-surface-muted)]/60"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
                      <Icon className="h-4.5 w-4.5" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="truncate font-serif text-xl font-medium text-[var(--app-ink)]">
                        {item.title}
                      </h2>
                      <p className="truncate text-xs text-[var(--app-ink-muted)]">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>
                  {expanded ? (
                    <ChevronDown className="h-4 w-4 shrink-0 text-[var(--app-ink-muted)]" />
                  ) : (
                    <ChevronRight className="h-4 w-4 shrink-0 text-[var(--app-ink-muted)]" />
                  )}
                </button>

                {expanded && (
                  <div className="space-y-4 border-t border-[var(--app-border)] px-5 py-4">
                    {item.difference && (
                      <div className="rounded-xl border border-[var(--app-accent)]/25 bg-[var(--app-accent-soft)]/55 px-3.5 py-2.5 text-xs leading-relaxed text-[var(--app-ink)]">
                        <span className="mr-1.5 font-semibold text-[var(--app-accent)]">
                          {item.difference.label} :
                        </span>
                        {item.difference.text}
                      </div>
                    )}

                    <div className="space-y-3">
                      {item.steps.map((step) => (
                        <div key={step.heading} className="space-y-1">
                          <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--app-gold)]">
                            {step.heading}
                          </h3>
                          <p className="text-sm leading-relaxed text-[var(--app-ink)] opacity-90">
                            {step.body}
                          </p>
                        </div>
                      ))}
                    </div>

                    {item.tip && (
                      <div className="rounded-xl border border-[var(--app-gold)]/25 bg-[var(--app-bg)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--app-ink-muted)]">
                        <span className="mr-1.5 font-semibold text-[var(--app-gold)]">
                          Astuce :
                        </span>
                        {item.tip}
                      </div>
                    )}

                    {item.targetSection && onNavigate && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => onNavigate(item.targetSection!, item.targetJournalTab)}
                          className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs font-medium text-[var(--app-accent)] hover:border-[var(--app-accent)]"
                        >
                          <Compass className="h-3.5 w-3.5" />
                          Ouvrir cette section
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

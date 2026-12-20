import { useMemo, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Cloud,
  Compass,
  Feather,
  Flame,
  HardDrive,
  Headphones,
  HelpCircle,
  KeyRound,
  MessageSquare,
  Mic,
  Palette,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import type { AppSection } from '../lib/types';

interface GuideItem {
  id: string;
  group: 'sync' | 'sections' | 'settings';
  title: string;
  subtitle: string;
  icon: typeof BookOpen;
  targetSection?: AppSection;
  steps: { heading: string; body: string }[];
  tip?: string;
}

const GUIDE_ITEMS: GuideItem[] = [
  {
    id: 'offline-first',
    group: 'sync',
    title: 'Fonctionnement 100 % hors ligne',
    subtitle: 'Tout fonctionne sans connexion internet',
    icon: HardDrive,
    targetSection: 'settings',
    steps: [
      {
        heading: 'Vos textes et réglages',
        body: 'Les déclarations, objectifs, prières, gratitudes, dialogues, témoignages, notes de sermon, prédications et catégories personnalisées sont enregistrés immédiatement sur votre appareil.',
      },
      {
        heading: 'Vos fichiers volumineux (IndexedDB)',
        body: 'Les Bibles importées, les livres électroniques (EPUB, PDF, TXT, MD, HTML, FB2), vos enregistrements vocaux, musiques de fond et images compressées restent stockés localement sur votre téléphone ou ordinateur — vous pouvez les consulter même en mode avion.',
      },
    ],
    tip: 'Pensez à exporter régulièrement une archive JSON dans Réglages si vous restez en mode local uniquement.',
  },
  {
    id: 'cloudflare-license',
    group: 'sync',
    title: 'Licence AppForge V3 & Essai 7 jours',
    subtitle: 'Activation par code sans e-mail requis',
    icon: KeyRound,
    targetSection: 'settings',
    steps: [
      {
        heading: '1. Vérifier les adresses Cloudflare',
        body: 'Dans Réglages → Synchronisation → Cloudflare + Licence, vérifiez l’URL de l’API Licence (par défaut votre Worker V3) et l’ID Produit (ex. ECOLE-SAINT-ESPRIT). Cliquez sur « Tester /health & /v1/config » pour confirmer que le serveur répond.',
      },
      {
        heading: '2. Essai gratuit 7 jours',
        body: 'Sans code, cliquez sur « Démarrer l’essai 7 jours ». Un jeton de licence local et un jeton Cloud sont créés automatiquement pour cet appareil.',
      },
      {
        heading: '3. Activer un code payant',
        body: 'Saisissez votre code AppForge V3 dans le champ prévu (aucun e-mail n’est demandé) puis cliquez sur « Activer le code ». Le plan passe alors en licence active.',
      },
      {
        heading: '4. Utilisation hors ligne & jeton Cloud (6 h)',
        body: 'La licence reste valide hors ligne pendant toute sa période de grâce. Le jeton d’accès Cloud est renouvelé automatiquement environ toutes les 6 heures lorsque vous êtes en ligne.',
      },
      {
        heading: '5. Vérifier le statut ou changer d’appareil',
        body: 'Utilisez « Vérifier statut » pour contrôler la date d’expiration et « Retirer » si vous souhaitez détacher la licence de cet appareil.',
      },
    ],
    tip: 'Ne saisissez jamais de clé secrète Cloudflare dans l’application : seul le code de licence public AppForge est nécessaire.',
  },
  {
    id: 'cloudflare-sync',
    group: 'sync',
    title: 'Synchronisation Cloudflare (D1 + R2)',
    subtitle: 'Snapshots automatiques légers & sauvegarde manuelle R2',
    icon: Cloud,
    targetSection: 'settings',
    steps: [
      {
        heading: 'Snapshots D1 (données texte, ≤ 450 Ko)',
        body: '« Envoyer Snapshot » et « Récupérer Snapshot » synchronisent vos textes, compteurs, objectifs, prières, notes, déclarations et métadonnées dans la base D1 Cloudflare. Chaque envoi est limité à 450 Ko pour rester rapide et gratuit.',
      },
      {
        heading: 'Protection contre les conflits (HTTP 409)',
        body: 'Si une version plus récente existe déjà sur Cloudflare, rien n’est écrasé en silence. Un bandeau apparaît avec deux choix clairs : charger la version Cloud ou écraser avec votre version locale.',
      },
      {
        heading: 'Stockage R2 manuel (fichiers ≤ 10 Mo)',
        body: 'Vos audios, livres PDF/EPUB et images compressées ne sont jamais envoyés automatiquement vers R2 afin de ne pas saturer votre quota. Dans le bloc « Sauvegarde manuelle R2 », vous pouvez envoyer manuellement un fichier choisi (export JSON, court audio compressé, image ou document ≤ 10 Mo) et retélécharger les fichiers présents.',
      },
      {
        heading: 'Quotas indicatifs AppForge V3',
        body: 'Essai 7 jours : 20 Mio R2 · Licence payée : 100 Mio R2 · 10 Mio maximum par fichier · 100 fichiers maximum. Cliquez sur « Quota Cloud » pour afficher votre consommation réelle.',
      },
    ],
    tip: 'Astuce : gardez vos gros livres EPUB/PDF et longs enregistrements sur votre appareil (IndexedDB), et utilisez R2 uniquement pour les sauvegardes importantes choisies à la main.',
  },
  {
    id: 'firebase-sync',
    group: 'sync',
    title: 'Synchronisation Firebase (Compte Google)',
    subtitle: 'Sync multi-appareils en temps réel',
    icon: ShieldCheck,
    targetSection: 'settings',
    steps: [
      {
        heading: '1. Choisir le mode Firebase',
        body: 'Dans Réglages → Synchronisation, sélectionnez « Firebase (Google) » puis cliquez sur « Se connecter avec Google ».',
      },
      {
        heading: '2. Ce qui est synchronisé',
        body: 'Vos objectifs, déclarations (avec champ visualisation), prières, gratitudes, dialogues, témoignages, notes de sermon, plans de prédication et métadonnées de livres/Bibles sont synchronisés sur tous vos appareils connectés au même compte.',
      },
      {
        heading: '3. Ce qui reste strictement local',
        body: 'Les enregistrements audio, fichiers de Bible, fichiers PDF/EPUB et images compressées de méditation restent dans le stockage local (IndexedDB) de chaque appareil pour respecter la vitesse hors ligne et éviter de dépasser les quotas cloud.',
      },
      {
        heading: '4. Passer de Local à Firebase ou Cloudflare',
        body: 'Vous pouvez changer de mode à tout moment dans Réglages sans perdre vos données locales. Vos préférences de confidentialité IA s’appliquent dans tous les modes.',
      },
    ],
  },
  {
    id: 'sec-bible',
    group: 'sections',
    title: 'Sainte Bible & Comparaison',
    subtitle: 'Navigation rapide, versions hors ligne & envoi de versets',
    icon: BookMarked,
    targetSection: 'bible',
    steps: [
      {
        heading: 'Lire & naviguer jusqu’au verset',
        body: 'Choisissez la version, le livre, le chapitre et directement le numéro de verset dans la barre de navigation. Les versions importées fonctionnent entièrement hors ligne.',
      },
      {
        heading: 'Importer vos traductions (JSON / SQLite / XML)',
        body: 'Importez vos propres fichiers bibliques (notamment au format JSON) pour lire et comparer plusieurs traductions côte à côte.',
      },
      {
        heading: 'Envoyer un verset dans une autre section',
        body: 'Touchez un verset pour le surligner, l’annoter ou l’envoyer directement vers une Déclaration, une Méditation, un Dialogue à deux voies ou une Prédication.',
      },
    ],
  },
  {
    id: 'sec-declarations',
    group: 'sections',
    title: 'Déclarations & Visualisation',
    subtitle: 'Proclamation, compteur quotidien, image, voix & playlists',
    icon: Flame,
    targetSection: 'affirmations',
    steps: [
      {
        heading: 'Créer une déclaration unifiée',
        body: 'Chaque carte regroupe le titre, la catégorie (modifiable avec « + »), le texte de la déclaration, le champ facultatif de visualisation intérieure, la référence biblique et les liens vers vos objectifs, prières, méditations ou sermons.',
      },
      {
        heading: 'Compteur quotidien & séries',
        body: 'Touchez « +1 » à chaque proclamation pour faire progresser l’anneau du jour, le total cumulé et votre série de jours consécutifs.',
      },
      {
        heading: 'Image compressée (import ou visuel local)',
        body: 'Dans l’éditeur de déclaration, importez une image locale (compressée automatiquement en WebP) ou cliquez sur « Créer un visuel local » pour générer une ambiance apaisante hors ligne. Elle s’affiche en miniature et en fond doux en plein écran dans « Visualiser ».',
      },
      {
        heading: 'Voix personnelle & Playlists',
        body: 'Enregistrez votre voix avec pause/reprise et réglage du gain micro/lecture en dB. Dans l’onglet « Playlists & audio », créez des listes de lecture en boucle pour vos moments de proclamation.',
      },
    ],
  },
  {
    id: 'sec-meditation',
    group: 'sections',
    title: 'Méditation profonde',
    subtitle: 'Ambiances sonores, respiration, voix en boucle & image',
    icon: Sparkles,
    targetSection: 'meditation',
    steps: [
      {
        heading: 'Minuteur & respiration guidée',
        body: 'Choisissez la durée (5 à 30 min) et un rythme respiratoire (Carrée 4-4-4-4 ou Apaisement 4-7-8).',
      },
      {
        heading: 'Image représentative de méditation',
        body: 'Importez une image locale compressée automatiquement ou créez une ambiance contemplative hors ligne (Aube dorée, Lac paisible, Jardin de silence…) pour habiller votre espace de silence.',
      },
      {
        heading: 'Sons d’ambiance & voix en boucle',
        body: 'Combinez une ambiance intégrée (ou votre propre MP3/M4A/WAV) avec l’enregistrement de votre voix (pause/reprise, gain dB, répétitions 1×/3×/5×/∞ et silence entre boucles).',
      },
      {
        heading: 'Guide IA style Lectio Divina',
        body: 'Cliquez sur « Guide de méditation IA » pour recevoir une trame douce en 4 temps à partir de votre passage biblique.',
      },
    ],
  },
  {
    id: 'sec-preaching',
    group: 'sections',
    title: 'Prédication & Mode Chaire',
    subtitle: 'Construction structurée & affichage par étapes',
    icon: Mic,
    targetSection: 'preaching',
    steps: [
      {
        heading: 'Préparer le message',
        body: 'Renseignez le passage biblique, l’idée centrale, l’introduction, le développement, les illustrations, les applications et la conclusion, avec aide IA optionnelle.',
      },
      {
        heading: 'Mode Chaire par étapes',
        body: 'Lancez le Mode Chaire pour lire votre message en plein écran, section par section (Intro → Points & versets clés → Illustrations → Applications → Conclusion), avec boutons précédent/suivant et taille de texte confortable.',
      },
    ],
  },
  {
    id: 'sec-sermon-notes',
    group: 'sections',
    title: 'Notes de sermon & audio',
    subtitle: 'Prise de notes, enregistrement compressé & repères liés',
    icon: Headphones,
    targetSection: 'sermonNotes',
    steps: [
      {
        heading: 'Enregistrer un enseignement',
        body: 'Utilisez le micro intégré avec pause/reprise et réglage du gain dB. Les audios sont compressés et gardés hors ligne dans IndexedDB.',
      },
      {
        heading: 'Repères chronologiques',
        body: 'Ajoutez des repères pendant l’écoute. Si vous supprimez l’audio, les repères associés à cet audio sont nettoyés proprement.',
      },
      {
        heading: 'Synthèse IA & mise en forme',
        body: 'Formatez vos notes en Markdown (gras, titres, citations, surlignage) et générez une synthèse claire en un clic.',
      },
    ],
  },
  {
    id: 'sec-journals-goals',
    group: 'sections',
    title: 'Journaux & Objectifs spirituels',
    subtitle: 'Gratitude, Dialogue, Prières, Témoignages & suivi',
    icon: Feather,
    targetSection: 'journals',
    steps: [
      {
        heading: 'Quatre journaux dédiés',
        body: 'Gratitude quotidienne, Dialogue à deux voies (avec réflexion IA optionnelle), Sujets de prière (statuts actif / en attente / exaucé) et Témoignages liés aux prières exaucées.',
      },
      {
        heading: 'Objectifs & catégories personnalisées',
        body: 'Dans Objectifs, Déclarations, Notes de sermon, Prières, Témoignages et Bibliothèque, utilisez le bouton « + » à côté de la liste des catégories pour créer les vôtres.',
      },
    ],
  },
  {
    id: 'sec-library',
    group: 'sections',
    title: 'Bibliothèque numérique',
    subtitle: 'Import EPUB, PDF, TXT, MD, HTML, FB2 & analyses',
    icon: BookOpen,
    targetSection: 'library',
    steps: [
      {
        heading: 'Importer vos livres',
        body: 'Ajoutez des fichiers EPUB, PDF, TXT, Markdown, HTML ou FB2. Les livres sont stockés localement pour une lecture hors ligne confortable.',
      },
      {
        heading: 'Lecture, annotations & analyses',
        body: 'Ajustez le papier (Albâtre, Sépia, Nuit), la police et la taille. Ajoutez signets, surlignages, notes et analyses par chapitre.',
      },
    ],
  },
  {
    id: 'sec-assistant',
    group: 'sections',
    title: 'Assistant IA & confidentialité',
    subtitle: 'Vos journaux restent privés par défaut',
    icon: MessageSquare,
    targetSection: 'assistant',
    steps: [
      {
        heading: 'Partage explicite des sources',
        body: 'Par défaut, l’assistant IA n’a pas accès à vos journaux personnels. Activez uniquement les sources souhaitées dans Réglages → Confidentialité & accès de l’IA.',
      },
      {
        heading: 'Génération visuelle sans clé payante',
        body: 'La création d’images d’ambiance pour Méditation et Visualisation fonctionne 100 % hors ligne et gratuitement sur votre appareil, en complément de l’import d’images compressées.',
      },
    ],
  },
  {
    id: 'sec-themes-pwa',
    group: 'settings',
    title: 'Thèmes, typographie & installation mobile',
    subtitle: 'Personnalisation visuelle, PWA & APK Android',
    icon: Palette,
    targetSection: 'settings',
    steps: [
      {
        heading: '5 thèmes visuels & typographie globale',
        body: 'Choisissez votre thème (Albâtre, Ivoire, Sauge, Nuit, Obsidienne) et personnalisez la police, la taille, l’interligne, la largeur et l’alignement des notes et analyses.',
      },
      {
        heading: 'Installer en PWA ou générer l’APK',
        body: 'Installez l’application sur l’écran d’accueil depuis le bouton « Installer » (Chrome / Safari) pour un accès rapide hors ligne. Pour Android natif, le workflow GitHub Actions génère un APK signé avec vos secrets KEYSTORE_BASE64, KEYSTORE_PASSWORD, KEY_ALIAS et KEY_PASSWORD.',
      },
      {
        heading: 'Sauvegardes portables',
        body: 'Dans Réglages → Sauvegarde & export, téléchargez à tout moment vos données en JSON (réimport / archivage) ou en Markdown lisible.',
      },
    ],
  },
];

interface GuideViewProps {
  onNavigate?: (section: AppSection) => void;
}

export function GuideView({ onNavigate }: GuideViewProps) {
  const [query, setQuery] = useState('');
  const [activeGroup, setActiveGroup] = useState<'all' | 'sync' | 'sections' | 'settings'>('all');
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({
    'cloudflare-license': true,
    'cloudflare-sync': true,
    'firebase-sync': true,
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
          Aide & prise en main
        </p>
        <h1 className="font-serif text-3xl font-medium tracking-tight text-[var(--app-ink)] sm:text-4xl">
          Guide d’utilisation
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-[var(--app-ink-muted)]">
          Retrouvez le mode d’emploi de chaque espace, avec un guide détaillé pour la licence AppForge V3, la synchronisation Cloudflare (D1 + R2) et Firebase.
        </p>
      </div>

      {/* Quick overview strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="app-surface rounded-xl p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--app-ink)]">
            <HardDrive className="h-4 w-4 text-[var(--app-accent)]" />
            Mode Local
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--app-ink-muted)]">
            Gratuit, 100 % hors ligne. Textes + Bibles + livres + audios + images restent sur votre appareil.
          </p>
        </div>
        <div className="app-surface rounded-xl p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--app-ink)]">
            <Cloud className="h-4 w-4 text-[var(--app-gold)]" />
            Cloudflare (V3)
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--app-ink-muted)]">
            Licence / essai 7j. Textes D1 (≤ 450 Ko) + envoi manuel R2 (≤ 10 Mo/fichier, 20/100 Mio).
          </p>
        </div>
        <div className="app-surface rounded-xl p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--app-ink)]">
            <Smartphone className="h-4 w-4 text-[var(--app-accent)]" />
            Firebase (Google)
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--app-ink-muted)]">
            Sync automatique multi-appareils des textes. Les gros médias restent en local (IndexedDB).
          </p>
        </div>
      </div>

      {/* Search & Group Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--app-ink-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher : R2, licence, essai 7 jours, Firebase, visuel, chaire…"
            className="min-h-[42px] w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] pr-4 pl-10 text-sm text-[var(--app-ink)]"
          />
        </div>
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              ['all', 'Tout'],
              ['sync', 'Licence & Sync'],
              ['sections', 'Sections'],
              ['settings', 'Réglages & APK'],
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
                          Conseil :
                        </span>
                        {item.tip}
                      </div>
                    )}

                    {item.targetSection && onNavigate && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => onNavigate(item.targetSection!)}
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

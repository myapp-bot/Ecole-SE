import type { AppSection } from './types';

export type AppLanguage = 'fr' | 'mg';

export const APP_LANGUAGE_KEY = 'ese_app_language_v1';

export interface TranslationDict {
  appName: string;
  navGroups: {
    essential: string;
    scripture: string;
    spiritual: string;
    ministry: string;
    resources: string;
    support: string;
  };
  nav: Record<AppSection, string>;
  sectionTitles: Record<AppSection, string>;
  mobileTabs: {
    dashboard: string;
    bible: string;
    affirmations: string;
    journals: string;
    assistant: string;
  };
  common: {
    search: string;
    guide: string;
    settingsThemes: string;
    openMenu: string;
    closeMenu: string;
    lightTheme: string;
    darkTheme: string;
    back: string;
    downloadResources: string;
    downloadResourcesDesc: string;
    openDrive: string;
    languageTitle: string;
    languageDesc: string;
    french: string;
    malagasy: string;
    modulesTitle: string;
    modulesDesc: string;
    importModuleBtn: string;
    dictionaries: string;
    commentaries: string;
    noModules: string;
    deleteLabel: string;
    loadingModules: string;
    retry: string;
    offlineLocal: string;
    all: string;
    favorites: string;
    save: string;
    cancel: string;
    reset: string;
    show: string;
    hide: string;
  };
  dashboard: {
    greetingPrefix: string;
    dailyMeditation: string;
    changeBg: string;
    resetBg: string;
    customizeText: string;
    hideText: string;
    showText: string;
    activeGoals: string;
    avgShort: string;
    reached: string;
    gratitudeStreak: string;
    daysStreak: string;
    notesSaved: string;
    prayerLife: string;
    activeSubjects: string;
    answered: string;
    testimonies: string;
    libraryTitle: string;
    booksLabel: string;
    dialoguesLabel: string;
    dailyShortcuts: string;
    shortcutGratitude: string;
    shortcutGratitudeDesc: string;
    shortcutDialogue: string;
    shortcutDialogueDesc: string;
    shortcutLibrary: string;
    shortcutLibraryDesc: string;
    shortcutBibleStudy: string;
    shortcutBibleStudyDesc: string;
    shortcutAssistant: string;
    shortcutAssistantDesc: string;
    shortcutAffirmations: string;
    shortcutAffirmationsDesc: string;
    shortcutBible: string;
    shortcutBibleDesc: string;
    shortcutMeditation: string;
    shortcutMeditationDesc: string;
    shortcutPreaching: string;
    shortcutPreachingDesc: string;
    shortcutSermonNotes: string;
    shortcutSermonNotesDesc: string;
    shortcutHabits: string;
    shortcutHabitsDesc: string;
    shortcutArticles: string;
    shortcutArticlesDesc: string;
    habitsTodayTitle: string;
    noHabitsToday: string;
    createHabit: string;
    habitDoneToday: string;
    habitStreakDays: string;
    habitsCompletedRatio: string;
    goalsProgress: string;
    viewAll: string;
    noActiveGoals: string;
    createGoal: string;
    resumeReading: string;
    readPct: string;
    openReader: string;
    dailyReminders: string;
    configure: string;
    noReminders: string;
    recentPrayers: string;
    open: string;
    noPrayers: string;
    prayerLabel: string;
    readingLabel: string;
    gratitudeLabel: string;
    dueLabel: string;
  };
  heroPrefs: {
    panelTitle: string;
    showOverlayText: string;
    showGreetingToggle: string;
    showEncouragementToggle: string;
    showVerseToggle: string;
    greetingLabel: string;
    greetingPlaceholder: string;
    subtitleLabel: string;
    subtitlePlaceholder: string;
    verseRefLabel: string;
    verseRefPlaceholder: string;
    verseTextLabel: string;
    verseTextPlaceholder: string;
    resetText: string;
  };
  library: {
    eyebrow: string;
    title: string;
    subtitle: string;
    formatsAccepted: string;
    importBtn: string;
    extracting: string;
    viewShelf3d: string;
    viewGrid: string;
    allThemes: string;
    allFormats: string;
    allStatuses: string;
    statusToRead: string;
    statusReading: string;
    statusFinished: string;
    statusPaused: string;
    emptyTitle: string;
    emptyDesc: string;
    resumeBtn: string;
    openBtn: string;
    progressLabel: string;
    missingLocalFile: string;
    changeCover: string;
    shelfCountLabel: string;
  };
  reader: {
    libraryBack: string;
    appearanceBtn: string;
    bookmarkBtn: string;
    audioBtn: string;
    aiBtn: string;
    chaptersTab: string;
    searchTab: string;
    notesTab: string;
    aiTab: string;
    prev: string;
    next: string;
    remainingMin: string;
    pageLabel: string;
    paginatedMode: string;
    scrollMode: string;
    audioTitle: string;
    listen: string;
    pause: string;
    resume: string;
    stop: string;
    autoNextChapter: string;
    phraseLabel: string;
    voicesLabel: string;
    tapHint: string;
  };
  bibleStudies: {
    eyebrow: string;
    title: string;
    subtitle: string;
    newStudy: string;
    searchPlaceholder: string;
    emptyTitle: string;
    emptyDesc: string;
    studyTitlePlaceholder: string;
    referenceLabel: string;
    pickVerse: string;
    passageLabel: string;
    loadPassageBtn: string;
    tabInductive: string;
    tabCrossRefs: string;
    tabSources: string;
    tabAi: string;
    observationLabel: string;
    observationPlaceholder: string;
    interpretationLabel: string;
    interpretationPlaceholder: string;
    applicationLabel: string;
    applicationPlaceholder: string;
    prayerLabel: string;
    prayerPlaceholder: string;
    notesLabel: string;
    notesPlaceholder: string;
    collectSourcesTitle: string;
    collectSourcesDesc: string;
    insertIntoStudy: string;
    sendToPreaching: string;
    exportMarkdown: string;
    statusDraft: string;
    statusInProgress: string;
    statusCompleted: string;
    statusReady: string;
  };
  bible: {
    read: string;
    compare: string;
    search: string;
    study: string;
    notes: string;
    modules: string;
    settings: string;
    range: string;
    rangeHint: string;
    bookmark: string;
    noteAndTags: string;
    format: string;
    aiStudy: string;
    copy: string;
    searchDictPlaceholder: string;
    noCommentsChapter: string;
    commentaryIntro: string;
    importDictOrCmt: string;
    downloadBiblesDrive: string;
    bundledTitle: string;
    bundledDesc: string;
    installMgFr: string;
    installKjv: string;
    installStrongs: string;
    installEaston: string;
    eastonTitle: string;
    eastonDesc: string;
    installedLabel: string;
    installingLabel: string;
  };
  habits: {
    eyebrow: string;
    title: string;
    subtitle: string;
    newHabit: string;
    tabHabits: string;
    tabStats: string;
    tabPomodoro: string;
  };
  articles: {
    eyebrow: string;
    title: string;
    subtitle: string;
    newArticle: string;
    searchPlaceholder: string;
  };
  aiStats: {
    title: string;
    subtitle: string;
    reset: string;
    today: string;
    thisMonth: string;
    tokensEstimated: string;
    totalCumulative: string;
    calls: string;
    requests: string;
    breakdownByFeature: string;
    empty: string;
  };
  settings: {
    tabAppearance: string;
    tabBackup: string;
    tabAi: string;
    tabProfile: string;
    backupExportTitle: string;
    exportJson: string;
    exportMd: string;
    importJsonTitle: string;
    importJsonDesc: string;
    chooseJsonFile: string;
    mergeRestore: string;
    replaceRestore: string;
    cancelImport: string;
    previewDetected: string;
  };
}

export const TRANSLATIONS: Record<AppLanguage, TranslationDict> = {
  fr: {
    appName: 'École du Saint-Esprit',
    navGroups: {
      essential: 'Essentiel',
      scripture: 'Écriture & Études',
      spiritual: 'Vie Spirituelle',
      ministry: 'Ministère',
      resources: 'Ressources & IA',
      support: 'Support & Réglages',
    },
    nav: {
      dashboard: 'Accueil',
      bible: 'Bible',
      bibleStudies: 'Études bibliques',
      readingPlans: 'Plans de lecture',
      affirmations: 'Déclarations',
      meditation: 'Méditation',
      prayers: 'Prières & Intercession',
      preaching: 'Prédication',
      sermonNotes: 'Notes de sermon',
      journals: 'Journaux',
      goals: 'Objectifs',
      habits: 'Habitudes',
      library: 'Bibliothèque',
      articles: 'Articles chrétiens',
      mediaLibrary: 'Médiathèque',
      assistant: 'Assistant IA',
      guide: 'Guide & aide',
      settings: 'Réglages & thèmes',
    },
    sectionTitles: {
      dashboard: 'Accueil',
      bible: 'Sainte Bible & Strong’s',
      bibleStudies: 'Espace d’Études Bibliques',
      readingPlans: 'Plans de lecture biblique',
      affirmations: 'Déclarations & Visualisation',
      meditation: 'Méditation profonde',
      prayers: 'Prières & Intercession',
      preaching: 'Atelier de prédication',
      sermonNotes: 'Notes de sermon & audio',
      journals: 'Journaux personnels',
      goals: 'Objectifs & Plan d’action',
      habits: 'Habitudes quotidiennes',
      library: 'Bibliothèque numérique',
      articles: 'Articles chrétiens',
      mediaLibrary: 'Médiathèque locale',
      assistant: 'Assistant d’étude',
      guide: 'Guide d’utilisation',
      settings: 'Préférences, thèmes & sync',
    },
    mobileTabs: {
      dashboard: 'Accueil',
      bible: 'Bible',
      affirmations: 'Déclarer',
      journals: 'Journaux',
      assistant: 'Assistant',
    },
    common: {
      search: 'Rechercher',
      guide: 'Guide d’utilisation',
      settingsThemes: 'Réglages, thèmes & sync',
      openMenu: 'Ouvrir le menu',
      closeMenu: 'Fermer le menu',
      lightTheme: 'Passer en thème clair',
      darkTheme: 'Passer en thème sombre',
      back: 'Retour',
      downloadResources: 'Télécharger les Bibles & Strong’s',
      downloadResourcesDesc:
        'Accédez au dossier Google Drive pour télécharger gratuitement les fichiers JSON (MG/FR, KJV Strong’s, Lexique Strong’s) puis importez-les ci-dessous.',
      openDrive: 'Ouvrir le dossier Drive',
      languageTitle: 'Langue de l’application',
      languageDesc:
        'Choisissez la langue d’affichage de la navigation, des libellés clés et des réponses d’étude IA.',
      french: 'Français',
      malagasy: 'Malagasy',
      modulesTitle: 'Modules MySword (Dictionnaires & Commentaires)',
      modulesDesc:
        'Importez vos fichiers SQLite MySword (.dct.mybible, .cmt.mybible) pour les consulter 100 % hors ligne.',
      importModuleBtn: 'Importer module (.dct / .cmt)',
      dictionaries: 'Dictionnaires',
      commentaries: 'Commentaires',
      noModules: 'Aucun dictionnaire ni commentaire MySword importé pour le moment.',
      deleteLabel: 'Supprimer',
      loadingModules: 'Chargement des modules…',
      retry: 'Réessayer',
      offlineLocal: 'Hors ligne (local)',
      all: 'Tous',
      favorites: 'Favoris',
      save: 'Enregistrer',
      cancel: 'Annuler',
      reset: 'Réinitialiser',
      show: 'Afficher',
      hide: 'Masquer',
    },
    dashboard: {
      greetingPrefix: 'Bonjour',
      dailyMeditation: 'Méditation du jour',
      changeBg: 'Changer le fond',
      resetBg: 'Image par défaut',
      customizeText: 'Texte d’accueil',
      hideText: 'Masquer le texte',
      showText: 'Afficher le texte',
      activeGoals: 'Objectifs en cours',
      avgShort: 'en moyenne',
      reached: 'atteint',
      gratitudeStreak: 'Régularité gratitude',
      daysStreak: 'jours de suite',
      notesSaved: 'notes enregistrées',
      prayerLife: 'Vie de prière',
      activeSubjects: 'sujets actifs',
      answered: 'exaucée(s)',
      testimonies: 'témoignage(s)',
      libraryTitle: 'Bibliothèque numérique',
      booksLabel: 'livre(s)',
      dialoguesLabel: 'dialogue(s) spirituel(s)',
      dailyShortcuts: 'Raccourcis quotidiens',
      shortcutGratitude: 'Noter une gratitude',
      shortcutGratitudeDesc: 'Reconnaissance et bénédictions du jour',
      shortcutDialogue: 'Dialogue à deux voies',
      shortcutDialogueDesc: 'Prière, lecture biblique et discernement',
      shortcutLibrary: 'Bibliothèque 3D & Lecteur',
      shortcutLibraryDesc: 'Lire, écouter et annoter vos livres',
      shortcutBibleStudy: 'Études bibliques',
      shortcutBibleStudyDesc: 'Carnet inductif & notes croisées',
      shortcutAssistant: 'Assistant d’étude',
      shortcutAssistantDesc: 'Approfondir un texte ou un thème',
      shortcutAffirmations: 'Déclarations & Visualisation',
      shortcutAffirmationsDesc: 'déclaration(s) · Compteur & souffle',
      shortcutBible: 'Sainte Bible',
      shortcutBibleDesc: 'Lecture, dictionnaires & commentaires',
      shortcutMeditation: 'Méditation profonde',
      shortcutMeditationDesc: 'Voix en boucle & ambiance',
      shortcutPreaching: 'Atelier de prédication',
      shortcutPreachingDesc: 'Plans, IA & Mode Chaire',
      shortcutSermonNotes: 'Notes de sermons',
      shortcutSermonNotesDesc: 'Notes & audio compressé',
      shortcutHabits: 'Habitudes & Pomodoro',
      shortcutHabitsDesc: 'habitude(s) active(s) · Série & minuteur',
      shortcutArticles: 'Articles chrétiens',
      shortcutArticlesDesc: 'article(s) enregistré(s) · Lectures & notes',
      habitsTodayTitle: 'Habitudes du jour',
      noHabitsToday: 'Aucune habitude enregistrée pour le moment.',
      createHabit: 'Créer une habitude',
      habitDoneToday: 'Fait aujourd’hui',
      habitStreakDays: 'j de suite',
      habitsCompletedRatio: 'complétée(s) aujourd’hui',
      goalsProgress: 'Progression de vos objectifs',
      viewAll: 'Tout voir',
      noActiveGoals: 'Aucun objectif spirituel actif pour le moment.',
      createGoal: 'Créer un objectif',
      resumeReading: 'Reprendre la lecture',
      readPct: 'lu',
      openReader: 'Ouvrir le lecteur',
      dailyReminders: 'Rappels quotidiens',
      configure: 'Configurer',
      noReminders:
        'Aucun rappel activé. Configurez vos horaires de prière, lecture ou gratitude dans les préférences.',
      recentPrayers: 'Prières récentes',
      open: 'Ouvrir',
      noPrayers: 'Ajoutez votre premier sujet de prière pour suivre vos intercessions.',
      prayerLabel: 'Prière quotidienne',
      readingLabel: 'Lecture biblique & étude',
      gratitudeLabel: 'Journal de gratitude',
      dueLabel: 'Échéance',
    },
    heroPrefs: {
      panelTitle: 'Texte du bloc d’accueil',
      showOverlayText: 'Afficher le texte sur l’image d’accueil',
      showGreetingToggle: 'Titre de bienvenue',
      showEncouragementToggle: 'Sous-titre / encouragement',
      showVerseToggle: 'Verset du jour',
      greetingLabel: 'Titre personnalisé (laisser vide = Bonjour, Prénom)',
      greetingPlaceholder: 'Ex : Bienvenue dans votre sanctuaire…',
      subtitleLabel: 'Message personnel / encouragement',
      subtitlePlaceholder: 'Ex : Cherche premièrement le Royaume de Dieu…',
      verseRefLabel: 'Référence du verset',
      verseRefPlaceholder: 'Ex : Psaume 23:1',
      verseTextLabel: 'Texte du verset',
      verseTextPlaceholder: 'Texte personnalisé à afficher…',
      resetText: 'Texte par défaut',
    },
    library: {
      eyebrow: 'Étude personnelle · Hors ligne',
      title: 'Bibliothèque numérique',
      subtitle:
        'Importez vos livres électroniques et documents d’étude. Tous les fichiers sont lus et stockés localement sur votre appareil pour une lecture 100 % hors ligne, avec étagère 3D, lecture audio, signets et analyses IA.',
      formatsAccepted: 'Formats acceptés : EPUB · PDF · TXT · Markdown · HTML · FB2',
      importBtn: 'Importer un livre / PDF',
      extracting: 'Extraction hors ligne…',
      viewShelf3d: 'Coffret 3D',
      viewGrid: 'Cartes',
      allThemes: 'Tous les thèmes',
      allFormats: 'Tous les formats',
      allStatuses: 'Tous les statuts',
      statusToRead: 'À lire',
      statusReading: 'En cours',
      statusFinished: 'Lu',
      statusPaused: 'En pause',
      emptyTitle: 'Votre bibliothèque est prête',
      emptyDesc:
        'Importez un fichier EPUB, PDF, TXT, Markdown, HTML ou FB2 pour le lire page par page, l’écouter en audio ou créer vos synthèses.',
      resumeBtn: 'Reprendre',
      openBtn: 'Ouvrir',
      progressLabel: 'Progression',
      missingLocalFile: 'Fichier local absent sur cet appareil',
      changeCover: 'Couverture',
      shelfCountLabel: 'ouvrages dans votre coffret',
    },
    reader: {
      libraryBack: 'Bibliothèque',
      appearanceBtn: 'Aa',
      bookmarkBtn: 'Signet',
      audioBtn: 'Audio',
      aiBtn: 'Analyse IA',
      chaptersTab: 'Table des matières',
      searchTab: 'Recherche',
      notesTab: 'Notes',
      aiTab: 'Analyse IA',
      prev: 'Précédent',
      next: 'Suivant',
      remainingMin: 'min restantes',
      pageLabel: 'Page',
      paginatedMode: 'Paginé (horizontal)',
      scrollMode: 'Continu',
      audioTitle: 'Lecture audio du livre',
      listen: 'Écouter',
      pause: 'Pause',
      resume: 'Reprendre',
      stop: 'Arrêter',
      autoNextChapter: 'Chap. suiv.',
      phraseLabel: 'Passage',
      voicesLabel: 'Voix',
      tapHint: 'Touchez gauche/droite pour tourner la page · Centre pour le menu',
    },
    bibleStudies: {
      eyebrow: 'Laboratoire biblique · Hors ligne & IA',
      title: 'Espace d’Études Bibliques',
      subtitle:
        'Rassemblez versets, observation, lexique, références croisées et extraits de toutes vos autres sections (notes Bible, sermons, livres, prières, dialogues) dans un carnet structuré.',
      newStudy: 'Nouvelle étude',
      searchPlaceholder: 'Rechercher une étude, un passage, un thème…',
      emptyTitle: 'Commencez votre première étude biblique',
      emptyDesc:
        'Choisissez un passage ou un thème, importez vos notes depuis la Bible, vos sermons ou vos livres, et construisez une étude approfondie.',
      studyTitlePlaceholder: 'Titre de l’étude (ex : La marche par l’Esprit en Galates 5)…',
      referenceLabel: 'Passage principal',
      pickVerse: 'Choisir dans la Bible',
      passageLabel: 'Texte biblique',
      loadPassageBtn: 'Charger depuis ma Bible',
      tabInductive: 'Étude inductive',
      tabCrossRefs: 'Références & Dico',
      tabSources: 'Collecter de l’app',
      tabAi: 'Assistant IA',
      observationLabel: '1. Observation (Que dit le texte ?)',
      observationPlaceholder: 'Qui, quoi, où, quand, mots répétés, contrastes, structure…',
      interpretationLabel: '2. Interprétation (Que signifie le texte ?)',
      interpretationPlaceholder: 'Contexte historique, intention de l’auteur, vérité doctrinale…',
      applicationLabel: '3. Application concrète',
      applicationPlaceholder: 'Obéissance pratique, attitude à transformer, promesse à saisir…',
      prayerLabel: '4. Prière & réponse personnelle',
      prayerPlaceholder: 'Prière inspirée par ce passage…',
      notesLabel: 'Synthèse & notes libres (Markdown)',
      notesPlaceholder: 'Notes complémentaires, citations ou plan…',
      collectSourcesTitle: 'Importer depuis les autres sections',
      collectSourcesDesc:
        'Récupérez en un clic vos notes de la Bible, prédications, notes de sermons, annotations de livres, journaux, déclarations ou objectifs.',
      insertIntoStudy: 'Insérer dans l’étude',
      sendToPreaching: 'Envoyer vers Prédication',
      exportMarkdown: 'Exporter Markdown',
      statusDraft: 'Brouillon',
      statusInProgress: 'En cours',
      statusCompleted: 'Terminée',
      statusReady: 'Prête à enseigner',
    },
    bible: {
      read: 'Lecture',
      compare: 'Comparer',
      search: 'Recherche',
      study: 'Étude IA',
      notes: 'Notes',
      modules: 'Dico / Comm.',
      settings: 'Réglages',
      range: 'Plage',
      rangeHint: 'Sélection multiple active : touchez un autre verset pour définir la fin de la plage.',
      bookmark: 'Signet',
      noteAndTags: 'Note & Tags',
      format: 'Format',
      aiStudy: 'Étude IA',
      copy: 'Copier',
      searchDictPlaceholder: 'Rechercher un mot dans le dictionnaire…',
      noCommentsChapter: 'Aucun commentaire trouvé pour ce chapitre dans le module actif.',
      commentaryIntro: 'Commentaires associés à ce chapitre',
      importDictOrCmt: 'Importer un dictionnaire ou commentaire MySword (.dct / .cmt)',
      downloadBiblesDrive: 'Télécharger les Bibles & Strong’s (Google Drive)',
      bundledTitle: 'Ressources intégrées (installation 1 clic)',
      bundledDesc:
        'Installez directement dans le stockage hors ligne de votre appareil les Bibles MG/FR, KJV Strong’s et le lexique hébreu/grec.',
      installMgFr: 'Installer MG & FR (61 770 v.)',
      installKjv: 'Installer KJV Strong’s (31 102 v.)',
      installStrongs: 'Installer Lexique Strong’s (12 040)',
      installEaston: 'Installer Dictionnaire Easton (3 965)',
      eastonTitle: 'Easton’s Illustrated Bible Dictionary (1897)',
      eastonDesc:
        '3 965 définitions bibliques (en anglais) avec 24 000+ renvois versets cliquables et liens croisés hors ligne.',
      installedLabel: 'Installé',
      installingLabel: 'Installation…',
    },
    habits: {
      eyebrow: 'Discipline quotidienne · Continuité & Focus',
      title: 'Habitudes & Pomodoro',
      subtitle:
        'Suivez vos habitudes quotidiennes avec icônes personnalisées, unités modifiables, statistiques et minuteur Pomodoro avec ambiance sonore.',
      newHabit: 'Nouvelle habitude',
      tabHabits: 'Mes habitudes',
      tabStats: 'Statistiques',
      tabPomodoro: 'Pomodoro & Focus',
    },
    articles: {
      eyebrow: 'Lectures & Réseaux sociaux · Ressources chrétiennes',
      title: 'Articles chrétiens',
      subtitle:
        'Sauvegardez vos enseignements, publications Facebook/Instagram/YouTube, blogs ou extraits édifiants avec versets associés.',
      newArticle: 'Nouvel article',
      searchPlaceholder: 'Rechercher un article, auteur, source ou tag…',
    },
    aiStats: {
      title: 'Statistiques d’utilisation IA',
      subtitle:
        'Suivi local de vos appels IA et estimation indicative du coût en Pay-as-you-go (Gemini Helium).',
      reset: 'Réinitialiser',
      today: 'Aujourd’hui',
      thisMonth: 'Ce mois-ci',
      tokensEstimated: 'Tokens estimés',
      totalCumulative: 'Total cumulé',
      calls: 'appels',
      requests: 'requêtes',
      breakdownByFeature: 'Répartition par fonction',
      empty:
        'Aucun appel IA enregistré sur cet appareil pour le moment. Les statistiques se rempliront automatiquement dès votre prochaine utilisation.',
    },
    settings: {
      tabAppearance: 'Apparence & Langue',
      tabBackup: 'Sauvegarde & Sync',
      tabAi: 'IA & Statistiques',
      tabProfile: 'Profil & Rappels',
      backupExportTitle: 'Sauvegarde, export & restauration',
      exportJson: 'Exporter tout en JSON',
      exportMd: 'Exporter en Markdown',
      importJsonTitle: 'Restaurer une sauvegarde JSON',
      importJsonDesc:
        'Importez un fichier exporté précédemment (ecole-saint-esprit-export-*.json) pour restaurer vos objectifs, habitudes, journaux, études bibliques, articles et préférences.',
      chooseJsonFile: 'Choisir un fichier .json',
      mergeRestore: 'Fusionner avec l’existant',
      replaceRestore: 'Remplacer toutes les données',
      cancelImport: 'Annuler',
      previewDetected: 'Éléments détectés dans la sauvegarde',
    },
  },
  mg: {
    appName: 'Sekolin’ny Fanahy Masina',
    navGroups: {
      essential: 'Fototra',
      scripture: 'Soratra Masina & Fandalinana',
      spiritual: 'Fiainam-panahy',
      ministry: 'Fanompoana',
      resources: 'Loharano & IA',
      support: 'Fanampiana & Fikirakirana',
    },
    nav: {
      dashboard: 'Fandraisana',
      bible: 'Baiboly',
      bibleStudies: 'Fandalinana Baiboly',
      readingPlans: 'Fandaharana famakiana',
      affirmations: 'Fanambarana',
      meditation: 'Fisaintsainana',
      prayers: 'Vavaka & Fanelanelanana',
      preaching: 'Toriteny',
      sermonNotes: 'Naoty toriteny',
      journals: 'Diarin’ny fanahy',
      goals: 'Tanjona',
      habits: 'Fahazarana',
      library: 'Tranomboky',
      articles: 'Lahatsoratra kristiana',
      mediaLibrary: 'Haino aman-jery',
      assistant: 'Mpanampy IA',
      guide: 'Torolàlana',
      settings: 'Fikirakirana & loko',
    },
    sectionTitles: {
      dashboard: 'Fandraisana',
      bible: 'Baiboly Masina & Strong’s',
      bibleStudies: 'Toeram-pandalinana Baiboly',
      readingPlans: 'Fandaharana famakiana Baiboly',
      affirmations: 'Fanambarana & Fijerena sary an-tsaina',
      meditation: 'Fisaintsainana lalina',
      prayers: 'Vavaka & Fanelanelanana',
      preaching: 'Atrikasa toriteny',
      sermonNotes: 'Naoty toriteny & feo',
      journals: 'Diarin’ny fanahy',
      goals: 'Tanjona & Drafitr’asa',
      habits: 'Fahazarana isan’andro',
      library: 'Tranomboky nomerika',
      articles: 'Lahatsoratra kristiana',
      mediaLibrary: 'Haino aman-jery eo an-toerana',
      assistant: 'Mpanampy fandalinana',
      guide: 'Torolàlana fampiasana',
      settings: 'Fikirakirana, loko & sync',
    },
    mobileTabs: {
      dashboard: 'Fandraisana',
      bible: 'Baiboly',
      affirmations: 'Hanambara',
      journals: 'Diarin’ny',
      assistant: 'Mpanampy',
    },
    common: {
      search: 'Hitady',
      guide: 'Torolàlana fampiasana',
      settingsThemes: 'Fikirakirana, loko & sync',
      openMenu: 'Hanokatra ny lisitra',
      closeMenu: 'Hanakatona ny lisitra',
      lightTheme: 'Loko mazava',
      darkTheme: 'Loko maizina',
      back: 'Hiverina',
      downloadResources: 'Hisintona Baiboly & Strong’s',
      downloadResourcesDesc:
        'Sokafy ny lahatahiry Google Drive hisintonana ny rakitra JSON (MG/FR, KJV Strong’s, Diksionera Strong’s), avy eo ampidiro eto ambany.',
      openDrive: 'Hanokatra Google Drive',
      languageTitle: 'Fitenin’ny fampiharana',
      languageDesc:
        'Fidio ny fiteny ampiasaina amin’ny lisitra, lohateny lehibe ary ny valin’ny fandalinana IA.',
      french: 'Frantsay (FR)',
      malagasy: 'Malagasy (MG)',
      modulesTitle: 'Modules MySword (Diksionera & Fanazavana)',
      modulesDesc:
        'Ampidiro ny rakitra SQLite MySword (.dct.mybible, .cmt.mybible) hamakiana azy tsy mila aterineto.',
      importModuleBtn: 'Hampiditra module (.dct / .cmt)',
      dictionaries: 'Diksionera',
      commentaries: 'Fanazavana',
      noModules: 'Mbola tsy misy diksionera na fanazavana MySword nampidirina.',
      deleteLabel: 'Hamafa',
      loadingModules: 'Eo am-pamakiana ireo modules…',
      retry: 'Hanandrana indray',
      offlineLocal: 'Tsy mila aterineto (eo an-toerana)',
      all: 'Rehetra',
      favorites: 'Tianina',
      save: 'Tehirizina',
      cancel: 'Ajanona',
      reset: 'Averina amin’ny teo aloha',
      show: 'Aseho',
      hide: 'Afeno',
    },
    dashboard: {
      greetingPrefix: 'Miarahaba',
      dailyMeditation: 'Fisaintsainana anio',
      changeBg: 'Hanova sary',
      resetBg: 'Sary fototra',
      customizeText: 'Soratra fandraisana',
      hideText: 'Hanafina soratra',
      showText: 'Hampiseho soratra',
      activeGoals: 'Tanjona mandeha',
      avgShort: 'amin’ny ankapobeny',
      reached: 'tratra',
      gratitudeStreak: 'Fahafoizana fisaorana',
      daysStreak: 'andro nifanesy',
      notesSaved: 'naoty voatahiry',
      prayerLife: 'Fiainam-bavaka',
      activeSubjects: 'lohahevitra mandeha',
      answered: 'voavaly',
      testimonies: 'fijoroana vavolombelona',
      libraryTitle: 'Tranomboky nomerika',
      booksLabel: 'boky',
      dialoguesLabel: 'resaka ara-panahy',
      dailyShortcuts: 'Hitsin-dalana isan’andro',
      shortcutGratitude: 'Hanoratra fisaorana',
      shortcutGratitudeDesc: 'Fankasitrahana sy fitahiana anio',
      shortcutDialogue: 'Resaka roa tonta',
      shortcutDialogueDesc: 'Vavaka, famakiana Baiboly sy fahaiza-manavaka',
      shortcutLibrary: 'Tranomboky 3D & Mpamaky',
      shortcutLibraryDesc: 'Hamaky, hihaino feo ary hanisy naoty boky',
      shortcutBibleStudy: 'Fandalinana Baiboly',
      shortcutBibleStudyDesc: 'Kahie fandalinana feno sy rohy mifamatotra',
      shortcutAssistant: 'Mpanampy fandalinana',
      shortcutAssistantDesc: 'Handalina andininy na lohahevitra iray',
      shortcutAffirmations: 'Fanambarana & Sary an-tsaina',
      shortcutAffirmationsDesc: 'fanambarana · Fanisana sy fofonaina',
      shortcutBible: 'Baiboly Masina',
      shortcutBibleDesc: 'Famakiana, diksionera & fanazavana',
      shortcutMeditation: 'Fisaintsainana lalina',
      shortcutMeditationDesc: 'Feo miverimberina & feo manodidina',
      shortcutPreaching: 'Atrikasa toriteny',
      shortcutPreachingDesc: 'Drafitra, IA & Fomba fitoriana',
      shortcutSermonNotes: 'Naoty toriteny',
      shortcutSermonNotesDesc: 'Naoty & rakipeo voatsindry',
      shortcutHabits: 'Fahazarana & Pomodoro',
      shortcutHabitsDesc: 'fahazarana · Fitohizana & fameram-potoana',
      shortcutArticles: 'Lahatsoratra kristiana',
      shortcutArticlesDesc: 'lahatsoratra voatahiry · Vakiana & naoty',
      habitsTodayTitle: 'Fahazarana anio',
      noHabitsToday: 'Mbola tsy misy fahazarana voasoratra.',
      createHabit: 'Hamorona fahazarana',
      habitDoneToday: 'Vita anio',
      habitStreakDays: 'andro nifanesy',
      habitsCompletedRatio: 'vita anio',
      goalsProgress: 'Fandrosoan’ny tanjonao',
      viewAll: 'Hijery ny rehetra',
      noActiveGoals: 'Tsy mbola misy tanjona ara-panahy mandeha amin’izao.',
      createGoal: 'Hamorona tanjona',
      resumeReading: 'Hanohy ny famakiana',
      readPct: 'voavaky',
      openReader: 'Hanokatra ny mpamaky',
      dailyReminders: 'Fampahatsiahivana isan’andro',
      configure: 'Hanitsy',
      noReminders:
        'Tsy mbola misy fampahatsiahivana mandeha. Amboary ao amin’ny fikirakirana ny ora vavaka na famakiana.',
      recentPrayers: 'Vavaka vao haingana',
      open: 'Hanokatra',
      noPrayers: 'Ampidiro ny lohahevitra hivavahanao voalohany.',
      prayerLabel: 'Vavaka isan’andro',
      readingLabel: 'Famakiana Baiboly & fandalinana',
      gratitudeLabel: 'Diarin’ny fisaorana',
      dueLabel: 'Fe-potoana',
    },
    heroPrefs: {
      panelTitle: 'Soratra eo amin’ny fandraisana',
      showOverlayText: 'Aseho ny soratra eo ambonin’ny sary fandraisana',
      showGreetingToggle: 'Lohateny fiarahabana',
      showEncouragementToggle: 'Teny fampaherezana',
      showVerseToggle: 'Andininy anio',
      greetingLabel: 'Lohateny manokana (avelao foana = Miarahaba, Anarana)',
      greetingPlaceholder: 'Ohatra : Tongasoa eto amin’ny fitoerana masina…',
      subtitleLabel: 'Hafatra fampaherezana manokana',
      subtitlePlaceholder: 'Ohatra : Katsaho aloha ny fanjakan’Andriamanitra…',
      verseRefLabel: 'Andinin-teny (Ref.)',
      verseRefPlaceholder: 'Ohatra : Salamo 23:1',
      verseTextLabel: 'Soratr’ilay andininy',
      verseTextPlaceholder: 'Andininy tiana haseho…',
      resetText: 'Averina ny fototra',
    },
    library: {
      eyebrow: 'Fandalinana manokana · Tsy mila aterineto',
      title: 'Tranomboky nomerika',
      subtitle:
        'Ampidiro ny boky elektronika sy rakitra fandalinana. Tehirizina eo amin’ny fitaovanao daholo ny rakitra mba ho azo vakiana tsy mila aterineto, misy talantalana 3D, famakiana feo, marika ary fanadihadiana IA.',
      formatsAccepted: 'Rakitra ekena : EPUB · PDF · TXT · Markdown · HTML · FB2',
      importBtn: 'Hampiditra boky / PDF',
      extracting: 'Eo am-pamoahana ny boky…',
      viewShelf3d: 'Talantalana 3D',
      viewGrid: 'Karatra',
      allThemes: 'Lohahevitra rehetra',
      allFormats: 'Endrika rehetra',
      allStatuses: 'Sata rehetra',
      statusToRead: 'Hovakiana',
      statusReading: 'Eo am-pamakiana',
      statusFinished: 'Voavaky',
      statusPaused: 'Miato kely',
      emptyTitle: 'Vonona ny tranombokinao',
      emptyDesc:
        'Ampidiro rakitra EPUB, PDF, TXT, Markdown, HTML na FB2 mba hamakiana pejy tsirairay, hihainoana azy amin’ny feo, na hanoratana famintinana.',
      resumeBtn: 'Hanohy',
      openBtn: 'Hanokatra',
      progressLabel: 'Fandrosoana',
      missingLocalFile: 'Tsy hita eto amin’ity fitaovana ity ilay rakitra',
      changeCover: 'Fonosana',
      shelfCountLabel: 'boky ao amin’ny talantalana',
    },
    reader: {
      libraryBack: 'Tranomboky',
      appearanceBtn: 'Aa',
      bookmarkBtn: 'Marika',
      audioBtn: 'Feo',
      aiBtn: 'Fanadihadiana IA',
      chaptersTab: 'Fizahan-takelaka',
      searchTab: 'Fikarohana',
      notesTab: 'Naoty',
      aiTab: 'Fanadihadiana IA',
      prev: 'Teo aloha',
      next: 'Manaraka',
      remainingMin: 'min sisa',
      pageLabel: 'Pejy',
      paginatedMode: 'Pejy (mitsivalana)',
      scrollMode: 'Mitohy (midina)',
      audioTitle: 'Famakiana feo ny boky',
      listen: 'Hihaino',
      pause: 'Miato',
      resume: 'Hanohy',
      stop: 'Hajanona',
      autoNextChapter: 'Toko manaraka',
      phraseLabel: 'Andalana',
      voicesLabel: 'Feo',
      tapHint: 'Tsindrio havia/havanana hamadika pejy · Afovoany ho an’ny lisitra',
    },
    bibleStudies: {
      eyebrow: 'Toeram-pandalinana Baiboly · Tsy mila aterineto & IA',
      title: 'Fandalinana Baiboly Feno',
      subtitle:
        'Angony eto ny andininy, fandinihana, diksionera, andininy mifandraika ary naoty avy amin’ny fizarana rehetra (Baiboly, toriteny, boky, vavaka, resaka).',
      newStudy: 'Fandalinana vaovao',
      searchPlaceholder: 'Hitady fandalinana, andininy, lohahevitra…',
      emptyTitle: 'Atombohy ny fandalinana Baiboly voalohany',
      emptyDesc:
        'Misafidiana andininy na lohahevitra iray, alao ny naoty avy any amin’ny Baiboly, toriteny na boky, dia manorata fandalinana lalina.',
      studyTitlePlaceholder: 'Lohatenin’ny fandalinana (oh : Mandeha araka ny Fanahy - Gal 5)…',
      referenceLabel: 'Andininy fototra',
      pickVerse: 'Hisafidy ao amin’ny Baiboly',
      passageLabel: 'Soratra Masina',
      loadPassageBtn: 'Haka avy amin’ny Baiboliko',
      tabInductive: 'Fandalinana lalina',
      tabCrossRefs: 'Rohy & Diksionera',
      tabSources: 'Haka avy ato amin’ny app',
      tabAi: 'Mpanampy IA',
      observationLabel: '1. Fandinihana (Inona no lazain’ny lahatsoratra ?)',
      observationPlaceholder: 'Iza, inona, taiza, oviana, teny miverimberina, rafitra…',
      interpretationLabel: '2. Fandikana (Inona no heviny ?)',
      interpretationPlaceholder: 'Zava-nisy ara-tantara, tanjon’ny mpanoratra, fampianarana fototra…',
      applicationLabel: '3. Fampiharana azo tsapain-tanana',
      applicationPlaceholder: 'Fankatoavana azo atao, toe-tsaina hovana, teny fikasana…',
      prayerLabel: '4. Vavaka & valinteny manokana',
      prayerPlaceholder: 'Vavaka avy amin’ity andininy ity…',
      notesLabel: 'Famintinana & naoty malalaka (Markdown)',
      notesPlaceholder: 'Naoty fanampiny, teny nindramina na drafitra…',
      collectSourcesTitle: 'Haka angona avy amin’ny fizarana hafa',
      collectSourcesDesc:
        'Alao indray tsindry ny naotinao ao amin’ny Baiboly, toriteny, naoty toriteny, boky, diary, fanambarana na tanjona.',
      insertIntoStudy: 'Ampidirina ato',
      sendToPreaching: 'Alefa any amin’ny Toriteny',
      exportMarkdown: 'Avoaka Markdown',
      statusDraft: 'Drafitra',
      statusInProgress: 'Eo am-pandalinana',
      statusCompleted: 'Vita',
      statusReady: 'Vonona hampianarina',
    },
    bible: {
      read: 'Famakiana',
      compare: 'Ampitahaina',
      search: 'Fikarohana',
      study: 'Fandalinana IA',
      notes: 'Naoty',
      modules: 'Diksionera / Fanaz.',
      settings: 'Fikirakirana',
      range: 'Maro',
      rangeHint: 'Misokatra ny fisafidianana andininy maro : tsindrio ny andininy farany.',
      bookmark: 'Marika',
      noteAndTags: 'Naoty & Tags',
      format: 'Endrika',
      aiStudy: 'Fandalinana IA',
      copy: 'Adika',
      searchDictPlaceholder: 'Hitady teny ao amin’ny diksionera…',
      noCommentsChapter: 'Tsy misy fanazavana ho an’ity toko ity amin’ity module ity.',
      commentaryIntro: 'Fanazavana mifandraika amin’ity toko ity',
      importDictOrCmt: 'Hampiditra diksionera na fanazavana MySword (.dct / .cmt)',
      downloadBiblesDrive: 'Hisintona Baiboly & Strong’s (Google Drive)',
      bundledTitle: 'Rakitra efa tafiditra (tsindry 1)',
      bundledDesc:
        'Ampidiro mivantana ato amin’ny fitaovanao (tsy mila aterineto) ny Baiboly MG/FR, KJV Strong’s ary ny diksionera Strong’s.',
      installMgFr: 'Hampiditra MG & FR (61 770 and.)',
      installKjv: 'Hampiditra KJV Strong’s (31 102 and.)',
      installStrongs: 'Hampiditra Diksionera Strong’s (12 040)',
      installEaston: 'Hampiditra Diksionera Easton (3 965)',
      eastonTitle: 'Easton’s Illustrated Bible Dictionary (1897)',
      eastonDesc:
        'Famaritana ara-baiboly 3 965 (teny anglisy) misy rohy andininy mihoatra ny 24 000 azo tsindriana tsy mila aterineto.',
      installedLabel: 'Tafiditra',
      installingLabel: 'Eo am-pampidirana…',
    },
    habits: {
      eyebrow: 'Fifehezana isan’andro · Fitohizana & Fifantohana',
      title: 'Fahazarana & Pomodoro',
      subtitle:
        'Araho ny fahazaranao isan’andro miaraka amin’ny sary famantarana, maridrefy azo ovaina, antontan’isa ary fameram-potoana Pomodoro misy feo manodidina.',
      newHabit: 'Fahazarana vaovao',
      tabHabits: 'Ny fahazarako',
      tabStats: 'Antontan’isa',
      tabPomodoro: 'Pomodoro & Fifantohana',
    },
    articles: {
      eyebrow: 'Famakiana & Tambajotra · Loharano kristiana',
      title: 'Lahatsoratra kristiana',
      subtitle:
        'Tehirizo eto ny fampianarana, lahatsoratra Facebook/Instagram/YouTube, bilaogy na teny mampahery miaraka amin’ny andininy.',
      newArticle: 'Lahatsoratra vaovao',
      searchPlaceholder: 'Hitady lahatsoratra, mpanoratra, loharano…',
    },
    aiStats: {
      title: 'Antontan’isa fampiasana IA',
      subtitle:
        'Fanarahana eo an-toerana ny fangatahana IA sy tombam-bidy Pay-as-you-go (Gemini Helium).',
      reset: 'Hamerina',
      today: 'Anio',
      thisMonth: 'Ity volana ity',
      tokensEstimated: 'Tokens tombanana',
      totalCumulative: 'Fitambarany',
      calls: 'fangatahana',
      requests: 'fangatahana',
      breakdownByFeature: 'Fizarana araka ny asa',
      empty:
        'Mbola tsy misy fampiasana IA voarakitra eto amin’ity fitaovana ity. Hisy tarehimarika eto raha vao mampiasa IA ianao.',
    },
    settings: {
      tabAppearance: 'Endrika & Fiteny',
      tabBackup: 'Fitehirizana & Sync',
      tabAi: 'IA & Antontan’isa',
      tabProfile: 'Mombamomba & Fampahatsiahivana',
      backupExportTitle: 'Fitehirizana, famoahana & famerenana',
      exportJson: 'Avoaka rehetra (JSON)',
      exportMd: 'Avoaka Markdown',
      importJsonTitle: 'Hamerina tahiry JSON',
      importJsonDesc:
        'Ampidiro rakitra JSON efa navoaka teo aloha mba hamerenana ny tanjona, fahazarana, diary, fandalinana Baiboly, lahatsoratra ary fikirakirana.',
      chooseJsonFile: 'Hisafidy rakitra .json',
      mergeRestore: 'Atambatra amin’izay misy',
      replaceRestore: 'Soloy avokoa ny angona',
      cancelImport: 'Ajanona',
      previewDetected: 'Angona hita tao amin’ilay rakitra',
    },
  },
};

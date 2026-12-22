import type { AppSection } from './types';

export type AppLanguage = 'fr' | 'mg';

export const APP_LANGUAGE_KEY = 'ese_app_language_v1';

export interface TranslationDict {
  appName: string;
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
}

export const TRANSLATIONS: Record<AppLanguage, TranslationDict> = {
  fr: {
    appName: 'École du Saint-Esprit',
    nav: {
      dashboard: 'Accueil',
      bible: 'Bible',
      readingPlans: 'Plans de lecture',
      affirmations: 'Déclarations',
      meditation: 'Méditation',
      preaching: 'Prédication',
      sermonNotes: 'Notes de sermon',
      journals: 'Journaux',
      goals: 'Objectifs',
      library: 'Bibliothèque',
      mediaLibrary: 'Médiathèque',
      assistant: 'Assistant',
      guide: 'Guide & aide',
      settings: 'Réglages & thèmes',
    },
    sectionTitles: {
      dashboard: 'Accueil',
      bible: 'Sainte Bible & Strong’s',
      readingPlans: 'Plans de lecture biblique',
      affirmations: 'Déclarations & Visualisation',
      meditation: 'Méditation profonde',
      preaching: 'Atelier de prédication',
      sermonNotes: 'Notes de sermon & audio',
      journals: 'Journaux personnels',
      goals: 'Objectifs spirituels',
      library: 'Bibliothèque EPUB',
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
  },
  mg: {
    appName: 'Sekolin’ny Fanahy Masina',
    nav: {
      dashboard: 'Fandraisana',
      bible: 'Baiboly',
      readingPlans: 'Fandaharana famakiana',
      affirmations: 'Fanambarana',
      meditation: 'Fisaintsainana',
      preaching: 'Toriteny',
      sermonNotes: 'Naoty toriteny',
      journals: 'Diarin’ny fanahy',
      goals: 'Tanjona',
      library: 'Tranomboky',
      mediaLibrary: 'Haino aman-jery',
      assistant: 'Mpanampy',
      guide: 'Torolàlana',
      settings: 'Fikirakirana & loko',
    },
    sectionTitles: {
      dashboard: 'Fandraisana',
      bible: 'Baiboly Masina & Strong’s',
      readingPlans: 'Fandaharana famakiana Baiboly',
      affirmations: 'Fanambarana & Fijerena sary an-tsaina',
      meditation: 'Fisaintsainana lalina',
      preaching: 'Atrikasa toriteny',
      sermonNotes: 'Naoty toriteny & feo',
      journals: 'Diarin’ny fanahy',
      goals: 'Tanjona ara-panahy',
      library: 'Tranomboky EPUB',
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
  },
};

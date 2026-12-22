import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import {
  APP_LANGUAGE_KEY,
  TRANSLATIONS,
  type AppLanguage,
  type TranslationDict,
} from '../lib/i18n';

interface LanguageContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  t: TranslationDict;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function readInitialLanguage(): AppLanguage {
  try {
    const saved = localStorage.getItem(APP_LANGUAGE_KEY);
    return saved === 'mg' ? 'mg' : 'fr';
  } catch {
    return 'fr';
  }
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLangState] = useState<AppLanguage>(readInitialLanguage);

  const setLanguage = useCallback((next: AppLanguage) => {
    setLangState(next);
    try {
      localStorage.setItem(APP_LANGUAGE_KEY, next);
      document.documentElement.lang = next;
    } catch {
      // ignore storage errors
    }
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage,
      t: TRANSLATIONS[language],
    }),
    [language, setLanguage]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      language: 'fr',
      setLanguage: () => {},
      t: TRANSLATIONS.fr,
    };
  }
  return ctx;
}

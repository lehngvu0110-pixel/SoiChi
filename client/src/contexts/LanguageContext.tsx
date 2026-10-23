import React, { createContext, useContext, useState, useEffect } from 'react';
import { vi } from '../locales/vi';
import { en } from '../locales/en';

type Language = 'vi' | 'en';
type Translations = typeof vi;

interface LanguageContextType {
  lang: Language;
  t: Translations;
  toggleLang: () => void;
  setLang: (lang: Language) => void;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(() => {
    const saved = localStorage.getItem('soichi_lang');
    return (saved === 'en' ? 'en' : 'vi') as Language;
  });

  const setLang = (newLang: Language) => {
    setLangState(newLang);
    localStorage.setItem('soichi_lang', newLang);
  };

  const toggleLang = () => {
    setLangState((prev) => {
      const next: Language = prev === 'vi' ? 'en' : 'vi';
      localStorage.setItem('soichi_lang', next);
      return next;
    });
  };

  const t = lang === 'vi' ? vi : en;

  return (
    <LanguageContext.Provider value={{ lang, t, toggleLang, setLang }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLang = () => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLang must be used within a LanguageProvider');
  }
  return context;
};

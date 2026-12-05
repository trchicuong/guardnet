import { createContext, useContext } from 'react';
import { en, type TranslationDict } from './en';
import { formatSignalMessage } from './signal-messages';
import { vi } from './vi';

export type LanguageCode = 'en' | 'vi';

const DICTIONARIES: Record<LanguageCode, TranslationDict> = {
  en,
  vi: vi as unknown as TranslationDict,
};

export function getDictionary(lang: LanguageCode): TranslationDict {
  return DICTIONARIES[lang] ?? en;
}

export const I18nContext = createContext<{
  lang: LanguageCode;
  t: TranslationDict;
}>({
  lang: 'en',
  t: en,
});

export function useI18n() {
  return useContext(I18nContext);
}

export { formatSignalMessage };

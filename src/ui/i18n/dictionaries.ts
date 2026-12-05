import { en, type TranslationDict } from './en';
import { vi } from './vi';

export type LanguageCode = 'en' | 'vi';

const DICTIONARIES: Record<LanguageCode, TranslationDict> = {
  en,
  vi: vi as unknown as TranslationDict,
};

export function getDictionary(lang: LanguageCode): TranslationDict {
  return DICTIONARIES[lang] ?? en;
}

export { en, type TranslationDict, vi };

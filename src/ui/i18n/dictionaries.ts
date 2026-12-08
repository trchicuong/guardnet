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

export function getInitialLoadingText(): string {
  try {
    const uiLang =
      (typeof chrome !== 'undefined' ? chrome.i18n?.getUILanguage?.() : undefined) ||
      (typeof navigator !== 'undefined' ? navigator.language : '') ||
      'en';
    return uiLang.toLowerCase().startsWith('vi') ? vi.common.loading : en.common.loading;
  } catch {
    return en.common.loading;
  }
}

export { en, type TranslationDict, vi };

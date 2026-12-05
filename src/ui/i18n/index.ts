import { createContext, useContext } from 'react';
import { en, getDictionary, type LanguageCode, type TranslationDict } from './dictionaries';
import { formatActivitySignal, formatSignalMessage } from './signal-messages';

export type { LanguageCode, TranslationDict };
export { getDictionary };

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

export { formatActivitySignal, formatSignalMessage };

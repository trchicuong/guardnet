import { createContext, useContext } from 'react';
import {
  en,
  getDictionary,
  getInitialLoadingText,
  type LanguageCode,
  type TranslationDict,
} from './dictionaries';
import { formatActivitySignal, formatSignalEvidence, formatSignalMessage } from './signal-messages';

export type { LanguageCode, TranslationDict };
export { getDictionary, getInitialLoadingText };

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

export { formatActivitySignal, formatSignalEvidence, formatSignalMessage };

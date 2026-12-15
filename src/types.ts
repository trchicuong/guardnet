export type Lang = 'vi' | 'en';
export type BrowserId = 'chrome' | 'firefox' | 'edge' | 'coccoc' | 'brave' | 'arc';
export type GuideTopicId = BrowserId | 'update' | 'pin';
export type AlertLevelId = 'safe' | 'warning' | 'danger';
export type InstallMode = 'fresh' | 'update';
export type ThemeChoice = 'light' | 'dark';
export type NavKey = 'home' | 'how-it-works' | 'showcase' | 'download' | 'faq';

export interface ReleaseInfo {
  version: string;
  downloadUrl: string;
  sizeLabel: string | null;
  firefoxDownloadUrl: string;
  firefoxSizeLabel: string | null;
  liveLoaded: boolean;
}

export type AppRoute =
  | { page: 'home'; section?: string }
  | { page: 'download'; topic: GuideTopicId };

export interface AppCallbacks {
  navigateHome: (sectionId?: string) => void;
  navigateDownload: (topic?: GuideTopicId) => void;
  toggleLang: () => void;
  toggleTheme: () => void;
}

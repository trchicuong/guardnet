import { renderFooter } from './components/footer';
import { renderHeader, resolveNavKey, updateHeaderActiveNav } from './components/header';
import {
  FALLBACK_VERSION,
  GITHUB_RELEASES_API_LATEST,
  GITHUB_RELEASES_PAGE_URL,
} from './config';
import { el, formatBytes, isAllowedGitHubAssetUrl } from './dom';
import { COPY } from './i18n';
import type { AppCallbacks, AppRoute, GuideTopicId, Lang, NavKey, ReleaseInfo, ThemeChoice } from './types';
import { renderDownloadView } from './views/download';
import { renderHomeView } from './views/home';
import './styles.css';

const THEME_STORAGE_KEY = 'gn-color-scheme';
const LANG_STORAGE_KEY = 'gn-lang';
const VALID_TOPICS = new Set<GuideTopicId>([
  'chrome',
  'firefox',
  'edge',
  'coccoc',
  'brave',
  'arc',
  'update',
  'pin',
]);

function getStoredLang(): Lang {
  try {
    return localStorage.getItem(LANG_STORAGE_KEY) === 'en' ? 'en' : 'vi';
  } catch {
    return 'vi';
  }
}

let currentLang: Lang = getStoredLang();
let releaseInfo: ReleaseInfo = {
  version: FALLBACK_VERSION,
  downloadUrl: GITHUB_RELEASES_PAGE_URL,
  sizeLabel: null,
  firefoxDownloadUrl: GITHUB_RELEASES_PAGE_URL,
  firefoxSizeLabel: null,
  liveLoaded: false,
};

let currentHeaderEl: HTMLElement | null = null;
let cleanupScrollSpy: (() => void) | null = null;
let cleanupActiveView: (() => void) | null = null;
let scrollSpyLockUntil = 0;

const darkSchemeQuery = window.matchMedia('(prefers-color-scheme: dark)');

function getStoredTheme(): ThemeChoice | null {
  try {
    const val = localStorage.getItem(THEME_STORAGE_KEY);
    return val === 'light' || val === 'dark' ? val : null;
  } catch {
    return null;
  }
}

function getSystemTheme(): ThemeChoice {
  return darkSchemeQuery.matches ? 'dark' : 'light';
}

function getResolvedTheme(): ThemeChoice {
  return getStoredTheme() ?? getSystemTheme();
}

function syncThemeToDom(): void {
  const stored = getStoredTheme();
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute('content', stored ?? 'light dark');
  }
  if (stored) {
    document.documentElement.setAttribute('data-theme', stored);
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
}

function toggleTheme(): void {
  const currentRendered = getResolvedTheme();
  const target: ThemeChoice = currentRendered === 'light' ? 'dark' : 'light';
  const systemNow = getSystemTheme();

  try {
    if (target === systemNow) {
      localStorage.removeItem(THEME_STORAGE_KEY);
    } else {
      localStorage.setItem(THEME_STORAGE_KEY, target);
    }
  } catch {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.setAttribute('content', target);
    document.documentElement.setAttribute('data-theme', target);
    render();
    return;
  }

  syncThemeToDom();
  render();
}

function parseRoute(): AppRoute {
  const hash = window.location.hash || '#/';
  if (hash.startsWith('#/download')) {
    const parts = hash.slice('#/download'.length).split('/').filter(Boolean);
    const maybeTopic = parts[0] as GuideTopicId | undefined;
    const topic: GuideTopicId = maybeTopic && VALID_TOPICS.has(maybeTopic) ? maybeTopic : 'chrome';
    return { page: 'download', topic };
  }
  if (hash === '#features' || hash === '#showcase' || hash === '#how-it-works' || hash === '#faq') {
    return { page: 'home', section: hash.slice(1) };
  }
  return { page: 'home' };
}

let currentRoute: AppRoute = parseRoute();

function scrollToSection(sectionId?: string): void {
  if (!sectionId) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  const target = document.getElementById(sectionId);
  if (target) {
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function computeActiveHomeKey(): NavKey {
  const docEl = document.documentElement;
  if (window.innerHeight + window.scrollY >= docEl.scrollHeight - 40) {
    return 'faq';
  }
  const probeY = window.scrollY + 140;
  const faqEl = document.getElementById('faq');
  if (faqEl && probeY >= faqEl.offsetTop) return 'faq';

  const showcaseEl = document.getElementById('showcase');
  if (showcaseEl && probeY >= showcaseEl.offsetTop) return 'showcase';

  const howEl = document.getElementById('how-it-works');
  if (howEl && probeY >= howEl.offsetTop) return 'how-it-works';

  return 'home';
}

function attachHomeScrollSpy(headerEl: HTMLElement): () => void {
  let rafId: number | null = null;
  let lastKey: NavKey | null = null;

  const sync = () => {
    rafId = null;
    if (Date.now() < scrollSpyLockUntil) return;
    if (currentRoute.page !== 'home') return;
    const nextKey = computeActiveHomeKey();
    if (nextKey !== lastKey) {
      lastKey = nextKey;
      updateHeaderActiveNav(headerEl, nextKey);
    }
  };

  const onScroll = () => {
    if (rafId !== null) return;
    rafId = requestAnimationFrame(sync);
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  return () => {
    window.removeEventListener('scroll', onScroll);
    if (rafId !== null) cancelAnimationFrame(rafId);
  };
}

const callbacks: AppCallbacks = {
  navigateHome(sectionId?: string) {
    const nextHash = sectionId ? `#${sectionId}` : '#/';
    const samePage = currentRoute.page === 'home';
    currentRoute = { page: 'home', section: sectionId };
    if (window.location.hash !== nextHash) {
      window.history.pushState(null, '', nextHash);
    }
    scrollSpyLockUntil = Date.now() + 750;
    if (!samePage) {
      render();
    } else if (currentHeaderEl) {
      updateHeaderActiveNav(currentHeaderEl, resolveNavKey(currentRoute));
    }
    requestAnimationFrame(() => scrollToSection(sectionId));
  },
  navigateDownload(topic: GuideTopicId = 'chrome') {
    const nextHash = `#/download/${topic}`;
    currentRoute = { page: 'download', topic };
    if (window.location.hash !== nextHash) {
      window.history.pushState(null, '', nextHash);
    }
    render();
    window.scrollTo({ top: 0 });
  },
  toggleLang() {
    currentLang = currentLang === 'vi' ? 'en' : 'vi';
    try {
      localStorage.setItem(LANG_STORAGE_KEY, currentLang);
    } catch {
      // Ignore storage write errors in restricted browsing contexts
    }
    document.documentElement.lang = currentLang;
    render();
  },
  toggleTheme,
};

function render(): void {
  const root = document.getElementById('app');
  if (!root) return;

  if (cleanupScrollSpy) {
    cleanupScrollSpy();
    cleanupScrollSpy = null;
  }
  if (cleanupActiveView) {
    cleanupActiveView();
    cleanupActiveView = null;
  }

  const copy = COPY[currentLang];
  document.documentElement.lang = currentLang;
  document.title =
    currentRoute.page === 'download' ? copy.meta.downloadTitle : copy.meta.homeTitle;
  const descMeta = document.querySelector('meta[name="description"]');
  if (descMeta) {
    descMeta.setAttribute('content', copy.meta.description);
  }

  const resolvedTheme = getResolvedTheme();
  const wrapper = el('div', 'min-h-screen flex flex-col bg-[var(--gn-bg)] text-[var(--gn-text)]');
  const header = renderHeader(currentLang, resolvedTheme, currentRoute, callbacks);
  currentHeaderEl = header;

  const main = el('main', 'flex-1');
  main.id = 'top';

  if (currentRoute.page === 'download') {
    main.appendChild(renderDownloadView(currentLang, currentRoute.topic, releaseInfo, callbacks));
  } else {
    const homeView = renderHomeView(currentLang, resolvedTheme, releaseInfo, callbacks);
    cleanupActiveView = homeView.cleanup;
    main.appendChild(homeView.element);
  }

  const footer = renderFooter(currentLang, callbacks);
  wrapper.append(header, main, footer);
  root.replaceChildren(wrapper);

  if (currentRoute.page === 'home') {
    cleanupScrollSpy = attachHomeScrollSpy(header);
  }
}

function compareSemverTag(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const na = pa[i] ?? 0;
    const nb = pb[i] ?? 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

async function loadLatestRelease(): Promise<void> {
  try {
    const res = await fetch(GITHUB_RELEASES_API_LATEST, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) return;

    const payload = (await res.json()) as {
      tag_name?: string;
      assets?: Array<{ name?: string; browser_download_url?: string; size?: number }>;
    };

    const tag = typeof payload.tag_name === 'string' ? payload.tag_name : FALLBACK_VERSION;
    if (compareSemverTag(tag, FALLBACK_VERSION) < 0) {
      return;
    }
    const assets = Array.isArray(payload.assets) ? payload.assets : [];
    const chromeZipAsset = assets.find(
      (a) =>
        typeof a.name === 'string' &&
        /^GuardNet-v.+\.zip$/i.test(a.name) &&
        typeof a.browser_download_url === 'string' &&
        isAllowedGitHubAssetUrl(a.browser_download_url),
    );
    const firefoxZipAsset = assets.find(
      (a) =>
        typeof a.name === 'string' &&
        /^GuardNet-firefox-v.+\.zip$/i.test(a.name) &&
        typeof a.browser_download_url === 'string' &&
        isAllowedGitHubAssetUrl(a.browser_download_url),
    );

    if (!chromeZipAsset?.browser_download_url && !firefoxZipAsset?.browser_download_url) return;

    releaseInfo = {
      version: tag,
      downloadUrl: chromeZipAsset?.browser_download_url ?? GITHUB_RELEASES_PAGE_URL,
      sizeLabel:
        typeof chromeZipAsset?.size === 'number' ? formatBytes(chromeZipAsset.size) : null,
      firefoxDownloadUrl: firefoxZipAsset?.browser_download_url ?? GITHUB_RELEASES_PAGE_URL,
      firefoxSizeLabel:
        typeof firefoxZipAsset?.size === 'number' ? formatBytes(firefoxZipAsset.size) : null,
      liveLoaded: true,
    };
    render();
  } catch {
    // Keep fallback link to GitHub Releases page
  }
}

window.addEventListener('hashchange', () => {
  currentRoute = parseRoute();
  scrollSpyLockUntil = Date.now() + 750;
  render();
  if (currentRoute.page === 'home' && currentRoute.section) {
    requestAnimationFrame(() => scrollToSection(currentRoute.page === 'home' ? currentRoute.section : undefined));
  } else {
    window.scrollTo({ top: 0 });
  }
});

window.addEventListener('storage', (e) => {
  if (e.key === THEME_STORAGE_KEY) {
    syncThemeToDom();
    render();
  } else if (e.key === LANG_STORAGE_KEY) {
    currentLang = getStoredLang();
    render();
  }
});

darkSchemeQuery.addEventListener('change', () => {
  if (!getStoredTheme()) {
    syncThemeToDom();
    render();
  }
});

syncThemeToDom();
render();
if (currentRoute.page === 'home' && currentRoute.section) {
  scrollSpyLockUntil = Date.now() + 750;
  requestAnimationFrame(() => scrollToSection(currentRoute.page === 'home' ? currentRoute.section : undefined));
}
void loadLatestRelease();

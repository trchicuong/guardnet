import {
  FALLBACK_VERSION,
  GITHUB_RELEASES_API_LATEST,
  GITHUB_RELEASES_PAGE_URL,
  GITHUB_REPO_URL,
  GITHUB_SECURITY_URL,
} from './config';
import { COPY, type Lang, type PreviewTab } from './i18n';
import { createIcon } from './icons';
import './styles.css';

interface ReleaseInfo {
  version: string;
  downloadUrl: string;
  sizeLabel: string | null;
  liveLoaded: boolean;
}

type ThemeMode = 'light' | 'dark';

let currentLang: Lang = 'vi';
let currentTheme: ThemeMode = window.matchMedia('(prefers-color-scheme: dark)').matches
  ? 'dark'
  : 'light';
let activeTab: PreviewTab = 'blocked';
let openFaq: number | null = 0;

let releaseInfo: ReleaseInfo = {
  version: FALLBACK_VERSION,
  downloadUrl: GITHUB_RELEASES_PAGE_URL,
  sizeLabel: null,
  liveLoaded: false,
};

function isAllowedGitHubAssetUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return (
      parsed.protocol === 'https:' &&
      (parsed.origin === 'https://github.com' ||
        parsed.origin === 'https://objects.githubusercontent.com' ||
        parsed.origin === 'https://release-assets.githubusercontent.com')
    );
  } catch {
    return false;
  }
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function applyTheme(): void {
  document.documentElement.setAttribute('data-theme', currentTheme);
}

function renderPreview(): HTMLElement {
  const copy = COPY[currentLang].hero;

  const frame = el(
    'div',
    'mt-14 mx-auto max-w-3xl rounded-2xl border border-[var(--gn-border)] bg-[var(--gn-surface)] shadow-[0_20px_50px_rgba(0,0,0,0.08)] overflow-hidden text-left',
  );

  // Subtle Window Top Bar
  const topBar = el(
    'div',
    'flex flex-wrap items-center justify-between gap-3 border-b border-[var(--gn-border)] bg-[var(--gn-bg-alt)] px-4 py-3',
  );
  const lights = el('div', 'flex items-center gap-1.5');
  lights.append(
    el('span', 'h-2.5 w-2.5 rounded-full bg-[var(--gn-border-strong)]'),
    el('span', 'h-2.5 w-2.5 rounded-full bg-[var(--gn-border-strong)]'),
    el('span', 'h-2.5 w-2.5 rounded-full bg-[var(--gn-border-strong)]'),
  );

  const tabBar = el(
    'div',
    'inline-flex rounded-full border border-[var(--gn-border)] bg-[var(--gn-surface)] p-0.5 gap-0.5',
  );
  (['blocked', 'popup'] as PreviewTab[]).forEach((tabId) => {
    const active = activeTab === tabId;
    const btn = el(
      'button',
      `px-3.5 py-1 rounded-full text-[12px] font-medium cursor-pointer transition-colors ${
        active
          ? 'bg-[var(--gn-text)] text-[var(--gn-bg)]'
          : 'text-[var(--gn-text-secondary)] hover:text-[var(--gn-text)]'
      }`,
      copy.previewTabs[tabId],
    );
    btn.type = 'button';
    btn.addEventListener('click', () => {
      activeTab = tabId;
      render();
    });
    tabBar.appendChild(btn);
  });

  topBar.append(lights, tabBar, el('div', 'hidden sm:block w-10'));

  const stage = el(
    'div',
    'p-6 sm:p-10 bg-[var(--gn-bg-alt)] flex items-center justify-center min-h-[280px]',
  );

  if (activeTab === 'blocked') {
    const card = el(
      'div',
      'w-full max-w-md rounded-2xl border border-[var(--gn-border)] bg-[var(--gn-surface)] p-6 space-y-4 shadow-xs',
    );
    const top = el('div', 'flex items-center justify-between');
    const brandRow = el('div', 'flex items-center gap-2');
    const ic = el('img', 'h-5 w-5 rounded');
    ic.src = '/icons/icon32.png';
    ic.alt = 'GuardNet';
    brandRow.append(ic, el('span', 'text-[14px] font-semibold', 'GuardNet'));
    const domain = el(
      'span',
      'rounded-full bg-[var(--gn-danger-soft)] px-2.5 py-0.5 text-[12px] font-medium text-[var(--gn-danger)]',
      copy.previewBlockedDomain,
    );
    top.append(brandRow, domain);

    const heading = el('div', 'text-[17px] font-semibold leading-snug', copy.previewBlockedTitle);
    const desc = el('p', 'text-[13px] text-[var(--gn-text-secondary)] leading-relaxed', copy.previewBlockedDesc);

    const reasons = el('div', 'space-y-2');
    for (const r of copy.previewBlockedReasons) {
      const row = el(
        'div',
        'flex items-start gap-2 rounded-xl bg-[var(--gn-bg-alt)] px-3.5 py-2.5 text-[13px] text-[var(--gn-text)]',
      );
      row.append(
        createIcon('shieldAlert', 15, 'mt-0.5 text-[var(--gn-danger)] shrink-0'),
        el('span', '', r),
      );
      reasons.appendChild(row);
    }

    const backBtn = el(
      'div',
      'inline-flex items-center justify-center rounded-xl bg-[var(--gn-brand)] px-4 py-2 text-[13px] font-semibold text-white',
      copy.previewBlockedBack,
    );

    card.append(top, heading, desc, reasons, backBtn);
    stage.appendChild(card);
  } else {
    const card = el(
      'div',
      'w-full max-w-sm rounded-2xl border border-[var(--gn-border)] bg-[var(--gn-surface)] p-5 space-y-4 shadow-xs',
    );
    const head = el('div', 'flex items-start justify-between gap-3');
    const meta = el('div');
    meta.append(
      el('div', 'text-[15px] font-semibold', copy.previewPopupTitle),
      el('div', 'mt-0.5 text-[12px] text-[var(--gn-text-secondary)]', copy.previewPopupStatus),
    );
    const okIcon = el(
      'span',
      'h-8 w-8 rounded-full bg-[var(--gn-brand-soft)] text-[var(--gn-brand)] flex items-center justify-center shrink-0',
    );
    okIcon.appendChild(createIcon('shieldCheck', 16));
    head.append(meta, okIcon);

    const list = el(
      'div',
      'rounded-xl border border-[var(--gn-border)] divide-y divide-[var(--gn-border)]',
    );
    for (const label of copy.previewPopupToggles) {
      const row = el('div', 'flex items-center justify-between px-3.5 py-2.5 text-[13px] font-medium');
      const pill = el(
        'span',
        'inline-flex h-5 w-9 items-center justify-end rounded-full bg-[var(--gn-brand)] p-0.5',
      );
      pill.appendChild(el('span', 'h-4 w-4 rounded-full bg-white'));
      row.append(el('span', '', label), pill);
      list.appendChild(row);
    }

    card.append(head, list);
    stage.appendChild(card);
  }

  frame.append(topBar, stage);
  return frame;
}

function render(): void {
  const root = document.getElementById('app');
  if (!root) return;
  const copy = COPY[currentLang];
  root.replaceChildren();

  // 1. Minimal Translucent Navbar
  const header = el(
    'header',
    'sticky top-0 z-40 border-b border-[var(--gn-border)] bg-[var(--gn-nav)] backdrop-blur-md',
  );
  const navInner = el(
    'div',
    'mx-auto flex h-14 max-w-5xl items-center justify-between px-5 sm:px-8',
  );

  const brand = el('a', 'flex items-center gap-2.5 text-[var(--gn-text)] no-underline');
  brand.href = '#top';
  const logo = el('img', 'h-7 w-7 rounded-md');
  logo.src = '/icons/icon48.png';
  logo.alt = 'GuardNet';
  brand.append(logo, el('span', 'text-[16px] font-semibold tracking-[-0.015em]', 'GuardNet'));

  const navLinks = el('nav', 'hidden md:flex items-center gap-8 text-[13px] font-medium');
  for (const [href, label] of [
    ['#features', copy.nav.features],
    ['#install', copy.nav.install],
    ['#faq', copy.nav.faq],
  ] as const) {
    const a = el(
      'a',
      'text-[var(--gn-text-secondary)] hover:text-[var(--gn-text)] transition-colors no-underline',
      label,
    );
    a.href = href;
    navLinks.appendChild(a);
  }

  const navActions = el('div', 'flex items-center gap-2');
  const langBtn = el(
    'button',
    'rounded-full border border-[var(--gn-border)] px-3 py-1 text-[12px] font-medium text-[var(--gn-text-secondary)] hover:text-[var(--gn-text)] hover:border-[var(--gn-border-strong)] cursor-pointer transition-colors',
    currentLang === 'vi' ? 'EN' : 'VI',
  );
  langBtn.type = 'button';
  langBtn.addEventListener('click', () => {
    currentLang = currentLang === 'vi' ? 'en' : 'vi';
    render();
  });

  const themeBtn = el(
    'button',
    'inline-flex items-center justify-center rounded-full border border-[var(--gn-border)] p-1.5 text-[var(--gn-text-secondary)] hover:text-[var(--gn-text)] hover:border-[var(--gn-border-strong)] cursor-pointer transition-colors',
  );
  themeBtn.type = 'button';
  themeBtn.setAttribute('aria-label', currentTheme === 'light' ? 'Dark mode' : 'Light mode');
  themeBtn.appendChild(createIcon(currentTheme === 'light' ? 'moon' : 'sun', 15));
  themeBtn.addEventListener('click', () => {
    currentTheme = currentTheme === 'light' ? 'dark' : 'light';
    applyTheme();
    render();
  });

  const navDl = el(
    'a',
    'rounded-full bg-[var(--gn-brand)] px-4 py-1.5 text-[13px] font-medium text-white hover:bg-[var(--gn-brand-hover)] transition-colors no-underline',
    copy.nav.download,
  );
  navDl.href = releaseInfo.downloadUrl;
  navDl.target = '_blank';
  navDl.rel = 'noreferrer';

  navActions.append(langBtn, themeBtn, navDl);
  navInner.append(brand, navLinks, navActions);
  header.appendChild(navInner);

  const main = el('main');
  main.id = 'top';

  // 2. Hero Section
  const hero = el('section', 'bg-[var(--gn-bg)] px-5 pt-20 pb-24 sm:px-8 sm:pt-28 text-center');
  const heroInner = el('div', 'mx-auto max-w-4xl');

  const h1 = el(
    'h1',
    'mx-auto max-w-3xl text-[40px] sm:text-[56px] font-semibold tracking-[-0.03em] leading-[1.06] text-[var(--gn-text)]',
    copy.hero.title,
  );
  const sub = el(
    'p',
    'mx-auto mt-5 max-w-2xl text-[18px] sm:text-[20px] leading-relaxed text-[var(--gn-text-secondary)] font-normal',
    copy.hero.subtitle,
  );

  const ctaWrap = el('div', 'mt-9 flex flex-wrap items-center justify-center gap-4');
  const dlLabel = releaseInfo.liveLoaded
    ? `${copy.hero.downloadPrimary} (${releaseInfo.version})`
    : copy.hero.downloadPrimary;
  const primaryBtn = el(
    'a',
    'inline-flex items-center justify-center gap-2 rounded-full bg-[var(--gn-brand)] px-7 py-3.5 text-[15px] font-semibold text-white hover:bg-[var(--gn-brand-hover)] transition-colors no-underline',
  );
  primaryBtn.href = releaseInfo.downloadUrl;
  primaryBtn.target = '_blank';
  primaryBtn.rel = 'noreferrer';
  primaryBtn.append(createIcon('download', 17), el('span', '', dlLabel));

  const ghLink = el(
    'a',
    'inline-flex items-center gap-1.5 px-4 py-3 text-[15px] font-medium text-[var(--gn-brand)] hover:underline no-underline',
  );
  ghLink.href = GITHUB_REPO_URL;
  ghLink.target = '_blank';
  ghLink.rel = 'noreferrer';
  ghLink.append(el('span', '', copy.hero.viewGitHub), createIcon('arrowRight', 15));

  ctaWrap.append(primaryBtn, ghLink);

  const metaParts = [copy.hero.metaLine];
  if (releaseInfo.liveLoaded && releaseInfo.sizeLabel) {
    metaParts.push(`${releaseInfo.version} · ${releaseInfo.sizeLabel}`);
  }
  const metaLine = el(
    'p',
    'mt-4 text-[13px] text-[var(--gn-text-muted)] tabular',
    metaParts.join(' · '),
  );

  heroInner.append(h1, sub, ctaWrap, metaLine, renderPreview());
  hero.appendChild(heroInner);

  // 3. Benefits Section (Clean 2x2 Editorial Grid)
  const benefits = el('section', 'bg-[var(--gn-bg-alt)] py-24 px-5 sm:px-8');
  benefits.id = 'features';
  const benefitsInner = el('div', 'mx-auto max-w-5xl');
  const bHead = el('div', 'max-w-2xl');
  bHead.append(
    el(
      'h2',
      'text-[30px] sm:text-[40px] font-semibold tracking-[-0.025em] leading-tight text-[var(--gn-text)]',
      copy.benefits.heading,
    ),
    el(
      'p',
      'mt-3 text-[17px] leading-relaxed text-[var(--gn-text-secondary)]',
      copy.benefits.subheading,
    ),
  );

  const bGrid = el('div', 'mt-12 grid grid-cols-1 md:grid-cols-2 gap-6');
  for (const item of copy.benefits.items) {
    const card = el(
      'article',
      'rounded-2xl border border-[var(--gn-border)] bg-[var(--gn-surface)] p-8',
    );
    const iconWell = el(
      'div',
      'h-11 w-11 rounded-2xl bg-[var(--gn-brand-soft)] text-[var(--gn-brand)] flex items-center justify-center',
    );
    iconWell.appendChild(createIcon(item.icon, 21));
    card.append(
      iconWell,
      el('h3', 'mt-5 text-[19px] font-semibold tracking-[-0.015em]', item.title),
      el('p', 'mt-2.5 text-[15px] leading-relaxed text-[var(--gn-text-secondary)]', item.body),
    );
    bGrid.appendChild(card);
  }
  benefitsInner.append(bHead, bGrid);
  benefits.appendChild(benefitsInner);

  // 4. Simple 3-Step Install Section
  const install = el('section', 'bg-[var(--gn-bg)] py-24 px-5 sm:px-8');
  install.id = 'install';
  const installInner = el('div', 'mx-auto max-w-5xl');
  const iHead = el('div', 'max-w-2xl');
  iHead.append(
    el(
      'h2',
      'text-[30px] sm:text-[40px] font-semibold tracking-[-0.025em] leading-tight text-[var(--gn-text)]',
      copy.install.heading,
    ),
    el(
      'p',
      'mt-3 text-[17px] leading-relaxed text-[var(--gn-text-secondary)]',
      copy.install.subheading,
    ),
  );

  const stepGrid = el('div', 'mt-12 grid grid-cols-1 md:grid-cols-3 gap-6');
  copy.install.steps.forEach((step, idx) => {
    const card = el(
      'div',
      'rounded-2xl border border-[var(--gn-border)] bg-[var(--gn-bg-alt)] p-7',
    );
    const num = el(
      'div',
      'h-8 w-8 rounded-full bg-[var(--gn-brand)] text-white text-[14px] font-semibold flex items-center justify-center tabular',
      String(idx + 1),
    );
    card.append(
      num,
      el('h3', 'mt-5 text-[18px] font-semibold tracking-[-0.01em]', step.title),
      el('p', 'mt-2 text-[15px] leading-relaxed text-[var(--gn-text-secondary)]', step.body),
    );
    stepGrid.appendChild(card);
  });

  const note = el(
    'p',
    'mt-8 text-[14px] text-[var(--gn-text-secondary)] leading-relaxed',
    copy.install.note,
  );
  installInner.append(iHead, stepGrid, note);
  install.appendChild(installInner);

  // 5. Simple FAQ Section
  const faq = el('section', 'bg-[var(--gn-bg-alt)] py-24 px-5 sm:px-8');
  faq.id = 'faq';
  const faqInner = el('div', 'mx-auto max-w-3xl');
  faqInner.appendChild(
    el(
      'h2',
      'text-[30px] sm:text-[36px] font-semibold tracking-[-0.025em] leading-tight text-center text-[var(--gn-text)]',
      copy.faq.heading,
    ),
  );

  const faqList = el(
    'div',
    'mt-10 divide-y divide-[var(--gn-border)] rounded-2xl border border-[var(--gn-border)] bg-[var(--gn-surface)] overflow-hidden',
  );
  copy.faq.items.forEach((item, idx) => {
    const isOpen = openFaq === idx;
    const row = el('div');
    const qBtn = el(
      'button',
      'w-full flex items-center justify-between gap-4 px-6 py-5 text-left cursor-pointer hover:bg-[var(--gn-bg-alt)]/60 transition-colors',
    );
    qBtn.type = 'button';
    qBtn.setAttribute('aria-expanded', String(isOpen));
    qBtn.append(
      el('span', 'text-[16px] font-medium text-[var(--gn-text)]', item.q),
      createIcon(
        'chevronDown',
        18,
        `shrink-0 text-[var(--gn-text-muted)] transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`,
      ),
    );
    qBtn.addEventListener('click', () => {
      openFaq = isOpen ? null : idx;
      render();
    });
    row.appendChild(qBtn);

    if (isOpen) {
      row.appendChild(
        el(
          'div',
          'px-6 pb-5 pt-0 text-[15px] leading-relaxed text-[var(--gn-text-secondary)]',
          item.a,
        ),
      );
    }
    faqList.appendChild(row);
  });
  faqInner.appendChild(faqList);
  faq.appendChild(faqInner);

  main.append(hero, benefits, install, faq);

  // 6. Clean Apple Footer
  const footer = el('footer', 'border-t border-[var(--gn-border)] bg-[var(--gn-bg)] py-10 px-5 sm:px-8');
  const footInner = el(
    'div',
    'mx-auto flex max-w-5xl flex-col sm:flex-row items-start sm:items-center justify-between gap-6 text-[13px] text-[var(--gn-text-secondary)]',
  );
  const footBrand = el('div');
  footBrand.append(
    el('div', 'font-semibold text-[var(--gn-text)]', 'GuardNet'),
    el('div', 'mt-1', copy.footer.tagline),
  );

  const footLinks = el('div', 'flex flex-wrap items-center gap-6');
  for (const [href, label] of [
    [GITHUB_REPO_URL, copy.footer.github],
    [GITHUB_RELEASES_PAGE_URL, copy.footer.releases],
    [GITHUB_SECURITY_URL, copy.footer.privacy],
    [`${GITHUB_REPO_URL}/blob/main/LICENSE`, copy.footer.license],
  ] as const) {
    const a = el('a', 'hover:text-[var(--gn-text)] transition-colors no-underline text-inherit', label);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noreferrer';
    footLinks.appendChild(a);
  }

  footInner.append(footBrand, footLinks);
  footer.appendChild(footInner);

  root.append(header, main, footer);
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
    const assets = Array.isArray(payload.assets) ? payload.assets : [];
    const zipAsset = assets.find(
      (a) =>
        typeof a.name === 'string' &&
        /^GuardNet-v.+\.zip$/i.test(a.name) &&
        typeof a.browser_download_url === 'string' &&
        isAllowedGitHubAssetUrl(a.browser_download_url),
    );

    if (!zipAsset || !zipAsset.browser_download_url) return;

    releaseInfo = {
      version: tag,
      downloadUrl: zipAsset.browser_download_url,
      sizeLabel: typeof zipAsset.size === 'number' ? formatBytes(zipAsset.size) : null,
      liveLoaded: true,
    };
    render();
  } catch {
    // Keep fallback link to GitHub Releases page
  }
}

applyTheme();
render();
void loadLatestRelease();

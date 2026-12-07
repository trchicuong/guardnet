import { el } from '../dom';
import { COPY } from '../i18n';
import { createIcon } from '../icons';
import type { AppCallbacks, AppRoute, Lang, NavKey, ThemeChoice } from '../types';

const DESKTOP_BASE_CLASS = 'relative py-1.5 transition-colors no-underline';
const DESKTOP_ACTIVE_CLASS =
  `${DESKTOP_BASE_CLASS} text-white font-semibold after:content-[""] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[var(--gn-brand-bright)]`;
const DESKTOP_IDLE_CLASS = `${DESKTOP_BASE_CLASS} text-slate-300 hover:text-white`;

const MOBILE_BASE_CLASS = 'block rounded-lg px-3 py-2.5 text-[14px] no-underline transition-colors';
const MOBILE_ACTIVE_CLASS = `${MOBILE_BASE_CLASS} bg-white/10 text-white font-semibold`;
const MOBILE_IDLE_CLASS = `${MOBILE_BASE_CLASS} font-medium text-slate-200 hover:bg-white/5 hover:text-white`;

export function resolveNavKey(route: AppRoute): NavKey {
  if (route.page === 'download') return 'download';
  if (route.section === 'how-it-works') return 'how-it-works';
  if (route.section === 'showcase' || route.section === 'features') return 'showcase';
  if (route.section === 'faq') return 'faq';
  return 'home';
}

export function updateHeaderActiveNav(header: HTMLElement, activeKey: NavKey): void {
  const desktopLinks = header.querySelectorAll<HTMLAnchorElement>('a[data-nav-scope="desktop"]');
  for (const a of desktopLinks) {
    const isActive = a.dataset.navKey === activeKey;
    a.className = isActive ? DESKTOP_ACTIVE_CLASS : DESKTOP_IDLE_CLASS;
    if (isActive) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }

  const mobileLinks = header.querySelectorAll<HTMLAnchorElement>('a[data-nav-scope="mobile"]');
  for (const a of mobileLinks) {
    const isActive = a.dataset.navKey === activeKey;
    a.className = isActive ? MOBILE_ACTIVE_CLASS : MOBILE_IDLE_CLASS;
    if (isActive) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}

export function renderHeader(
  lang: Lang,
  resolvedTheme: ThemeChoice,
  route: AppRoute,
  callbacks: AppCallbacks,
): HTMLElement {
  const copy = COPY[lang].nav;
  const activeKey = resolveNavKey(route);
  let mobileMenuOpen = false;

  const header = el(
    'header',
    'sticky top-0 z-50 border-b border-white/10 bg-[#0d2a31]/95 text-white backdrop-blur-md',
  );

  const inner = el(
    'div',
    'mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8',
  );

  // Left: Brand
  const brand = el('a', 'flex items-center gap-2.5 text-white no-underline shrink-0');
  brand.href = '#/';
  brand.addEventListener('click', (e) => {
    e.preventDefault();
    callbacks.navigateHome();
  });
  const logo = el('img', 'h-7 w-7 rounded-lg');
  logo.src = '/icons/icon48.png';
  logo.alt = 'GuardNet';
  const brandText = el('span', 'text-[16px] font-extrabold tracking-tight text-white', 'GuardNet');
  brand.append(logo, brandText);

  // Center: Desktop Nav Links (matches page section order)
  const nav = el('nav', 'hidden lg:flex items-center gap-6 text-[13.5px] font-medium');
  nav.setAttribute('aria-label', copy.primaryNavLabel);

  const navItems: Array<{ key: NavKey; label: string; onClick: () => void; href: string }> = [
    {
      key: 'home',
      label: copy.home,
      href: '#/',
      onClick: () => callbacks.navigateHome(),
    },
    {
      key: 'how-it-works',
      label: copy.howItWorks,
      href: '#how-it-works',
      onClick: () => callbacks.navigateHome('how-it-works'),
    },
    {
      key: 'showcase',
      label: copy.features,
      href: '#showcase',
      onClick: () => callbacks.navigateHome('showcase'),
    },
    {
      key: 'download',
      label: copy.installGuide,
      href: '#/download',
      onClick: () => callbacks.navigateDownload('chrome'),
    },
    {
      key: 'faq',
      label: copy.faq,
      href: '#faq',
      onClick: () => callbacks.navigateHome('faq'),
    },
  ];

  for (const item of navItems) {
    const a = el('a', '', item.label);
    a.href = item.href;
    a.dataset.navScope = 'desktop';
    a.dataset.navKey = item.key;
    a.addEventListener('click', (e) => {
      e.preventDefault();
      item.onClick();
    });
    nav.appendChild(a);
  }

  // Right: Actions (uniform h-9 height)
  const actions = el('div', 'flex items-center gap-2 shrink-0');

  const langBtn = el(
    'button',
    'inline-flex h-9 items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] px-2.5 text-[12px] font-bold text-slate-100 hover:bg-white/[0.14] cursor-pointer transition-colors',
    lang === 'vi' ? 'EN' : 'VI',
  );
  langBtn.type = 'button';
  langBtn.setAttribute('aria-label', copy.langSwitchLabel);
  langBtn.addEventListener('click', callbacks.toggleLang);

  const themeBtn = el(
    'button',
    'inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-slate-100 hover:bg-white/[0.14] cursor-pointer transition-colors',
  );
  themeBtn.type = 'button';
  themeBtn.setAttribute('aria-label', resolvedTheme === 'light' ? copy.themeToDark : copy.themeToLight);
  themeBtn.appendChild(createIcon(resolvedTheme === 'light' ? 'moon' : 'sun', 16));
  themeBtn.addEventListener('click', callbacks.toggleTheme);

  const ctaBtn = el(
    'a',
    'hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--gn-brand)] px-4 text-[13px] font-bold text-white hover:bg-[var(--gn-brand-hover)] transition-colors no-underline',
  );
  ctaBtn.href = '#/download';
  ctaBtn.append(createIcon('download', 14), el('span', '', copy.downloadCta));
  ctaBtn.addEventListener('click', (e) => {
    e.preventDefault();
    callbacks.navigateDownload('chrome');
  });

  // Mobile Menu Toggle
  const menuBtn = el(
    'button',
    'inline-flex lg:hidden h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-white hover:bg-white/[0.14] cursor-pointer transition-colors',
  );
  menuBtn.type = 'button';
  menuBtn.setAttribute('aria-label', copy.menuLabel);
  menuBtn.setAttribute('aria-expanded', 'false');
  const menuIconWrap = el('span', 'inline-flex');
  menuIconWrap.appendChild(createIcon('menu', 18));
  menuBtn.appendChild(menuIconWrap);

  actions.append(langBtn, themeBtn, ctaBtn, menuBtn);
  inner.append(brand, nav, actions);
  header.appendChild(inner);

  // Mobile Drawer
  const mobileDrawer = el(
    'div',
    'hidden lg:hidden border-t border-white/10 bg-[#091d22] px-4 py-4 space-y-1.5',
  );
  for (const item of navItems) {
    const a = el('a', '', item.label);
    a.href = item.href;
    a.dataset.navScope = 'mobile';
    a.dataset.navKey = item.key;
    a.addEventListener('click', (e) => {
      e.preventDefault();
      mobileMenuOpen = false;
      mobileDrawer.classList.add('hidden');
      menuBtn.setAttribute('aria-expanded', 'false');
      menuIconWrap.replaceChildren(createIcon('menu', 18));
      item.onClick();
    });
    mobileDrawer.appendChild(a);
  }
  const mobileCta = el(
    'a',
    'mt-2 flex h-10 items-center justify-center gap-2 rounded-lg bg-[var(--gn-brand)] px-4 text-[14px] font-bold text-white no-underline hover:bg-[var(--gn-brand-hover)]',
  );
  mobileCta.href = '#/download';
  mobileCta.append(createIcon('download', 15), el('span', '', copy.downloadCta));
  mobileCta.addEventListener('click', (e) => {
    e.preventDefault();
    mobileMenuOpen = false;
    mobileDrawer.classList.add('hidden');
    menuBtn.setAttribute('aria-expanded', 'false');
    menuIconWrap.replaceChildren(createIcon('menu', 18));
    callbacks.navigateDownload('chrome');
  });
  mobileDrawer.appendChild(mobileCta);

  menuBtn.addEventListener('click', () => {
    mobileMenuOpen = !mobileMenuOpen;
    mobileDrawer.classList.toggle('hidden', !mobileMenuOpen);
    menuBtn.setAttribute('aria-expanded', String(mobileMenuOpen));
    menuIconWrap.replaceChildren(createIcon(mobileMenuOpen ? 'close' : 'menu', 18));
  });

  header.appendChild(mobileDrawer);
  updateHeaderActiveNav(header, activeKey);
  return header;
}

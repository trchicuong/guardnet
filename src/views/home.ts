import {
  GITHUB_LICENSE_URL,
  GITHUB_RELEASES_PAGE_URL,
  GITHUB_REPO_URL,
  GITHUB_SECURITY_URL,
} from '../config';
import { createSentinelEye3D } from '../components/sentinel-eye-3d';
import { el } from '../dom';
import { COPY } from '../i18n';
import { createBrowserIcon, createIcon } from '../icons';
import type { AlertLevelId, AppCallbacks, Lang, ReleaseInfo, ThemeChoice } from '../types';

function createSvgNode(
  tag: string,
  attrs: Record<string, string>,
): SVGElement {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, v);
  }
  return node;
}

function createCenteredRadarRingsSvg(): SVGSVGElement {
  const svg = createSvgNode('svg', {
    viewBox: '0 0 1520 1520',
    class: 'gn-sentinel-radar-rings',
    'aria-hidden': 'true',
  }) as SVGSVGElement;

  const cx = 760;
  const cy = 760;
  for (let i = 1; i <= 15; i++) {
    const r = 104 + i * 43;
    const isAccent = i % 4 === 0;
    svg.appendChild(
      createSvgNode('circle', {
        cx: String(cx),
        cy: String(cy),
        r: String(r),
        fill: 'none',
        stroke: isAccent ? 'rgba(34, 197, 94, 0.14)' : 'rgba(255, 255, 255, 0.06)',
        'stroke-width': isAccent ? '1.2' : '1',
      }),
    );
  }
  return svg;
}

function createDonutChartSvg(percentText: string): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 180 180');
  svg.setAttribute('class', 'w-44 h-44 mx-auto');
  svg.setAttribute('aria-hidden', 'true');

  const bgCircle = document.createElementNS(ns, 'circle');
  bgCircle.setAttribute('cx', '90');
  bgCircle.setAttribute('cy', '90');
  bgCircle.setAttribute('r', '70');
  bgCircle.setAttribute('fill', 'none');
  bgCircle.setAttribute('stroke', 'rgba(255,255,255,0.1)');
  bgCircle.setAttribute('stroke-width', '14');

  const fgCircle = document.createElementNS(ns, 'circle');
  fgCircle.setAttribute('cx', '90');
  fgCircle.setAttribute('cy', '90');
  fgCircle.setAttribute('r', '70');
  fgCircle.setAttribute('fill', 'none');
  fgCircle.setAttribute('stroke', '#169b48');
  fgCircle.setAttribute('stroke-width', '14');
  fgCircle.setAttribute('stroke-linecap', 'round');
  fgCircle.setAttribute('stroke-dasharray', '440');
  fgCircle.setAttribute('stroke-dashoffset', '0');
  fgCircle.setAttribute('transform', 'rotate(-90 90 90)');

  const text = document.createElementNS(ns, 'text');
  text.setAttribute('x', '90');
  text.setAttribute('y', '98');
  text.setAttribute('text-anchor', 'middle');
  text.setAttribute('fill', '#ffffff');
  text.setAttribute('font-size', '30');
  text.setAttribute('font-weight', '800');
  text.textContent = percentText;

  svg.append(bgCircle, fgCircle, text);
  return svg;
}

export function renderHomeView(
  lang: Lang,
  resolvedTheme: ThemeChoice,
  releaseInfo: ReleaseInfo,
  callbacks: AppCallbacks,
): { element: HTMLElement; cleanup: () => void } {
  const copy = COPY[lang];
  const root = el('div');

  // =========================================================================
  // 1. HERO SECTION (Eye-Centered Radar Rings + Smooth 60fps 3D Sentinel Eye)
  // =========================================================================
  const heroWrap = el('section', 'relative pb-10');
  const heroBg = el('div', 'gn-hero-bg text-white pt-12 pb-24 sm:pt-16 sm:pb-28 px-4 sm:px-6 lg:px-8');
  heroBg.id = 'hero';

  const heroGrid = el(
    'div',
    'relative mx-auto max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-center',
  );

  // Left / Main Hero Content
  const heroContent = el('div', 'relative z-10 lg:col-span-8 text-center lg:text-left');

  const eyebrow = el(
    'div',
    'inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-[12px] font-semibold text-emerald-200',
  );
  eyebrow.append(createIcon('shieldCheck', 14, 'text-emerald-300'), el('span', '', copy.hero.eyebrow));

  const h1 = el(
    'h1',
    'mt-5 text-[34px] sm:text-[48px] lg:text-[54px] font-extrabold tracking-tight leading-[1.08] uppercase',
  );
  h1.append(
    el('span', 'block text-white', copy.hero.titleLead),
    el('span', 'block text-[var(--gn-brand-bright)]', copy.hero.titleAccent),
  );

  const sub = el(
    'p',
    'mx-auto lg:mx-0 mt-5 max-w-2xl text-[15.5px] sm:text-[17px] leading-relaxed text-slate-200/90',
    copy.hero.subtitle,
  );

  // All off-page download CTAs route straight to #/download
  const ctaGroup = el('div', 'mt-7 flex flex-wrap items-center justify-center lg:justify-start gap-3');
  const primaryBtn = el(
    'a',
    'inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[var(--gn-brand)] px-6 text-[15px] font-bold text-white shadow-md hover:bg-[var(--gn-brand-hover)] transition-colors no-underline',
  );
  primaryBtn.href = '#/download/chrome';
  primaryBtn.append(createIcon('download', 17), el('span', '', copy.hero.downloadPrimary));
  primaryBtn.addEventListener('click', (e) => {
    e.preventDefault();
    callbacks.navigateDownload('chrome');
  });

  const guideBtn = el(
    'a',
    'inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/[0.08] px-5 text-[15px] font-semibold text-white hover:bg-white/[0.14] transition-colors no-underline',
  );
  guideBtn.href = '#how-it-works';
  guideBtn.append(createIcon('bookOpen', 16), el('span', '', copy.hero.installGuideBtn));
  guideBtn.addEventListener('click', (e) => {
    e.preventDefault();
    callbacks.navigateHome('how-it-works');
  });

  ctaGroup.append(primaryBtn, guideBtn);

  const trustRow = el('div', 'mt-6 flex flex-wrap items-center justify-center lg:justify-start gap-2.5');
  for (const pill of copy.hero.trustPills) {
    const p = el(
      'span',
      'inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1 text-[12px] font-medium text-slate-200',
    );
    p.append(createIcon('check', 12, 'text-emerald-300'), el('span', '', pill));
    trustRow.appendChild(p);
  }

  heroContent.append(eyebrow, h1, sub, ctaGroup, trustRow);

  // Right / Interactive 3D GuardNet Sentinel Camera / Eye Orb (exact center of radar rings)
  const sentinelCol = el('div', 'lg:col-span-4 flex justify-center');
  const sentinelStage = el('div', 'gn-sentinel-stage');
  sentinelStage.setAttribute('aria-hidden', 'true');

  const radarRingsSvg = createCenteredRadarRingsSvg();
  const sentinelGlow = el('div', 'gn-sentinel-glow');
  const sentinelWrap = el('div', 'gn-sentinel-wrap');
  const eye3d = createSentinelEye3D();
  sentinelWrap.appendChild(eye3d.canvas);
  const sentinelShadow = el('div', 'gn-sentinel-shadow');

  sentinelStage.append(radarRingsSvg, sentinelGlow, sentinelWrap, sentinelShadow);
  sentinelCol.appendChild(sentinelStage);

  const motionReducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let pointerX = 0;
  let pointerY = 0;
  let hasPointer = false;
  let lastPointerMs = 0;
  let curNx = 0;
  let curNy = 0;
  let rafId: number | null = null;
  let heroVisible = true;

  const onPointerMove = (e: PointerEvent) => {
    pointerX = e.clientX;
    pointerY = e.clientY;
    hasPointer = true;
    lastPointerMs = performance.now();
  };

  const renderStaticPose = () => {
    eye3d.renderFrame(-0.14, 0.06, 0);
    sentinelWrap.style.transform = '';
    sentinelShadow.style.transform = '';
  };

  const tickEye = (nowMs: number) => {
    if (motionReducedQuery.matches) {
      renderStaticPose();
      rafId = null;
      return;
    }
    if (!heroVisible || document.hidden) {
      rafId = null;
      return;
    }

    const t = nowMs * 0.001;
    let targetNx = 0;
    let targetNy = 0;

    if (hasPointer && nowMs - lastPointerMs < 2600) {
      const rect = eye3d.canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = pointerX - cx;
        const dy = pointerY - cy;
        const dist = Math.hypot(dx, dy);
        const strength = Math.min(1, dist / 280);
        const angle = Math.atan2(dy, dx);
        targetNx = Math.cos(angle) * strength;
        targetNy = Math.sin(angle) * strength;
      }
    } else {
      targetNx = Math.sin(t * 0.72) * 0.42;
      targetNy = Math.cos(t * 0.5) * 0.24;
    }

    curNx += (targetNx - curNx) * 0.13;
    curNy += (targetNy - curNy) * 0.13;

    eye3d.renderFrame(curNx, curNy, t);

    // Pure vertical levitation only (keeps 3D sphere silhouette truly round)
    const floatY = Math.sin(t * 1.45) * 5;
    sentinelWrap.style.transform = `translateY(${floatY.toFixed(2)}px)`;
    sentinelShadow.style.transform = `scale(${(1 - floatY * 0.015).toFixed(3)})`;

    rafId = window.requestAnimationFrame(tickEye);
  };

  const ensureTicking = () => {
    if (motionReducedQuery.matches) {
      renderStaticPose();
      return;
    }
    if (rafId === null && heroVisible && !document.hidden) {
      rafId = window.requestAnimationFrame(tickEye);
    }
  };

  let heroObserver: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined') {
    heroObserver = new IntersectionObserver(
      (entries) => {
        heroVisible = entries[0]?.isIntersecting ?? true;
        ensureTicking();
      },
      { threshold: 0.02 },
    );
    heroObserver.observe(heroBg);
  }

  const onVisibilityChange = () => ensureTicking();
  const onReducedMotionChange = () => ensureTicking();

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  document.addEventListener('visibilitychange', onVisibilityChange);
  motionReducedQuery.addEventListener('change', onReducedMotionChange);
  ensureTicking();

  const cleanup = () => {
    window.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    motionReducedQuery.removeEventListener('change', onReducedMotionChange);
    heroObserver?.disconnect();
    heroObserver = null;
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    eye3d.destroy();
  };

  heroGrid.append(heroContent, sentinelCol);
  heroBg.appendChild(heroGrid);
  heroWrap.appendChild(heroBg);

  // Overlapping Quick-Action Banner Card
  const floatWrap = el('div', 'relative z-10 -mt-12 px-4 sm:px-6 lg:px-8');
  const floatCard = el(
    'div',
    'mx-auto max-w-6xl rounded-2xl border border-white/15 bg-[#123640] p-6 sm:p-8 text-white shadow-xl',
  );
  const floatGrid = el('div', 'grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center');

  const floatLeft = el('div', 'lg:col-span-5 space-y-2');
  const floatHeading = el('h2', 'text-[22px] sm:text-[26px] font-extrabold leading-tight uppercase');
  floatHeading.append(
    el('span', 'block text-white', copy.hero.actionCard.titleLead),
    el('span', 'block text-[var(--gn-brand-bright)]', copy.hero.actionCard.titleAccent),
  );
  floatLeft.append(
    floatHeading,
    el('p', 'text-[13.5px] leading-relaxed text-slate-200/90', copy.hero.actionCard.desc),
  );

  const floatRight = el('div', 'lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3');

  const quickButtons: Array<{
    label: string;
    icon: Parameters<typeof createIcon>[0];
    classes: string;
    iconTone: string;
    href: string;
    external?: boolean;
    onClick?: () => void;
  }> = [
    {
      label: copy.hero.actionCard.btnDownload,
      icon: 'download',
      classes: 'bg-[var(--gn-brand)] hover:bg-[var(--gn-brand-hover)] text-white border border-transparent',
      iconTone: 'text-white',
      href: '#/download/chrome',
      onClick: () => callbacks.navigateDownload('chrome'),
    },
    {
      label: copy.hero.actionCard.btnGuide,
      icon: 'lock',
      classes: 'bg-white/[0.06] hover:bg-white/[0.12] text-white border border-white/12',
      iconTone: 'text-emerald-300',
      href: '#/download/pin',
      onClick: () => callbacks.navigateDownload('pin'),
    },
    {
      label: copy.hero.actionCard.btnFeatures,
      icon: 'cpu',
      classes: 'bg-white/[0.06] hover:bg-white/[0.12] text-white border border-white/12',
      iconTone: 'text-emerald-300',
      href: '#showcase',
      onClick: () => callbacks.navigateHome('showcase'),
    },
    {
      label: copy.hero.actionCard.btnSecurity,
      icon: 'shieldCheck',
      classes: 'bg-white/[0.06] hover:bg-white/[0.12] text-white border border-white/12',
      iconTone: 'text-emerald-300',
      href: GITHUB_SECURITY_URL,
      external: true,
    },
  ];

  for (const qb of quickButtons) {
    const a = el(
      'a',
      `flex h-12 items-center justify-between gap-3 rounded-xl px-4 text-[13.5px] font-bold transition-colors no-underline ${qb.classes}`,
    );
    a.href = qb.href;
    if (qb.external) {
      a.target = '_blank';
      a.rel = 'noreferrer';
    } else if (qb.onClick) {
      const fn = qb.onClick;
      a.addEventListener('click', (e) => {
        e.preventDefault();
        fn();
      });
    }
    a.append(el('span', '', qb.label), createIcon(qb.icon, 16, `shrink-0 ${qb.iconTone}`));
    floatRight.appendChild(a);
  }

  floatGrid.append(floatLeft, floatRight);
  floatCard.appendChild(floatGrid);
  floatWrap.appendChild(floatCard);
  heroWrap.appendChild(floatWrap);
  root.appendChild(heroWrap);

  // =========================================================================
  // 2. INTRO SHOWCASE — AUTHENTIC GUARDNET POPUP PREVIEW
  // =========================================================================
  const introSec = el('section', 'py-14 sm:py-20 px-4 sm:px-6 lg:px-8');
  const introInner = el('div', 'mx-auto max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-10 items-center');

  const introLeft = el('div', 'lg:col-span-6 space-y-5');
  const introEyebrow = el(
    'div',
    'text-[12px] font-bold uppercase tracking-widest text-[var(--gn-text-secondary)]',
    copy.intro.eyebrow,
  );
  const introTitle = el('h2', 'text-[30px] sm:text-[38px] font-extrabold leading-tight uppercase');
  introTitle.append(
    el('span', 'block text-[var(--gn-text)]', copy.intro.titleLead),
    el('span', 'block text-[var(--gn-brand)]', copy.intro.titleAccent),
  );
  const introDesc = el('p', 'text-[15.5px] leading-relaxed text-[var(--gn-text-secondary)]', copy.intro.desc);

  const highlightList = el('ul', 'space-y-2.5 pt-1');
  for (const item of copy.intro.highlights) {
    const li = el('li', 'flex items-start gap-2.5 text-[14.5px] text-[var(--gn-text)]');
    const iconBadge = el(
      'span',
      'mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--gn-brand-soft)] text-[var(--gn-brand)]',
    );
    iconBadge.appendChild(createIcon('check', 12));
    li.append(iconBadge, el('span', '', item));
    highlightList.appendChild(li);
  }

  const introCta = el(
    'a',
    'inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--gn-brand)] px-5 text-[14px] font-bold text-white hover:bg-[var(--gn-brand-hover)] transition-colors no-underline',
  );
  introCta.href = '#/download';
  introCta.append(el('span', '', copy.intro.cta), createIcon('arrowRight', 15));
  introCta.addEventListener('click', (e) => {
    e.preventDefault();
    callbacks.navigateDownload('chrome');
  });

  introLeft.append(introEyebrow, introTitle, introDesc, highlightList, introCta);

  // Right: Authentic Replica of GuardNet's Real v2.3.0 Popup UI (src/entrypoints/popup/App.tsx)
  const introRight = el('div', 'lg:col-span-6 flex justify-center');
  const popupShell = el(
    'div',
    'w-full max-w-[392px] overflow-hidden rounded-2xl border border-[var(--gn-border)] bg-[var(--gn-bg-subtle)] shadow-[var(--gn-card-shadow)]',
  );

  // Brand-Synced Deep Petrol-Teal Popup Header (Logo + GuardNet + Version Pill | Lock + Theme + Settings)
  const popupHead = el(
    'div',
    'flex items-center justify-between border-b border-white/10 bg-[#0d2a31] px-4 py-3 text-white',
  );
  const popupBrand = el('div', 'flex items-center gap-2.5 min-w-0');
  const popupLogo = el('img', 'h-6 w-6 rounded-lg shrink-0');
  popupLogo.src = '/icons/icon48.png';
  popupLogo.alt = 'GuardNet';
  const popupVersionPill = el(
    'span',
    'rounded-full bg-white/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300 tabular',
    releaseInfo.version.startsWith('v') ? releaseInfo.version : `v${releaseInfo.version}`,
  );
  popupBrand.append(
    popupLogo,
    el('span', 'text-[15px] font-bold tracking-tight text-white', 'GuardNet'),
    popupVersionPill,
  );
  const popupHeadIcons = el('div', 'flex items-center gap-1.5 shrink-0');

  const popupLockBtn = el(
    'button',
    'inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-slate-200 hover:bg-white/[0.14] cursor-pointer transition-colors',
  );
  popupLockBtn.type = 'button';
  popupLockBtn.setAttribute('aria-label', copy.intro.popupDemo.lockLabel);
  popupLockBtn.appendChild(createIcon('lock', 14));
  popupLockBtn.addEventListener('click', () => callbacks.navigateDownload('pin'));

  const popupThemeBtn = el(
    'button',
    'inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-slate-100 hover:bg-white/[0.14] cursor-pointer transition-colors',
  );
  popupThemeBtn.type = 'button';
  popupThemeBtn.setAttribute(
    'aria-label',
    resolvedTheme === 'dark' ? copy.nav.themeToLight : copy.nav.themeToDark,
  );
  popupThemeBtn.appendChild(createIcon(resolvedTheme === 'dark' ? 'sun' : 'moon', 15));
  popupThemeBtn.addEventListener('click', callbacks.toggleTheme);

  const popupSettingsBtn = el(
    'button',
    'inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-slate-100 hover:bg-white/[0.14] cursor-pointer transition-colors',
  );
  popupSettingsBtn.type = 'button';
  popupSettingsBtn.setAttribute('aria-label', copy.intro.popupDemo.openConsole);
  popupSettingsBtn.appendChild(createIcon('settings', 15));
  popupSettingsBtn.addEventListener('click', () => callbacks.navigateDownload('pin'));

  popupHeadIcons.append(popupLockBtn, popupThemeBtn, popupSettingsBtn);
  popupHead.append(popupBrand, popupHeadIcons);

  // Popup Main Body
  const popupBody = el('div', 'p-4 space-y-3.5');

  // Current Site Status Card
  const siteCard = el(
    'div',
    'rounded-2xl border border-[var(--gn-border)] bg-[var(--gn-surface)] p-4 space-y-3 shadow-xs',
  );
  const siteTop = el('div', 'flex items-start justify-between gap-2.5');
  const siteInfo = el('div', 'min-w-0');
  const domainRow = el('div', 'flex items-center gap-1.5');
  domainRow.append(
    el('span', 'font-mono text-[14.5px] font-bold text-[var(--gn-text)] truncate', copy.intro.popupDemo.domain),
    createIcon('refresh', 13, 'shrink-0 text-[var(--gn-text-muted)]'),
  );
  siteInfo.append(
    domainRow,
    el('div', 'mt-0.5 text-[12px] text-[var(--gn-text-secondary)] leading-snug', copy.intro.popupDemo.summary),
  );
  const siteBadge = el(
    'span',
    'inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--gn-brand-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--gn-brand)] tabular',
  );
  siteBadge.append(createIcon('shieldCheck', 12), el('span', '', copy.intro.popupDemo.verdictBadge));
  siteTop.append(siteInfo, siteBadge);

  const siteActions = el('div', 'grid grid-cols-2 gap-2.5 border-t border-[var(--gn-border)] pt-3');
  siteActions.append(
    el(
      'div',
      'rounded-xl border border-[var(--gn-border)] bg-[var(--gn-bg-subtle)] py-1.5 text-center text-[12.5px] font-semibold text-[var(--gn-text)]',
      copy.intro.popupDemo.trustSite,
    ),
    el(
      'div',
      'rounded-xl border border-[var(--gn-border)] bg-[var(--gn-bg-subtle)] py-1.5 text-center text-[12.5px] font-semibold text-[var(--gn-text-secondary)]',
      copy.intro.popupDemo.blockSite,
    ),
  );
  siteCard.append(siteTop, siteActions);

  // Quick Protection Label + Active Mode Link & 3 Real Interactive Switches
  const controlsWrap = el('div', 'space-y-1.5');
  const controlsTopRow = el('div', 'flex items-center justify-between px-1');
  controlsTopRow.append(
    el('span', 'text-[11px] font-bold uppercase tracking-wider text-[var(--gn-text-muted)]', copy.intro.popupDemo.controlsHeader),
  );
  const modeLink = el(
    'a',
    'text-[11px] font-semibold text-[var(--gn-brand)] hover:underline no-underline',
    copy.intro.popupDemo.profileLabel,
  );
  modeLink.href = '#showcase';
  modeLink.addEventListener('click', (e) => {
    e.preventDefault();
    callbacks.navigateHome('showcase');
  });
  controlsTopRow.appendChild(modeLink);
  controlsWrap.appendChild(controlsTopRow);

  const toggleStates = copy.intro.popupDemo.toggles.map((t) => t.enabled);
  const toggleCard = el(
    'div',
    'divide-y divide-[var(--gn-border)] overflow-hidden rounded-2xl border border-[var(--gn-border)] bg-[var(--gn-surface)]',
  );

  copy.intro.popupDemo.toggles.forEach((t, idx) => {
    const initialEnabled = toggleStates[idx] ?? true;
    const row = el(
      'button',
      'w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left cursor-pointer hover:bg-[var(--gn-bg-subtle)] transition-colors',
    );
    row.type = 'button';
    row.setAttribute('role', 'switch');
    row.setAttribute('aria-checked', String(initialEnabled));

    const labelWrap = el('div');
    const titleEl = el('div', 'text-[13px] font-medium text-[var(--gn-text)]', t.label);
    const stateEl = el(
      'div',
      initialEnabled
        ? 'text-[10.5px] font-medium text-[var(--gn-brand)]'
        : 'text-[10.5px] font-medium text-[var(--gn-text-muted)]',
      initialEnabled ? copy.intro.popupDemo.toggledOnText : copy.intro.popupDemo.toggledOffText,
    );
    labelWrap.append(titleEl, stateEl);

    const track = el(
      'span',
      initialEnabled
        ? 'inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-[var(--gn-brand)] p-0.5 transition-colors justify-end'
        : 'inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-[var(--gn-border-strong)] p-0.5 transition-colors justify-start',
    );
    const knob = el('span', 'h-4 w-4 rounded-full bg-white shadow-xs');
    track.appendChild(knob);

    row.addEventListener('click', () => {
      const next = !(toggleStates[idx] ?? true);
      toggleStates[idx] = next;
      row.setAttribute('aria-checked', String(next));
      stateEl.textContent = next ? copy.intro.popupDemo.toggledOnText : copy.intro.popupDemo.toggledOffText;
      stateEl.className = next
        ? 'text-[10.5px] font-medium text-[var(--gn-brand)]'
        : 'text-[10.5px] font-medium text-[var(--gn-text-muted)]';
      track.className = next
        ? 'inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-[var(--gn-brand)] p-0.5 transition-colors justify-end'
        : 'inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-[var(--gn-border-strong)] p-0.5 transition-colors justify-start';
    });

    row.append(labelWrap, track);
    toggleCard.appendChild(row);
  });
  controlsWrap.appendChild(toggleCard);

  // Bottom Real Summary Metrics (Balanced Icon Cards)
  const popupStats = el('div', 'grid grid-cols-2 gap-3');
  const stat1 = el(
    'div',
    'rounded-2xl border border-[var(--gn-border)] bg-[var(--gn-surface)] px-3.5 py-3 flex items-center gap-2.5',
  );
  const stat1Icon = el(
    'div',
    'h-8 w-8 rounded-lg bg-[var(--gn-bg-subtle)] border border-[var(--gn-border)] flex items-center justify-center shrink-0 text-[var(--gn-text-secondary)]',
  );
  stat1Icon.appendChild(createIcon('filter', 15));
  const stat1Text = el('div', 'min-w-0');
  stat1Text.append(
    el('div', 'text-[10.5px] text-[var(--gn-text-secondary)] leading-tight line-clamp-2', copy.intro.popupDemo.scriptsLabel),
    el('div', 'mt-0.5 font-mono text-[16px] font-bold text-[var(--gn-text)] tabular leading-tight', copy.intro.popupDemo.scriptsValue),
  );
  stat1.append(stat1Icon, stat1Text);

  const stat2 = el(
    'div',
    'rounded-2xl border border-[var(--gn-border)] bg-[var(--gn-surface)] px-3.5 py-3 flex items-center gap-2.5',
  );
  const stat2Icon = el(
    'div',
    'h-8 w-8 rounded-lg bg-[var(--gn-brand-soft)] border border-[var(--gn-brand)]/20 flex items-center justify-center shrink-0 text-[var(--gn-brand)]',
  );
  stat2Icon.appendChild(createIcon('shieldAlert', 15));
  const stat2Text = el('div', 'min-w-0');
  stat2Text.append(
    el('div', 'text-[10.5px] text-[var(--gn-text-secondary)] leading-tight line-clamp-2', copy.intro.popupDemo.threatsLabel),
    el('div', 'mt-0.5 font-mono text-[16px] font-bold text-[var(--gn-brand)] tabular leading-tight', copy.intro.popupDemo.threatsValue),
  );
  stat2.append(stat2Icon, stat2Text);
  popupStats.append(stat1, stat2);

  popupBody.append(siteCard, controlsWrap, popupStats);

  // Popup Footer Bar
  const popupFoot = el(
    'div',
    'flex items-center justify-between border-t border-[var(--gn-border)] bg-[var(--gn-surface)] px-4 py-3 text-[12.5px]',
  );
  const footLeft = el('span', 'inline-flex items-center gap-1.5 font-semibold text-[var(--gn-text-secondary)]');
  footLeft.append(createIcon('layers', 14), el('span', '', copy.intro.popupDemo.manageFilters));
  const footRight = el('span', 'inline-flex items-center gap-1 font-semibold text-[var(--gn-brand)]');
  footRight.append(el('span', '', copy.intro.popupDemo.openConsole), createIcon('arrowUpRight', 14));
  popupFoot.append(footLeft, footRight);

  popupShell.append(popupHead, popupBody, popupFoot);
  introRight.appendChild(popupShell);

  introInner.append(introLeft, introRight);
  introSec.appendChild(introInner);
  root.appendChild(introSec);

  // =========================================================================
  // 3. BROWSER STRIP (Uniform 5-column Grid + Authentic Official Brand Logos)
  // =========================================================================
  const browserSec = el(
    'section',
    'border-y border-[var(--gn-border)] bg-[var(--gn-surface)] py-12 px-4 sm:px-6 lg:px-8',
  );
  const browserInner = el('div', 'mx-auto max-w-6xl text-center');
  browserInner.append(
    el('h2', 'text-[20px] sm:text-[24px] font-bold text-[var(--gn-text)]', copy.browsers.heading),
    el('p', 'mt-1.5 text-[14px] text-[var(--gn-text-secondary)]', copy.browsers.subheading),
  );

  const browserGrid = el(
    'div',
    'mx-auto mt-8 grid max-w-5xl grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3',
  );
  for (const br of copy.browsers.items) {
    const btn = el(
      'a',
      'group flex items-center gap-3 rounded-xl border border-[var(--gn-border)] bg-[var(--gn-bg-subtle)] px-3.5 py-3 text-left hover:border-[var(--gn-brand)] hover:bg-[var(--gn-brand-soft)] transition-colors no-underline',
    );
    btn.href = `#/download/${br.id}`;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      callbacks.navigateDownload(br.id);
    });
    const meta = el('div', 'min-w-0');
    meta.append(
      el('div', 'truncate text-[13.5px] font-bold text-[var(--gn-text)] group-hover:text-[var(--gn-brand)]', br.name),
      el('div', 'truncate text-[11px] text-[var(--gn-text-muted)]', br.tag),
    );
    btn.append(createBrowserIcon(br.id, 26, 'shrink-0'), meta);
    browserGrid.appendChild(btn);
  }
  browserInner.appendChild(browserGrid);
  browserSec.appendChild(browserInner);
  root.appendChild(browserSec);

  // =========================================================================
  // 4. HOW IT WORKS: INTERACTIVE 3-LEVEL RADAR ("3 MỨC CẢNH BÁO")
  // =========================================================================
  const radarSec = el('section', 'scroll-mt-16 py-16 sm:py-20 px-4 sm:px-6 lg:px-8');
  radarSec.id = 'how-it-works';
  const radarInner = el('div', 'mx-auto max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center');

  let activeLevel: AlertLevelId = 'danger';

  const radarCol = el('div', 'lg:col-span-6 flex justify-center');
  const radarBox = el(
    'div',
    'gn-radar-stage flex items-center justify-center w-[310px] h-[310px] sm:w-[360px] sm:h-[360px] rounded-full bg-[var(--gn-surface)] border border-[var(--gn-border)] shadow-[var(--gn-card-shadow)]',
  );
  const ring1 = el('div', 'gn-radar-ring w-[248px] h-[248px] sm:w-[292px] sm:h-[292px]');
  const ring2 = el('div', 'gn-radar-ring w-[166px] h-[166px] sm:w-[196px] sm:h-[196px]');

  const radarBadgeTop = el(
    'div',
    'absolute top-3.5 rounded-full bg-[var(--gn-surface-muted)] px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-wider text-[var(--gn-text-secondary)]',
    copy.howItWorks.radarLabel,
  );

  // Center shield hub
  const centerHub = el('div', 'relative z-10 flex flex-col items-center text-center');
  const samplePill = el(
    'div',
    'mb-2 rounded-md bg-[#0d2a31] px-2.5 py-1 font-mono text-[11px] font-semibold text-white',
    copy.howItWorks.levels[activeLevel].domainSample,
  );
  const shieldCircle = el(
    'div',
    'flex h-18 w-18 items-center justify-center rounded-full border-4 border-[var(--gn-surface)] bg-[var(--gn-danger-soft)] text-[var(--gn-danger)] shadow-sm transition-colors',
  );
  const shieldIconSlot = el('span', 'inline-flex');
  shieldIconSlot.appendChild(createIcon('shieldAlert', 28));
  shieldCircle.appendChild(shieldIconSlot);
  centerHub.append(samplePill, shieldCircle);

  // Symmetrical triangle positioning for the 3 nodes
  const nodeConfigs: Array<{
    id: AlertLevelId;
    posClass: string;
    icon: Parameters<typeof createIcon>[0];
    baseColor: string;
    ringColor: string;
  }> = [
    {
      id: 'safe',
      posClass: 'top-[22%] left-3 sm:left-4',
      icon: 'shieldCheck',
      baseColor: 'bg-[#169b48] text-white',
      ringColor: 'ring-4 ring-emerald-500/25',
    },
    {
      id: 'warning',
      posClass: 'top-[22%] right-3 sm:right-4',
      icon: 'alertTriangle',
      baseColor: 'bg-[#d97706] text-white',
      ringColor: 'ring-4 ring-amber-500/30',
    },
    {
      id: 'danger',
      posClass: 'bottom-4 left-1/2 -translate-x-1/2',
      icon: 'shieldAlert',
      baseColor: 'bg-[#d70015] text-white',
      ringColor: 'ring-4 ring-red-500/25',
    },
  ];

  const detailCol = el('div', 'lg:col-span-6 space-y-5');
  const howEyebrow = el(
    'div',
    'text-[12px] font-bold uppercase tracking-widest text-[var(--gn-text-secondary)]',
    copy.howItWorks.eyebrow,
  );
  const howTitle = el('h2', 'text-[30px] sm:text-[38px] font-extrabold leading-tight uppercase');
  howTitle.append(
    el('span', 'block text-[var(--gn-text)]', copy.howItWorks.titleLead),
    el('span', 'block text-[var(--gn-brand)]', copy.howItWorks.titleAccent),
  );
  const howDesc = el('p', 'text-[15px] leading-relaxed text-[var(--gn-text-secondary)]', copy.howItWorks.desc);

  const levelTabs = el('div', 'inline-flex flex-wrap gap-2');
  const levelCard = el(
    'div',
    'rounded-2xl border border-[var(--gn-border)] bg-[var(--gn-surface)] p-5 shadow-xs space-y-2.5',
  );
  const cardTop = el('div', 'flex flex-wrap items-center justify-between gap-2');
  const cardBadge = el('span', 'rounded-full px-3 py-1 text-[11.5px] font-bold');
  const cardDomain = el('span', 'font-mono text-[12px] text-[var(--gn-text-muted)]');
  cardTop.append(cardBadge, cardDomain);
  const cardHeadline = el('h3', 'text-[16.5px] font-bold text-[var(--gn-text)]');
  const cardDetail = el('p', 'text-[13.5px] leading-relaxed text-[var(--gn-text-secondary)]');
  const cardAction = el('div', 'pt-1 text-[12.5px] font-semibold');
  levelCard.append(cardTop, cardHeadline, cardDetail, cardAction);

  const nodeButtons = new Map<AlertLevelId, HTMLButtonElement>();
  const tabButtons = new Map<AlertLevelId, HTMLButtonElement>();

  function syncRadarState(next: AlertLevelId): void {
    activeLevel = next;
    const data = copy.howItWorks.levels[next];
    samplePill.textContent = data.domainSample;
    cardDomain.textContent = data.domainSample;
    cardHeadline.textContent = data.headline;
    cardDetail.textContent = data.detail;
    cardAction.textContent = data.actionLabel;

    if (next === 'safe') {
      shieldCircle.className =
        'flex h-18 w-18 items-center justify-center rounded-full border-4 border-[var(--gn-surface)] bg-[var(--gn-brand-soft)] text-[var(--gn-brand)] shadow-sm transition-colors';
      shieldIconSlot.replaceChildren(createIcon('shieldCheck', 28));
      cardBadge.className = 'rounded-full bg-[var(--gn-brand-soft)] px-3 py-1 text-[11.5px] font-bold text-[var(--gn-brand)]';
      cardAction.className = 'pt-1 text-[12.5px] font-semibold text-[var(--gn-brand)]';
    } else if (next === 'warning') {
      shieldCircle.className =
        'flex h-18 w-18 items-center justify-center rounded-full border-4 border-[var(--gn-surface)] bg-[var(--gn-warning-soft)] text-[var(--gn-warning)] shadow-sm transition-colors';
      shieldIconSlot.replaceChildren(createIcon('alertTriangle', 28));
      cardBadge.className = 'rounded-full bg-[var(--gn-warning-soft)] px-3 py-1 text-[11.5px] font-bold text-amber-700 dark:text-amber-300';
      cardAction.className = 'pt-1 text-[12.5px] font-semibold text-amber-700 dark:text-amber-300';
    } else {
      shieldCircle.className =
        'flex h-18 w-18 items-center justify-center rounded-full border-4 border-[var(--gn-surface)] bg-[var(--gn-danger-soft)] text-[var(--gn-danger)] shadow-sm transition-colors';
      shieldIconSlot.replaceChildren(createIcon('shieldAlert', 28));
      cardBadge.className = 'rounded-full bg-[var(--gn-danger-soft)] px-3 py-1 text-[11.5px] font-bold text-[var(--gn-danger)]';
      cardAction.className = 'pt-1 text-[12.5px] font-semibold text-[var(--gn-danger)]';
    }
    cardBadge.textContent = data.badge;

    for (const cfg of nodeConfigs) {
      const nb = nodeButtons.get(cfg.id);
      if (nb) {
        const isSelected = cfg.id === next;
        nb.setAttribute('aria-pressed', String(isSelected));
        nb.className = `absolute ${cfg.posClass} z-10 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-bold shadow-sm cursor-pointer transition-all whitespace-nowrap ${cfg.baseColor} ${
          isSelected ? cfg.ringColor : 'opacity-85 hover:opacity-100'
        }`;
      }
      const tb = tabButtons.get(cfg.id);
      if (tb) {
        const isSelected = cfg.id === next;
        tb.setAttribute('aria-pressed', String(isSelected));
        tb.className = isSelected
          ? 'rounded-lg bg-[#0d2a31] px-3 py-1.5 text-[12.5px] font-bold text-white cursor-pointer transition-colors'
          : 'rounded-lg border border-[var(--gn-border)] bg-[var(--gn-surface)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--gn-text-secondary)] hover:text-[var(--gn-text)] cursor-pointer transition-colors';
      }
    }
  }

  for (const cfg of nodeConfigs) {
    const btn = el('button', '');
    btn.type = 'button';
    btn.append(createIcon(cfg.icon, 13), el('span', '', copy.howItWorks.levels[cfg.id].label));
    btn.addEventListener('click', () => syncRadarState(cfg.id));
    nodeButtons.set(cfg.id, btn);
    radarBox.appendChild(btn);

    const tBtn = el('button', '', copy.howItWorks.levels[cfg.id].label);
    tBtn.type = 'button';
    tBtn.addEventListener('click', () => syncRadarState(cfg.id));
    tabButtons.set(cfg.id, tBtn);
    levelTabs.appendChild(tBtn);
  }

  radarBox.append(ring1, ring2, radarBadgeTop, centerHub);
  radarCol.appendChild(radarBox);

  const howCta = el(
    'a',
    'inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--gn-brand)] px-5 text-[14px] font-bold text-white hover:bg-[var(--gn-brand-hover)] transition-colors no-underline',
  );
  howCta.href = '#/download';
  howCta.append(el('span', '', copy.howItWorks.cta), createIcon('arrowRight', 15));
  howCta.addEventListener('click', (e) => {
    e.preventDefault();
    callbacks.navigateDownload('chrome');
  });

  syncRadarState('danger');
  detailCol.append(howEyebrow, howTitle, howDesc, levelTabs, levelCard, howCta);
  radarInner.append(radarCol, detailCol);
  radarSec.appendChild(radarInner);
  root.appendChild(radarSec);

  // =========================================================================
  // 5. 6-SLIDE FEATURE CAROUSEL + 3x2 PILLAR CARDS ("6 LỚP PHÒNG VỆ")
  // =========================================================================
  const showcaseSec = el(
    'section',
    'scroll-mt-16 bg-[var(--gn-bg-subtle)] py-16 sm:py-20 px-4 sm:px-6 lg:px-8 border-t border-[var(--gn-border)]',
  );
  showcaseSec.id = 'showcase';
  const showcaseInner = el('div', 'mx-auto max-w-6xl');

  const showHead = el('div', 'text-center max-w-2xl mx-auto');
  showHead.append(
    el('div', 'text-[12px] font-bold uppercase tracking-widest text-[var(--gn-text-secondary)]', copy.showcase.eyebrow),
  );
  const showH2 = el('h2', 'mt-2 text-[30px] sm:text-[38px] font-extrabold leading-tight uppercase');
  showH2.append(
    el('span', 'block text-[var(--gn-text)]', copy.showcase.titleLead),
    el('span', 'block text-[var(--gn-brand)]', copy.showcase.titleAccent),
  );
  showHead.appendChild(showH2);

  // Accessible Carousel Container
  const carouselRegion = el('div', 'mt-10 relative mx-auto max-w-4xl');
  carouselRegion.setAttribute('role', 'region');
  carouselRegion.setAttribute('aria-roledescription', 'carousel');
  carouselRegion.setAttribute('aria-label', copy.showcase.carouselLabel);

  const browserFrame = el(
    'div',
    'relative rounded-2xl border border-[var(--gn-border-strong)] bg-[var(--gn-surface)] shadow-[var(--gn-card-shadow)] overflow-hidden',
  );
  const frameBar = el(
    'div',
    'flex items-center justify-between gap-3 border-b border-[var(--gn-border)] bg-[var(--gn-bg)] px-4 py-2.5',
  );
  const winDots = el('div', 'flex items-center gap-1.5');
  winDots.append(
    el('span', 'h-2.5 w-2.5 rounded-full bg-red-400/75'),
    el('span', 'h-2.5 w-2.5 rounded-full bg-amber-400/75'),
    el('span', 'h-2.5 w-2.5 rounded-full bg-emerald-500/75'),
  );
  const slideTabLabel = el(
    'span',
    'text-[12.5px] font-semibold text-[var(--gn-text-secondary)] truncate',
    copy.showcase.slides[0]?.tabTitle ?? '',
  );
  const frameControls = el('div', 'flex items-center gap-1.5');

  const prevBtn = el(
    'button',
    'inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--gn-border)] bg-[var(--gn-surface)] text-[var(--gn-text)] hover:bg-[var(--gn-surface-muted)] cursor-pointer transition-colors',
  );
  prevBtn.type = 'button';
  prevBtn.setAttribute('aria-label', copy.showcase.prevSlide);
  prevBtn.appendChild(createIcon('arrowLeft', 15));

  const nextBtn = el(
    'button',
    'inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--gn-border)] bg-[var(--gn-surface)] text-[var(--gn-text)] hover:bg-[var(--gn-surface-muted)] cursor-pointer transition-colors',
  );
  nextBtn.type = 'button';
  nextBtn.setAttribute('aria-label', copy.showcase.nextSlide);
  nextBtn.appendChild(createIcon('arrowRight', 15));

  frameControls.append(prevBtn, nextBtn);
  frameBar.append(winDots, slideTabLabel, frameControls);

  const track = el('div', 'gn-carousel-track');
  track.tabIndex = 0;
  track.setAttribute('role', 'group');
  track.setAttribute('aria-label', copy.showcase.carouselLabel);

  const totalSlides = copy.showcase.slides.length;
  const slideElements: HTMLElement[] = [];

  copy.showcase.slides.forEach((slide, idx) => {
    const slideEl = el('div', 'gn-carousel-slide p-5 sm:p-8 bg-[var(--gn-bg-subtle)] flex items-center');
    slideEl.setAttribute('role', 'group');
    slideEl.setAttribute('aria-roledescription', 'slide');
    slideEl.setAttribute(
      'aria-label',
      copy.showcase.slideOf.replace('{n}', String(idx + 1)).replace('{total}', String(totalSlides)),
    );

    const card = el(
      'div',
      'mx-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--gn-border)] bg-[var(--gn-surface)] shadow-xs',
    );
    const top = el(
      'div',
      'flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 bg-[#0d2a31] px-5 py-3.5 text-white',
    );
    const brandChip = el('div', 'flex items-center gap-2');
    const ic = el('img', 'h-5 w-5 rounded-md shrink-0');
    ic.src = '/icons/icon32.png';
    ic.alt = 'GuardNet';
    brandChip.append(ic, el('span', 'text-[14px] font-bold text-white', 'GuardNet'));

    const isAlertSlide = slide.id === 'blocked' || slide.id === 'runtime' || slide.id === 'downloads';
    const badgeCls = isAlertSlide
      ? 'inline-flex items-center gap-1.5 rounded-full border border-red-400/30 bg-red-500/15 px-3 py-1 text-[11.5px] font-bold text-red-200 tabular'
      : 'inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-[11.5px] font-bold text-emerald-200 tabular';

    const rightChips = el('div', 'flex flex-wrap items-center gap-2');
    rightChips.append(
      el('span', 'rounded-md border border-white/15 bg-white/[0.08] px-2.5 py-0.5 font-mono text-[11.5px] text-slate-200', slide.domain),
      el('span', badgeCls, slide.badge),
    );
    top.append(brandChip, rightChips);

    const cardBody = el('div', 'p-5 sm:p-6 space-y-4');
    const heading = el('h3', 'text-[18px] sm:text-[20px] font-bold text-[var(--gn-text)]', slide.heading);
    const desc = el('p', 'text-[14px] leading-relaxed text-[var(--gn-text-secondary)]', slide.description);

    const bullets = el('div', 'space-y-2');
    for (const b of slide.bullets) {
      const row = el('div', 'flex items-start gap-2.5 rounded-xl bg-[var(--gn-bg)] px-3.5 py-2.5 text-[13.5px] text-[var(--gn-text)]');
      row.append(
        createIcon(
          isAlertSlide ? 'shieldAlert' : 'shieldCheck',
          15,
          isAlertSlide ? 'mt-0.5 shrink-0 text-[var(--gn-danger)]' : 'mt-0.5 shrink-0 text-[var(--gn-brand)]',
        ),
        el('span', '', b),
      );
      bullets.appendChild(row);
    }

    cardBody.append(heading, desc, bullets);

    if (slide.categoryChips && slide.categoryChips.length > 0) {
      const chipGrid = el('div', 'grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-1');
      for (const ch of slide.categoryChips) {
        chipGrid.appendChild(
          el(
            'span',
            'rounded-lg border border-[var(--gn-border)] bg-[var(--gn-bg-subtle)] px-2.5 py-1.5 text-center text-[11.5px] font-semibold text-[var(--gn-text-secondary)]',
            ch,
          ),
        );
      }
      cardBody.appendChild(chipGrid);
    }

    const bottomRow = el('div', 'flex flex-wrap items-center justify-between gap-3 border-t border-[var(--gn-border)] pt-3');
    const actionWrap = el('div', 'flex flex-wrap items-center gap-2');
    actionWrap.appendChild(
      el(
        'span',
        'inline-flex items-center gap-1.5 rounded-lg bg-[var(--gn-brand)] px-3.5 py-1.5 text-[12.5px] font-bold text-white',
        slide.actionLabel,
      ),
    );
    if (slide.secondaryActionLabel) {
      actionWrap.appendChild(
        el(
          'span',
          'inline-flex items-center rounded-lg border border-[var(--gn-border-strong)] bg-[var(--gn-bg-subtle)] px-3 py-1.5 text-[12px] font-semibold text-[var(--gn-text-secondary)]',
          slide.secondaryActionLabel,
        ),
      );
    }
    bottomRow.append(actionWrap, el('span', 'text-[12px] text-[var(--gn-text-muted)]', slide.extraNote));
    cardBody.appendChild(bottomRow);
    card.append(top, cardBody);

    slideEl.appendChild(card);
    slideElements.push(slideEl);
    track.appendChild(slideEl);
  });

  browserFrame.append(frameBar, track);

  const statusLive = el('p', 'sr-only');
  statusLive.setAttribute('role', 'status');
  statusLive.setAttribute('aria-live', 'polite');

  const markersNav = el('nav', 'mt-4 flex items-center justify-center gap-1');
  markersNav.setAttribute('aria-label', copy.showcase.chooseSlide);

  const markerBtns: HTMLButtonElement[] = [];
  const pillarCards: HTMLButtonElement[] = [];
  let activeSlideIdx = 0;
  let pendingTargetIdx: number | null = null;
  let scrollRafPending = false;
  let scrollFallbackTimer: number | null = null;

  function updateMarkerUi(idx: number): void {
    activeSlideIdx = idx;
    const s = copy.showcase.slides[idx];
    if (s) slideTabLabel.textContent = s.tabTitle;
    markerBtns.forEach((btn, i) => {
      if (i === idx) btn.setAttribute('aria-current', 'true');
      else btn.removeAttribute('aria-current');
    });
    pillarCards.forEach((pCard, i) => {
      const cardSlide = copy.showcase.cards[i]?.slideIndex ?? -1;
      const active = cardSlide === idx;
      pCard.className = active
        ? 'text-left rounded-2xl border-2 border-[var(--gn-brand)] bg-[var(--gn-surface)] p-5 shadow-sm cursor-pointer transition-all'
        : 'text-left rounded-2xl border border-[var(--gn-border)] bg-[var(--gn-surface)] p-5 hover:border-[var(--gn-border-strong)] hover:shadow-xs cursor-pointer transition-all';
    });
  }

  function nearestSlideIndex(): number {
    const center = track.scrollLeft + track.clientWidth / 2;
    let bestIdx = 0;
    let bestDist = Infinity;
    slideElements.forEach((slideEl, i) => {
      const slideCenter = slideEl.offsetLeft + slideEl.offsetWidth / 2;
      const dist = Math.abs(slideCenter - center);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    });
    return bestIdx;
  }

  function goToSlide(targetIdx: number): void {
    const wrapped = ((targetIdx % totalSlides) + totalSlides) % totalSlides;
    const targetEl = slideElements[wrapped];
    if (!targetEl) return;
    pendingTargetIdx = wrapped;
    updateMarkerUi(wrapped);
    track.scrollTo({ left: targetEl.offsetLeft });
  }

  function handleScrollSettled(): void {
    const settledIdx = nearestSlideIndex();
    pendingTargetIdx = null;
    if (settledIdx !== activeSlideIdx) {
      updateMarkerUi(settledIdx);
    }
    statusLive.textContent = copy.showcase.slideOf
      .replace('{n}', String(settledIdx + 1))
      .replace('{total}', String(totalSlides));
  }

  copy.showcase.slides.forEach((s, idx) => {
    const m = el('button', 'gn-carousel-marker');
    m.type = 'button';
    m.setAttribute('aria-label', `${s.tabTitle} (${idx + 1}/${totalSlides})`);
    if (idx === 0) m.setAttribute('aria-current', 'true');
    m.appendChild(el('span', 'gn-carousel-marker-pill'));
    m.addEventListener('click', () => goToSlide(idx));
    markerBtns.push(m);
    markersNav.appendChild(m);
  });

  prevBtn.addEventListener('click', () => {
    const base = pendingTargetIdx ?? activeSlideIdx;
    goToSlide(base - 1);
  });

  nextBtn.addEventListener('click', () => {
    const base = pendingTargetIdx ?? activeSlideIdx;
    goToSlide(base + 1);
  });

  const supportsScrollEnd = 'onscrollend' in window;

  track.addEventListener('scroll', () => {
    if (pendingTargetIdx === null && !scrollRafPending) {
      scrollRafPending = true;
      requestAnimationFrame(() => {
        scrollRafPending = false;
        const near = nearestSlideIndex();
        if (near !== activeSlideIdx) updateMarkerUi(near);
      });
    }
    if (!supportsScrollEnd) {
      if (scrollFallbackTimer !== null) window.clearTimeout(scrollFallbackTimer);
      scrollFallbackTimer = window.setTimeout(handleScrollSettled, 130);
    }
  });

  if (supportsScrollEnd) {
    track.addEventListener('scrollend', handleScrollSettled);
  }

  carouselRegion.append(browserFrame, statusLive, markersNav);

  // Symmetrical 3x2 Pillar Card Grid matching all 6 slides
  const cardGrid = el('div', 'mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4');
  copy.showcase.cards.forEach((item, idx) => {
    const card = el('button', '');
    card.type = 'button';
    const iconWell = el(
      'div',
      'inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--gn-brand-soft)] text-[var(--gn-brand)]',
    );
    iconWell.appendChild(createIcon(item.icon, 19));
    card.append(
      iconWell,
      el('h3', 'mt-3.5 text-[15.5px] font-bold leading-snug text-[var(--gn-text)]', item.title),
      el('p', 'mt-1.5 text-[13.5px] leading-relaxed text-[var(--gn-text-secondary)]', item.body),
    );
    card.addEventListener('click', () => {
      goToSlide(item.slideIndex);
      carouselRegion.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    pillarCards[idx] = card;
    cardGrid.appendChild(card);
  });
  updateMarkerUi(0);

  showcaseInner.append(showHead, carouselRegion, cardGrid);
  showcaseSec.appendChild(showcaseInner);
  root.appendChild(showcaseSec);

  // =========================================================================
  // 6. DARK TEAL TRANSPARENCY & VERIFICATION BAND
  // =========================================================================
  const darkWrap = el('section', 'py-16 sm:py-20 px-4 sm:px-6 lg:px-8');
  const darkCard = el(
    'div',
    'mx-auto max-w-6xl rounded-2xl bg-[#0e2830] px-6 py-12 sm:px-10 sm:py-14 text-white shadow-xl border border-white/15',
  );

  const darkTop = el('div', 'grid grid-cols-1 lg:grid-cols-12 gap-10 items-center');
  const darkLeft = el('div', 'lg:col-span-8 space-y-4');
  darkLeft.append(
    el('div', 'text-[12px] font-bold uppercase tracking-widest text-emerald-300', copy.transparency.eyebrow),
  );
  const darkH2 = el('h2', 'text-[28px] sm:text-[36px] font-extrabold leading-tight uppercase');
  darkH2.append(
    el('span', 'block text-white', copy.transparency.titleLead),
    el('span', 'block text-[var(--gn-brand-bright)]', copy.transparency.titleAccent),
  );
  darkLeft.append(
    darkH2,
    el('p', 'text-[15px] leading-relaxed text-slate-300 max-w-2xl', copy.transparency.desc),
  );

  const metricsGrid = el('div', 'pt-2 grid grid-cols-2 sm:grid-cols-4 gap-3');
  for (const m of copy.transparency.metrics) {
    const mBox = el('div', 'rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-3');
    mBox.append(
      el('div', 'text-[19px] font-extrabold text-[var(--gn-brand-bright)] tabular', m.value),
      el('div', 'mt-0.5 text-[11.5px] leading-snug text-slate-300', m.label),
    );
    metricsGrid.appendChild(mBox);
  }

  const darkGhBtn = el(
    'a',
    'mt-2 inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--gn-brand)] px-5 text-[14px] font-bold text-white hover:bg-[var(--gn-brand-hover)] transition-colors no-underline',
  );
  darkGhBtn.href = GITHUB_REPO_URL;
  darkGhBtn.target = '_blank';
  darkGhBtn.rel = 'noreferrer';
  darkGhBtn.append(createIcon('github', 16), el('span', '', copy.transparency.githubCta));

  darkLeft.append(metricsGrid, darkGhBtn);

  const darkRight = el('div', 'lg:col-span-4 flex flex-col items-center text-center space-y-3');
  darkRight.append(
    createDonutChartSvg(copy.transparency.ringValue),
    el('div', 'text-[13.5px] font-semibold text-slate-200 max-w-[230px]', copy.transparency.ringLabel),
  );

  darkTop.append(darkLeft, darkRight);

  const darkDivider = el('div', 'my-10 border-t border-white/10');

  const darkBottom = el('div', 'text-center max-w-xl mx-auto space-y-4');
  const shieldGlow = el(
    'div',
    'mx-auto flex h-14 w-14 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06]',
  );
  const shieldImg = el('img', 'h-9 w-9 rounded-lg');
  shieldImg.src = '/icons/icon48.png';
  shieldImg.alt = 'GuardNet';
  shieldGlow.appendChild(shieldImg);

  const closingH3 = el('h3', 'text-[26px] sm:text-[32px] font-extrabold leading-tight uppercase');
  closingH3.append(
    el('span', 'block text-white', copy.transparency.closingLead),
    el('span', 'block text-[var(--gn-brand-bright)]', copy.transparency.closingAccent),
  );

  const closingBtns = el('div', 'pt-2 flex flex-wrap items-center justify-center gap-3');
  const closingDl = el(
    'a',
    'inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--gn-brand)] px-6 text-[14px] font-bold text-white hover:bg-[var(--gn-brand-hover)] transition-colors no-underline',
  );
  closingDl.href = '#/download/chrome';
  closingDl.append(createIcon('download', 16), el('span', '', copy.transparency.closingDownload));
  closingDl.addEventListener('click', (e) => {
    e.preventDefault();
    callbacks.navigateDownload('chrome');
  });

  const closingGuide = el(
    'a',
    'inline-flex h-11 items-center gap-2 rounded-xl border border-white/20 bg-white/[0.06] px-5 text-[14px] font-semibold text-white hover:bg-white/[0.12] transition-colors no-underline',
  );
  closingGuide.href = GITHUB_REPO_URL;
  closingGuide.target = '_blank';
  closingGuide.rel = 'noreferrer';
  closingGuide.append(createIcon('github', 16), el('span', '', copy.transparency.closingGuide));
  closingBtns.append(closingDl, closingGuide);

  darkBottom.append(
    shieldGlow,
    el('div', 'text-[11px] font-bold uppercase tracking-widest text-emerald-300', copy.transparency.closingEyebrow),
    closingH3,
    closingBtns,
  );

  darkCard.append(darkTop, darkDivider, darkBottom);
  darkWrap.appendChild(darkCard);
  root.appendChild(darkWrap);

  // =========================================================================
  // 7. NATIVE FAQ ACCORDION + "XEM THÊM" STRIP
  // =========================================================================
  const faqSec = el('section', 'scroll-mt-16 pb-16 pt-2 px-4 sm:px-6 lg:px-8');
  faqSec.id = 'faq';
  const faqInner = el('div', 'mx-auto max-w-3xl');
  const faqHeading = el('h2', 'text-[26px] sm:text-[32px] font-extrabold text-center text-[var(--gn-text)]');
  faqHeading.id = 'faq-heading';
  faqHeading.textContent = copy.faq.heading;
  faqInner.appendChild(faqHeading);

  const accordion = el(
    'div',
    'gn-accordion mt-8 divide-y divide-[var(--gn-border)] rounded-2xl border border-[var(--gn-border)] bg-[var(--gn-surface)] shadow-xs overflow-hidden',
  );
  accordion.setAttribute('aria-labelledby', 'faq-heading');

  copy.faq.items.forEach((item, idx) => {
    const details = el('details', 'group');
    if (idx === 0) details.open = true;

    const summary = el(
      'summary',
      'flex items-center justify-between gap-4 px-6 py-4 text-[15px] font-bold text-[var(--gn-text)] hover:bg-[var(--gn-bg-subtle)] transition-colors',
    );
    summary.append(
      el('span', '', item.q),
      createIcon('chevronDown', 18, 'gn-accordion-chevron shrink-0 text-[var(--gn-text-muted)]'),
    );

    const answer = el(
      'div',
      'px-6 pb-5 pt-0 text-[14px] leading-relaxed text-[var(--gn-text-secondary)]',
      item.a,
    );
    details.append(summary, answer);
    accordion.appendChild(details);
  });

  faqInner.appendChild(accordion);
  faqSec.appendChild(faqInner);
  root.appendChild(faqSec);

  // "Xem Thêm" Quick Links Strip
  const quickSec = el(
    'section',
    'border-t border-[var(--gn-border)] bg-[var(--gn-surface)] py-10 px-4 sm:px-6 lg:px-8',
  );
  const quickInner = el('div', 'mx-auto max-w-6xl text-center');
  quickInner.appendChild(
    el('h2', 'text-[19px] font-extrabold text-[var(--gn-text)]', copy.quickLinks.heading),
  );
  const quickRow = el('div', 'mx-auto mt-5 grid max-w-5xl grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3');
  for (const item of copy.quickLinks.items) {
    const a = el(
      'a',
      'flex h-11 items-center justify-between gap-3 rounded-xl bg-[#0d2a31] px-4 text-[13.5px] font-semibold text-white hover:bg-[#123640] transition-colors no-underline',
    );
    if (item.action === 'download') {
      a.href = '#/download';
      a.addEventListener('click', (e) => {
        e.preventDefault();
        callbacks.navigateDownload('chrome');
      });
    } else {
      a.href =
        item.action === 'releases'
          ? GITHUB_RELEASES_PAGE_URL
          : item.action === 'security'
            ? GITHUB_SECURITY_URL
            : GITHUB_LICENSE_URL;
      a.target = '_blank';
      a.rel = 'noreferrer';
    }
    const left = el('span', 'flex items-center gap-2');
    left.append(createIcon(item.icon, 15, 'text-emerald-300'), el('span', '', item.label));
    a.append(left, createIcon('arrowRight', 14, 'text-slate-300'));
    quickRow.appendChild(a);
  }
  quickInner.appendChild(quickRow);
  quickSec.appendChild(quickInner);
  root.appendChild(quickSec);

  return { element: root, cleanup };
}

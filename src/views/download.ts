import {
  DISCORD_INVITE_URL,
  GITHUB_ISSUES_URL,
  GITHUB_RELEASES_PAGE_URL,
  GITHUB_REPO_URL,
  GITHUB_SECURITY_URL,
} from '../config';
import { copyText, el } from '../dom';
import { COPY } from '../i18n';
import { createBrowserIcon, createIcon } from '../icons';
import type { AppCallbacks, BrowserId, GuideTopicId, InstallMode, Lang, ReleaseInfo } from '../types';

const TOPIC_ORDER: GuideTopicId[] = [
  'chrome',
  'firefox',
  'edge',
  'coccoc',
  'brave',
  'arc',
  'update',
  'pin',
];

function isBrowserId(id: GuideTopicId): id is BrowserId {
  return (
    id === 'chrome' ||
    id === 'firefox' ||
    id === 'edge' ||
    id === 'coccoc' ||
    id === 'brave' ||
    id === 'arc'
  );
}

function createTopicIcon(id: GuideTopicId, active: boolean): HTMLElement | SVGSVGElement {
  if (isBrowserId(id)) {
    return createBrowserIcon(id, 22);
  }
  const color = active ? 'text-white' : 'text-[var(--gn-brand)]';
  return createIcon(id === 'update' ? 'refresh' : 'lock', 19, color);
}

function buildTimelineCard(title: string, steps: string[]): HTMLElement {
  const card = el(
    'div',
    'rounded-2xl border border-[var(--gn-border)] bg-[var(--gn-surface)] p-6 shadow-xs',
  );
  card.appendChild(el('h3', 'text-[16px] font-bold text-[var(--gn-text)]', title));

  const list = el('ol', 'mt-5 space-y-4 list-none p-0 m-0');
  steps.forEach((step, idx) => {
    const li = el('li', 'gn-step-row flex items-start gap-3.5');
    const num = el(
      'span',
      'relative z-10 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0d2a31] text-[13px] font-extrabold text-white tabular shadow-xs',
      String(idx + 1),
    );
    const body = el('p', 'pt-1 text-[14px] leading-relaxed text-[var(--gn-text)] m-0', step);
    li.append(num, body);
    list.appendChild(li);
  });

  card.appendChild(list);
  return card;
}

export function renderDownloadView(
  lang: Lang,
  initialTopic: GuideTopicId,
  releaseInfo: ReleaseInfo,
  callbacks: AppCallbacks,
): HTMLElement {
  const copy = COPY[lang].downloadPage;
  let activeTopic: GuideTopicId = initialTopic;
  let activeMode: InstallMode = 'fresh';

  const root = el('div', 'bg-[var(--gn-bg)] py-10 sm:py-14 px-4 sm:px-6 lg:px-8');
  const container = el('div', 'mx-auto max-w-6xl');

  // Top Back Link + Centered Header (ChongLuaDao Download Page)
  const topNav = el('div', 'mb-6');
  const backLink = el(
    'a',
    'inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[var(--gn-text-secondary)] hover:text-[var(--gn-brand)] transition-colors no-underline',
  );
  backLink.href = '#/';
  backLink.append(createIcon('arrowLeft', 15), el('span', '', copy.backHome));
  backLink.addEventListener('click', (e) => {
    e.preventDefault();
    callbacks.navigateHome();
  });
  topNav.appendChild(backLink);

  const head = el('div', 'text-center max-w-2xl mx-auto');
  head.append(
    el('h1', 'text-[28px] sm:text-[36px] font-extrabold tracking-tight text-[var(--gn-text)]', copy.title),
    el('p', 'mt-2 text-[15px] leading-relaxed text-[var(--gn-text-secondary)]', copy.subtitle),
  );

  // Compact Live Download Bar
  const dlBanner = el(
    'div',
    'mt-7 rounded-2xl border border-white/15 bg-[#0d2a31] p-5 text-white shadow-lg flex flex-col md:flex-row md:items-center md:justify-between gap-4',
  );
  const dlMeta = el('div', 'flex items-center gap-3.5');
  const dlIcon = el('img', 'h-11 w-11 rounded-xl shrink-0');
  dlIcon.src = '/icons/icon48.png';
  dlIcon.alt = 'GuardNet';
  const dlText = el('div');
  const dlTitleEl = el('div', 'text-[15px] font-bold text-white');
  const dlMetaEl = el('div', 'mt-0.5 text-[12.5px] text-slate-300');
  dlText.append(dlTitleEl, dlMetaEl);
  dlMeta.append(dlIcon, dlText);

  const dlBtns = el('div', 'flex flex-wrap items-center gap-2.5 shrink-0');
  const dlZip = el(
    'a',
    'inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--gn-brand)] px-4.5 text-[13.5px] font-bold text-white hover:bg-[var(--gn-brand-hover)] transition-colors no-underline',
  );
  dlZip.href = releaseInfo.downloadUrl;
  dlZip.target = '_blank';
  dlZip.rel = 'noreferrer';
  const dlZipLabel = el('span', '', copy.downloadBtn);
  dlZip.append(createIcon('download', 15), dlZipLabel);

  const relLink = el(
    'a',
    'inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.06] px-3.5 text-[13px] font-semibold text-slate-100 hover:bg-white/[0.14] transition-colors no-underline',
  );
  relLink.href = GITHUB_RELEASES_PAGE_URL;
  relLink.target = '_blank';
  relLink.rel = 'noreferrer';
  relLink.append(el('span', '', copy.releaseLink), createIcon('externalLink', 13));

  dlBtns.append(dlZip, relLink);
  dlBanner.append(dlMeta, dlBtns);

  // 2-Column Master-Detail Layout (Sidebar + Guide Content)
  const layoutGrid = el('div', 'mt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start');

  // Left Sidebar Card
  const sidebarCol = el('aside', 'lg:col-span-4');
  const sidebarCard = el(
    'div',
    'rounded-2xl border border-[var(--gn-border)] bg-[var(--gn-surface)] p-3.5 shadow-xs',
  );
  sidebarCard.appendChild(
    el('div', 'px-2 pb-2.5 text-[12px] font-semibold text-[var(--gn-text-muted)]', copy.sidebarTitle),
  );

  const tabList = el(
    'div',
    'gn-no-scrollbar flex lg:flex-col gap-1.5 overflow-x-auto pb-1 lg:pb-0',
  );
  tabList.setAttribute('role', 'tablist');
  tabList.setAttribute('aria-orientation', 'vertical');
  tabList.setAttribute('aria-label', copy.sidebarLabel);

  const sidebarButtons = new Map<GuideTopicId, HTMLButtonElement>();
  const detailCol = el('div', 'lg:col-span-8 space-y-5');
  detailCol.setAttribute('role', 'tabpanel');

  function renderDetailPanel(): void {
    const topic = copy.topics[activeTopic];
    detailCol.setAttribute('aria-labelledby', `guide-tab-${activeTopic}`);
    detailCol.replaceChildren();

    // Topic Header
    const topicHead = el('div', 'flex items-center gap-3');
    const topicIconBox = el(
      'div',
      'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--gn-border)] bg-[var(--gn-surface)] shadow-xs',
    );
    topicIconBox.appendChild(createTopicIcon(activeTopic, false));
    const topicTitleCol = el('div');
    topicTitleCol.append(
      el('h2', 'text-[22px] font-extrabold text-[var(--gn-text)] leading-tight', topic.label),
      el('p', 'mt-0.5 text-[13.5px] text-[var(--gn-text-secondary)]', topic.shortDesc),
    );
    topicHead.append(topicIconBox, topicTitleCol);
    detailCol.appendChild(topicHead);

    // Callout Box (ChongLuaDao soft ice-mint/slate panel)
    const calloutBox = el(
      'div',
      'rounded-2xl bg-[var(--gn-surface-muted)] border border-[var(--gn-border)] px-5 py-4 text-[14px] leading-relaxed text-[var(--gn-text)]',
      topic.callout,
    );
    detailCol.appendChild(calloutBox);

    // Copyable Browser Extensions URL Bar
    if (topic.extensionUrl) {
      const urlRow = el(
        'div',
        'flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--gn-border)] bg-[var(--gn-surface)] px-4 py-3',
      );
      const urlLeft = el('div', 'flex flex-wrap items-center gap-2');
      urlLeft.append(
        el('span', 'text-[12.5px] font-medium text-[var(--gn-text-secondary)]', copy.extensionsUrlLabel),
        el(
          'code',
          'rounded-md bg-[var(--gn-bg)] px-2.5 py-1 font-mono text-[13px] font-bold text-[var(--gn-brand)]',
          topic.extensionUrl,
        ),
      );

      const copyBtn = el(
        'button',
        'inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--gn-border-strong)] bg-[var(--gn-bg-subtle)] px-3 text-[12.5px] font-semibold text-[var(--gn-text)] hover:border-[var(--gn-brand)] cursor-pointer transition-colors',
      );
      copyBtn.type = 'button';
      const copyIconSlot = el('span', 'inline-flex');
      copyIconSlot.appendChild(createIcon('copy', 13));
      const copyLabel = el('span', '', copy.copyBtn);
      copyBtn.append(copyIconSlot, copyLabel);

      let resetTimer: number | null = null;
      const extUrl = topic.extensionUrl;
      copyBtn.addEventListener('click', () => {
        void copyText(extUrl).then((ok) => {
          if (!ok) return;
          copyIconSlot.replaceChildren(createIcon('check', 13, 'text-[var(--gn-brand)]'));
          copyLabel.textContent = copy.copiedBtn;
          if (resetTimer !== null) window.clearTimeout(resetTimer);
          resetTimer = window.setTimeout(() => {
            copyIconSlot.replaceChildren(createIcon('copy', 13));
            copyLabel.textContent = copy.copyBtn;
          }, 2000);
        });
      });

      urlRow.append(urlLeft, copyBtn);
      detailCol.appendChild(urlRow);
    }

    // Sub-mode Pill Switcher ("Cài đặt lần đầu" / "Cập nhật bản mới")
    const hasUpdateSteps = Array.isArray(topic.updateSteps) && topic.updateSteps.length > 0;
    if (hasUpdateSteps) {
      const modeRow = el('div', 'flex flex-wrap items-center gap-2');
      (['fresh', 'update'] as InstallMode[]).forEach((mode) => {
        const selected = activeMode === mode;
        const pill = el(
          'button',
          selected
            ? 'inline-flex h-9 items-center gap-2 rounded-xl bg-[#0d2a31] px-4 text-[13px] font-bold text-white shadow-xs cursor-pointer transition-colors'
            : 'inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--gn-border)] bg-[var(--gn-surface)] px-4 text-[13px] font-semibold text-[var(--gn-text-secondary)] hover:text-[var(--gn-text)] cursor-pointer transition-colors',
        );
        pill.type = 'button';
        pill.setAttribute('aria-pressed', String(selected));
        pill.append(
          createIcon(mode === 'fresh' ? 'download' : 'refresh', 14, selected ? 'text-emerald-300' : ''),
          el('span', '', copy.modeTabs[mode]),
        );
        pill.addEventListener('click', () => {
          activeMode = mode;
          renderDetailPanel();
        });
        modeRow.appendChild(pill);
      });
      detailCol.appendChild(modeRow);
    }

    // Steps Timeline Card
    const showUpdate = hasUpdateSteps && activeMode === 'update' && topic.updateSteps && topic.updateTitle;
    const stepsTitle = showUpdate ? topic.updateTitle! : topic.freshTitle;
    const stepsList = showUpdate ? topic.updateSteps! : topic.freshSteps;
    detailCol.appendChild(buildTimelineCard(stepsTitle, stepsList));

    // Second White Card: Recommended Post-Install Steps
    detailCol.appendChild(buildTimelineCard(topic.tipsTitle, topic.tipsSteps));
  }

  function syncDownloadBanner(): void {
    const isFf = activeTopic === 'firefox';
    const cardTitle = isFf ? copy.downloadCardTitleFirefox : copy.downloadCardTitle;
    const cardMeta = isFf ? copy.downloadCardMetaFirefox : copy.downloadCardMeta;
    const sizeLabel = isFf ? releaseInfo.firefoxSizeLabel : releaseInfo.sizeLabel;
    dlTitleEl.textContent = releaseInfo.liveLoaded
      ? `${cardTitle} · ${releaseInfo.version}${sizeLabel ? ` (${sizeLabel})` : ''}`
      : `${cardTitle} · ${releaseInfo.version}`;
    dlMetaEl.textContent = cardMeta;
    dlZip.href = isFf ? releaseInfo.firefoxDownloadUrl : releaseInfo.downloadUrl;
    dlZipLabel.textContent = isFf ? copy.downloadBtnFirefox : copy.downloadBtn;
  }

  function selectTopic(id: GuideTopicId, updateHash = true): void {
    activeTopic = id;
    activeMode = 'fresh';
    if (updateHash) {
      window.history.replaceState(null, '', `#/download/${id}`);
    }
    for (const topicId of TOPIC_ORDER) {
      const btn = sidebarButtons.get(topicId);
      if (!btn) continue;
      const isSelected = topicId === id;
      btn.setAttribute('aria-selected', String(isSelected));
      btn.className = isSelected
        ? 'relative shrink-0 flex items-center gap-3 rounded-xl bg-[var(--gn-sidebar-active-bg)] px-3.5 py-2.5 text-left text-[13.5px] font-bold text-[var(--gn-sidebar-active-text)] shadow-xs cursor-pointer transition-colors'
        : 'relative shrink-0 flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[13.5px] font-medium text-[var(--gn-text)] hover:bg-[var(--gn-bg-subtle)] cursor-pointer transition-colors';

      const iconSlot = btn.querySelector('[data-icon-slot]');
      if (iconSlot) {
        iconSlot.replaceChildren(createTopicIcon(topicId, isSelected));
      }
    }
    syncDownloadBanner();
    renderDetailPanel();
  }

  TOPIC_ORDER.forEach((topicId, idx) => {
    const topicCopy = copy.topics[topicId];
    const btn = el('button', '');
    btn.type = 'button';
    btn.id = `guide-tab-${topicId}`;
    btn.setAttribute('role', 'tab');

    const iconSlot = el('span', 'inline-flex shrink-0');
    iconSlot.setAttribute('data-icon-slot', 'true');
    iconSlot.appendChild(createTopicIcon(topicId, topicId === activeTopic));

    btn.append(iconSlot, el('span', 'whitespace-nowrap', topicCopy.label));
    btn.addEventListener('click', () => selectTopic(topicId));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault();
        const nextId = TOPIC_ORDER[(idx + 1) % TOPIC_ORDER.length]!;
        selectTopic(nextId);
        sidebarButtons.get(nextId)?.focus();
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const prevId = TOPIC_ORDER[(idx - 1 + TOPIC_ORDER.length) % TOPIC_ORDER.length]!;
        selectTopic(prevId);
        sidebarButtons.get(prevId)?.focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        selectTopic(TOPIC_ORDER[0]!);
        sidebarButtons.get(TOPIC_ORDER[0]!)?.focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        const lastId = TOPIC_ORDER[TOPIC_ORDER.length - 1]!;
        selectTopic(lastId);
        sidebarButtons.get(lastId)?.focus();
      }
    });
    sidebarButtons.set(topicId, btn);
    tabList.appendChild(btn);
  });

  sidebarCard.appendChild(tabList);
  sidebarCol.appendChild(sidebarCard);
  layoutGrid.append(sidebarCol, detailCol);

  selectTopic(activeTopic, false);

  // Bottom Resources Strip
  const resourcesSec = el('div', 'mt-14 pt-8 border-t border-[var(--gn-border)] text-center');
  resourcesSec.appendChild(
    el('h2', 'text-[17px] font-bold text-[var(--gn-text)]', copy.resourcesTitle),
  );
  const resRow = el('div', 'mt-5 flex flex-wrap items-center justify-center gap-3');
  for (const res of copy.resources) {
    const href =
      res.action === 'discord'
        ? DISCORD_INVITE_URL
        : res.action === 'github'
          ? GITHUB_REPO_URL
          : res.action === 'releases'
            ? GITHUB_RELEASES_PAGE_URL
            : res.action === 'issues'
              ? GITHUB_ISSUES_URL
              : GITHUB_SECURITY_URL;
    const a = el(
      'a',
      'inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--gn-border)] bg-[var(--gn-surface)] px-4 text-[13px] font-semibold text-[var(--gn-text)] hover:border-[var(--gn-brand)] hover:text-[var(--gn-brand)] transition-colors no-underline shadow-xs',
    );
    a.href = href;
    a.target = '_blank';
    a.rel = 'noreferrer';
    a.append(createIcon(res.icon, 16), el('span', '', res.label));
    resRow.appendChild(a);
  }
  resourcesSec.appendChild(resRow);

  container.append(topNav, head, dlBanner, layoutGrid, resourcesSec);
  root.appendChild(container);
  return root;
}

import {
  DISCORD_INVITE_URL,
  GITHUB_ISSUES_URL,
  GITHUB_RELEASES_PAGE_URL,
  GITHUB_REPO_URL,
  GITHUB_SECURITY_URL,
} from '../config';
import { el } from '../dom';
import { COPY } from '../i18n';
import { createIcon, type IconName } from '../icons';
import type { AppCallbacks, Lang } from '../types';

export function renderFooter(lang: Lang, callbacks: AppCallbacks): HTMLElement {
  const copy = COPY[lang].footer;

  const footer = el('footer', 'bg-[#091d22] text-slate-200 border-t border-white/10');
  const container = el('div', 'mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-12 lg:py-14');

  const grid = el('div', 'grid grid-cols-1 gap-10 md:grid-cols-12');

  // Column 1: Brand + Social/Community Links + Tagline
  const col1 = el('div', 'md:col-span-4 space-y-4');
  const brandRow = el('div', 'flex items-center gap-3');
  const logo = el('img', 'h-9 w-9 rounded-lg');
  logo.src = '/icons/icon48.png';
  logo.alt = 'GuardNet';
  const brandTitle = el('div');
  brandTitle.append(
    el('div', 'text-[17px] font-extrabold tracking-tight text-white', 'GuardNet'),
    el('div', 'text-[11px] font-medium uppercase tracking-wider text-emerald-300', copy.brandSubtitle),
  );
  brandRow.append(logo, brandTitle);

  const iconLinks = el('div', 'flex items-center gap-2 pt-0.5');
  const socialItems: Array<{ icon: IconName; label: string; href: string }> = [
    { icon: 'discord', label: copy.socialLabels.discord, href: DISCORD_INVITE_URL },
    { icon: 'github', label: copy.socialLabels.github, href: GITHUB_REPO_URL },
    { icon: 'refresh', label: copy.socialLabels.releases, href: GITHUB_RELEASES_PAGE_URL },
    { icon: 'shieldCheck', label: copy.socialLabels.security, href: GITHUB_SECURITY_URL },
    { icon: 'bug', label: copy.socialLabels.issues, href: GITHUB_ISSUES_URL },
  ];
  for (const item of socialItems) {
    const a = el(
      'a',
      'inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.08] text-slate-200 hover:bg-[var(--gn-brand)] hover:text-white transition-colors',
    );
    a.href = item.href;
    a.target = '_blank';
    a.rel = 'noreferrer';
    a.setAttribute('aria-label', item.label);
    a.appendChild(createIcon(item.icon, 15));
    iconLinks.appendChild(a);
  }

  col1.append(
    brandRow,
    iconLinks,
    el('p', 'text-[13px] leading-relaxed text-slate-300', copy.tagline),
    el('p', 'text-[12px] text-slate-400', copy.projectNote),
  );

  // Column 2: Project Info
  const col2 = el('div', 'md:col-span-4 space-y-3');
  col2.appendChild(
    el('div', 'text-[11px] font-bold uppercase tracking-widest text-emerald-300/90', copy.colInfoTitle),
  );
  const infoList = el('div', 'space-y-3');
  for (const row of copy.colInfoRows) {
    const item = el('div', 'flex items-start gap-2.5 text-[13px]');
    const iconBox = el('span', 'mt-0.5 text-emerald-300 shrink-0');
    iconBox.appendChild(createIcon(row.icon, 15));
    const textCol = el('div');
    textCol.append(
      el('div', 'text-[10px] font-semibold uppercase tracking-wider text-slate-400', row.label),
      el('div', 'text-slate-100', row.value),
    );
    item.append(iconBox, textCol);
    infoList.appendChild(item);
  }
  col2.appendChild(infoList);

  // Column 3: Quick Navigation + Priority Discord / GitHub Report Card (clean flex gap spacing)
  const col3 = el('div', 'md:col-span-4 flex flex-col gap-5');

  const navSection = el('div', 'flex flex-col gap-3');
  navSection.appendChild(
    el('div', 'text-[11px] font-bold uppercase tracking-widest text-emerald-300/90', copy.quickNavTitle),
  );

  const navGrid = el('ul', 'grid grid-cols-2 gap-x-4 gap-y-2.5 list-none p-0');
  for (const linkItem of copy.quickNav) {
    const li = el('li');
    const a = el(
      'a',
      'inline-flex items-center gap-1.5 text-[13px] text-slate-300 hover:text-emerald-300 transition-colors no-underline',
      linkItem.label,
    );
    if (linkItem.target.type === 'download') {
      const topic = linkItem.target.topic;
      a.href = `#/download/${topic}`;
      a.addEventListener('click', (e) => {
        e.preventDefault();
        callbacks.navigateDownload(topic);
      });
    } else {
      const sec = linkItem.target.section;
      a.href = sec ? `#${sec}` : '#/';
      a.addEventListener('click', (e) => {
        e.preventDefault();
        callbacks.navigateHome(sec);
      });
    }
    li.appendChild(a);
    navGrid.appendChild(li);
  }
  navSection.appendChild(navGrid);

  const reportCard = el(
    'div',
    'rounded-xl border border-white/12 bg-white/[0.05] p-4 space-y-3',
  );
  const reportText = el('div', 'space-y-1');
  reportText.append(
    el('div', 'text-[13px] font-bold text-white leading-snug', copy.reportCard.title),
    el('p', 'text-[12px] leading-relaxed text-slate-300', copy.reportCard.desc),
  );

  const reportActions = el('div', 'flex flex-wrap items-center gap-2');
  const discordBtn = el(
    'a',
    'inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--gn-brand)] px-3 text-[12px] font-bold text-white hover:bg-[var(--gn-brand-hover)] transition-colors no-underline',
  );
  discordBtn.href = DISCORD_INVITE_URL;
  discordBtn.target = '_blank';
  discordBtn.rel = 'noreferrer';
  discordBtn.append(
    createIcon('discord', 14),
    el('span', '', copy.reportCard.ctaDiscord),
    createIcon('externalLink', 11),
  );

  const githubIssueBtn = el(
    'a',
    'inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3 text-[12px] font-semibold text-slate-200 hover:bg-white/[0.12] hover:text-white transition-colors no-underline',
  );
  githubIssueBtn.href = GITHUB_ISSUES_URL;
  githubIssueBtn.target = '_blank';
  githubIssueBtn.rel = 'noreferrer';
  githubIssueBtn.append(createIcon('bug', 13), el('span', '', copy.reportCard.ctaGithub));

  reportActions.append(discordBtn, githubIssueBtn);
  reportCard.append(reportText, reportActions);

  col3.append(navSection, reportCard);

  grid.append(col1, col2, col3);

  const bottomBar = el(
    'div',
    'mt-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-t border-white/10 pt-6 text-[12px] text-slate-400',
  );
  bottomBar.append(
    el('span', '', copy.copyright),
    el('span', '', copy.privacyNote),
  );

  container.append(grid, bottomBar);
  footer.appendChild(container);
  return footer;
}

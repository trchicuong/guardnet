import * as Tabs from '@radix-ui/react-tabs';
import {
  Ban,
  Dices,
  Gamepad2,
  type LucideIcon,
  Pill,
  Plus,
  Search,
  Share2,
  ShieldAlert,
  ShoppingBag,
  Trash2,
  Tv,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import categoriesData from '../../../../data/rulesets/categories.json';
import type { CategoryRule } from '../../../core/engine/types';
import { normalizeDomainInput, normalizeText } from '../../../core/text/normalizer';
import { sendMessage } from '../../../platform/messaging';
import type { ProtectedActionKey, StoredConfig } from '../../../platform/schemas';
import { Button } from '../../../ui/components/Button';
import { Card } from '../../../ui/components/Card';
import { Switch } from '../../../ui/components/Switch';
import { useI18n } from '../../../ui/i18n';

const categories = categoriesData as CategoryRule[];

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  adult: Ban,
  gambling: Dices,
  socialMedia: Share2,
  gaming: Gamepad2,
  streaming: Tv,
  shopping: ShoppingBag,
  violence: ShieldAlert,
  drugs: Pill,
};

export function BlockingSection({
  config,
  onConfigUpdate,
  onRunProtected,
}: {
  config: StoredConfig;
  onConfigUpdate: (cfg: StoredConfig) => void;
  onRunProtected: (actionKey: ProtectedActionKey | null, fn: () => Promise<void>) => Promise<void>;
}) {
  const { t } = useI18n();
  const [tab, setTab] = useState<'categories' | 'sites' | 'keywords'>('categories');
  const [siteListMode, setSiteListMode] = useState<'blacklist' | 'whitelist'>('blacklist');
  const [domainInput, setDomainInput] = useState('');
  const [keywordInput, setKeywordInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState<string | null>(null);

  const enabledCats = new Set(config.accessControl.blockedCategories);

  const handleCategoryToggle = (categoryId: string, enabled: boolean) => {
    void onRunProtected('editLists', async () => {
      const updated = await sendMessage('toggleBlockedCategory', { categoryId, enabled });
      onConfigUpdate(updated);
    });
  };

  const siteItems = useMemo(() => {
    const raw =
      siteListMode === 'blacklist'
        ? config.accessControl.blacklist
        : config.accessControl.whitelist;
    const q = searchQuery.trim().toLowerCase();
    return q ? raw.filter((item) => item.toLowerCase().includes(q)) : raw;
  }, [config.accessControl, searchQuery, siteListMode]);

  const keywordItems = useMemo(() => {
    const raw = config.accessControl.blockedKeywords;
    const q = searchQuery.trim().toLowerCase();
    return q ? raw.filter((item) => item.toLowerCase().includes(q)) : raw;
  }, [config.accessControl.blockedKeywords, searchQuery]);

  const handleAddSite = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const domain = normalizeDomainInput(domainInput);
    if (!domain) {
      setError(t.options.blocking.invalidDomain);
      return;
    }
    void onRunProtected('editLists', async () => {
      const updated =
        siteListMode === 'blacklist'
          ? await sendMessage('addBlacklistDomain', { domain })
          : await sendMessage('addWhitelistDomain', { domain });
      onConfigUpdate(updated);
      setDomainInput('');
    });
  };

  const handleRemoveSite = (domain: string) => {
    void onRunProtected('editLists', async () => {
      const updated =
        siteListMode === 'blacklist'
          ? await sendMessage('removeBlacklistDomain', { domain })
          : await sendMessage('removeWhitelistDomain', { domain });
      onConfigUpdate(updated);
    });
  };

  const handleAddKeyword = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleaned = normalizeText(keywordInput);
    if (cleaned.length < 3) {
      setError(t.options.blocking.invalidKeyword);
      return;
    }
    void onRunProtected('editLists', async () => {
      const updated = await sendMessage('addBlockedKeyword', { keyword: cleaned });
      onConfigUpdate(updated);
      setKeywordInput('');
    });
  };

  const handleRemoveKeyword = (keyword: string) => {
    void onRunProtected('editLists', async () => {
      const updated = await sendMessage('removeBlockedKeyword', { keyword });
      onConfigUpdate(updated);
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[24px] font-bold tracking-[-0.02em] leading-tight">
          {t.options.blocking.title}
        </h1>
        <p className="text-[14px] text-[var(--gn-text-secondary)] mt-1.5 leading-relaxed">
          {t.options.blocking.subtitle}
        </p>
      </div>

      <Card className="px-4 py-3 text-[13px] text-[var(--gn-text-secondary)] bg-[var(--gn-surface)] leading-relaxed">
        {t.options.blocking.priorityNote}
      </Card>

      <Tabs.Root
        value={tab}
        onValueChange={(v) => {
          setTab(v as typeof tab);
          setSearchQuery('');
          setError(null);
        }}
      >
        <Tabs.List className="inline-flex flex-wrap rounded-xl border border-[var(--gn-border)] bg-[var(--gn-surface-subtle)] p-1 gap-1">
          <Tabs.Trigger
            value="categories"
            className="px-3.5 py-1.5 text-[13px] font-medium rounded-[9px] cursor-pointer transition-all text-[var(--gn-text-secondary)] data-[state=active]:bg-[var(--gn-surface)] data-[state=active]:text-[var(--gn-text)] data-[state=active]:shadow-xs"
          >
            {t.options.blocking.categoriesTab} ({config.accessControl.blockedCategories.length})
          </Tabs.Trigger>
          <Tabs.Trigger
            value="sites"
            className="px-3.5 py-1.5 text-[13px] font-medium rounded-[9px] cursor-pointer transition-all text-[var(--gn-text-secondary)] data-[state=active]:bg-[var(--gn-surface)] data-[state=active]:text-[var(--gn-text)] data-[state=active]:shadow-xs"
          >
            {t.options.blocking.sitesTab} (
            {config.accessControl.blacklist.length + config.accessControl.whitelist.length})
          </Tabs.Trigger>
          <Tabs.Trigger
            value="keywords"
            className="px-3.5 py-1.5 text-[13px] font-medium rounded-[9px] cursor-pointer transition-all text-[var(--gn-text-secondary)] data-[state=active]:bg-[var(--gn-surface)] data-[state=active]:text-[var(--gn-text)] data-[state=active]:shadow-xs"
          >
            {t.options.blocking.keywordsTab} ({config.accessControl.blockedKeywords.length})
          </Tabs.Trigger>
        </Tabs.List>

        {/* Tab 1: Quick Block Categories */}
        <Tabs.Content value="categories" className="mt-5 space-y-3.5">
          <p className="text-[13px] text-[var(--gn-text-secondary)] leading-relaxed px-0.5">
            {t.options.blocking.categoriesHint}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {categories.map((cat) => {
              const Icon = CATEGORY_ICONS[cat.id] ?? Ban;
              const copy =
                t.options.blocking.categories[cat.id as keyof typeof t.options.blocking.categories];
              const checked = enabledCats.has(cat.id);
              return (
                <Card
                  key={cat.id}
                  className={`p-4 flex items-center justify-between gap-4 transition-colors ${
                    checked ? 'border-[var(--gn-brand)]/45' : ''
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`h-10 w-10 rounded-xl border border-[var(--gn-border)] flex items-center justify-center shrink-0 transition-colors ${
                        checked
                          ? 'bg-[var(--gn-brand-soft)] text-[var(--gn-brand)]'
                          : 'bg-[var(--gn-surface-subtle)] text-[var(--gn-text-secondary)]'
                      }`}
                    >
                      <Icon size={18} strokeWidth={1.75} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[15px] font-medium leading-snug">
                        {copy?.name ?? cat.id}
                      </div>
                      <div className="text-[13px] text-[var(--gn-text-secondary)] mt-0.5 leading-snug">
                        {copy?.desc ?? ''}
                      </div>
                    </div>
                  </div>
                  <Switch
                    ariaLabel={copy?.name ?? cat.id}
                    checked={checked}
                    onCheckedChange={(v) => handleCategoryToggle(cat.id, v)}
                  />
                </Card>
              );
            })}
          </div>
        </Tabs.Content>

        {/* Tab 2: Blocked & Trusted Sites */}
        <Tabs.Content value="sites" className="mt-5">
          <Card className="p-5 space-y-4">
            <div className="inline-flex rounded-xl border border-[var(--gn-border)] bg-[var(--gn-surface-subtle)] p-1 gap-1">
              <button
                type="button"
                onClick={() => {
                  setSiteListMode('blacklist');
                  setError(null);
                }}
                className={`px-3.5 py-1.5 text-[13px] font-medium rounded-[9px] cursor-pointer transition-all ${
                  siteListMode === 'blacklist'
                    ? 'bg-[var(--gn-surface)] text-[var(--gn-text)] shadow-xs'
                    : 'text-[var(--gn-text-secondary)] hover:text-[var(--gn-text)]'
                }`}
              >
                {t.options.blocking.blockedSitesHeading} ({config.accessControl.blacklist.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setSiteListMode('whitelist');
                  setError(null);
                }}
                className={`px-3.5 py-1.5 text-[13px] font-medium rounded-[9px] cursor-pointer transition-all ${
                  siteListMode === 'whitelist'
                    ? 'bg-[var(--gn-surface)] text-[var(--gn-text)] shadow-xs'
                    : 'text-[var(--gn-text-secondary)] hover:text-[var(--gn-text)]'
                }`}
              >
                {t.options.blocking.trustedSitesHeading} ({config.accessControl.whitelist.length})
              </button>
            </div>

            <div className="text-[13px] text-[var(--gn-text-secondary)] leading-relaxed">
              {siteListMode === 'blacklist'
                ? t.options.blocking.blockedSitesDesc
                : t.options.blocking.trustedSitesDesc}
            </div>

            <form onSubmit={handleAddSite} className="flex gap-2.5">
              <input
                type="text"
                value={domainInput}
                onChange={(e) => setDomainInput(e.target.value)}
                placeholder={t.options.blocking.domainPlaceholder}
                className="flex-1 h-10 rounded-xl border border-[var(--gn-border)] bg-[var(--gn-canvas)] px-3.5 text-[14px] font-mono-num text-[var(--gn-text)] focus:border-[var(--gn-brand)] focus:outline-none"
              />
              <Button type="submit" variant="primary">
                <Plus size={16} strokeWidth={1.85} />
                <span>{t.common.add}</span>
              </Button>
            </form>

            {error ? (
              <div role="alert" className="text-[13px] text-[var(--gn-danger)]">
                {error}
              </div>
            ) : null}

            <div className="relative">
              <Search
                size={15}
                strokeWidth={1.75}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--gn-text-muted)]"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.common.search}
                className="w-full rounded-xl border border-[var(--gn-border)] bg-[var(--gn-canvas)] pl-10 pr-3.5 py-2 text-[13px] text-[var(--gn-text)] focus:border-[var(--gn-brand)] focus:outline-none"
              />
            </div>

            {siteItems.length === 0 ? (
              <div className="py-8 text-center text-[13px] text-[var(--gn-text-muted)]">
                {siteListMode === 'blacklist'
                  ? t.options.blocking.emptyBlacklist
                  : t.options.blocking.emptyWhitelist}
              </div>
            ) : (
              <ul className="divide-y divide-[var(--gn-border)] border border-[var(--gn-border)] rounded-xl max-h-80 overflow-y-auto">
                {siteItems.map((domain) => (
                  <li
                    key={domain}
                    className="flex items-center justify-between px-4 py-2.5 text-[14px] bg-[var(--gn-surface)]"
                  >
                    <span className="font-mono-num text-[14px]">{domain}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemoveSite(domain)}
                      aria-label={`${t.common.remove} ${domain}`}
                    >
                      <Trash2 size={15} strokeWidth={1.75} className="text-[var(--gn-danger)]" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </Tabs.Content>

        {/* Tab 3: Blocked Keywords */}
        <Tabs.Content value="keywords" className="mt-5">
          <Card className="p-5 space-y-4">
            <div className="space-y-1">
              <div className="text-[13px] text-[var(--gn-text-secondary)] leading-relaxed">
                {t.options.blocking.keywordsDesc}
              </div>
              <div className="text-[12px] text-[var(--gn-text-muted)] leading-relaxed">
                {t.options.blocking.keywordExample}
              </div>
            </div>

            <form onSubmit={handleAddKeyword} className="flex gap-2.5">
              <input
                type="text"
                value={keywordInput}
                onChange={(e) => setKeywordInput(e.target.value)}
                placeholder={t.options.blocking.keywordPlaceholder}
                className="flex-1 h-10 rounded-xl border border-[var(--gn-border)] bg-[var(--gn-canvas)] px-3.5 text-[14px] font-mono-num text-[var(--gn-text)] focus:border-[var(--gn-brand)] focus:outline-none"
              />
              <Button type="submit" variant="primary">
                <Plus size={16} strokeWidth={1.85} />
                <span>{t.common.add}</span>
              </Button>
            </form>

            {error ? (
              <div role="alert" className="text-[13px] text-[var(--gn-danger)]">
                {error}
              </div>
            ) : null}

            <div className="relative">
              <Search
                size={15}
                strokeWidth={1.75}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--gn-text-muted)]"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.common.search}
                className="w-full rounded-xl border border-[var(--gn-border)] bg-[var(--gn-canvas)] pl-10 pr-3.5 py-2 text-[13px] text-[var(--gn-text)] focus:border-[var(--gn-brand)] focus:outline-none"
              />
            </div>

            {keywordItems.length === 0 ? (
              <div className="py-8 text-center text-[13px] text-[var(--gn-text-muted)]">
                {t.options.blocking.emptyKeywords}
              </div>
            ) : (
              <ul className="divide-y divide-[var(--gn-border)] border border-[var(--gn-border)] rounded-xl max-h-80 overflow-y-auto">
                {keywordItems.map((kw) => (
                  <li
                    key={kw}
                    className="flex items-center justify-between px-4 py-2.5 text-[14px] bg-[var(--gn-surface)]"
                  >
                    <span className="font-mono-num text-[14px]">{kw}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemoveKeyword(kw)}
                      aria-label={`${t.common.remove} ${kw}`}
                    >
                      <Trash2 size={15} strokeWidth={1.75} className="text-[var(--gn-danger)]" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}

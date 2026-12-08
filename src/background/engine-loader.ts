import gbdtModelData from '../../data/models/phishing-gbdt-v1.json';
import brandsData from '../../data/rulesets/brands.json';
import categoriesData from '../../data/rulesets/categories.json';
import threatPatternsData from '../../data/rulesets/threat-patterns.json';
import tldRiskData from '../../data/rulesets/tld-risk.json';
import trustedDomainsData from '../../data/rulesets/trusted-domains.json';
import type { GBDTModel } from '../core/detectors/ml-classifier';
import { RedirectChainTracker } from '../core/detectors/redirect-tracker';
import { GuardNetEngine } from '../core/engine/pipeline';
import type { BrandRule, CategoryRule } from '../core/engine/types';
import { loadActiveBloomFilter, loadReputationFilter } from '../platform/feed-sync';
import { updateConfig } from '../platform/storage';

export const brands = brandsData as BrandRule[];
export const categories = categoriesData as CategoryRule[];
export const trustedDomains = trustedDomainsData as string[];
export const tldRisk = tldRiskData as Record<string, number>;
export const gbdtModel = gbdtModelData as GBDTModel;
export const threatPatterns = Object.entries(
  threatPatternsData as Record<string, Array<{ pattern: string; weight: number }>>,
).flatMap(([tag, items]) =>
  items.map((item) => ({ pattern: item.pattern, tag, weight: item.weight })),
);

export const redirectTracker = new RedirectChainTracker();

let enginePromise: Promise<GuardNetEngine> | null = null;

export function getEngine(): Promise<GuardNetEngine> {
  if (!enginePromise) {
    enginePromise = (async () => {
      const [activeBloom, reputationFilter] = await Promise.all([
        loadActiveBloomFilter(),
        loadReputationFilter(),
      ]);
      await updateConfig((cfg) => {
        cfg.feedState.activeVersion = activeBloom.version;
        cfg.feedState.source = activeBloom.source;
        cfg.feedState.entryCount = activeBloom.entryCount;
        cfg.feedState.sources = activeBloom.sources;
        return cfg;
      });
      return new GuardNetEngine({
        brands,
        categories,
        trustedDomains,
        tldRisk,
        threatPatterns,
        gbdtModel,
        bloomFilter: activeBloom.reader,
        reputationFilter,
      });
    })();
  }
  return enginePromise;
}

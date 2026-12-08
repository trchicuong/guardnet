import detectorLists from '../../../data/rulesets/detector-lists.json';
import type { ThreatSignal } from '../engine/types';
import { extractEtldPlusOne, isDomainInList } from './policy-gate';

const TRUSTED_REDIRECT_DESTINATIONS: readonly string[] = [
  ...detectorLists.oauthProviderDomains,
  ...detectorLists.trustedPaymentGateways,
];
const OAUTH_PATH_RE =
  /\/(oauth|oauth2|sso|oidc|authorize|callback|auth\/callback|login\/callback)\b/i;

export function calculateShannonEntropy(str: string): number {
  if (!str) return 0;
  const counts = new Map<string, number>();
  for (let i = 0; i < str.length; i++) {
    const ch = str[i]!;
    counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }
  let entropy = 0;
  for (const count of counts.values()) {
    const p = count / str.length;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

function getSld(etldPlusOne: string, publicSuffix: string): string {
  if (!publicSuffix) return etldPlusOne;
  const suffix = `.${publicSuffix}`;
  if (etldPlusOne.endsWith(suffix)) {
    return etldPlusOne.slice(0, -suffix.length);
  }
  return etldPlusOne;
}

export function analyzeUrlStructure(
  url: string,
  tldRiskMap: Record<string, number>,
  hasSensitiveInputs: boolean,
): ThreatSignal[] {
  const signals: ThreatSignal[] = [];

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return signals;
  }

  const info = extractEtldPlusOne(url);
  const { hostname, etldPlusOne, subdomain, publicSuffix, isIp } = info;
  const isLocalhost = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';

  // 1. Raw IP address host
  if (isIp && !isLocalhost) {
    signals.push({
      id: 'url.ip_host',
      layer: 'url',
      category: 'phishing',
      severity: 'high',
      weight: 35,
      evidence: hostname,
      i18nKey: 'signal.url.ipHost',
      i18nParams: { host: hostname },
    });
  }

  // 2. '@' credential obfuscation trick in authority
  if (parsed.username || parsed.password) {
    signals.push({
      id: 'url.at_authority',
      layer: 'url',
      category: 'phishing',
      severity: 'high',
      weight: 35,
      evidence: hostname,
      i18nKey: 'signal.url.atAuthority',
    });
  }

  // 3. Excessive subdomains (>= 4 labels)
  const subdomainLabels = subdomain ? subdomain.split('.').filter(Boolean) : [];
  if (subdomainLabels.length >= 4) {
    signals.push({
      id: 'url.excessive_subdomains',
      layer: 'url',
      category: 'phishing',
      severity: 'medium',
      weight: 15,
      evidence: `${subdomainLabels.length} subdomains`,
      i18nKey: 'signal.url.excessiveSubdomains',
      i18nParams: { count: subdomainLabels.length },
    });
  }

  // 4. Excessive hyphens in hostname (>= 3)
  const hyphenCount = (hostname.match(/-/g) ?? []).length;
  if (hyphenCount >= 3) {
    signals.push({
      id: 'url.excessive_hyphens',
      layer: 'url',
      category: 'phishing',
      severity: 'medium',
      weight: 12,
      evidence: hostname,
      i18nKey: 'signal.url.excessiveHyphens',
      i18nParams: { count: hyphenCount },
    });
  }

  // 5. High Shannon entropy in SLD (> 3.9 for labels >= 10 chars)
  const sld = getSld(etldPlusOne, publicSuffix);
  if (sld.length >= 10 && !sld.startsWith('xn--')) {
    const entropy = calculateShannonEntropy(sld);
    if (entropy > 3.9) {
      signals.push({
        id: 'url.high_entropy',
        layer: 'url',
        category: 'phishing',
        severity: 'medium',
        weight: 15,
        evidence: `${sld} (${entropy.toFixed(2)})`,
        i18nKey: 'signal.url.highEntropy',
      });
    }
  }

  // 6. Risky TLD
  const topTld = publicSuffix.split('.').pop() ?? '';
  const tldWeight = tldRiskMap[publicSuffix] ?? tldRiskMap[topTld] ?? 0;
  if (tldWeight > 0) {
    signals.push({
      id: 'url.risky_tld',
      layer: 'url',
      category: 'phishing',
      severity: tldWeight >= 20 ? 'medium' : 'low',
      weight: tldWeight,
      evidence: `.${publicSuffix}`,
      i18nKey: 'signal.url.riskyTld',
      i18nParams: { tld: `.${publicSuffix}` },
    });
  }

  // 7. Non-HTTPS protocol
  if (parsed.protocol === 'http:' && !isLocalhost) {
    signals.push({
      id: 'url.insecure_http',
      layer: 'url',
      category: 'credential',
      severity: hasSensitiveInputs ? 'high' : 'low',
      weight: hasSensitiveInputs ? 30 : 8,
      evidence: parsed.origin,
      i18nKey: hasSensitiveInputs ? 'signal.url.httpWithSensitiveForm' : 'signal.url.insecureHttp',
    });
  }

  // 8. Open-redirect query trap pointing to an external origin
  const redirectParams = [
    'redirect',
    'url',
    'next',
    'return',
    'goto',
    'target',
    'continue',
    'dest',
  ];
  const isOAuthFlowPath = OAUTH_PATH_RE.test(parsed.pathname);
  for (const param of redirectParams) {
    const val = parsed.searchParams.get(param);
    if (!val) continue;
    if (/^https?:\/\//i.test(val)) {
      const targetInfo = extractEtldPlusOne(val);
      if (targetInfo.etldPlusOne && targetInfo.etldPlusOne !== etldPlusOne) {
        if (isDomainInList(targetInfo.hostname, TRUSTED_REDIRECT_DESTINATIONS)) {
          continue;
        }
        const targetTopTld = targetInfo.publicSuffix.split('.').pop() ?? '';
        const targetTldWeight =
          tldRiskMap[targetInfo.publicSuffix] ?? tldRiskMap[targetTopTld] ?? 0;
        if (
          isOAuthFlowPath &&
          val.toLowerCase().startsWith('https://') &&
          !targetInfo.isIp &&
          targetTldWeight < 15
        ) {
          continue;
        }
        signals.push({
          id: 'url.open_redirect_trap',
          layer: 'url',
          category: 'phishing',
          severity: 'medium',
          weight: 22,
          evidence: `${param}=${targetInfo.etldPlusOne}`,
          i18nKey: 'signal.url.openRedirect',
          i18nParams: { target: targetInfo.etldPlusOne },
        });
        break;
      }
    }
  }

  // 9. Direct executable / APK lure path on risky TLDs or raw IP hosts
  if (
    /\.(apk|exe|scr|msi)$/i.test(parsed.pathname) &&
    (tldWeight >= 15 || (isIp && !isLocalhost))
  ) {
    signals.push({
      id: 'url.dangerous_download_path',
      layer: 'url',
      category: 'malware',
      severity: 'high',
      weight: 24,
      evidence: parsed.pathname.split('/').pop() ?? parsed.pathname,
      i18nKey: 'signal.url.dangerousDownload',
    });
  }

  return signals;
}

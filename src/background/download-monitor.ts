import { evaluateDownloadRisk, isFreshActiveDownload } from '../core/detectors/download-guard';
import { extractEtldPlusOne, isDomainInList } from '../core/detectors/policy-gate';
import { appendActivityLog, getConfig, getSessionBypasses } from '../platform/storage';
import { getEngine, trustedDomains } from './engine-loader';

const processedDownloadIds = new Set<number>();

export function registerDownloadMonitor(): void {
  if (!chrome.downloads?.onCreated) return;

  chrome.downloads.onCreated.addListener((item) => {
    if (!isFreshActiveDownload(item) || processedDownloadIds.has(item.id)) {
      return;
    }
    processedDownloadIds.add(item.id);
    if (processedDownloadIds.size > 500) {
      const oldest = processedDownloadIds.values().next().value;
      if (oldest !== undefined) processedDownloadIds.delete(oldest);
    }

    const targetUrl = item.finalUrl || item.url;
    if (!targetUrl || (!targetUrl.startsWith('http://') && !targetUrl.startsWith('https://'))) {
      return;
    }

    void (async () => {
      const [engine, cfg, bypasses] = await Promise.all([
        getEngine(),
        getConfig(),
        getSessionBypasses(),
      ]);
      if (!cfg.settings.protection.phishingDetection) return;

      const info = extractEtldPlusOne(targetUrl);
      const isLocalhost =
        info.hostname === 'localhost' || info.hostname === '127.0.0.1' || info.hostname === '::1';
      const bypassExp = bypasses[info.hostname];
      const isBypassed = typeof bypassExp === 'number' && bypassExp > Date.now();
      const isPopularOrTrusted =
        isBypassed ||
        engine.isPopularOrTrustedHost(info.hostname, info.etldPlusOne, cfg.accessControl.whitelist);
      const isWhitelisted =
        isBypassed || isDomainInList(info.hostname, cfg.accessControl.whitelist);

      const decision = evaluateDownloadRisk({
        url: targetUrl,
        filename: item.filename,
        isTrustedOrWhitelisted: isWhitelisted || isDomainInList(info.hostname, trustedDomains),
        isPopularDomain: isPopularOrTrusted,
        isBloomHit: engine.isKnownThreatUrl(targetUrl),
        isAbusedHosting: engine.isAbusedHostingHost(info.hostname),
        tldRiskWeight: engine.getTldRiskWeight(info.publicSuffix),
        isIp: info.isIp,
        isLocalhost,
      });

      if (decision.action === 'allow') return;

      if (decision.action === 'pause' && cfg.settings.protection.autoBlockCritical) {
        await chrome.downloads.pause(item.id).catch(() => {});
      }

      await appendActivityLog({
        timestamp: Date.now(),
        etldPlusOne: info.etldPlusOne || info.hostname,
        verdict: decision.action === 'pause' ? 'danger' : 'caution',
        riskScore: decision.riskScore,
        topSignalKey: decision.i18nKey,
      });

      try {
        const isVi = cfg.settings.language === 'vi';
        const title =
          decision.action === 'pause'
            ? isVi
              ? 'GuardNet đã tạm dừng tệp tải nguy hiểm'
              : 'GuardNet paused a suspicious download'
            : isVi
              ? 'GuardNet: Hãy kiểm tra tệp vừa tải'
              : 'GuardNet: Check this download carefully';
        const message = isVi
          ? `Tệp "${decision.filename}" từ ${decision.domain} có dấu hiệu rủi ro (${decision.riskScore}/100).`
          : `File "${decision.filename}" from ${decision.domain} was flagged (${decision.riskScore}/100).`;
        await chrome.notifications.create(`guardnet-dl-${item.id}`, {
          type: 'basic',
          iconUrl: chrome.runtime.getURL('icons/icon128.png'),
          title,
          message,
          priority: 2,
        });
      } catch {
        // Notifications permission may be unavailable
      }
    })();
  });
}

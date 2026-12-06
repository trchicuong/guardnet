// Background Service Worker - Phishing Detection & Script Blocking

interface Stats {
  blockedScripts: number;
  phishingWarnings: number;
  lastUpdate: number;
}

// Suspicious URL patterns (used for initial URL checking)
const suspiciousUrlPatterns = [
  /\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/, // IP addresses
  /-paypal\.|paypal-|paypa1|paypai/i,
  /-amazon\.|amazon-|amaz0n/i,
  /-facebook\.|facebook-|faceb00k/i,
  /\.tk$|\.ml$|\.ga$|\.cf$|\.gq$/i, // Free TLDs often used in phishing
];

class SecurityExtension {
  // Set badge based on threat level
  private setBadgeLevel(tabId: number, level: 'safe' | 'caution' | 'danger') {
    const badgeConfig = {
      safe: { text: '✓', color: '#10B981' },
      caution: { text: '!', color: '#F59E0B' },
      danger: { text: '!', color: '#EF4444' },
    };

    const config = badgeConfig[level];
    chrome.action.setBadgeText({ text: config.text, tabId });
    chrome.action.setBadgeBackgroundColor({ color: config.color, tabId });
  }

  // Track third-party scripts per tab
  private tabScripts: Map<number, number> = new Map();

  private stats: Stats = {
    blockedScripts: 0,
    phishingWarnings: 0,
    lastUpdate: Date.now(),
  };

  private features = {
    phishingDetection: true,
    scriptBlocking: true,
    aiAnalysis: false,
  };

  // Update check state
  private updateInfo: {
    currentVersion: string;
    latestVersion: string | null;
    lastChecked: number | null;
    hasUpdate: boolean;
    downloadUrl?: string;
    releaseNotes?: string;
  } = {
    currentVersion: chrome.runtime.getManifest().version,
    latestVersion: null,
    lastChecked: null,
    hasUpdate: false,
  };

  // ANTI-SPAM: Rate limiting for update checks
  private lastManualUpdateCheck: number = 0;
  private readonly UPDATE_CHECK_COOLDOWN_MS = 60000; // 1 minute cooldown

  constructor() {
    this.init();
  }

  private async init() {
    // ML detector initialization is handled lazily in content.ts when aiAnalysis is enabled
    const version = chrome.runtime.getManifest().version;
    console.log(`[Security] Background service v${version} initialized`);

    // Load stats and feature toggles from storage
    const data = await chrome.storage.local.get(['stats', 'features']);
    if (data.stats) {
      this.stats = data.stats;
    }
    if (data.features) {
      this.features = { ...this.features, ...data.features };
      console.log('[Security] Features loaded:', this.features);
    }

    // Listen for tab updates
    chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
      if (changeInfo.status === 'complete' && tab.url) {
        this.checkFeaturesAndAnalyzeUrl(tab.url, tabId);
      }
    });

    // Listen for navigation (including search from address bar)
    // NOTE: Early keyword blocking is handled by content script (document_start)
    // This background check serves as a secondary layer for monitoring
    chrome.webNavigation.onBeforeNavigate.addListener((details) => {
      // Only check main frame navigations (not iframes)
      if (details.frameId === 0) {
        // Just log for monitoring, actual blocking is done by content script
        this.monitorUrlForKeywords(details.url, details.tabId);
      }
    });

    // Listen for messages from content script and popup
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      this.handleMessage(message, sender, sendResponse);
      return true; // Keep channel open for async response
    });

    // Listen for feature toggle changes
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.features) {
        this.features = { ...this.features, ...changes.features.newValue };
      }
    });

    // Initialize update info from storage, but always trust actual manifest version
    const upd = await chrome.storage.local.get(['updateInfo']);
    if (upd.updateInfo) {
      this.updateInfo = { ...this.updateInfo, ...upd.updateInfo };
    }
    // Ensure currentVersion is always synced with the running extension's manifest
    this.updateInfo.currentVersion = chrome.runtime.getManifest().version;

    // Setup daily alarm for update checking
    chrome.alarms.create('daily-update-check', { periodInMinutes: 60 * 24 });
    chrome.alarms.onAlarm.addListener((alarm) => {
      if (alarm.name === 'daily-update-check') {
        this.checkForUpdates().catch(() => {});
      }
    });

    // Run an update check shortly after install/startup (delay to avoid cold start)
    setTimeout(() => this.checkForUpdates().catch(() => {}), 15_000);
  }

  // Check toggles before analyzing URL
  private async checkFeaturesAndAnalyzeUrl(url: string, tabId: number) {
    // Always get latest toggles
    const data = await chrome.storage.local.get('features');
    const features = { ...this.features, ...(data.features || {}) };
    if (features.phishingDetection) {
      this.analyzeUrl(url, tabId);
    }
  }

  // Normalize Vietnamese text - remove diacritics
  private normalizeVietnamese(text: string): string {
    if (!text) return '';
    const vietnameseMap: { [key: string]: string } = {
      'à|á|ạ|ả|ã|â|ầ|ấ|ậ|ẩ|ẫ|ă|ằ|ắ|ặ|ẳ|ẵ': 'a',
      'è|é|ẹ|ẻ|ẽ|ê|ề|ế|ệ|ể|ễ': 'e',
      'ì|í|ị|ỉ|ĩ': 'i',
      'ò|ó|ọ|ỏ|õ|ô|ồ|ố|ộ|ổ|ỗ|ơ|ờ|ớ|ợ|ở|ỡ': 'o',
      'ù|ú|ụ|ủ|ũ|ư|ừ|ứ|ự|ử|ữ': 'u',
      'ỳ|ý|ỵ|ỷ|ỹ': 'y',
      đ: 'd',
      'À|Á|Ạ|Ả|Ã|Â|Ầ|Ấ|Ậ|Ẩ|Ẫ|Ă|Ằ|Ắ|Ặ|Ẳ|Ẵ': 'A',
      'È|É|Ẹ|Ẻ|Ẽ|Ê|Ề|Ế|Ệ|Ể|Ễ': 'E',
      'Ì|Í|Ị|Ỉ|Ĩ': 'I',
      'Ò|Ó|Ọ|Ỏ|Õ|Ô|Ồ|Ố|Ộ|Ổ|Ỗ|Ơ|Ờ|Ớ|Ợ|Ở|Ỡ': 'O',
      'Ù|Ú|Ụ|Ủ|Ũ|Ư|Ừ|Ứ|Ự|Ử|Ữ': 'U',
      'Ỳ|Ý|Ỵ|Ỷ|Ỹ': 'Y',
      Đ: 'D',
    };
    let result = text;
    for (const [pattern, replacement] of Object.entries(vietnameseMap)) {
      result = result.replace(new RegExp(pattern, 'g'), replacement);
    }
    return result.toLowerCase();
  }

  // Monitor URL for blocked keywords (logging only - actual blocking done by content script)
  private async monitorUrlForKeywords(url: string, tabId: number) {
    try {
      const urlObj = new URL(url);

      // Skip internal pages
      if (urlObj.protocol === 'chrome:' || urlObj.protocol === 'chrome-extension:') {
        return;
      }

      // Load blocked keywords from storage
      const data = await chrome.storage.local.get(['blockedKeywords']);
      const blockedKeywords: string[] = data.blockedKeywords || [];

      if (blockedKeywords.length === 0) {
        return; // No keywords to check
      }

      const urlLower = url.toLowerCase();
      const urlNormalized = this.normalizeVietnamese(url);

      // Check user-defined keywords
      for (const keyword of blockedKeywords) {
        const kw = keyword.toLowerCase();
        const kwNormalized = this.normalizeVietnamese(kw);

        if (urlLower.includes(kw) || urlNormalized.includes(kwNormalized)) {
          // Just log - actual blocking handled by content script
          console.log(`[Security] Keyword detected in navigation: "${keyword}" in ${url}`);
          // Update badge to warn
          chrome.action.setBadgeText({ text: '!', tabId });
          chrome.action.setBadgeBackgroundColor({ color: '#F59E0B', tabId });
          return;
        }
      }

      // Note: Category keywords check will be done in content script
      // because we need page text for accurate matching
    } catch (error) {
      console.error('[Security] Error monitoring URL keywords:', error);
    }
  }

  private analyzeUrl(url: string, tabId: number) {
    try {
      const urlObj = new URL(url);

      // Skip internal pages
      if (urlObj.protocol === 'chrome:' || urlObj.protocol === 'chrome-extension:') {
        return;
      }

      // Check for suspicious URL patterns
      let isSuspicious = false;
      const reasons: string[] = [];

      for (const pattern of suspiciousUrlPatterns) {
        if (pattern.test(url)) {
          isSuspicious = true;
          reasons.push('Suspicious URL pattern detected');
        }
      }

      // Check domain homograph attacks (simple check)
      if (this.containsSuspiciousCharacters(urlObj.hostname)) {
        isSuspicious = true;
        reasons.push('Domain contains suspicious characters');
      }

      if (isSuspicious) {
        this.showPhishingWarning(tabId, reasons);
      }
    } catch (error) {
      console.error('Error analyzing URL:', error);
    }
  }

  private containsSuspiciousCharacters(domain: string): boolean {
    // Check for unicode characters that look like ASCII (homograph attack)
    const suspiciousChars = /[а-яА-Я]|[ა-ჰ]|[α-ω]/; // Cyrillic, Georgian, Greek
    return suspiciousChars.test(domain);
  }

  private async showPhishingWarning(tabId: number, reasons: string[]) {
    this.stats.phishingWarnings++;
    await this.saveStats();

    // Update badge
    chrome.action.setBadgeText({ text: '!', tabId });
    chrome.action.setBadgeBackgroundColor({ color: '#EF4444', tabId });

    // Send message to content script
    chrome.tabs
      .sendMessage(tabId, {
        type: 'PHISHING_WARNING',
        reasons: reasons,
      })
      .catch(() => {
        // Content script might not be ready yet
      });
  }

  private async handleMessage(
    message: Record<string, unknown>,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response: unknown) => void,
  ) {
    switch (message.type) {
      case 'SET_BADGE_LEVEL': {
        // Set badge for current tab
        if (sender.tab && sender.tab.id !== undefined && typeof message.level === 'string') {
          this.setBadgeLevel(sender.tab.id, message.level as 'safe' | 'caution' | 'danger');
        }
        sendResponse({ success: true });
        break;
      }
      case 'GET_STATS':
        sendResponse({ stats: this.stats });
        break;

      case 'GET_TAB_SCRIPTS':
        // Return third-party scripts count for active tab
        try {
          const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
          if (activeTab?.id) {
            const count = this.tabScripts.get(activeTab.id) || 0;
            sendResponse({ count });
          } else {
            sendResponse({ count: 0 });
          }
        } catch {
          sendResponse({ count: 0 });
        }
        break;

      case 'THIRD_PARTY_SCRIPTS_DETECTED':
        // Store third-party scripts count for current tab
        if (sender.tab?.id && typeof message.count === 'number') {
          this.tabScripts.set(sender.tab.id, message.count);
        }
        sendResponse({ success: true });
        break;

      case 'SCRIPT_BLOCKED': {
        // Only increment if scriptBlocking is enabled
        const data = await chrome.storage.local.get('features');
        const features = { ...this.features, ...(data.features || {}) };
        if (features.scriptBlocking) {
          let count = 1;
          if (typeof message.count === 'number' && message.count > 0) {
            count = message.count;
          }
          this.stats.blockedScripts += count;
          this.saveStats();
        }
        sendResponse({ success: true });
        break;
      }

      case 'CONTENT_ANALYZED': {
        // This case is no longer actively used but kept for compatibility
        sendResponse({ success: true, deprecated: true });
        break;
      }

      case 'RESET_STATS':
        this.stats = {
          blockedScripts: 0,
          phishingWarnings: 0,
          lastUpdate: Date.now(),
        };
        this.saveStats();
        sendResponse({ stats: this.stats });
        break;

      case 'GET_UPDATE_STATUS': {
        sendResponse({ updateInfo: this.updateInfo });
        break;
      }

      case 'CHECK_UPDATE_NOW': {
        // ANTI-SPAM: Rate limiting - prevent spam requests
        const now = Date.now();
        const timeSinceLastCheck = now - this.lastManualUpdateCheck;

        if (timeSinceLastCheck < this.UPDATE_CHECK_COOLDOWN_MS) {
          const remainingSeconds = Math.ceil(
            (this.UPDATE_CHECK_COOLDOWN_MS - timeSinceLastCheck) / 1000,
          );
          sendResponse({
            error: `Please wait ${remainingSeconds} seconds before checking again`,
            remainingSeconds: remainingSeconds,
            updateInfo: this.updateInfo,
          });
          break;
        }

        // Update last check timestamp
        this.lastManualUpdateCheck = now;

        this.checkForUpdates()
          .then(() => sendResponse({ updateInfo: this.updateInfo }))
          .catch((err) => sendResponse({ error: String(err) }));
        break;
      }

      case 'DOWNLOAD_UPDATE': {
        if (!this.updateInfo.hasUpdate || !this.updateInfo.downloadUrl) {
          sendResponse({ error: 'No update available' });
          break;
        }
        this.downloadUpdate()
          .then((path) => sendResponse({ success: true, path }))
          .catch((err) => sendResponse({ error: String(err) }));
        break;
      }

      case 'OPEN_OPTIONS': {
        chrome.runtime.openOptionsPage();
        sendResponse({ success: true });
        break;
      }

      default:
        sendResponse({ error: 'Unknown message type' });
    }
  }

  // Fetch update manifest from server and compare
  private async checkForUpdates() {
    try {
      const updateManifestUrl = 'https://safe.trchicuong.id.vn/security-extension/update.json';

      const res = await fetch(updateManifestUrl, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        latestVersion: string;
        downloadUrl: string;
        releaseNotes?: string;
      };

      // Always read the running extension's version from manifest to avoid stale storage
      const currentVersion = chrome.runtime.getManifest().version ?? '1.0.0';
      const latest = data.latestVersion;
      const hasUpdate = this.compareSemver(latest, currentVersion) > 0;

      this.updateInfo = {
        currentVersion,
        latestVersion: latest,
        lastChecked: Date.now(),
        hasUpdate,
        downloadUrl: data.downloadUrl,
        releaseNotes: data.releaseNotes,
      };
      await chrome.storage.local.set({ updateInfo: this.updateInfo });

      // Optional: notify user if update available
      if (hasUpdate) {
        try {
          await chrome.notifications.create('sg-update', {
            type: 'basic',
            iconUrl: 'icons/icon.png',
            title: 'Security Guardian Update Available',
            message: `A new version ${latest} is available. Open Options to download.`,
            priority: 1,
          });
        } catch {
          // notifications may not be permitted or available
        }
      }
    } catch (err) {
      this.updateInfo.lastChecked = Date.now();
      await chrome.storage.local.set({ updateInfo: this.updateInfo });
      console.error('Update check failed:', err);
      throw err;
    }
  }

  // Compare semantic versions, return -1,0,1
  private compareSemver(a: string, b: string): number {
    const pa = a.split('.').map((n) => parseInt(n, 10));
    const pb = b.split('.').map((n) => parseInt(n, 10));
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const na = pa[i] || 0;
      const nb = pb[i] || 0;
      if (na > nb) return 1;
      if (na < nb) return -1;
    }
    return 0;
  }

  // Download update archive to the user's downloads
  private async downloadUpdate(): Promise<string> {
    if (!this.updateInfo.downloadUrl) throw new Error('Missing download URL');
    // Preserve original filename from the download URL (keeps any build/timestamp suffix)
    let filename: string | undefined;
    try {
      const urlObj = new URL(this.updateInfo.downloadUrl);
      const base = urlObj.pathname.split('/').pop();
      if (base && base.includes('.')) {
        filename = base;
      }
    } catch {
      // Fallback handled below
    }
    if (!filename) {
      filename = `SecurityGuardian-${this.updateInfo.latestVersion || 'latest'}.zip`;
    }

    const id = await chrome.downloads.download({ url: this.updateInfo.downloadUrl, filename });
    return String(id);
  }

  // REMOVED: analyzeContent() - Content analysis now handled entirely in content.ts for better performance

  private async saveStats() {
    this.stats.lastUpdate = Date.now();
    await chrome.storage.local.set({ stats: this.stats });
  }
}

// Initialize the extension
new SecurityExtension();

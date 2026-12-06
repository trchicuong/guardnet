// Options Page Script - Settings Management

import { OPTIONS_TRANSLATIONS } from './data/translations';
import { BLOCK_CATEGORIES } from './data/categories';

interface UpdateInfo {
  currentVersion: string;
  latestVersion: string | null;
  lastChecked: number | null;
  hasUpdate: boolean;
  downloadUrl?: string;
  releaseNotes?: string;
}
class OptionsPage {
  private theme: 'light' | 'dark' = 'light';
  private language: 'en' | 'vi' = 'en';
  private features = {
    phishingDetection: true,
    scriptBlocking: true,
    aiAnalysis: false,
  };

  // User-managed whitelist
  private userWhitelist: string[] = [];
  // User-managed blacklist
  private userBlacklist: string[] = [];
  // Blocked keywords (in URL/domain)
  private blockedKeywords: string[] = [];
  // Blocked categories
  private blockedCategories: Set<string> = new Set();

  // PIN Protection
  private pinData: {
    enabled: boolean;
    hash: string | null;
    securityQuestion: string | null;
    securityAnswerHash: string | null;
  } = {
    enabled: false,
    hash: null,
    securityQuestion: null,
    securityAnswerHash: null,
  };
  private pinModalResolver: ((value: boolean) => void) | null = null;

  // Update UI state
  private updateInfo: UpdateInfo = {
    currentVersion: chrome.runtime.getManifest().version,
    latestVersion: null,
    lastChecked: null,
    hasUpdate: false,
  };
  private updateCheckCooldownTimer: number | null = null;

  constructor() {
    this.init();
  }

  private async init() {
    // Load saved settings
    const data = await chrome.storage.local.get([
      'theme',
      'features',
      'language',
      'userWhitelist',
      'userBlacklist',
      'blockedKeywords',
      'blockedCategories',
      'pinData',
    ]);
    this.theme = data.theme || 'light';
    if (data.language && (data.language === 'en' || data.language === 'vi')) {
      this.language = data.language;
    }
    if (data.features) {
      this.features = { ...this.features, ...data.features };
    }
    if (Array.isArray(data.userWhitelist)) {
      this.userWhitelist = this.normalizeList(data.userWhitelist);
    }
    if (Array.isArray(data.userBlacklist)) {
      this.userBlacklist = this.normalizeList(data.userBlacklist);
    }
    if (Array.isArray(data.blockedKeywords)) {
      this.blockedKeywords = data.blockedKeywords;
    }
    if (Array.isArray(data.blockedCategories)) {
      this.blockedCategories = new Set(data.blockedCategories);
    }
    if (data.pinData) {
      this.pinData = data.pinData;
    }

    // Apply theme
    this.applyTheme();

    // Setup UI
    this.updateUI();

    // Setup event listeners
    this.setupEventListeners();
    this.setupPinEventListeners();
    this.renderPinStatus();

    // Listen for language and whitelist changes in storage
    chrome.storage.onChanged.addListener((changes, area) => {
      if (
        area === 'local' &&
        changes.language &&
        (changes.language.newValue === 'en' || changes.language.newValue === 'vi')
      ) {
        this.language = changes.language.newValue;
        this.updateUI();
      }
      if (area === 'local' && changes.userWhitelist) {
        const val = changes.userWhitelist.newValue;
        if (Array.isArray(val)) {
          this.userWhitelist = this.normalizeList(val);
          this.renderTrustedList();
        }
      }
      if (area === 'local' && changes.userBlacklist) {
        const val = changes.userBlacklist.newValue;
        if (Array.isArray(val)) {
          this.userBlacklist = this.normalizeList(val);
          this.renderBlacklistList();
        }
      }
      // Listen for update info changes from background
      if (area === 'local' && changes.updateInfo) {
        const newUpdateInfo = changes.updateInfo.newValue;
        if (newUpdateInfo) {
          this.updateInfo = newUpdateInfo;
          this.renderUpdateInfo();
        }
      }
    });

    // Load update info and render
    await this.refreshUpdateInfo();
  }

  private setupEventListeners() {
    // Theme buttons
    const lightThemeBtn = document.getElementById('lightThemeBtn');
    const darkThemeBtn = document.getElementById('darkThemeBtn');

    lightThemeBtn?.addEventListener('click', () => this.setTheme('light'));
    darkThemeBtn?.addEventListener('click', () => this.setTheme('dark'));

    // Feature toggles
    const phishingToggle = document.getElementById('togglePhishing') as HTMLInputElement;
    const scriptBlockToggle = document.getElementById('toggleScriptBlock') as HTMLInputElement;

    phishingToggle?.addEventListener('change', () => {
      this.toggleFeature('phishingDetection', phishingToggle.checked);
    });

    scriptBlockToggle?.addEventListener('change', () => {
      this.toggleFeature('scriptBlocking', scriptBlockToggle.checked);
    });

    // Language select
    const languageSelect = document.getElementById('languageSelect') as HTMLSelectElement;
    if (languageSelect) {
      languageSelect.value = this.language;
      languageSelect.addEventListener('change', async () => {
        this.language = languageSelect.value as 'en' | 'vi';
        await chrome.storage.local.set({ language: this.language });
        // Gửi message để popup tự update UI nếu đang mở
        chrome.runtime.sendMessage({ type: 'LANGUAGE_CHANGED', language: this.language });
        this.showSaveNotification();
      });
    }

    // Clear data button
    const clearDataBtn = document.getElementById('clearDataBtn');
    clearDataBtn?.addEventListener('click', () => this.clearAllData());

    // Update buttons
    const checkUpdateBtn = document.getElementById('checkUpdateBtn');
    checkUpdateBtn?.addEventListener('click', () => this.checkUpdateNow());

    const downloadUpdateBtn = document.getElementById('downloadUpdateBtn');
    downloadUpdateBtn?.addEventListener('click', () => this.downloadUpdate());

    const openExtensionsPageBtn = document.getElementById('openExtensionsPageBtn');
    openExtensionsPageBtn?.addEventListener('click', () => {
      chrome.tabs.create({ url: 'chrome://extensions/' });
    });

    const openDownloadedFolderBtn = document.getElementById('openDownloadedFolderBtn');
    openDownloadedFolderBtn?.addEventListener('click', () => this.openDownloadedFolder());

    // Trusted Sites: add/remove handlers
    const addTrustedBtn = document.getElementById('addTrustedBtn');
    const trustedInput = document.getElementById('trustedDomainInput') as HTMLInputElement | null;
    addTrustedBtn?.addEventListener('click', () => {
      if (!trustedInput) return;
      this.addTrustedDomain(trustedInput.value);
    });
    trustedInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.addTrustedDomain(trustedInput.value);
      }
    });
    const trustedListEl = document.getElementById('trustedList');
    trustedListEl?.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      // Support clicking the remove button or its child
      const btn = target.closest('button[data-domain]') as HTMLButtonElement | null;
      if (btn && btn.dataset.domain) {
        this.removeTrustedDomain(btn.dataset.domain);
      }
    });

    // Blacklist: add/remove handlers
    const addBlacklistBtn = document.getElementById('addBlacklistBtn');
    const blacklistInput = document.getElementById(
      'blacklistDomainInput',
    ) as HTMLInputElement | null;
    addBlacklistBtn?.addEventListener('click', () => {
      if (!blacklistInput) return;
      this.addBlacklistDomain(blacklistInput.value);
    });
    blacklistInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.addBlacklistDomain(blacklistInput.value);
      }
    });
    const blacklistListEl = document.getElementById('blacklistList');
    blacklistListEl?.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const btn = target.closest('button[data-domain]') as HTMLButtonElement | null;
      if (btn && btn.dataset.domain) {
        this.removeBlacklistDomain(btn.dataset.domain);
      }
    });

    // Keyword: add/remove handlers
    const addKeywordBtn = document.getElementById('addKeywordBtn');
    const keywordInput = document.getElementById('keywordInput') as HTMLInputElement | null;
    addKeywordBtn?.addEventListener('click', () => {
      if (!keywordInput) return;
      this.addKeyword(keywordInput.value);
    });
    keywordInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.addKeyword(keywordInput.value);
      }
    });
    const keywordsListEl = document.getElementById('keywordsList');
    keywordsListEl?.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const btn = target.closest('button[data-keyword]') as HTMLButtonElement | null;
      if (btn && btn.dataset.keyword) {
        this.removeKeyword(btn.dataset.keyword);
      }
    });

    // Category checkboxes
    const categoryCheckboxes = document.querySelectorAll(
      'input[type="checkbox"][data-category]',
    ) as NodeListOf<HTMLInputElement>;
    categoryCheckboxes.forEach((checkbox) => {
      checkbox.addEventListener('change', async () => {
        const category = checkbox.dataset.category || '';
        const newState = checkbox.checked;

        // Store previous state
        const previousState = !newState;

        // Attempt to toggle category
        const success = await this.toggleCategory(category, newState);

        // If failed (PIN cancelled), revert checkbox
        if (!success) {
          checkbox.checked = previousState;
        }
      });
    });
  }

  private async setTheme(theme: 'light' | 'dark') {
    this.theme = theme;
    await chrome.storage.local.set({ theme });
    this.applyTheme();
    this.showSaveNotification();
  }

  private applyTheme() {
    document.documentElement.setAttribute('data-theme', this.theme);

    // Update theme button active states
    const lightBtn = document.getElementById('lightThemeBtn');
    const darkBtn = document.getElementById('darkThemeBtn');

    if (this.theme === 'light') {
      lightBtn?.classList.add('active');
      darkBtn?.classList.remove('active');
    } else {
      darkBtn?.classList.add('active');
      lightBtn?.classList.remove('active');
    }
  }

  private updateUI() {
    // Update toggle states
    const phishingToggle = document.getElementById('togglePhishing') as HTMLInputElement;
    const scriptBlockToggle = document.getElementById('toggleScriptBlock') as HTMLInputElement;
    const aiToggle = document.getElementById('toggleAI') as HTMLInputElement;
    const languageSelect = document.getElementById('languageSelect') as HTMLSelectElement;

    if (phishingToggle) phishingToggle.checked = this.features.phishingDetection;
    if (scriptBlockToggle) scriptBlockToggle.checked = this.features.scriptBlocking;
    if (aiToggle) aiToggle.checked = this.features.aiAnalysis;
    if (languageSelect) languageSelect.value = this.language;

    this.updateLanguageUI();
  }

  private updateLanguageUI() {
    const t = OPTIONS_TRANSLATIONS[this.language];

    // Header
    const settingsTitle = document.getElementById('settingsTitle');
    if (settingsTitle) settingsTitle.textContent = t.settingsTitle;
    const settingsSubtitle = document.getElementById('settingsSubtitle');
    if (settingsSubtitle) settingsSubtitle.textContent = t.settingsSubtitle;

    // Security Features Title
    const secTitle = document.getElementById('secTitle');
    if (secTitle) secTitle.textContent = t.secTitle;

    // Phishing Detection
    const phishingTitle = document.getElementById('phishingTitle');
    if (phishingTitle) phishingTitle.textContent = t.phishing;
    const phishingDesc = document.getElementById('phishingDesc');
    if (phishingDesc) phishingDesc.textContent = t.phishingDesc;

    // Script Blocking
    const scriptBlockTitle = document.getElementById('scriptBlockTitle');
    if (scriptBlockTitle) scriptBlockTitle.textContent = t.scriptBlock;
    const scriptBlockDesc = document.getElementById('scriptBlockDesc');
    if (scriptBlockDesc) scriptBlockDesc.textContent = t.scriptBlockDesc;

    // Real-time Monitoring
    const realtimeTitle = document.getElementById('realtimeTitle');
    if (realtimeTitle) realtimeTitle.textContent = t.realtime;
    const realtimeDesc = document.getElementById('realtimeDesc');
    if (realtimeDesc) realtimeDesc.textContent = t.realtimeDesc;

    // AI Analysis section
    const aiTitle = document.getElementById('aiTitle');
    if (aiTitle)
      aiTitle.innerHTML = `${t.aiAnalysis} <span style="background:#F59E0B;color:#fff;padding:2px 8px;border-radius:6px;font-size:12px;vertical-align:middle;margin-left:8px;">${t.aiBeta}</span>`;
    const aiDesc = document.getElementById('aiDesc');
    if (aiDesc) aiDesc.textContent = t.aiAnalysisDesc;
    const aiWarning = document.getElementById('aiWarning');
    if (aiWarning) aiWarning.textContent = t.aiWarning;

    // Appearance
    const appearanceTitle = document.getElementById('appearanceTitle');
    if (appearanceTitle) appearanceTitle.textContent = t.appearance;
    const themeTitle = document.getElementById('themeTitle');
    if (themeTitle) themeTitle.textContent = t.theme;
    const themeDesc = document.getElementById('themeDesc');
    if (themeDesc) themeDesc.textContent = t.themeDesc;
    const lightThemeText = document.getElementById('lightThemeText');
    if (lightThemeText) lightThemeText.textContent = t.light;
    const darkThemeText = document.getElementById('darkThemeText');
    if (darkThemeText) darkThemeText.textContent = t.dark;
    const languageTitle = document.getElementById('languageTitle');
    if (languageTitle) languageTitle.textContent = t.language;
    const languageDesc = document.getElementById('languageDesc');
    if (languageDesc) languageDesc.textContent = t.languageDesc;

    // Data & Privacy
    const dataTitle = document.getElementById('dataTitle');
    if (dataTitle) dataTitle.textContent = t.data;
    const privacyText = document.getElementById('privacyText');
    if (privacyText) privacyText.innerHTML = t.privacy;
    const clearDataBtnText = document.getElementById('clearDataBtnText');
    if (clearDataBtnText) clearDataBtnText.textContent = t.clear;

    // PIN Protection
    const pinSectionTitle = document.getElementById('pinSectionTitle');
    if (pinSectionTitle) pinSectionTitle.textContent = t.pinProtection;
    const pinProtectionTitle = document.getElementById('pinProtectionTitle');
    if (pinProtectionTitle) pinProtectionTitle.textContent = t.pinProtectionTitle;
    const pinProtectionDesc = document.getElementById('pinProtectionDesc');
    if (pinProtectionDesc) pinProtectionDesc.textContent = t.pinProtectionDesc;
    const enablePinBtnText = document.getElementById('enablePinBtnText');
    if (enablePinBtnText) enablePinBtnText.textContent = t.enablePin;
    const changePinBtnText = document.getElementById('changePinBtnText');
    if (changePinBtnText) changePinBtnText.textContent = t.changePin;
    const disablePinBtnText = document.getElementById('disablePinBtnText');
    if (disablePinBtnText) disablePinBtnText.textContent = t.disablePin;

    // Update PIN status text (will use current language)
    this.renderPinStatus();

    // Trusted Sites
    const trustedSectionTitle = document.getElementById('trustedSectionTitle');
    if (trustedSectionTitle) trustedSectionTitle.textContent = t.trusted;
    const trustedTitle = document.getElementById('trustedTitle');
    if (trustedTitle) trustedTitle.textContent = t.trustedTitle;
    const trustedDesc = document.getElementById('trustedDesc');
    if (trustedDesc) trustedDesc.textContent = t.trustedDesc;
    const addTrustedBtnText = document.getElementById('addTrustedBtnText');
    if (addTrustedBtnText) addTrustedBtnText.textContent = t.trustedAdd;
    const trustedEmpty = document.getElementById('trustedEmpty');
    if (trustedEmpty) trustedEmpty.textContent = t.trustedEmpty;
    const trustedInput = document.getElementById('trustedDomainInput') as HTMLInputElement | null;
    if (trustedInput) trustedInput.placeholder = t.trustedPlaceholder;

    // Blacklist
    const blacklistSectionTitle = document.getElementById('blacklistSectionTitle');
    if (blacklistSectionTitle) blacklistSectionTitle.textContent = t.blacklist;
    const blacklistTitle = document.getElementById('blacklistTitle');
    if (blacklistTitle) blacklistTitle.textContent = t.blacklistTitle;
    const blacklistDesc = document.getElementById('blacklistDesc');
    if (blacklistDesc) blacklistDesc.textContent = t.blacklistDesc;
    const addBlacklistBtnText = document.getElementById('addBlacklistBtnText');
    if (addBlacklistBtnText) addBlacklistBtnText.textContent = t.blacklistAdd;
    const blacklistEmpty = document.getElementById('blacklistEmpty');
    if (blacklistEmpty) blacklistEmpty.textContent = t.blacklistEmpty;
    const blacklistInput = document.getElementById(
      'blacklistDomainInput',
    ) as HTMLInputElement | null;
    if (blacklistInput) blacklistInput.placeholder = t.blacklistPlaceholder;

    // Keyword Blocking
    const blockKeywordsTitle = document.getElementById('blockKeywordsTitle');
    if (blockKeywordsTitle) blockKeywordsTitle.textContent = `🔤 ${t.blockKeywords}`;
    const blockKeywordsDesc = document.getElementById('blockKeywordsDesc');
    if (blockKeywordsDesc) blockKeywordsDesc.textContent = t.blockKeywordsDesc;
    const keywordInput = document.getElementById('keywordInput') as HTMLInputElement | null;
    if (keywordInput) keywordInput.placeholder = t.keywordPlaceholder;
    const addKeywordBtn = document.getElementById('addKeywordBtn');
    if (addKeywordBtn) {
      const span = addKeywordBtn.querySelector('span');
      if (span) span.textContent = t.addKeyword;
    }
    const keywordsEmpty = document.getElementById('keywordsEmpty');
    if (keywordsEmpty) keywordsEmpty.textContent = t.keywordsEmpty;

    // Categories
    const blacklistCategoriesTitle = document.getElementById('blacklistCategoriesTitle');
    if (blacklistCategoriesTitle)
      blacklistCategoriesTitle.textContent = `📂 ${t.blacklistCategories}`;
    const blacklistCategoriesDesc = document.getElementById('blacklistCategoriesDesc');
    if (blacklistCategoriesDesc) blacklistCategoriesDesc.textContent = t.blacklistCategoriesDesc;

    const categoryAdultName = document.getElementById('categoryAdultName');
    if (categoryAdultName) categoryAdultName.textContent = t.categoryAdult;
    const categoryGamblingName = document.getElementById('categoryGamblingName');
    if (categoryGamblingName) categoryGamblingName.textContent = t.categoryGambling;
    const categorySocialMediaName = document.getElementById('categorySocialMediaName');
    if (categorySocialMediaName) categorySocialMediaName.textContent = t.categorySocialMedia;
    const categoryGamingName = document.getElementById('categoryGamingName');
    if (categoryGamingName) categoryGamingName.textContent = t.categoryGaming;
    const categoryStreamingName = document.getElementById('categoryStreamingName');
    if (categoryStreamingName) categoryStreamingName.textContent = t.categoryStreaming;
    const categoryViolenceName = document.getElementById('categoryViolenceName');
    if (categoryViolenceName) categoryViolenceName.textContent = t.categoryViolence;
    const categoryDrugsName = document.getElementById('categoryDrugsName');
    if (categoryDrugsName) categoryDrugsName.textContent = t.categoryDrugs;
    const categoryShoppingName = document.getElementById('categoryShoppingName');
    if (categoryShoppingName) categoryShoppingName.textContent = t.categoryShopping;

    // About
    const aboutTitle = document.getElementById('aboutTitle');
    if (aboutTitle) aboutTitle.textContent = t.about;
    const aboutVersionText = document.getElementById('aboutVersionText');
    if (aboutVersionText) {
      const version = chrome.runtime.getManifest().version;
      aboutVersionText.textContent = t.aboutTitle(version);
    }
    const aboutDescText = document.getElementById('aboutDescText');
    if (aboutDescText) aboutDescText.textContent = t.aboutDesc;

    // Updates
    const updatesSectionTitle = document.getElementById('updatesSectionTitle');
    if (updatesSectionTitle) updatesSectionTitle.textContent = t.updates;
    const updatesTitle = document.getElementById('updatesTitle');
    if (updatesTitle) updatesTitle.textContent = t.updatesManual;
    const updatesDesc = document.getElementById('updatesDesc');
    if (updatesDesc) updatesDesc.textContent = t.updatesManualDesc;
    const checkUpdateBtnText = document.getElementById('checkUpdateBtnText');
    if (checkUpdateBtnText) checkUpdateBtnText.textContent = t.checkUpdate;
    const downloadUpdateBtnText = document.getElementById('downloadUpdateBtnText');
    if (downloadUpdateBtnText) downloadUpdateBtnText.textContent = t.downloadUpdate;
    const openDownloadedFolderBtnText = document.getElementById('openDownloadedFolderBtnText');
    if (openDownloadedFolderBtnText)
      openDownloadedFolderBtnText.textContent = t.openDownloadedFolder;
    const openExtensionsPageBtnText = document.getElementById('openExtensionsPageBtnText');
    if (openExtensionsPageBtnText) openExtensionsPageBtnText.textContent = t.openExtensions;
    const releaseNotesTitle = document.getElementById('releaseNotesTitle');
    if (releaseNotesTitle) releaseNotesTitle.textContent = t.releaseNotes;

    // Save notification
    const saveNotificationText = document.getElementById('saveNotificationText');
    if (saveNotificationText) saveNotificationText.textContent = t.saveSuccess;

    // Refresh update info to update status text with new language
    this.renderUpdateInfo();

    // Render trusted and blacklist
    this.renderTrustedList();
    this.renderBlacklistList();
    this.renderKeywordsList();
    this.renderCategories();

    // AI toggle
    const aiToggle = document.getElementById('toggleAI') as HTMLInputElement;
    aiToggle?.addEventListener('change', () => {
      this.toggleFeature('aiAnalysis', aiToggle.checked);
    });
  }

  private async toggleFeature(feature: keyof typeof this.features, enabled: boolean) {
    // If disabling protection features, require PIN
    if (!enabled && this.pinData.enabled) {
      this.requirePinForAction(async () => {
        this.features[feature] = enabled;
        await chrome.storage.local.set({ features: this.features });
        this.showSaveNotification();
      });
    } else {
      this.features[feature] = enabled;
      await chrome.storage.local.set({ features: this.features });
      this.showSaveNotification();
    }
  }

  private async clearAllData() {
    const t = OPTIONS_TRANSLATIONS[this.language];

    // Require PIN if enabled
    this.requirePinForAction(async () => {
      if (confirm(t.clearConfirm)) {
        try {
          // Clear all storage
          await chrome.storage.local.clear();

          // Reset stats in background
          await chrome.runtime.sendMessage({ type: 'RESET_STATS' });

          // Reset to defaults
          this.theme = 'light';
          this.features = {
            phishingDetection: true,
            scriptBlocking: true,
            aiAnalysis: false,
          };

          // Save defaults
          await chrome.storage.local.set({
            theme: this.theme,
            features: this.features,
          });

          // Update UI
          this.applyTheme();
          this.updateUI();

          alert(t.clearSuccess);
        } catch (error) {
          console.error('Error clearing data:', error);
          alert(t.clearFail);
        }
      }
    });
  }

  private showSaveNotification() {
    const notification = document.getElementById('saveNotification');
    if (notification) {
      notification.classList.add('show');
      setTimeout(() => {
        notification.classList.remove('show');
      }, 2000);
    }
  }

  // ===== Update flow =====
  private async refreshUpdateInfo() {
    try {
      const resp = (await chrome.runtime.sendMessage({ type: 'GET_UPDATE_STATUS' })) as
        | { updateInfo: UpdateInfo }
        | { error: string }
        | undefined;
      if (resp && 'updateInfo' in resp) {
        this.updateInfo = resp.updateInfo;
        // Sync currentVersion with actual manifest version
        const actualVersion = chrome.runtime.getManifest().version;
        if (this.updateInfo.currentVersion !== actualVersion) {
          this.updateInfo.currentVersion = actualVersion;
          // Recalculate hasUpdate based on actual version vs latest version
          if (this.updateInfo.latestVersion) {
            this.updateInfo.hasUpdate = actualVersion !== this.updateInfo.latestVersion;
          }
        }
      }
    } catch {
      // ignore
    }
    this.renderUpdateInfo();
  }

  private renderUpdateInfo() {
    const t = OPTIONS_TRANSLATIONS[this.language];
    // Always use actual version from manifest, not cached version from storage
    const actualVersion = chrome.runtime.getManifest().version;
    const cv = document.getElementById('currentVersion');
    if (cv) cv.textContent = `${t.currentVersion}: v${actualVersion}`;
    const status = document.getElementById('updateStatus');
    if (status) {
      if (this.updateInfo.latestVersion && this.updateInfo.hasUpdate) {
        status.textContent = `${t.status}: ${t.updateAvailable(this.updateInfo.latestVersion)}`;
      } else if (this.updateInfo.latestVersion && !this.updateInfo.hasUpdate) {
        status.textContent = `${t.status}: ${t.upToDate}`;
      } else {
        status.textContent = `${t.status}: ${t.notChecked}`;
      }
    }
    const last = document.getElementById('lastChecked');
    if (last) {
      const ts = this.updateInfo.lastChecked;
      last.textContent = `${t.lastChecked}: ${ts ? new Date(ts).toLocaleString() : '—'}`;
    }
    const dlBtn = document.getElementById('downloadUpdateBtn') as HTMLButtonElement | null;
    if (dlBtn) dlBtn.style.display = this.updateInfo.hasUpdate ? 'inline-flex' : 'none';
    const openDlFolderBtn = document.getElementById(
      'openDownloadedFolderBtn',
    ) as HTMLButtonElement | null;
    // Only show folder button after a successful download in this session
    if (openDlFolderBtn)
      openDlFolderBtn.style.display = this._lastDownloadId ? 'inline-flex' : 'none';

    // Release notes content visibility
    const rnBox = document.getElementById('releaseNotesBox');
    const rn = document.getElementById('releaseNotes');
    if (rnBox && rn) {
      if (this.updateInfo.releaseNotes && this.updateInfo.hasUpdate) {
        rn.textContent = this.updateInfo.releaseNotes;
        rnBox.style.display = 'block';
      } else {
        rn.textContent = '';
        rnBox.style.display = 'none';
      }
    }
  }

  private async checkUpdateNow() {
    const t = OPTIONS_TRANSLATIONS[this.language];
    const status = document.getElementById('updateStatus');
    const checkBtn = document.getElementById('checkUpdateBtn') as HTMLButtonElement;

    if (status) status.textContent = `${t.status}: ${t.checking}`;

    // Disable button temporarily
    if (checkBtn) {
      checkBtn.disabled = true;
      checkBtn.style.opacity = '0.6';
      checkBtn.style.cursor = 'not-allowed';
    }

    try {
      const resp = (await chrome.runtime.sendMessage({ type: 'CHECK_UPDATE_NOW' })) as
        | { updateInfo: UpdateInfo }
        | { error: string; remainingSeconds?: number; updateInfo?: UpdateInfo }
        | undefined;

      if (resp && 'error' in resp) {
        // Handle rate limit error
        if (resp.remainingSeconds) {
          const message =
            this.language === 'vi'
              ? `Vui lòng đợi ${resp.remainingSeconds} giây trước khi kiểm tra lại`
              : `Please wait ${resp.remainingSeconds} seconds before checking again`;

          if (status) status.textContent = `${t.status}: ⏳ ${message}`;

          // Start countdown timer
          this.startUpdateCooldownTimer(resp.remainingSeconds, checkBtn);

          // If we have cached update info, use it
          if (resp.updateInfo) {
            this.updateInfo = resp.updateInfo;
          }
        } else {
          if (status) status.textContent = `${t.status}: ❌ ${resp.error}`;
          // Re-enable button on other errors
          if (checkBtn) {
            checkBtn.disabled = false;
            checkBtn.style.opacity = '1';
            checkBtn.style.cursor = 'pointer';
          }
        }
      } else if (resp && 'updateInfo' in resp) {
        this.updateInfo = resp.updateInfo;
        // Start 60s cooldown after successful check
        this.startUpdateCooldownTimer(60, checkBtn);
      }
    } catch (e) {
      console.error(e);
      // Re-enable button on error
      if (checkBtn) {
        checkBtn.disabled = false;
        checkBtn.style.opacity = '1';
        checkBtn.style.cursor = 'pointer';
      }
    }
    this.renderUpdateInfo();
  }

  private startUpdateCooldownTimer(seconds: number, button: HTMLButtonElement | null) {
    // Clear existing timer
    if (this.updateCheckCooldownTimer) {
      clearInterval(this.updateCheckCooldownTimer);
    }

    let remaining = seconds;

    const updateButtonText = () => {
      if (button) {
        // Update only the span text, not the entire button (to preserve icon)
        const textSpan = button.querySelector('#checkUpdateBtnText');
        const text = this.language === 'vi' ? `Đợi ${remaining}s...` : `Wait ${remaining}s...`;
        if (textSpan) {
          textSpan.textContent = text;
        } else {
          // Fallback if span not found
          button.textContent = text;
        }
      }
    };

    // Initial update
    updateButtonText();

    this.updateCheckCooldownTimer = window.setInterval(() => {
      remaining--;

      if (remaining <= 0) {
        // Re-enable button and restore text
        if (button) {
          button.disabled = false;
          button.style.opacity = '1';
          button.style.cursor = 'pointer';

          // Restore original text in span
          const textSpan = button.querySelector('#checkUpdateBtnText');
          const t = OPTIONS_TRANSLATIONS[this.language];
          if (textSpan) {
            textSpan.textContent = t.checkUpdate;
          } else {
            button.textContent = t.checkUpdate;
          }
        }

        if (this.updateCheckCooldownTimer) {
          clearInterval(this.updateCheckCooldownTimer);
          this.updateCheckCooldownTimer = null;
        }
      } else {
        updateButtonText();
      }
    }, 1000);
  }

  private async downloadUpdate() {
    try {
      const resp = (await chrome.runtime.sendMessage({ type: 'DOWNLOAD_UPDATE' })) as
        | { success: true; path: string }
        | { error: string }
        | undefined;
      if (resp && 'success' in resp) {
        // Track last download id to enable 'Open downloaded folder'
        this._lastDownloadId = resp.path;
        this.renderUpdateInfo();
        this.showSaveNotification();
        // Show install guide modal
        this.showInstallGuideModal();
      }
    } catch (e) {
      console.error(e);
    }
  }

  // Keep id of last download to open folder
  private _lastDownloadId: string | null = null;
  private async openDownloadedFolder() {
    try {
      if (!this._lastDownloadId) return;
      const idNum = Number(this._lastDownloadId);
      if (Number.isFinite(idNum)) {
        // This will show the downloaded item in the OS file manager
        await chrome.downloads.show(idNum);
      }
    } catch (e) {
      console.error(e);
    }
  }

  private showInstallGuideModal() {
    const t = OPTIONS_TRANSLATIONS[this.language];

    // Create modal overlay
    const modal = document.createElement('div');
    modal.id = 'installGuideModal';
    modal.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.6);
      z-index: 10000;
      display: flex;
      align-items: center;
      justify-content: center;
      animation: fadeIn 0.2s ease-out;
    `;

    modal.innerHTML = `
      <div style="
        background: var(--bg-primary);
        border-radius: 16px;
        padding: 32px;
        max-width: 600px;
        width: 90%;
        box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
        animation: slideUp 0.3s ease-out;
      ">
        <h2 style="margin: 0 0 12px; font-size: 28px; color: var(--text-primary);">
          🎉 ${t.updateDownloaded}
        </h2>
        <p style="color: var(--text-secondary); margin: 0 0 24px; font-size: 14px; line-height: 1.6;">
          ${t.installSteps}
        </p>

        <ol style="
          text-align: left;
          line-height: 2.4;
          margin: 24px 0;
          padding-left: 28px;
          color: var(--text-primary);
          font-size: 14px;
        ">
          <li style="margin-bottom: 12px;">
            <strong style="font-size: 14px;">${t.step1}</strong>
          </li>
          <li style="margin-bottom: 12px;">
            <strong style="font-size: 14px;">${t.step2}</strong><br/>
            <span style="color: var(--text-secondary); font-size: 13px; display: inline-block; margin-top: 4px;">${t.step2Hint}</span>
          </li>
          <li>
            <strong style="font-size: 14px;">${t.step3}</strong>
          </li>
        </ol>

        <div style="
          background: #FFF7ED;
          padding: 16px 20px;
          border-radius: 8px;
          margin-bottom: 24px;
          border-left: 4px solid #F59E0B;
        ">
          <div style="color: #92400E; font-size: 14px; line-height: 1.6;">
            💡 <strong>${t.tip}:</strong> ${t.tipHint}
          </div>
        </div>

        <div style="
          display: flex;
          gap: 8px;
          justify-content: center;
          flex-wrap: wrap;
        ">
          <button id="modalOpenDownloads" style="
            background: #111;
            color: #fff;
            border: none;
            padding: 12px 18px;
            border-radius: 8px;
            font-size: 14px;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.2s;
          ">
            📂 ${t.openDownloads}
          </button>
          <button id="modalOpenExtensions" style="
            background: var(--bg-primary);
            color: var(--text-primary);
            border: 2px solid var(--border-color);
            padding: 12px 18px;
            border-radius: 8px;
            font-size: 14px;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.2s;
          ">
            🔧 ${t.openExtensions}
          </button>
          <button id="modalClose" style="
            background: var(--bg-primary);
            color: var(--text-primary);
            border: 2px solid var(--border-color);
            padding: 12px 18px;
            border-radius: 8px;
            font-size: 14px;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.2s;
          ">
            ${t.close}
          </button>
        </div>
      </div>
    `;

    // Add animations
    const style = document.createElement('style');
    style.textContent = `
      @keyframes fadeIn {
        from { opacity: 0; }
        to { opacity: 1; }
      }
      @keyframes slideUp {
        from {
          transform: translateY(20px);
          opacity: 0;
        }
        to {
          transform: translateY(0);
          opacity: 1;
        }
      }
      #modalOpenDownloads:hover {
        background: #000;
        transform: translateY(-2px);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
      }
      #modalOpenExtensions:hover,
      #modalClose:hover {
        transform: translateY(-2px);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
      }
    `;
    document.head.appendChild(style);

    document.body.appendChild(modal);

    // Event listeners
    const openDownloadsBtn = document.getElementById('modalOpenDownloads');
    openDownloadsBtn?.addEventListener('click', () => {
      this.openDownloadedFolder();
    });

    const openExtensionsBtn = document.getElementById('modalOpenExtensions');
    openExtensionsBtn?.addEventListener('click', () => {
      chrome.tabs.create({ url: 'chrome://extensions/' });
    });

    const closeBtn = document.getElementById('modalClose');
    closeBtn?.addEventListener('click', () => {
      modal.remove();
      style.remove();
    });

    // Click overlay to close
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.remove();
        style.remove();
      }
    });
  }

  // ===== Trusted Sites (Whitelist) =====
  private normalizeDomain(input: string): string | null {
    if (!input) return null;
    let s = input.trim().toLowerCase();
    if (!s) return null;
    // strip protocol
    s = s.replace(/^https?:\/\//, '');
    // strip path/query/hash
    s = s.split('/')[0].split('?')[0].split('#')[0];
    // strip port
    s = s.split(':')[0];
    // strip www.
    if (s.startsWith('www.')) s = s.slice(4);
    // basic validation: domain or localhost or IPv4
    const isIPv4 = /^\d{1,3}(?:\.\d{1,3}){3}$/.test(s);
    const isLocal = s === 'localhost';
    const isDomain = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s);
    if (isIPv4 || isLocal || isDomain) return s;
    return null;
  }

  private normalizeList(list: string[]): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const item of list) {
      const d = this.normalizeDomain(String(item || ''));
      if (d && !seen.has(d)) {
        seen.add(d);
        out.push(d);
      }
    }
    return out;
  }

  private async addTrustedDomain(value: string) {
    const norm = this.normalizeDomain(value);
    const input = document.getElementById('trustedDomainInput') as HTMLInputElement | null;
    if (!norm) {
      if (input) input.value = '';
      return;
    }

    // Check if domain is already in blacklist
    if (this.userBlacklist.includes(norm)) {
      const t = OPTIONS_TRANSLATIONS[this.language];
      alert(t.domainInBlacklist(norm));
      if (input) input.value = '';
      return;
    }

    // CRITICAL: Require PIN verification if PIN protection is enabled
    if (this.pinData.enabled) {
      this.showPinModal('verify', async () => {
        // PIN verified - proceed with adding domain
        if (!this.userWhitelist.includes(norm)) {
          this.userWhitelist = this.normalizeList([...this.userWhitelist, norm]);
          await chrome.storage.local.set({ userWhitelist: this.userWhitelist });
          this.renderTrustedList();
          this.showSaveNotification();
        }
        if (input) input.value = '';
      });
      return;
    }

    // No PIN protection - add directly
    if (!this.userWhitelist.includes(norm)) {
      this.userWhitelist = this.normalizeList([...this.userWhitelist, norm]);
      await chrome.storage.local.set({ userWhitelist: this.userWhitelist });
      this.renderTrustedList();
      this.showSaveNotification();
    }
    if (input) input.value = '';
  }

  private async removeTrustedDomain(domain: string) {
    const norm = this.normalizeDomain(domain);
    if (!norm) return;

    // CRITICAL: Require PIN verification if PIN protection is enabled
    if (this.pinData.enabled) {
      this.showPinModal('verify', async () => {
        // PIN verified - proceed with removing domain
        const next = this.userWhitelist.filter((d) => d !== norm);
        if (next.length !== this.userWhitelist.length) {
          this.userWhitelist = next;
          await chrome.storage.local.set({ userWhitelist: this.userWhitelist });
          this.renderTrustedList();
          this.showSaveNotification();
        }
      });
      return;
    }

    // No PIN protection - remove directly
    const next = this.userWhitelist.filter((d) => d !== norm);
    if (next.length !== this.userWhitelist.length) {
      this.userWhitelist = next;
      await chrome.storage.local.set({ userWhitelist: this.userWhitelist });
      this.renderTrustedList();
      this.showSaveNotification();
    }
  }

  private renderTrustedList() {
    const listEl = document.getElementById('trustedList');
    const emptyEl = document.getElementById('trustedEmpty');
    if (!listEl || !emptyEl) return;
    listEl.innerHTML = '';
    if (!this.userWhitelist || this.userWhitelist.length === 0) {
      emptyEl.style.display = 'block';
      return;
    }
    emptyEl.style.display = 'none';
    // Render chips
    for (const domain of this.userWhitelist) {
      const li = document.createElement('li');
      li.style.cssText =
        'display:flex; align-items:center; gap:6px; padding:6px 10px; border:1px solid var(--border-color); border-radius:999px; background:var(--bg-primary); color:var(--text-primary);';
      const span = document.createElement('span');
      span.textContent = domain;
      span.style.cssText = 'font-size:13px;';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.domain = domain;
      btn.textContent = '×';
      btn.setAttribute('aria-label', 'Remove');
      btn.style.cssText =
        'background:transparent; border:none; color:var(--text-secondary); cursor:pointer; font-size:16px; line-height:1; padding:0 2px;';
      li.appendChild(span);
      li.appendChild(btn);
      listEl.appendChild(li);
    }
  }

  // ===== Blacklist =====
  private async addBlacklistDomain(value: string) {
    const norm = this.normalizeDomain(value);
    const input = document.getElementById('blacklistDomainInput') as HTMLInputElement | null;
    if (!norm) {
      if (input) input.value = '';
      return;
    }

    // Check if domain is already in whitelist
    if (this.userWhitelist.includes(norm)) {
      const t = OPTIONS_TRANSLATIONS[this.language];
      alert(t.domainInWhitelist(norm));
      if (input) input.value = '';
      return;
    }

    if (!this.userBlacklist.includes(norm)) {
      this.userBlacklist = this.normalizeList([...this.userBlacklist, norm]);
      await chrome.storage.local.set({ userBlacklist: this.userBlacklist });
      this.renderBlacklistList();
      this.showSaveNotification();
    }
    if (input) input.value = '';
  }

  private async removeBlacklistDomain(domain: string) {
    this.requirePinForAction(async () => {
      const norm = this.normalizeDomain(domain);
      if (!norm) return;
      const next = this.userBlacklist.filter((d) => d !== norm);
      if (next.length !== this.userBlacklist.length) {
        this.userBlacklist = next;
        await chrome.storage.local.set({ userBlacklist: this.userBlacklist });
        this.renderBlacklistList();
        this.showSaveNotification();
      }
    });
  }

  private renderBlacklistList() {
    const listEl = document.getElementById('blacklistList');
    const emptyEl = document.getElementById('blacklistEmpty');
    if (!listEl || !emptyEl) return;
    listEl.innerHTML = '';
    if (!this.userBlacklist || this.userBlacklist.length === 0) {
      emptyEl.style.display = 'block';
      return;
    }
    emptyEl.style.display = 'none';
    // Render chips with red accent
    for (const domain of this.userBlacklist) {
      const li = document.createElement('li');
      li.style.cssText =
        'display:flex; align-items:center; gap:6px; padding:6px 10px; border:1px solid #DC2626; border-radius:999px; background:#FEF2F2; color:#991B1B;';
      const span = document.createElement('span');
      span.textContent = domain;
      span.style.cssText = 'font-size:13px; font-weight:600;';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.domain = domain;
      btn.textContent = '×';
      btn.setAttribute('aria-label', 'Remove');
      btn.style.cssText =
        'background:transparent; border:none; color:#DC2626; cursor:pointer; font-size:16px; line-height:1; padding:0 2px;';
      li.appendChild(span);
      li.appendChild(btn);
      listEl.appendChild(li);
    }
  }

  // ===== Keyword Blocking =====
  private async addKeyword(value: string) {
    const keyword = value.trim();
    const input = document.getElementById('keywordInput') as HTMLInputElement | null;
    if (!keyword) {
      if (input) input.value = '';
      return;
    }

    // Store keyword as-is (preserve case and spaces for better matching)
    if (!this.blockedKeywords.includes(keyword)) {
      this.blockedKeywords.push(keyword);
      await chrome.storage.local.set({ blockedKeywords: this.blockedKeywords });
      this.renderKeywordsList();
      this.showSaveNotification();
    }
    if (input) input.value = '';
  }
  private async removeKeyword(keyword: string) {
    this.requirePinForAction(async () => {
      const next = this.blockedKeywords.filter((k) => k !== keyword);
      if (next.length !== this.blockedKeywords.length) {
        this.blockedKeywords = next;
        await chrome.storage.local.set({ blockedKeywords: this.blockedKeywords });
        this.renderKeywordsList();
        this.showSaveNotification();
      }
    });
  }

  private renderKeywordsList() {
    const listEl = document.getElementById('keywordsList');
    const emptyEl = document.getElementById('keywordsEmpty');
    if (!listEl || !emptyEl) return;
    listEl.innerHTML = '';
    if (!this.blockedKeywords || this.blockedKeywords.length === 0) {
      emptyEl.style.display = 'block';
      return;
    }
    emptyEl.style.display = 'none';
    // Render keyword chips with same style as blacklist
    for (const keyword of this.blockedKeywords) {
      const li = document.createElement('li');
      li.style.cssText =
        'display:flex; align-items:center; gap:6px; padding:6px 10px; border:2px solid #DC2626; border-radius:999px; background:#FEF2F2; color:#991B1B;';
      const span = document.createElement('span');
      span.textContent = keyword;
      span.style.cssText = 'font-size:13px; font-weight:600; font-family:"Courier New",monospace;';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.keyword = keyword;
      btn.textContent = '×';
      btn.setAttribute('aria-label', 'Remove');
      btn.style.cssText =
        'background:transparent; border:none; color:#DC2626; cursor:pointer; font-size:16px; line-height:1; padding:0 2px;';
      li.appendChild(span);
      li.appendChild(btn);
      listEl.appendChild(li);
    }
  }

  // ===== Category Blocking =====
  private async toggleCategory(category: string, enabled: boolean): Promise<boolean> {
    // Require PIN for both enabling and disabling categories
    return this.requirePinForAction(async () => {
      if (enabled) {
        this.blockedCategories.add(category);
        // Add all keywords from this category
        const categoryKeywords =
          BLOCK_CATEGORIES[category as keyof typeof BLOCK_CATEGORIES]?.keywords || [];
        for (const kw of categoryKeywords) {
          if (!this.blockedKeywords.includes(kw)) {
            this.blockedKeywords.push(kw);
          }
        }
      } else {
        this.blockedCategories.delete(category);
        // Remove keywords from this category
        const categoryKeywords =
          BLOCK_CATEGORIES[category as keyof typeof BLOCK_CATEGORIES]?.keywords || [];
        this.blockedKeywords = this.blockedKeywords.filter((kw) => !categoryKeywords.includes(kw));
      }
      await chrome.storage.local.set({
        blockedCategories: Array.from(this.blockedCategories),
        blockedKeywords: this.blockedKeywords,
      });
      this.renderKeywordsList();
      this.showSaveNotification();
    });
  }

  private renderCategories() {
    // Update category checkboxes based on blockedCategories
    const categoryCheckboxes = document.querySelectorAll(
      'input[type="checkbox"][data-category]',
    ) as NodeListOf<HTMLInputElement>;
    categoryCheckboxes.forEach((checkbox) => {
      const category = checkbox.dataset.category || '';
      checkbox.checked = this.blockedCategories.has(category);
    });
  }

  // ===== PIN Protection =====
  private async hashString(str: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(str);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  private async verifyPin(inputPin: string): Promise<boolean> {
    if (!this.pinData.enabled || !this.pinData.hash) return false;
    const inputHash = await this.hashString(inputPin);
    return inputHash === this.pinData.hash;
  }

  private renderPinStatus() {
    const statusIcon = document.getElementById('pinStatusIcon');
    const statusText = document.getElementById('pinStatusText');
    const enableBtn = document.getElementById('enablePinBtn') as HTMLButtonElement;
    const changeBtn = document.getElementById('changePinBtn') as HTMLButtonElement;
    const disableBtn = document.getElementById('disablePinBtn') as HTMLButtonElement;

    const t = OPTIONS_TRANSLATIONS[this.language];

    if (statusIcon) statusIcon.textContent = this.pinData.enabled ? '🔐' : '🔓';
    if (statusText) statusText.textContent = this.pinData.enabled ? t.pinEnabled : t.pinDisabled;

    if (enableBtn) enableBtn.style.display = this.pinData.enabled ? 'none' : 'inline-flex';
    if (changeBtn) changeBtn.style.display = this.pinData.enabled ? 'inline-flex' : 'none';
    if (disableBtn) disableBtn.style.display = this.pinData.enabled ? 'inline-flex' : 'none';
  }

  private showPinModal(mode: 'set' | 'verify' | 'change' | 'reset', callback?: () => void) {
    const t = OPTIONS_TRANSLATIONS[this.language];
    const modal = document.createElement('div');
    modal.className = 'pin-modal-overlay';
    modal.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.7);
      z-index: 10000;
      display: flex;
      align-items: center;
      justify-content: center;
      animation: fadeIn 0.2s ease-out;
    `;

    let content = '';
    if (mode === 'set' || mode === 'change') {
      content = `
        <div class="pin-modal" style="
          background: var(--bg-primary);
          border-radius: 16px;
          padding: 32px;
          max-width: 450px;
          width: 90%;
          box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
        ">
          <h2 style="margin: 0 0 8px; font-size: 24px; color: var(--text-primary);">
            🔐 ${mode === 'set' ? t.setPinTitle : t.setPinTitle}
          </h2>
          <p style="color: var(--text-secondary); margin: 0 0 24px; font-size: 14px;">
            ${t.setPinDesc}
          </p>

          <div style="display: flex; flex-direction: column; gap: 16px;">
            <div>
              <label style="display: block; margin-bottom: 6px; font-weight: 600; color: var(--text-primary);">
                ${t.enterPin}
              </label>
              <input
                type="password"
                id="pinInput1"
                maxlength="6"
                pattern="[0-9]*"
                inputmode="numeric"
                style="
                  width: 100%;
                  padding: 12px;
                  border: 2px solid var(--border-color);
                  border-radius: 8px;
                  font-size: 18px;
                  letter-spacing: 8px;
                  text-align: center;
                  background: var(--bg-secondary);
                  color: var(--text-primary);
                "
                placeholder="••••••"
              />
            </div>

            <div>
              <label style="display: block; margin-bottom: 6px; font-weight: 600; color: var(--text-primary);">
                ${t.confirmPin}
              </label>
              <input
                type="password"
                id="pinInput2"
                maxlength="6"
                pattern="[0-9]*"
                inputmode="numeric"
                style="
                  width: 100%;
                  padding: 12px;
                  border: 2px solid var(--border-color);
                  border-radius: 8px;
                  font-size: 18px;
                  letter-spacing: 8px;
                  text-align: center;
                  background: var(--bg-secondary);
                  color: var(--text-primary);
                "
                placeholder="••••••"
              />
            </div>

            ${
              mode === 'set'
                ? `
            <div>
              <label style="display: block; margin-bottom: 6px; font-weight: 600; color: var(--text-primary);">
                ${t.securityQuestion}
              </label>
              <input
                type="text"
                id="securityQuestion"
                style="
                  width: 100%;
                  padding: 12px;
                  border: 2px solid var(--border-color);
                  border-radius: 8px;
                  background: var(--bg-secondary);
                  color: var(--text-primary);
                "
                placeholder="${t.securityQuestionPlaceholder}"
              />
            </div>

            <div>
              <label style="display: block; margin-bottom: 6px; font-weight: 600; color: var(--text-primary);">
                ${t.securityAnswer}
              </label>
              <input
                type="text"
                id="securityAnswer"
                style="
                  width: 100%;
                  padding: 12px;
                  border: 2px solid var(--border-color);
                  border-radius: 8px;
                  background: var(--bg-secondary);
                  color: var(--text-primary);
                "
                placeholder="${t.securityAnswerPlaceholder}"
              />
            </div>
            `
                : ''
            }

            <div id="pinError" style="color: #DC2626; font-size: 14px; min-height: 20px;"></div>

            <div style="display: flex; gap: 8px; justify-content: flex-end;">
              <button class="btn btn-secondary" id="pinCancelBtn">
                ${t.cancelBtn}
              </button>
              <button class="btn btn-primary" id="pinConfirmBtn">
                ${t.setPinBtn}
              </button>
            </div>
          </div>
        </div>
      `;
    } else if (mode === 'verify') {
      content = `
        <div class="pin-modal" style="
          background: var(--bg-primary);
          border-radius: 16px;
          padding: 32px;
          max-width: 400px;
          width: 90%;
          box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
        ">
          <h2 style="margin: 0 0 8px; font-size: 24px; color: var(--text-primary);">
            🔐 ${t.verifyPinTitle}
          </h2>
          <p style="color: var(--text-secondary); margin: 0 0 24px; font-size: 14px;">
            ${t.verifyPinDesc}
          </p>

          <div style="display: flex; flex-direction: column; gap: 16px;">
            <div>
              <input
                type="password"
                id="pinVerifyInput"
                maxlength="6"
                pattern="[0-9]*"
                inputmode="numeric"
                autofocus
                style="
                  width: 100%;
                  padding: 16px;
                  border: 2px solid var(--border-color);
                  border-radius: 8px;
                  font-size: 24px;
                  letter-spacing: 12px;
                  text-align: center;
                  background: var(--bg-secondary);
                  color: var(--text-primary);
                "
                placeholder="••••••"
              />
            </div>

            <div id="pinError" style="color: #DC2626; font-size: 14px; min-height: 20px;"></div>

            <a href="#" id="forgotPinLink" style="text-align: center; color: var(--color-primary); font-size: 14px;">
              ${t.forgotPin}
            </a>

            <div style="display: flex; gap: 8px; justify-content: flex-end;">
              <button class="btn btn-secondary" id="pinCancelBtn">
                ${t.cancelBtn}
              </button>
              <button class="btn btn-primary" id="pinVerifyBtn">
                ${t.verifyBtn}
              </button>
            </div>
          </div>
        </div>
      `;
    } else if (mode === 'reset') {
      content = `
        <div class="pin-modal" style="
          background: var(--bg-primary);
          border-radius: 16px;
          padding: 32px;
          max-width: 450px;
          width: 90%;
          box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
        ">
          <h2 style="margin: 0 0 8px; font-size: 24px; color: var(--text-primary);">
            🔑 ${t.resetPinTitle}
          </h2>
          <p style="color: var(--text-secondary); margin: 0 0 24px; font-size: 14px;">
            ${t.resetPinDesc}
          </p>

          <div style="display: flex; flex-direction: column; gap: 16px;">
            <div>
              <label style="display: block; margin-bottom: 6px; font-weight: 600; color: var(--text-primary);">
                ${this.pinData.securityQuestion || t.securityQuestion}
              </label>
              <input
                type="text"
                id="resetAnswerInput"
                autofocus
                style="
                  width: 100%;
                  padding: 12px;
                  border: 2px solid var(--border-color);
                  border-radius: 8px;
                  background: var(--bg-secondary);
                  color: var(--text-primary);
                "
                placeholder="${t.securityAnswerPlaceholder}"
              />
            </div>

            <div id="pinError" style="color: #DC2626; font-size: 14px; min-height: 20px;"></div>

            <div style="display: flex; gap: 8px; justify-content: flex-end;">
              <button class="btn btn-secondary" id="pinCancelBtn">
                ${t.cancelBtn}
              </button>
              <button class="btn btn-primary" id="pinResetBtn">
                ${t.verifyBtn}
              </button>
            </div>
          </div>
        </div>
      `;
    }

    modal.innerHTML = content;
    document.body.appendChild(modal);

    // Event handlers
    const cancelBtn = modal.querySelector('#pinCancelBtn') as HTMLButtonElement;
    const errorDiv = modal.querySelector('#pinError') as HTMLDivElement;

    const handleModalClose = () => {
      modal.remove();
      // If there's a pending resolver, resolve with false (cancelled)
      if (this.pinModalResolver) {
        this.pinModalResolver(false);
        this.pinModalResolver = null;
      }
    };

    cancelBtn?.addEventListener('click', handleModalClose);

    modal.addEventListener('click', (e) => {
      if (e.target === modal) handleModalClose();
    });

    if (mode === 'set' || mode === 'change') {
      const input1 = modal.querySelector('#pinInput1') as HTMLInputElement;
      const input2 = modal.querySelector('#pinInput2') as HTMLInputElement;
      const confirmBtn = modal.querySelector('#pinConfirmBtn') as HTMLButtonElement;
      const questionInput = modal.querySelector('#securityQuestion') as HTMLInputElement | null;
      const answerInput = modal.querySelector('#securityAnswer') as HTMLInputElement | null;

      input1?.focus();

      const handleConfirm = async () => {
        const pin1 = input1.value;
        const pin2 = input2.value;

        if (pin1.length < 4 || pin1.length > 6) {
          errorDiv.textContent = t.pinTooShort;
          return;
        }

        if (pin1 !== pin2) {
          errorDiv.textContent = t.pinMismatch;
          return;
        }

        if (!/^\d+$/.test(pin1)) {
          errorDiv.textContent = t.pinTooShort;
          return;
        }

        if (mode === 'set') {
          const question = questionInput?.value.trim() || '';
          const answer = answerInput?.value.trim() || '';

          if (!question || !answer) {
            errorDiv.textContent = t.pinMismatch;
            return;
          }

          const pinHash = await this.hashString(pin1);
          const answerHash = await this.hashString(answer.toLowerCase());

          this.pinData = {
            enabled: true,
            hash: pinHash,
            securityQuestion: question,
            securityAnswerHash: answerHash,
          };

          await chrome.storage.local.set({ pinData: this.pinData });
          modal.remove();
          this.renderPinStatus();
          alert(t.pinSetSuccess);
        } else if (mode === 'change') {
          const pinHash = await this.hashString(pin1);
          this.pinData.hash = pinHash;
          await chrome.storage.local.set({ pinData: this.pinData });
          modal.remove();
          this.renderPinStatus();
          alert(t.pinChangeSuccess);
        }
      };

      confirmBtn?.addEventListener('click', handleConfirm);
      input2?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') handleConfirm();
      });
    } else if (mode === 'verify') {
      const input = modal.querySelector('#pinVerifyInput') as HTMLInputElement;
      const verifyBtn = modal.querySelector('#pinVerifyBtn') as HTMLButtonElement;
      const forgotLink = modal.querySelector('#forgotPinLink') as HTMLAnchorElement;

      input?.focus();

      const handleVerify = async () => {
        const pin = input.value;
        const isValid = await this.verifyPin(pin);

        if (isValid) {
          modal.remove();
          if (callback) callback();
        } else {
          errorDiv.textContent = t.wrongPin;
          input.value = '';
          input.focus();
        }
      };

      verifyBtn?.addEventListener('click', handleVerify);
      input?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') handleVerify();
      });

      forgotLink?.addEventListener('click', (e) => {
        e.preventDefault();
        modal.remove();
        this.showPinModal('reset');
      });
    } else if (mode === 'reset') {
      const input = modal.querySelector('#resetAnswerInput') as HTMLInputElement;
      const resetBtn = modal.querySelector('#pinResetBtn') as HTMLButtonElement;

      input?.focus();

      const handleReset = async () => {
        const answer = input.value.trim().toLowerCase();
        const answerHash = await this.hashString(answer);

        if (answerHash === this.pinData.securityAnswerHash) {
          this.pinData = {
            enabled: false,
            hash: null,
            securityQuestion: null,
            securityAnswerHash: null,
          };
          await chrome.storage.local.set({ pinData: this.pinData });
          modal.remove();
          this.renderPinStatus();
          alert(t.resetPinSuccess);
          // Automatically show set PIN modal
          setTimeout(() => this.showPinModal('set'), 300);
        } else {
          errorDiv.textContent = t.wrongAnswer;
          input.value = '';
          input.focus();
        }
      };

      resetBtn?.addEventListener('click', handleReset);
      input?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') handleReset();
      });
    }
  }

  private setupPinEventListeners() {
    const enableBtn = document.getElementById('enablePinBtn');
    const changeBtn = document.getElementById('changePinBtn');
    const disableBtn = document.getElementById('disablePinBtn');

    enableBtn?.addEventListener('click', () => {
      this.showPinModal('set');
    });

    changeBtn?.addEventListener('click', () => {
      this.showPinModal('verify', () => {
        this.showPinModal('change');
      });
    });

    disableBtn?.addEventListener('click', () => {
      this.showPinModal('verify', async () => {
        const t = OPTIONS_TRANSLATIONS[this.language];
        this.pinData = {
          enabled: false,
          hash: null,
          securityQuestion: null,
          securityAnswerHash: null,
        };
        await chrome.storage.local.set({ pinData: this.pinData });
        this.renderPinStatus();
        alert(t.pinDisableSuccess);
      });
    });
  }

  private async requirePinForAction(action: () => void | Promise<void>): Promise<boolean> {
    if (this.pinData.enabled) {
      return new Promise((resolve) => {
        this.pinModalResolver = resolve;

        this.showPinModal('verify', async () => {
          await action();
          if (this.pinModalResolver) {
            this.pinModalResolver(true); // PIN verified and action executed
            this.pinModalResolver = null;
          }
        });
      });
    } else {
      await action();
      return true; // No PIN required, action executed
    }
  }
}

// Initialize options page
document.addEventListener('DOMContentLoaded', () => {
  new OptionsPage();
});

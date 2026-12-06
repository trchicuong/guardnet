// Popup Script - UI Logic & Stats Display
import { POPUP_TRANSLATIONS } from './data/translations';

interface Stats {
  blockedScripts: number;
  phishingWarnings: number;
  lastUpdate: number;
}

class PopupUI {
  private theme: 'light' | 'dark' = 'light';
  private language: 'en' | 'vi' = 'en';
  private stats: Stats = {
    blockedScripts: 0,
    phishingWarnings: 0,
    lastUpdate: Date.now(),
  };

  private features = {
    phishingDetection: true,
    scriptBlocking: true,
  };

  constructor() {
    this.init();
  }

  private async init() {
    // Load theme, language & feature preferences
    const data = await chrome.storage.local.get(['theme', 'features', 'language']);
    this.theme = data.theme || 'light';
    if (data.language && (data.language === 'en' || data.language === 'vi')) {
      this.language = data.language;
    }
    this.applyTheme();
    if (data.features) {
      this.features = { ...this.features, ...data.features };
    }

    // Load stats
    await this.loadStats();

    // Load and update safety score
    await this.updateSafetyScore();

    // Setup event listeners
    this.setupEventListeners();

    // Setup feature toggles in feature-item
    this.setupFeatureToggles();

    // Update UI text for language
    this.updateLanguageUI();

    // Listen for language changes in storage
    chrome.storage.onChanged.addListener((changes, area) => {
      if (
        area === 'local' &&
        changes.language &&
        (changes.language.newValue === 'en' || changes.language.newValue === 'vi')
      ) {
        this.language = changes.language.newValue;
        this.updateLanguageUI();
      }
    });

    // Update stats every 2 seconds
    setInterval(() => this.loadStats(), 2000);

    // Lắng nghe message LANGUAGE_CHANGED từ options
    chrome.runtime.onMessage.addListener((message) => {
      if (
        message &&
        message.type === 'LANGUAGE_CHANGED' &&
        (message.language === 'en' || message.language === 'vi')
      ) {
        this.language = message.language;
        this.updateLanguageUI();
      }
    });
  }

  private setupEventListeners() {
    // Theme toggle
    const themeToggle = document.getElementById('themeToggle');
    themeToggle?.addEventListener('click', () => this.toggleTheme());

    // Reset button
    const resetBtn = document.getElementById('resetBtn');
    resetBtn?.addEventListener('click', () => this.resetStats());

    // Settings button
    const settingsBtn = document.getElementById('settingsBtn');
    settingsBtn?.addEventListener('click', () => this.openSettings());
  }

  private openSettings() {
    // Open Chrome extension settings page
    chrome.runtime.openOptionsPage();
  }

  private async toggleTheme() {
    this.theme = this.theme === 'light' ? 'dark' : 'light';
    await chrome.storage.local.set({ theme: this.theme });
    this.applyTheme();
  }

  private applyTheme() {
    document.documentElement.setAttribute('data-theme', this.theme);
  }

  private async loadStats() {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'GET_STATS' });
      if (response && response.stats) {
        this.stats = response.stats;
        this.updateUI();
      }
    } catch {
      // Background might not be ready, use default stats
      this.updateUI();
    }
  }

  private async updateSafetyScore() {
    try {
      // Get current tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id) {
        this.showUnanalyzedState();
        return;
      }

      // Get analysis level and details from content script
      const response = await chrome.tabs.sendMessage(tab.id, { type: 'GET_ANALYSIS_LEVEL' });

      let score = 100;
      let level: 'safe' | 'caution' | 'danger' = 'safe';
      let subtitle = '';
      let detailsHtml = '';

      if (response && response.level) {
        level = response.level;
        const details = response.details;

        // ========== INTELLIGENT SCORE CALCULATION ==========
        if (details && details.confidence !== undefined) {
          // Invert confidence: high threat confidence = low safety score
          score = Math.round((1 - details.confidence) * 100);

          // Apply intelligent boundaries based on detection layers
          if (level === 'danger') {
            // Danger: 0-35 range
            score = Math.min(score, 35);

            // Extra penalty for critical factors
            if (details.factors?.hasTyposquatting) score -= 10;
            if (details.factors?.hasPasswordFields > 0 && !details.factors?.hasHttps) score -= 15;
            if (details.behaviorScore > 0.6) score -= 10; // High suspicious behavior

            score = Math.max(score, 0); // Floor at 0
          } else if (level === 'caution') {
            // Caution: 36-70 range
            score = Math.min(Math.max(score, 36), 70);

            // Adjust based on risk factors
            if (details.factors?.hasSuspiciousUrl) score -= 5;
            if (details.factors?.hasIframes > 2) score -= 5;
            if (details.behaviorScore > 0.4) score -= 5;
          } else {
            // Safe: 71-100 range
            score = Math.max(score, 71);

            // Bonus for positive indicators
            if (details.factors?.hasHttps) score += 5;
            if (details.mlScore < 0.2 && details.ruleBasedScore < 0.2) score += 5; // Very low threat

            score = Math.min(score, 100); // Cap at 100
          }
        } else {
          // Fallback to simple logic
          if (level === 'danger') score = 20;
          else if (level === 'caution') score = 60;
          else score = 95;
        }

        // ========== BUILD INTELLIGENT SUBTITLE WITH RISK FACTORS ==========
        if (details) {
          const risks: string[] = [];
          const positives: string[] = [];

          if (this.language === 'vi') {
            // Negative factors (risks)
            if (!details.factors.hasHttps) risks.push('❌ Không HTTPS');
            if (details.factors.hasTyposquatting) risks.push('⚠️ Giả mạo');
            if (details.factors.hasSuspiciousUrl) risks.push('⚠️ URL nguy hiểm');
            if (details.factors.hasPasswordFields > 0)
              risks.push(`🔐 ${details.factors.hasPasswordFields} password`);
            if (details.factors.hasForms > 3) risks.push(`📝 ${details.factors.hasForms} forms`);
            if (details.factors.hasIframes > 1)
              risks.push(`🪟 ${details.factors.hasIframes} iframe`);
            if (details.behaviorScore > 0.5) risks.push('🕵️ Hành vi đáng ngờ');

            // Positive factors (safe indicators)
            if (details.factors.hasHttps) positives.push('✅ HTTPS');
            if (details.mlScore < 0.3 && details.ruleBasedScore < 0.3)
              positives.push('✅ AI/Quy tắc OK');
            if (details.behaviorScore === 0) positives.push('✅ Hành vi bình thường');

            // Build subtitle
            if (level === 'danger') {
              subtitle = `🚨 Nguy hiểm cao: ${(details.confidence * 100).toFixed(
                0,
              )}% • Điểm: ${score}/100`;
            } else if (level === 'caution') {
              subtitle = `⚡ Cảnh báo: ${(details.confidence * 100).toFixed(
                0,
              )}% • Điểm: ${score}/100`;
            } else {
              subtitle = `✓ An toàn: ${score}/100 điểm`;
            }
          } else {
            // Negative factors (risks)
            if (!details.factors.hasHttps) risks.push('❌ No HTTPS');
            if (details.factors.hasTyposquatting) risks.push('⚠️ Impersonation');
            if (details.factors.hasSuspiciousUrl) risks.push('⚠️ Bad URL');
            if (details.factors.hasPasswordFields > 0)
              risks.push(`🔐 ${details.factors.hasPasswordFields} pwd`);
            if (details.factors.hasForms > 3) risks.push(`📝 ${details.factors.hasForms} forms`);
            if (details.factors.hasIframes > 1)
              risks.push(`🪟 ${details.factors.hasIframes} iframe`);
            if (details.behaviorScore > 0.5) risks.push('🕵️ Suspicious behavior');

            // Positive factors
            if (details.factors.hasHttps) positives.push('✅ HTTPS');
            if (details.mlScore < 0.3 && details.ruleBasedScore < 0.3)
              positives.push('✅ AI/Rules OK');
            if (details.behaviorScore === 0) positives.push('✅ Normal behavior');

            // Build subtitle
            if (level === 'danger') {
              subtitle = `🚨 High Threat: ${(details.confidence * 100).toFixed(
                0,
              )}% • Score: ${score}/100`;
            } else if (level === 'caution') {
              subtitle = `⚡ Risk Alert: ${(details.confidence * 100).toFixed(
                0,
              )}% • Score: ${score}/100`;
            } else {
              subtitle = `✓ Safe: ${score}/100`;
            }
          }

          // ========== COMPACT ANALYSIS DISPLAY ==========
          const t = POPUP_TRANSLATIONS[this.language];

          // Build compact info line
          const compactInfo: string[] = [];

          // Add top 2-3 critical risks only
          if (risks.length > 0) {
            const topRisks = risks.slice(0, 3);
            compactInfo.push(`<span style="color: #ff4444;">${topRisks.join(' • ')}</span>`);
          }

          // Add 1 positive if safe
          if (positives.length > 0 && level === 'safe') {
            compactInfo.push(`<span style="color: #4caf50;">${positives[0]}</span>`);
          }

          // Show compact info
          if (compactInfo.length > 0) {
            detailsHtml += `<div style="margin-top: 8px; font-size: 11px;">${compactInfo.join(
              ' ',
            )}</div>`;
          }

          // ========== UNIFIED ANALYSIS BAR (Compact Design) ==========
          const analysisItems: string[] = [];

          // Smart Analysis (Priority 1)
          if (details.smartAnalysis) {
            const sa = details.smartAnalysis;
            const trustIcon = sa.domainTrust >= 70 ? '🟢' : sa.domainTrust >= 40 ? '🟡' : '🔴';
            analysisItems.push(`${trustIcon}${sa.domainTrust}%`);

            // Add compact indicators
            if (sa.falsePositiveRisk === 'high') analysisItems.push('✓');
            if (sa.hasEducationalContent) analysisItems.push('📚');
          }

          // AI Score (Priority 2)
          if (details.mlScore > 0) {
            const mlPercent = (details.mlScore * 100).toFixed(0);
            const mlIcon = details.mlScore > 0.7 ? '🔴' : details.mlScore > 0.4 ? '🟡' : '🟢';
            analysisItems.push(`${mlIcon}AI:${mlPercent}%`);
          }

          // Rule Score (Priority 3)
          if (details.ruleBasedScore > 0) {
            const rulePercent = (details.ruleBasedScore * 100).toFixed(0);
            const ruleIcon =
              details.ruleBasedScore > 0.7 ? '🔴' : details.ruleBasedScore > 0.4 ? '🟡' : '🟢';
            analysisItems.push(`${ruleIcon}${t.ruleShort}:${rulePercent}%`);
          }

          // Behavior Score (Priority 4)
          if (details.behaviorScore !== undefined && details.behaviorScore > 0) {
            const behaviorPercent = (details.behaviorScore * 100).toFixed(0);
            const behaviorIcon =
              details.behaviorScore > 0.6 ? '🔴' : details.behaviorScore > 0.3 ? '🟡' : '🟢';
            analysisItems.push(`${behaviorIcon}${t.behaviorShort}:${behaviorPercent}%`);
          }

          // Unified compact bar
          if (analysisItems.length > 0) {
            detailsHtml += `<div style="margin-top: 8px; padding: 5px 8px; background: linear-gradient(135deg, rgba(103, 58, 183, 0.08), rgba(63, 81, 181, 0.08)); border-radius: 6px; font-size: 10px; font-family: 'Segoe UI', system-ui, sans-serif; display: flex; align-items: center; justify-content: space-between;">
              <span style="opacity: 0.6; font-size: 9px;">${t.smartAnalysis}</span>
              <span style="font-weight: 500; letter-spacing: 0.3px;">${analysisItems.join(
                ' | ',
              )}</span>
            </div>`;
          }
        } else {
          // Fallback subtitle
          if (level === 'danger') {
            subtitle =
              this.language === 'vi'
                ? '⚠️ Trang web này có nguy cơ cao'
                : '⚠️ This page has high risk';
          } else if (level === 'caution') {
            subtitle =
              this.language === 'vi'
                ? '⚡ Cần thận trọng khi truy cập'
                : '⚡ Exercise caution on this page';
          } else {
            const t = POPUP_TRANSLATIONS[this.language];
            subtitle = t.safeWebsite;
          }
        }

        // Update UI
        const scoreValue = document.getElementById('scoreValue');
        const scoreLabel = document.getElementById('scoreLabel');
        const scoreTitle = document.getElementById('scoreTitle');
        const scoreSubtitle = document.getElementById('scoreSubtitle');
        const scoreRing = document.getElementById('scoreRing');
        const safetyScore = document.querySelector('.safety-score');

        if (scoreValue) scoreValue.textContent = score.toString();
        if (scoreLabel) {
          scoreLabel.textContent =
            this.language === 'vi'
              ? level === 'safe'
                ? 'An toàn'
                : level === 'caution'
                ? 'Cảnh báo'
                : 'Nguy hiểm'
              : level === 'safe'
              ? 'Safe'
              : level === 'caution'
              ? 'Caution'
              : 'Danger';
        }
        if (scoreTitle) {
          const t = POPUP_TRANSLATIONS[this.language];
          scoreTitle.textContent = t.currentPageSecurity;
        }
        if (scoreSubtitle) {
          scoreSubtitle.innerHTML = subtitle + detailsHtml;
        }

        // ========== ANIMATE RING PROGRESS WITH SMOOTH TRANSITION ==========
        const progress = (score / 100) * 326.73;
        const offset = 326.73 - progress;

        if (scoreRing) {
          // Add transition for smooth animation
          scoreRing.style.transition = 'stroke-dashoffset 0.8s cubic-bezier(0.4, 0, 0.2, 1)';
          scoreRing.style.strokeDashoffset = offset.toString();
        }

        // Animate score value with counting effect
        const scoreValueEl = document.getElementById('scoreValue');
        if (scoreValueEl) {
          const currentScore = parseInt(scoreValueEl.textContent || '0');
          this.animateScore(scoreValueEl, currentScore, score, 800);
        }

        // Update color class with animation
        if (safetyScore) {
          safetyScore.classList.remove('score-safe', 'score-caution', 'score-danger');
          // Small delay for smooth transition
          setTimeout(() => {
            safetyScore.classList.add(`score-${level}`);
          }, 50);
        }
      } else {
        this.showUnanalyzedState();
      }
    } catch {
      // Content script not ready or page not analyzable
      this.showUnanalyzedState();
    }
  }

  private showUnanalyzedState() {
    const scoreValue = document.getElementById('scoreValue');
    const scoreLabel = document.getElementById('scoreLabel');
    const scoreTitle = document.getElementById('scoreTitle');
    const scoreSubtitle = document.getElementById('scoreSubtitle');
    const scoreRing = document.getElementById('scoreRing');
    const safetyScore = document.querySelector('.safety-score');

    const t = POPUP_TRANSLATIONS[this.language];
    if (scoreValue) scoreValue.textContent = '—';
    if (scoreLabel) {
      scoreLabel.textContent = t.notAnalyzed;
    }
    if (scoreTitle) {
      scoreTitle.textContent = t.currentPageSecurity;
    }
    if (scoreSubtitle) {
      scoreSubtitle.textContent = t.waitingAnalysis;
    }

    // Reset ring to empty
    if (scoreRing) {
      scoreRing.style.strokeDashoffset = '326.73';
    }

    // Remove color classes
    if (safetyScore) {
      safetyScore.classList.remove('score-safe', 'score-caution', 'score-danger');
    }
  }

  private updateUI() {
    // Update blocked count
    const blockedCount = document.getElementById('blockedCount');
    if (blockedCount) {
      blockedCount.textContent = this.stats.blockedScripts.toString();
    }

    // Update warning count
    const warningCount = document.getElementById('warningCount');
    if (warningCount) {
      warningCount.textContent = this.stats.phishingWarnings.toString();
    }

    // Update last update time
    const lastUpdate = document.getElementById('lastUpdate');
    if (lastUpdate) {
      lastUpdate.textContent = this.formatTimestamp(this.stats.lastUpdate);
    }

    // Update settings UI
    this.updateSettingsUI();
    // Update language UI
    this.updateLanguageUI();
  }

  private updateLanguageUI() {
    const t = POPUP_TRANSLATIONS[this.language];
    // Header
    const title = document.querySelector('.header-title h1');
    if (title) title.textContent = t.title;
    const subtitle = document.querySelector('.header-title .subtitle');
    if (subtitle) subtitle.textContent = t.subtitle;
    // Stats
    const statLabels = document.querySelectorAll('.stat-label');
    if (statLabels[0]) statLabels[0].textContent = t.scriptsBlocked;
    if (statLabels[1]) statLabels[1].textContent = t.warnings;
    // Status
    const statusTitle = document.querySelector('.status-title');
    if (statusTitle) statusTitle.textContent = t.realtime;
    const statusSubtitle = document.querySelector('.status-subtitle');
    if (statusSubtitle) statusSubtitle.textContent = t.monitoring;
    // Features
    const featureTitles = document.querySelectorAll('.feature-title');
    if (featureTitles[0]) featureTitles[0].textContent = t.phishing;
    if (featureTitles[1]) featureTitles[1].textContent = t.scriptBlock;
    if (featureTitles[2]) featureTitles[2].textContent = t.scanning;
    const featureDescs = document.querySelectorAll('.feature-desc');
    if (featureDescs[0]) featureDescs[0].textContent = t.phishingDesc;
    if (featureDescs[1]) featureDescs[1].textContent = t.scriptBlockDesc;
    if (featureDescs[2]) featureDescs[2].textContent = t.scanningDesc;
    const featureBadges = document.querySelectorAll('.feature-badge');
    if (featureBadges[0]) featureBadges[0].textContent = t.active;
    // Actions
    const resetBtn = document.getElementById('resetBtn');
    const settingsBtn = document.getElementById('settingsBtn');

    if (resetBtn) {
      // Xóa toàn bộ text nodes
      const textNodes = Array.from(resetBtn.childNodes).filter(
        (n) => n.nodeType === Node.TEXT_NODE,
      );
      textNodes.forEach((n) => resetBtn.removeChild(n));
      // Tìm SVG và thêm text sau nó
      const svg = resetBtn.querySelector('svg');
      if (svg) {
        resetBtn.appendChild(document.createTextNode(' ' + t.reset));
      }
    }

    if (settingsBtn) {
      // Xóa toàn bộ text nodes
      const textNodes = Array.from(settingsBtn.childNodes).filter(
        (n) => n.nodeType === Node.TEXT_NODE,
      );
      textNodes.forEach((n) => settingsBtn.removeChild(n));
      // Tìm SVG và thêm text sau nó
      const svg = settingsBtn.querySelector('svg');
      if (svg) {
        settingsBtn.appendChild(document.createTextNode(' ' + t.settings));
      }
    }
    // Footer
    const footerText = document.querySelector('.footer-text');
    if (footerText) {
      const lastUpdateSpan = document.getElementById('lastUpdate');
      if (lastUpdateSpan) {
        footerText.innerHTML = `${t.lastUpdated} <span id="lastUpdate">${lastUpdateSpan.textContent}</span> - © 2025 trchicuong`;
      }
    }
  }

  /**
   * Animate score number with smooth counting effect
   */
  private animateScore(element: HTMLElement, from: number, to: number, duration: number) {
    const startTime = Date.now();
    const difference = to - from;

    const animate = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);

      // Easing function (ease-out-cubic)
      const easeProgress = 1 - Math.pow(1 - progress, 3);

      const currentValue = Math.round(from + difference * easeProgress);
      element.textContent = currentValue.toString();

      if (progress < 1) {
        requestAnimationFrame(animate);
      }
    };

    requestAnimationFrame(animate);
  }

  // Setup listeners for toggles in feature-item
  private setupFeatureToggles() {
    const phishingToggle = document.getElementById('togglePhishing') as HTMLInputElement;
    const scriptBlockToggle = document.getElementById('toggleScriptBlock') as HTMLInputElement;
    phishingToggle?.addEventListener('change', () =>
      this.toggleFeature('phishingDetection', phishingToggle.checked),
    );
    scriptBlockToggle?.addEventListener('change', () =>
      this.toggleFeature('scriptBlocking', scriptBlockToggle.checked),
    );
    this.updateSettingsUI();
  }

  private updateSettingsUI() {
    const phishingToggle = document.getElementById('togglePhishing') as HTMLInputElement;
    const scriptBlockToggle = document.getElementById('toggleScriptBlock') as HTMLInputElement;
    if (phishingToggle) phishingToggle.checked = this.features.phishingDetection;
    if (scriptBlockToggle) scriptBlockToggle.checked = this.features.scriptBlocking;
  }

  // Hash PIN using SHA-256
  private async hashPin(pin: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(pin);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  private async toggleFeature(feature: keyof typeof this.features, enabled: boolean) {
    // Nếu đang TẮT tính năng, kiểm tra PIN
    if (!enabled) {
      const pinData = await chrome.storage.local.get('pinData');
      if (pinData.pinData && pinData.pinData.enabled) {
        const enteredPin = prompt(
          this.language === 'vi'
            ? 'Nhập mã PIN để tắt tính năng bảo vệ:'
            : 'Enter PIN to disable protection feature:',
        );

        // Hash PIN và so sánh
        if (enteredPin) {
          const t = POPUP_TRANSLATIONS[this.language];
          const hashedEnteredPin = await this.hashPin(enteredPin);
          if (hashedEnteredPin !== pinData.pinData.hash) {
            alert(t.incorrectPin);
            // Khôi phục lại trạng thái toggle về enabled
            this.updateSettingsUI();
            return;
          }
        } else {
          // User cancelled prompt
          this.updateSettingsUI();
          return;
        }
      }
    }

    this.features[feature] = enabled;
    await chrome.storage.local.set({ features: this.features });
    this.updateSettingsUI();
    // Optionally: send message to background/content to update behavior
  }

  private formatTimestamp(timestamp: number): string {
    const now = Date.now();
    const diff = now - timestamp;

    if (diff < 5000) return 'Just now';
    if (diff < 60000) return `${Math.floor(diff / 1000)}s ago`;
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    return `${Math.floor(diff / 86400000)}d ago`;
  }

  private async resetStats() {
    const t = POPUP_TRANSLATIONS[this.language];
    if (confirm(t.resetConfirm)) {
      try {
        const response = await chrome.runtime.sendMessage({ type: 'RESET_STATS' });
        if (response && response.stats) {
          this.stats = response.stats;
          this.updateUI();

          // Show success feedback
          const resetBtn = document.getElementById('resetBtn');
          if (resetBtn) {
            const originalText = resetBtn.innerHTML;
            resetBtn.innerHTML = t.resetSuccess;
            resetBtn.style.background = 'var(--color-success)';
            resetBtn.style.color = 'white';

            setTimeout(() => {
              resetBtn.innerHTML = originalText;
              resetBtn.style.background = '';
              resetBtn.style.color = '';
              this.updateLanguageUI();
            }, 2000);
          }
        }
      } catch (error) {
        console.error('Error resetting stats:', error);
        alert(t.resetFail);
      }
    }
  }
}

// Initialize popup
document.addEventListener('DOMContentLoaded', () => {
  new PopupUI();
});

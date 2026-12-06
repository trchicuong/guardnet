/**
 * Behavioral Pattern Analyzer
 * Phân tích hành vi trang web để phát hiện phishing patterns
 *
 * Detects:
 * - Redirect chains (multiple redirects)
 * - Rapid form submissions (urgency tactics)
 * - Clipboard hijacking
 * - Auto-download attempts
 * - Suspicious popups/overlays
 */

export interface BehaviorSignal {
  type: 'redirect' | 'form_manipulation' | 'clipboard' | 'download' | 'popup' | 'timer';
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  riskScore: number; // 0-100
}

export class BehaviorAnalyzer {
  private redirectCount = 0;
  private formSubmitAttempts = 0;
  private clipboardAccessed = false;
  private downloadAttempts = 0;
  private suspiciousTimers: number[] = [];
  private behaviors: BehaviorSignal[] = [];

  /**
   * Monitor page redirects
   */
  monitorRedirects(): void {
    // Detect meta refresh redirects
    const metaRefresh = document.querySelector('meta[http-equiv="refresh"]');
    if (metaRefresh) {
      const content = metaRefresh.getAttribute('content') || '';
      const delay = parseInt(content.split(';')[0]);

      if (delay < 1) {
        // Only flag INSTANT redirects (< 1 second)
        this.behaviors.push({
          type: 'redirect',
          severity: 'high',
          description: 'Instant meta refresh redirect detected',
          riskScore: 40, // Reduced from 70 to 40
        });
      }
    }

    // Monitor JavaScript redirects (simplified - Proxy on location doesn't work well)
    // Track redirect count through page navigation instead
  }

  /**
   * Monitor form manipulation tactics
   */
  monitorFormBehavior(): void {
    const forms = document.querySelectorAll('form');

    forms.forEach((form) => {
      // Detect auto-submit forms
      form.addEventListener('submit', () => {
        this.formSubmitAttempts++;

        // Check if submitted too quickly (< 2 seconds)
        const formAge =
          Date.now() - (form.dataset.createdAt ? parseInt(form.dataset.createdAt) : Date.now());

        if (formAge < 500) {
          // Only flag if submitted < 0.5 seconds (auto-submit)
          this.behaviors.push({
            type: 'form_manipulation',
            severity: 'medium',
            description: 'Form auto-submitted',
            riskScore: 35, // Reduced from 65 to 35
          });
        }
      });

      // Store form creation time
      form.dataset.createdAt = Date.now().toString();

      // Detect hidden forms (with stricter criteria)
      const computedStyle = window.getComputedStyle(form);
      const isHidden =
        computedStyle.display === 'none' ||
        computedStyle.visibility === 'hidden' ||
        computedStyle.opacity === '0';

      // Only flag if form has password field AND is hidden (clear phishing attempt)
      if (isHidden) {
        const hasPasswordField = form.querySelector('input[type="password"]');
        const hasCredentialInputs =
          form.querySelector('input[name*="email"]') ||
          form.querySelector('input[name*="username"]') ||
          form.querySelector('input[name*="password"]');

        if (hasPasswordField || hasCredentialInputs) {
          this.behaviors.push({
            type: 'form_manipulation',
            severity: 'critical',
            description: 'Hidden form with credential fields detected',
            riskScore: 60,
          });
        }
      }
    });
  }

  /**
   * Monitor clipboard access
   */
  monitorClipboard(): void {
    // Track clipboard modifications (not just reading)
    let clipboardModifyCount = 0;

    // Detect if page is MODIFYING clipboard content (potential hijacking)
    document.addEventListener('copy', (e) => {
      // Check if page is intercepting/modifying the copy event
      if (e.defaultPrevented) {
        clipboardModifyCount++;
      }
    });

    // Monitor suspicious clipboard write attempts
    const originalWriteText = navigator.clipboard?.writeText;
    if (originalWriteText) {
      navigator.clipboard.writeText = function (...args) {
        clipboardModifyCount++;

        // Only flag if MULTIPLE clipboard modifications (3+)
        if (clipboardModifyCount >= 3) {
          // Add behavior signal
          window.dispatchEvent(new CustomEvent('clipboard-hijack-detected'));
        }

        return originalWriteText.apply(this, args);
      };
    }

    // Listen for clipboard hijack signal
    window.addEventListener('clipboard-hijack-detected', () => {
      if (!this.behaviors.some((b) => b.type === 'clipboard')) {
        this.behaviors.push({
          type: 'clipboard',
          severity: 'high',
          description: 'Multiple clipboard modifications detected',
          riskScore: 45,
        });
      }
    });
  }

  /**
   * Monitor auto-download attempts
   */
  monitorDownloads(): void {
    // Detect automatic download links
    const downloadLinks = document.querySelectorAll('a[download]');
    if (downloadLinks.length > 0) {
      this.downloadAttempts = downloadLinks.length;

      // Check for hidden download links ONLY if many downloads
      if (downloadLinks.length > 3) {
        let hiddenCount = 0;
        downloadLinks.forEach((link) => {
          const computedStyle = window.getComputedStyle(link as Element);
          if (computedStyle.display === 'none' || computedStyle.visibility === 'hidden') {
            hiddenCount++;
          }
        });

        if (hiddenCount > 0) {
          this.behaviors.push({
            type: 'download',
            severity: 'high',
            description: `${hiddenCount} hidden download links detected`,
            riskScore: 50, // Reduced from 85 to 50
          });
        }
      }
    }
  }

  /**
   * Monitor suspicious timers (countdown urgency tactics)
   */
  monitorTimers(): void {
    // Detect countdown timers in page text
    const pageText = document.body.innerText.toLowerCase();

    const timerPatterns = [
      /\d+:\d+:\d+/, // 00:05:30
      /expires in \d+/i,
      /\d+ (seconds?|minutes?|hours?) (left|remaining)/i,
      /limited time: \d+/i,
    ];

    // Count how many timer patterns found
    let timerCount = 0;
    timerPatterns.forEach((pattern) => {
      if (pattern.test(pageText)) timerCount++;
    });

    // Only flag if MULTIPLE timer patterns (2+)
    if (timerCount >= 2) {
      this.behaviors.push({
        type: 'timer',
        severity: 'low',
        description: 'Multiple countdown timers detected',
        riskScore: 25, // Reduced from 50 to 25
      });
    }
  }

  /**
   * Monitor suspicious popups/overlays
   */
  monitorPopups(): void {
    // Detect full-screen overlays with urgency messages
    const overlays = document.querySelectorAll('div, section, aside');
    let suspiciousOverlayCount = 0;

    overlays.forEach((overlay) => {
      const computedStyle = window.getComputedStyle(overlay as Element);
      const isFullScreen =
        computedStyle.position === 'fixed' &&
        parseInt(computedStyle.width) > window.innerWidth * 0.8 &&
        parseInt(computedStyle.height) > window.innerHeight * 0.8;

      if (isFullScreen) {
        const overlayText = (overlay as HTMLElement).innerText.toLowerCase();

        // Check for urgency/scam keywords in overlay
        const urgencyKeywords = [
          'urgent',
          'warning',
          'virus',
          'infected',
          'expired',
          'suspended',
          'verify',
          'confirm',
          'act now',
        ];
        const hasUrgency = urgencyKeywords.some((kw) => overlayText.includes(kw));

        // Check for fake system messages
        const systemKeywords = ['microsoft', 'windows', 'apple', 'google', 'security alert'];
        const hasFakeSystem = systemKeywords.some((kw) => overlayText.includes(kw));

        if (hasUrgency || hasFakeSystem) {
          suspiciousOverlayCount++;
        }
      }
    });

    // Only flag if suspicious overlay found
    if (suspiciousOverlayCount > 0) {
      this.behaviors.push({
        type: 'popup',
        severity: 'high',
        description: 'Full-screen overlay with urgency/scam message',
        riskScore: 55,
      });
    }

    // Monitor excessive alert() usage
    let alertCount = 0;
    const originalAlert = window.alert;
    window.alert = function (...args) {
      alertCount++;

      // Only flag if MANY alerts (5+)
      if (alertCount >= 5) {
        window.dispatchEvent(new CustomEvent('excessive-alerts-detected'));
      }

      return originalAlert.apply(this, args);
    };

    window.addEventListener('excessive-alerts-detected', () => {
      if (!this.behaviors.some((b) => b.type === 'popup' && b.description.includes('alert'))) {
        this.behaviors.push({
          type: 'popup',
          severity: 'medium',
          description: 'Excessive alert popups detected',
          riskScore: 30,
        });
      }
    });
  }

  /**
   * Run all behavior monitors
   */
  analyzeAll(): BehaviorSignal[] {
    this.behaviors = []; // Reset

    try {
      this.monitorRedirects();
      this.monitorFormBehavior();
      this.monitorClipboard();
      this.monitorDownloads();
      this.monitorTimers();
      this.monitorPopups();
    } catch (err) {
      console.error('[BehaviorAnalyzer] Error during analysis:', err);
    }

    return this.behaviors;
  }

  /**
   * Calculate total risk score from all behaviors
   * IMPROVED: Use weighted average instead of sum to prevent score inflation
   */
  getTotalRiskScore(): number {
    if (this.behaviors.length === 0) return 0;

    // Take the HIGHEST risk score (not sum) to prevent inflation
    const maxScore = Math.max(...this.behaviors.map((b) => b.riskScore));

    // Add small bonus for multiple behaviors (max +20)
    const multipleBehaviorBonus = Math.min((this.behaviors.length - 1) * 5, 20);

    return Math.min(maxScore + multipleBehaviorBonus, 100);
  }

  /**
   * Get severity distribution
   */
  getSeverityDistribution(): { low: number; medium: number; high: number; critical: number } {
    const dist = { low: 0, medium: 0, high: 0, critical: 0 };

    this.behaviors.forEach((b) => {
      dist[b.severity]++;
    });

    return dist;
  }

  /**
   * Get high-priority behaviors (high/critical only)
   */
  getHighPriorityBehaviors(): BehaviorSignal[] {
    return this.behaviors.filter((b) => b.severity === 'high' || b.severity === 'critical');
  }
}

// Singleton instance
let behaviorAnalyzer: BehaviorAnalyzer | null = null;

export function getBehaviorAnalyzer(): BehaviorAnalyzer {
  if (!behaviorAnalyzer) {
    behaviorAnalyzer = new BehaviorAnalyzer();
  }
  return behaviorAnalyzer;
}

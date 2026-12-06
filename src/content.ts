// Content Script - Page Analysis & Warning Display

import { getMLDetector } from './ml-phishing-detector';
import { getContextAnalyzer } from './context-analyzer';
import { getScriptAnalyzer } from './script-analyzer';
import { getBehaviorAnalyzer } from './behavior-analyzer';
import { getSmartAnalyzer } from './smart-analyzer';
import { WHITELIST_DOMAINS } from './data/whitelist';
import {
  URGENCY_KEYWORDS,
  SCAM_KEYWORDS,
  ACCOUNT_THREAT_KEYWORDS,
  SENSITIVE_FIELD_PATTERNS,
} from './data/keywords';
import { BLOCK_CATEGORIES } from './data/categories';
import { CONTENT_TRANSLATIONS } from './data/translations';
import { BALANCED_AUGMENTED_KEYWORDS } from './data/augmented/balanced-augmented';
// Using BALANCED augmented keywords (4,454 - optimal for analysis without performance impact)

// Normalize Vietnamese text - remove diacritics for keyword matching
function normalizeVietnamese(text: string): string {
  if (!text) return '';

  // Map of Vietnamese characters to their non-accented equivalents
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

// Smart keyword validation - prevent false positives
function isValidKeywordForBlocking(keyword: string, url: string): boolean {
  const kw = keyword.toLowerCase();
  const urlLower = url.toLowerCase();

  // 1. Skip very short keywords (< 3 chars) - too generic
  if (kw.length < 3) {
    return false;
  }

  // 2. Skip if keyword is common URL protocol/structure
  const commonUrlParts = ['http', 'https', 'www', 'com', 'net', 'org', 'edu', 'gov'];
  if (commonUrlParts.includes(kw)) {
    return false;
  }

  // 3. Skip if keyword is only special characters or numbers
  if (/^[\d\W_]+$/.test(kw)) {
    return false;
  }

  // 4. Skip if keyword matches common tech terms (unless in suspicious context)
  const techTerms = ['api', 'cdn', 'app', 'web', 'dev', 'test', 'admin', 'user', 'auth', 'login'];
  if (techTerms.includes(kw)) {
    // Only block if there are OTHER suspicious indicators
    const suspiciousPatterns = [
      /\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/, // IP address
      /[а-яА-Я]/, // Cyrillic
      /-{3,}/, // Multiple dashes
      /\d{10,}/, // Long number sequences
    ];
    const hasSuspiciousPattern = suspiciousPatterns.some((pattern) => pattern.test(urlLower));
    if (!hasSuspiciousPattern) {
      return false;
    }
  }

  // 5. Context-aware validation: check where keyword appears
  const keywordIndex = urlLower.indexOf(kw);
  if (keywordIndex !== -1) {
    // Skip if keyword is part of a longer legitimate word
    const before = keywordIndex > 0 ? urlLower[keywordIndex - 1] : '';
    const after =
      keywordIndex + kw.length < urlLower.length ? urlLower[keywordIndex + kw.length] : '';

    // If surrounded by alphanumeric, might be part of longer word
    if (/[a-z0-9]/.test(before) && /[a-z0-9]/.test(after)) {
      // But allow if keyword itself is a complete suspicious word
      const suspiciousWords = ['casino', 'porn', 'sex', 'drug', 'scam', 'phish', 'hack'];
      if (!suspiciousWords.some((sw) => kw.includes(sw))) {
        return false;
      }
    }
  }

  // 6. Allow blocking if keyword appears multiple times (intentional)
  const occurrences = (urlLower.match(new RegExp(kw, 'g')) || []).length;
  if (occurrences >= 2) {
    return true;
  }

  // 7. Allow blocking if keyword is in domain (not just path/query)
  try {
    const urlObj = new URL(url);
    const domain = urlObj.hostname.toLowerCase();
    if (domain.includes(kw)) {
      return true;
    }
  } catch {
    // Invalid URL, check entire string
  }

  return true; // Default: allow blocking
}

function isInList(hostname: string, list: string[]): boolean {
  return list.some((domain) => hostname === domain || hostname.endsWith('.' + domain));
}

function looksLikeFamousDomain(hostname: string): string | null {
  const base = getRegistrableDomain(hostname) || hostname;
  const simplified = simplifyHomoglyphs(base);
  let best: { d: number; w: string } | null = null;
  for (const w of WHITELIST_DOMAINS) {
    const wb = (getRegistrableDomain(w) || w).toLowerCase();
    const d = levenshtein(simplifyHomoglyphs(wb), simplified);
    if (d <= 2) {
      if (!best || d < best.d) best = { d, w: wb };
    }
  }
  if (best && !isInList(hostname, [best.w])) {
    return best.w;
  }
  return null;
}

class ContentAnalyzer {
  private warningShown = false;
  private features = {
    phishingDetection: true,
    scriptBlocking: true,
    aiAnalysis: false,
    behaviorAnalysis: false,
  };
  private language: 'en' | 'vi' = 'en';
  private userWhitelist: string[] = [];
  private userBlacklist: string[] = [];
  private blockedKeywords: string[] = [];
  private blockCategories: string[] = []; // User-enabled block categories
  private currentAnalysisLevel: 'safe' | 'caution' | 'danger' = 'safe';
  private currentAnalysisDetails: {
    level: 'safe' | 'caution' | 'danger';
    confidence: number;
    mlScore: number;
    ruleBasedScore: number;
    behaviorScore: number;
    reasons: string[];
    factors: {
      hasHttps: boolean;
      hasTyposquatting: boolean;
      hasSuspiciousUrl: boolean;
      hasPasswordFields: number;
      hasForms: number;
      hasIframes: number;
      domainAge?: string;
    };
    smartAnalysis?: {
      domainTrust: number;
      domainCategory: 'trusted' | 'neutral' | 'suspicious' | 'unknown';
      legitimateIndicators: number;
      hasEducationalContent: boolean;
      falsePositiveRisk: 'low' | 'medium' | 'high';
    };
  } = {
    level: 'safe',
    confidence: 0,
    mlScore: 0,
    ruleBasedScore: 0,
    behaviorScore: 0,
    reasons: [],
    factors: {
      hasHttps: true,
      hasTyposquatting: false,
      hasSuspiciousUrl: false,
      hasPasswordFields: 0,
      hasForms: 0,
      hasIframes: 0,
    },
  };
  private aiAnalysisCache: Map<
    string,
    { level: 'safe' | 'caution' | 'danger'; reasons: string[]; score?: number; timestamp: number }
  > = new Map();
  private readonly AI_CACHE_TTL_MS = 300000; // 5 minutes cache (ML results are deterministic)

  constructor() {
    this.init();
  }

  private async init() {
    // Load feature toggles & language
    const data = await chrome.storage.local.get([
      'features',
      'language',
      'userWhitelist',
      'userBlacklist',
      'blockedKeywords',
      'blockCategories',
    ]);

    if (data.features) {
      this.features = { ...this.features, ...data.features };
    }
    if (data.language && (data.language === 'vi' || data.language === 'en')) {
      this.language = data.language;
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
    if (Array.isArray(data.blockCategories)) {
      this.blockCategories = data.blockCategories;
    }

    // Listen for feature toggle or language changes
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local') {
        if (changes.features) {
          this.features = { ...this.features, ...changes.features.newValue };
        }
        if (
          changes.language &&
          (changes.language.newValue === 'vi' || changes.language.newValue === 'en')
        ) {
          this.language = changes.language.newValue;
        }
        if (changes.userWhitelist) {
          const list = changes.userWhitelist.newValue;
          if (Array.isArray(list)) this.userWhitelist = this.normalizeList(list);
        }
        if (changes.userBlacklist) {
          const list = changes.userBlacklist.newValue;
          if (Array.isArray(list)) {
            this.userBlacklist = this.normalizeList(list);
            // Re-check if current site is now blacklisted
            this.analyzePage();
          }
        }
        if (changes.blockedKeywords) {
          const list = changes.blockedKeywords.newValue;
          if (Array.isArray(list)) {
            this.blockedKeywords = list;
            // Re-check with new keywords
            this.analyzePage();
          }
        }
        if (changes.blockCategories) {
          const list = changes.blockCategories.newValue;
          if (Array.isArray(list)) {
            this.blockCategories = list;
            // Re-check with new categories
            this.analyzePage();
          }
        }
      }
    });

    // IMPORTANT: Only run analysis if at least one feature is enabled
    const hasAnyFeatureEnabled =
      this.features.phishingDetection ||
      this.features.scriptBlocking ||
      this.features.aiAnalysis ||
      this.features.behaviorAnalysis;

    if (!hasAnyFeatureEnabled) {
      console.log('[Security Guardian] All features disabled - protection inactive');
      return;
    }

    // Check blacklist first before any analysis (only if phishingDetection enabled)
    if (this.features.phishingDetection) {
      const hostname = window.location.hostname;
      if (this.isBlacklisted(hostname)) {
        this.showHardBlock();
        return;
      }

      // Early keyword check (URL only - for immediate blocking from search bar)
      if (this.shouldBlockPageEarly()) {
        this.showHardBlock();
        return;
      }
    }

    // Analyze page content if enabled
    this.analyzePage();

    // Listen for messages from background
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (message.type === 'PHISHING_WARNING' && this.features.phishingDetection) {
        const hostname = window.location.hostname;
        if (!this.isWhitelisted(hostname)) {
          // Re-evaluate with scoring to avoid false positives
          this.analyzePage();
        }
        sendResponse({ success: true });
      } else if (message.type === 'GET_ANALYSIS_LEVEL') {
        sendResponse({
          level: this.currentAnalysisLevel,
          details: this.currentAnalysisDetails,
        });
      }
      return true;
    });

    // Monitor dynamic content changes
    const observer = new MutationObserver(() => {
      this.analyzePage();
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  private async analyzePage() {
    // Always get latest toggles & language
    const data = await chrome.storage.local.get([
      'features',
      'language',
      'userWhitelist',
      'userBlacklist',
    ]);
    const features = { ...this.features, ...(data.features || {}) };

    if (data.language && (data.language === 'vi' || data.language === 'en')) {
      this.language = data.language;
    }
    if (Array.isArray(data.userWhitelist)) {
      this.userWhitelist = this.normalizeList(data.userWhitelist);
    }
    if (Array.isArray(data.userBlacklist)) {
      this.userBlacklist = this.normalizeList(data.userBlacklist);
    }

    const hostname = window.location.hostname;
    const t = CONTENT_TRANSLATIONS[this.language];

    // ========== EARLY EXIT FOR WHITELISTED DOMAINS ==========
    // CRITICAL: Skip ALL analysis for whitelisted domains
    if (this.isWhitelisted(hostname)) {
      this.currentAnalysisLevel = 'safe';
      this.currentAnalysisDetails = {
        level: 'safe',
        confidence: 0,
        mlScore: 0,
        ruleBasedScore: 0,
        behaviorScore: 0,
        reasons: [t.whitelistedDomain],
        factors: {
          hasHttps: window.location.protocol === 'https:',
          hasTyposquatting: false,
          hasSuspiciousUrl: false,
          hasPasswordFields: 0,
          hasForms: 0,
          hasIframes: 0,
        },
      };
      chrome.runtime.sendMessage({ type: 'SET_BADGE_LEVEL', level: 'safe' });
      return; // Skip all checks
    }

    // Check blacklist first - hard block
    if (this.isBlacklisted(hostname)) {
      this.showHardBlock();
      return;
    }

    const reasons: string[] = [];
    let riskScore = 0;

    let analysisLevel: 'safe' | 'caution' | 'danger' = 'safe';
    let mlScore = 0;
    let ruleBasedScore = 0;
    let combinedConfidence = 0;

    // ========== PARALLEL ANALYSIS (truly async) ==========
    // Run ML and Behavior analysis in parallel for better performance

    const [mlResult, behaviorResult] = await Promise.all([
      // 1️⃣ ML Analysis (async)
      (async () => {
        if (!features.aiAnalysis || this.isWhitelisted(hostname)) {
          return { score: 0, reasons: [] };
        }

        const now = Date.now();
        const cached = this.aiAnalysisCache.get(window.location.href);

        if (cached && cached.timestamp && now - cached.timestamp < this.AI_CACHE_TTL_MS) {
          return { score: cached.score || 0, reasons: [] };
        }

        try {
          const mlDetector = getMLDetector();
          const numForms = document.querySelectorAll('form').length;
          const numInputs = document.querySelectorAll('input, textarea').length;
          const numPasswordFields = document.querySelectorAll('input[type="password"]').length;
          const numIframes = document.querySelectorAll('iframe').length;

          const hostname = window.location.hostname;
          const links = Array.from(document.querySelectorAll('a[href]')) as HTMLAnchorElement[];
          const numExternalLinks = links.filter((link) => {
            try {
              const linkHost = new URL(link.href).hostname;
              return linkHost !== hostname;
            } catch {
              return false;
            }
          }).length;

          const numImages = document.querySelectorAll('img').length;
          const pageText = document.body.innerText || '';

          const score = await mlDetector.predictPhishing(
            window.location.href,
            {
              numForms,
              numInputs,
              numPasswordFields,
              numIframes,
              numExternalLinks,
              numImages,
              hasSSL: window.location.protocol === 'https:',
              pageTextLength: pageText.length,
            },
            pageText.slice(0, 5000),
          );

          this.aiAnalysisCache.set(window.location.href, {
            level: score > 0.85 ? 'danger' : score > 0.65 ? 'caution' : 'safe',
            reasons: [],
            score: score,
            timestamp: now,
          });

          const mlReasons: string[] = [];
          if (score > 0.85) {
            mlReasons.push(
              this.language === 'vi'
                ? `🤖 AI: Phát hiện lừa đảo ${(score * 100).toFixed(0)}%`
                : `🤖 AI: ${(score * 100).toFixed(0)}% phishing detected`,
            );
          } else if (score > 0.65) {
            mlReasons.push(
              this.language === 'vi'
                ? `🤖 AI: Nguy cơ lừa đảo ${(score * 100).toFixed(0)}%`
                : `🤖 AI: ${(score * 100).toFixed(0)}% risk detected`,
            );
          }

          return { score, reasons: mlReasons };
        } catch {
          return { score: 0, reasons: [] };
        }
      })(),

      // 2️⃣ Behavior Analysis (sync but wrapped in Promise)
      (async () => {
        if (!features.behaviorAnalysis) {
          return { score: 0, reasons: [] };
        }

        try {
          const behaviorAnalyzer = getBehaviorAnalyzer();
          const behaviors = behaviorAnalyzer.analyzeAll();

          if (behaviors.length > 0) {
            const score = behaviorAnalyzer.getTotalRiskScore() / 100;
            const highPriorityBehaviors = behaviorAnalyzer.getHighPriorityBehaviors();

            const behaviorReasons: string[] = [];
            if (highPriorityBehaviors.length > 0) {
              behaviorReasons.push(
                this.language === 'vi'
                  ? `⚠️ Phát hiện ${highPriorityBehaviors.length} hành vi đáng ngờ`
                  : `⚠️ ${highPriorityBehaviors.length} suspicious behaviors detected`,
              );
            }

            return { score, reasons: behaviorReasons };
          }
          return { score: 0, reasons: [] };
        } catch {
          return { score: 0, reasons: [] };
        }
      })(),
    ]);

    mlScore = mlResult.score;
    reasons.push(...mlResult.reasons);

    const behaviorScore = behaviorResult.score;
    reasons.push(...behaviorResult.reasons);

    // 2️⃣ Rule-based Analysis (ALWAYS runs for baseline detection)
    if (features.phishingDetection && !this.isWhitelisted(hostname)) {
      // ===== ADVANCED THREAT DETECTION =====

      // 1. Typosquatting Detection - ONLY truly suspicious typos
      const typoTo = looksLikeFamousDomain(hostname);
      if (typoTo) {
        reasons.push(t.reason_typo(typoTo));
        riskScore += 60; // BALANCED: Strong indicator but not instant block
      }

      // 2. Suspicious URL Patterns
      if (this.hasSuspiciousUrlPattern()) {
        reasons.push(t.reason_suspiciousUrl);
        riskScore += 25; // BALANCED: Moderate penalty
      }

      // 3. HTTPS Check - Context-aware
      if (
        window.location.protocol !== 'https:' &&
        !hostname.includes('localhost') &&
        !hostname.includes('127.0.0.1')
      ) {
        reasons.push(t.reason_https);
        // Lower penalty, but increased if combined with other factors
        riskScore += 8;
      }

      // 4. Mixed Content Detection
      if (window.location.protocol === 'https:') {
        const insecure =
          document.querySelector('script[src^="http:"]') ||
          document.querySelector('link[href^="http:"]') ||
          document.querySelector('img[src^="http:"]');
        if (insecure) {
          reasons.push(t.reason_mixed);
          riskScore += 15; // BALANCED: Security concern
        }
      }

      // 5. Sensitive Input Fields - Smart detection
      const passwordInputs = document.querySelectorAll('input[type="password"]').length;
      const emailInputs = document.querySelectorAll('input[type="email"]').length;
      const allInputs = document.querySelectorAll('input, textarea').length;

      if (passwordInputs > 0) {
        reasons.push(t.reason_password);
        // Small penalty only if multiple password fields (unusual)
        if (passwordInputs > 2) {
          riskScore += 10;
        }
      }
      if (emailInputs > 0) {
        reasons.push(t.reason_email);
        // No penalty for single email field (normal)
      }

      // 6. Sensitive Field Pattern Detection - BALANCED
      const sensitiveFieldCount = this.countSensitiveFields();
      if (sensitiveFieldCount >= 3) {
        reasons.push(t.reason_sensitiveFields(sensitiveFieldCount));
        riskScore += sensitiveFieldCount * 10; // BALANCED scoring
      }

      // 7. Excessive Input Fields (Data Harvesting)
      if (allInputs > 20) {
        // BALANCED threshold
        reasons.push(t.reason_excessiveInputs(allInputs));
        riskScore += 18; // BALANCED penalty
      }

      // 8. External Form Submission - BALANCED
      const forms = Array.from(document.querySelectorAll('form[action]')) as HTMLFormElement[];
      for (const f of forms) {
        const action = f.getAttribute('action') || '';
        try {
          const u = new URL(action, window.location.href);
          if (u.hostname !== hostname && !this.isWhitelisted(u.hostname)) {
            reasons.push(t.reason_formExternal);
            riskScore += 25; // BALANCED: Moderate security concern
            break;
          }
        } catch {
          // ignore parse errors
        }
      }

      // 9. Hidden Iframe Detection - BALANCED
      if (this.hasHiddenExternalIframe()) {
        reasons.push(t.reason_hiddenIframe);
        riskScore += 35; // BALANCED: Serious red flag
      }

      // 10. Social Engineering Keywords Detection - BALANCED with 4,454 augmented data
      const pageText = document.body.innerText.toLowerCase();

      // Urgency tactics - BALANCED
      if (this.containsKeywords(pageText, URGENCY_KEYWORDS)) {
        reasons.push(t.reason_urgency);
        riskScore += 12; // BALANCED: Moderate concern
      }

      // Scam keywords - BALANCED
      if (this.containsKeywords(pageText, SCAM_KEYWORDS)) {
        reasons.push(t.reason_scam);
        riskScore += 28; // BALANCED: Strong indicator
      }

      // Account threat tactics - BALANCED
      if (this.containsKeywords(pageText, ACCOUNT_THREAT_KEYWORDS)) {
        reasons.push(t.reason_accountThreat);
        riskScore += 22; // BALANCED: Significant concern
      }

      // BALANCED: Augmented keywords check (4,454 keywords - optimal for deep analysis)
      // Catches obfuscation attempts: c@sino, cas1no, ma tuy, co-bac, etc.
      // More comprehensive than moderate (956) but lighter than full (28,474)
      const augmentedMatches = this.isWhitelisted(hostname)
        ? []
        : BALANCED_AUGMENTED_KEYWORDS.filter((kw: string) =>
            pageText.toLowerCase().includes(kw.toLowerCase()),
          );

      // Only flag if multiple matches found (5+ keywords)
      if (augmentedMatches.length >= 5) {
        // Context-aware scoring
        const contextAnalyzer = getContextAnalyzer();
        const pageContext = contextAnalyzer.analyzePageContext(window.location.href, pageText);

        // Base score - conservative
        let augmentedScore = Math.min(augmentedMatches.length * 1.5, 15); // Max 15 points

        // Adjust by context
        if (pageContext.type === 'safe') {
          augmentedScore *= 1 - pageContext.confidence * 0.9; // Up to 90% reduction
        } else if (pageContext.type === 'suspicious') {
          augmentedScore *= 1 + pageContext.confidence * 0.5; // Up to 50% increase
        }

        if (augmentedScore > 2) {
          // Only add if meaningful
          reasons.push(t.obfuscatedContent);
          riskScore += Math.round(augmentedScore);
        }
      }

      // 11. Countdown Timer Detection (Pressure Tactic) - BALANCED
      if (this.hasCountdownTimer(pageText)) {
        reasons.push(t.reason_countdown);
        riskScore += 18; // BALANCED: Moderate urgency tactic
      }

      // 12. Auto-redirect Detection - BALANCED
      if (this.hasAutoRedirect()) {
        reasons.push(t.reason_autoRedirect);
        riskScore += 15; // BALANCED: Suspicious behavior
      }

      // 13. Smart Third-party Script Analysis
      const scriptAnalyzer = getScriptAnalyzer();
      const scriptSummary = scriptAnalyzer.analyzeAllScripts(hostname);

      // Send detailed script analysis to background
      if (scriptSummary.total > 0) {
        chrome.runtime
          .sendMessage({
            type: 'THIRD_PARTY_SCRIPTS_DETECTED',
            count: scriptSummary.total,
            critical: scriptSummary.criticalScripts.length,
            byCategory: scriptSummary.byCategory,
            byRiskLevel: scriptSummary.byRiskLevel,
          })
          .catch(() => {});
      }

      // Smart scoring based on script risk analysis - BALANCED
      if (scriptSummary.criticalScripts.length > 0) {
        // Critical/malicious scripts detected
        const criticalReasons = scriptSummary.criticalScripts
          .map((s) => s.reasons.join(', '))
          .join('; ');
        reasons.push(
          this.language === 'vi'
            ? `Scripts nguy hiểm: ${scriptSummary.criticalScripts.length} (${criticalReasons})`
            : `Dangerous scripts: ${scriptSummary.criticalScripts.length} (${criticalReasons})`,
        );
        riskScore += scriptSummary.criticalScripts.length * 12; // BALANCED: Critical threat
      } else if (scriptSummary.byRiskLevel['high'] || 0 > 3) {
        // Multiple high-risk scripts
        reasons.push(t.reason_scripts);
        riskScore += 16; // BALANCED: Multiple high-risk
      } else if (scriptSummary.byCategory['unknown'] && scriptSummary.byCategory['unknown'] > 10) {
        // Many unknown scripts (might be suspicious)
        reasons.push(t.reason_scripts);
        riskScore += 10; // BALANCED: Unknown sources
      }

      // ===== INTELLIGENT SCORING SYSTEM =====
      // Combine multiple indicators for more accurate assessment

      // Critical combination: Typosquatting + Password field
      if (typoTo && passwordInputs > 0) {
        riskScore += 45; // BALANCED: Clear phishing attempt
      }

      // High-risk combination: Urgency + Sensitive fields
      if (this.containsKeywords(pageText, URGENCY_KEYWORDS) && sensitiveFieldCount >= 2) {
        riskScore += 20; // BALANCED: Social engineering + data collection
      }

      // ===== SMART ANALYZER - ADVANCED MULTI-LAYER ANALYSIS =====
      // Apply intelligent scoring with false positive reduction
      const smartAnalyzer = getSmartAnalyzer(this.language);

      // 1. Domain Reputation Analysis
      const domainReputation = smartAnalyzer.analyzeDomainReputation(hostname);

      // 2. Count legitimacy indicators
      let legitimateBusinessIndicators = 0;
      const businessTerms = [
        'about us',
        'contact us',
        'privacy policy',
        'terms of service',
        'customer support',
      ];
      for (const term of businessTerms) {
        if (pageText.includes(term)) {
          legitimateBusinessIndicators++;
        }
      }

      // 3. Check for educational content
      const educationalTerms = [
        'university',
        'college',
        'education',
        'research',
        'academic',
        'tutorial',
      ];
      const hasEducationalContent = educationalTerms.some((term) => pageText.includes(term));

      // 4. Context-aware keyword validation
      let contextValidatedKeywords = 0;
      if (augmentedMatches.length > 0) {
        // Validate each matched keyword with context
        for (const keyword of augmentedMatches.slice(0, 10)) {
          // Check top 10
          const contextResult = smartAnalyzer.analyzeKeywordContext(
            keyword,
            window.location.href,
            pageText,
          );
          if (contextResult.isLegitimate) {
            contextValidatedKeywords++;
          }
        }
      }

      // 5. Count keyword detections
      let urgencyCount = 0;
      if (this.containsKeywords(pageText, URGENCY_KEYWORDS)) {
        urgencyCount = 1;
      }
      let scamCount = 0;
      if (this.containsKeywords(pageText, SCAM_KEYWORDS)) {
        scamCount = 1;
      }
      let threatCount = 0;
      if (this.containsKeywords(pageText, ACCOUNT_THREAT_KEYWORDS)) {
        threatCount = 1;
      }

      // 6. Calculate smart score
      const smartScore = smartAnalyzer.calculateSmartScore({
        // Domain factors
        domainReputation: domainReputation.trust,
        hasSuspiciousUrl: this.hasSuspiciousUrlPattern(),
        hasTyposquatting: typoTo !== null,
        hasHttps: window.location.protocol === 'https:',

        // Content factors
        hasPasswordFields: passwordInputs,
        hasExcessiveInputs: allInputs > 20,
        hasSensitiveFields: sensitiveFieldCount,
        hasExternalForms: forms.some((f) => {
          const action = f.getAttribute('action') || '';
          try {
            const u = new URL(action, window.location.href);
            return u.hostname !== hostname;
          } catch {
            return false;
          }
        }),

        // Behavior factors
        hasHiddenIframes: this.hasHiddenExternalIframe(),
        hasAutoRedirect: this.hasAutoRedirect(),
        hasCountdown: this.hasCountdownTimer(pageText),

        // Keyword factors
        urgencyKeywords: urgencyCount,
        scamKeywords: scamCount,
        threatKeywords: threatCount,
        contextValidatedKeywords: contextValidatedKeywords,

        // Script factors
        criticalScripts: scriptSummary.criticalScripts.length,
        highRiskScripts: scriptSummary.byRiskLevel['high'] || 0,

        // ML factors
        mlScore: mlScore,
        behaviorScore: behaviorScore,

        // Legitimacy indicators
        hasLegitimateBusinessIndicators: legitimateBusinessIndicators,
        hasEducationalContent: hasEducationalContent,
      });

      // 7. Apply smart score adjustments
      if (smartScore.falsePositiveRisk === 'high') {
        // Reduce base risk score by 30%
        riskScore = riskScore * 0.7;
        reasons.push(t.legitimateSiteIndicators);
      } else if (smartScore.falsePositiveRisk === 'medium') {
        // Reduce base risk score by 15%
        riskScore = riskScore * 0.85;
      }

      // 8. Add smart analysis reasons (if different from existing)
      for (const reason of smartScore.reasons) {
        if (!reasons.includes(reason)) {
          reasons.push(reason);
        }
      }

      // Convert rule-based riskScore to 0-1 scale
      ruleBasedScore = Math.min(riskScore / 100, 1);

      // Apply smart score confidence adjustment
      // If smart analyzer is highly confident about safety, reduce rule-based score
      if (smartScore.level === 'safe' && smartScore.confidence > 0.7) {
        ruleBasedScore = ruleBasedScore * 0.6; // 40% reduction for high-confidence safe verdict
      } else if (smartScore.level === 'danger' && smartScore.confidence > 0.7) {
        ruleBasedScore = Math.min(ruleBasedScore * 1.2, 1.0); // 20% boost for high-confidence danger
      }
    }

    // ========== INTELLIGENT ADAPTIVE ML + RULE-BASED + BEHAVIOR COMBINATION ==========

    // Combine all three scores: ML, Rule-based, and Behavior
    if (mlScore > 0 && ruleBasedScore > 0) {
      // 1. Both agree on LOW risk (< 0.3) - SAFE, trust the lower score
      if (mlScore < 0.3 && ruleBasedScore < 0.3) {
        combinedConfidence = Math.max(mlScore, ruleBasedScore);
      }
      // 2. Both agree on HIGH risk (> 0.7) - DANGER, amplify the signal
      else if (mlScore > 0.7 && ruleBasedScore > 0.7) {
        // Amplify: Take max + 10% bonus (capped at 1.0)
        combinedConfidence = Math.min(Math.max(mlScore, ruleBasedScore) * 1.1, 1.0);
      }
      // 3. Large disagreement (diff > 0.4) - BE CONSERVATIVE
      else if (Math.abs(mlScore - ruleBasedScore) > 0.4) {
        // Trust the lower score more (70%), but consider higher (30%)
        const lowerScore = Math.min(mlScore, ruleBasedScore);
        const higherScore = Math.max(mlScore, ruleBasedScore);
        combinedConfidence = lowerScore * 0.7 + higherScore * 0.3;
      }
      // 4. Medium risk zone (0.3-0.7) - BALANCED WEIGHTED AVERAGE
      else {
        // ML slightly more weight (55%) as it uses augmented data
        combinedConfidence = mlScore * 0.55 + ruleBasedScore * 0.45;

        // Boost if both are in medium-high range (0.5-0.7)
        if (mlScore > 0.5 && ruleBasedScore > 0.5) {
          combinedConfidence = Math.min(combinedConfidence * 1.05, 1.0);
        }
      }
    } else if (mlScore > 0) {
      // Only ML ran - apply 20% reduction for safety
      combinedConfidence = mlScore * 0.8; // Reduce ML-only score
    } else if (ruleBasedScore > 0) {
      // Only Rule-based ran - apply 20% reduction for safety
      combinedConfidence = ruleBasedScore * 0.8; // Reduce rule-only score
    }

    // ========== BEHAVIOR SCORE INTEGRATION ==========
    // Add behavior score as additional signal (not weighted average)
    // REDUCED: Behavior score now only adds minimal risk
    if (behaviorScore > 0) {
      // Only amplify if ALREADY highly suspicious (>0.7)
      if (combinedConfidence > 0.7) {
        // Behavior adds UP TO 10% risk (was 30%)
        combinedConfidence = Math.min(
          combinedConfidence + behaviorScore * 0.1, // Reduced from 0.3 to 0.1
          1.0,
        );
      } else if (behaviorScore > 0.8) {
        // Only if behavior is EXTREMELY suspicious (>80%), add minor boost
        combinedConfidence = Math.max(combinedConfidence, behaviorScore * 0.4); // Reduced from 0.7 to 0.4
      }
    }

    // ========== ADAPTIVE THRESHOLD WITH MULTI-FACTOR CONTEXT ==========

    // BALANCED: Intelligent thresholds with 4,454 augmented keywords
    let dangerThreshold = 0.75; // BALANCED: High confidence needed
    let cautionThreshold = 0.55; // BALANCED: Moderate confidence

    // Get page text for context analysis
    const pageTextForContext = document.body.innerText.toLowerCase();

    // Lower thresholds if critical factors present
    const passwordFieldCount = document.querySelectorAll('input[type="password"]').length;
    const hasTyposquatting = reasons.some(
      (r) =>
        r.toLowerCase().includes('typo') ||
        r.toLowerCase().includes('giống') ||
        r.toLowerCase().includes('suspicious domain'),
    );
    const missingHttps = reasons.some(
      (r) => r.toLowerCase().includes('https') || r.toLowerCase().includes('secure'),
    );

    const hasCriticalFactors =
      hasTyposquatting || // Typosquatting detected
      (passwordFieldCount > 2 && missingHttps); // Multiple passwords + no HTTPS

    // BALANCED: Lower thresholds slightly if critical factors present
    if (hasCriticalFactors) {
      dangerThreshold = 0.65; // Lower threshold for critical factors
      cautionThreshold = 0.45;
    }

    // Raise thresholds if on known safe context (but not too much)
    const contextAnalyzer = getContextAnalyzer();
    const contextSignals = contextAnalyzer.analyzePageContext(
      window.location.href,
      pageTextForContext,
    );

    if (contextSignals.type === 'safe' && contextSignals.confidence > 0.8) {
      dangerThreshold = 0.85; // BALANCED: Raise but still detectable
      cautionThreshold = 0.7;
    }

    // Final risk level assessment with adaptive thresholds
    if (combinedConfidence >= dangerThreshold) {
      analysisLevel = 'danger';
    } else if (combinedConfidence >= cautionThreshold) {
      analysisLevel = 'caution';
    } else {
      analysisLevel = 'safe';
    }

    // Store current analysis level for popup
    this.currentAnalysisLevel = analysisLevel;

    // IMPROVED: Store detailed analysis for popup with Smart Analysis
    const numForms = document.querySelectorAll('form').length;
    const numPasswordFields = document.querySelectorAll('input[type="password"]').length;
    const numIframes = document.querySelectorAll('iframe').length;

    // Build smart analysis info (extract from reasons for display)
    let domainTrustScore = 50; // neutral default
    let domainCategoryType: 'trusted' | 'neutral' | 'suspicious' | 'unknown' = 'unknown';
    const legitimacyCount = 0;
    let hasEducation = false;
    let fpRisk: 'low' | 'medium' | 'high' = 'low';

    // Extract smart analysis info from reasons
    const legitimateReason = reasons.find(
      (r) => r.includes('Legitimate') || r.includes('hợp pháp') || r.includes('dấu hiệu trang'),
    );
    if (legitimateReason) {
      fpRisk = 'high';
      domainTrustScore = 75;
      domainCategoryType = 'trusted';
    }

    const lowTrustReason = reasons.find(
      (r) => r.includes('low trust') || r.includes('tin cậy thấp'),
    );
    if (lowTrustReason) {
      domainTrustScore = 25;
      domainCategoryType = 'suspicious';
    }

    const eduReason = reasons.find(
      (r) => r.includes('Educational') || r.includes('giáo dục') || r.includes('học thuật'),
    );
    if (eduReason) {
      hasEducation = true;
      domainTrustScore = 85;
      domainCategoryType = 'trusted';
    }

    this.currentAnalysisDetails = {
      level: analysisLevel,
      confidence: combinedConfidence,
      mlScore: mlScore,
      ruleBasedScore: ruleBasedScore,
      behaviorScore: behaviorScore,
      reasons: reasons,
      factors: {
        hasHttps: window.location.protocol === 'https:',
        hasTyposquatting: reasons.some((r) => r.includes('typo') || r.includes('giống')),
        hasSuspiciousUrl: this.hasSuspiciousUrlPattern(),
        hasPasswordFields: numPasswordFields,
        hasForms: numForms,
        hasIframes: numIframes,
      },
      // Smart Analysis Info for popup
      smartAnalysis: {
        domainTrust: domainTrustScore,
        domainCategory: domainCategoryType,
        legitimateIndicators: legitimacyCount,
        hasEducationalContent: hasEducation,
        falsePositiveRisk: fpRisk,
      },
    };

    // Add combined confidence to reasons if both ran (only for significant threats)
    if (mlScore > 0 && ruleBasedScore > 0 && combinedConfidence >= 0.55) {
      reasons.push(
        this.language === 'vi'
          ? `📊 Đánh giá tổng hợp: Mức độ nguy hiểm ${(combinedConfidence * 100).toFixed(0)}%`
          : `📊 Overall threat level: ${(combinedConfidence * 100).toFixed(0)}%`,
      );
    }

    // Notify background to update badge for all levels
    chrome.runtime.sendMessage({ type: 'SET_BADGE_LEVEL', level: analysisLevel });

    // ========== SHOW WARNING ONLY FOR DANGER LEVEL ==========
    // IMPROVED: Don't show warning for 'caution' - it creates too many false positives
    // Users can still see the caution level in popup
    if (
      (features.phishingDetection || features.aiAnalysis) &&
      analysisLevel === 'danger' &&
      !this.isWhitelisted(hostname) &&
      combinedConfidence >= 0.75 // Extra threshold: only show if confidence > 75%
    ) {
      console.log(
        `[Security] BLOCKING ${hostname} - Confidence: ${(combinedConfidence * 100).toFixed(
          1,
        )}%, Reasons:`,
        reasons,
      );
      this.showWarning(reasons, 'danger');
    }
    // Caution level: NO WARNING OVERLAY, just badge + popup info
    // This prevents blocking legitimate sites with medium scores

    // UPGRADED: Smart script blocking strategy
    // - Always block ads/trackers if scriptBlocking is enabled (for ad-blocking functionality)
    // - Block suspicious scripts only on dangerous pages
    if (features.scriptBlocking) {
      this.blockThirdPartyScripts(analysisLevel);
    }
  }

  private isWhitelisted(hostname: string): boolean {
    return (
      isInList(hostname, WHITELIST_DOMAINS) ||
      (this.userWhitelist && isInList(hostname, this.userWhitelist))
    );
  }

  // Check if domain is in USER whitelist only (not built-in)
  private isUserWhitelisted(hostname: string): boolean {
    return this.userWhitelist && isInList(hostname, this.userWhitelist);
  }

  // Early keyword check - URL only (for immediate blocking from search bar)
  private shouldBlockPageEarly(): boolean {
    const hostname = window.location.hostname.toLowerCase();
    const url = window.location.href.toLowerCase();

    // Check if this is a search engine
    const isSearchEngine =
      hostname.includes('google.') ||
      hostname.includes('bing.') ||
      hostname.includes('yahoo.') ||
      hostname.includes('duckduckgo.') ||
      hostname.includes('baidu.') ||
      hostname.includes('yandex.') ||
      hostname.includes('coccoc.com');

    // Only USER whitelist can bypass keyword blocking (not built-in whitelist)
    // Built-in whitelist does NOT bypass user's explicit category choices
    // Search engines are always checked regardless
    if (this.isUserWhitelisted(hostname) && !isSearchEngine) {
      return false;
    }

    // Decode URL
    let decodedUrl = url;
    let decodedHost = hostname;
    try {
      const urlWithSpaces = url.replace(/\+/g, ' ');
      const hostWithSpaces = hostname.replace(/\+/g, ' ');
      decodedUrl = decodeURIComponent(urlWithSpaces).toLowerCase();
      decodedHost = decodeURIComponent(hostWithSpaces).toLowerCase();
    } catch {
      // Keep original if decode fails
    }

    // Check user-defined keywords against URL only
    if (this.blockedKeywords && this.blockedKeywords.length > 0) {
      for (const keyword of this.blockedKeywords) {
        const kw = keyword.toLowerCase();
        const kwNormalized = normalizeVietnamese(kw);

        // Skip validation for early check (fast path)
        if (kw.length < 3) continue;

        // Normalize URL for Vietnamese matching
        const urlNormalized = normalizeVietnamese(url);
        const hostNormalized = normalizeVietnamese(hostname);
        const decodedUrlNormalized = normalizeVietnamese(decodedUrl);
        const decodedHostNormalized = normalizeVietnamese(decodedHost);

        // Check URL/host (no page text yet at this stage)
        if (
          url.includes(kw) ||
          hostname.includes(kw) ||
          decodedUrl.includes(kw) ||
          decodedHost.includes(kw) ||
          urlNormalized.includes(kwNormalized) ||
          hostNormalized.includes(kwNormalized) ||
          decodedUrlNormalized.includes(kwNormalized) ||
          decodedHostNormalized.includes(kwNormalized)
        ) {
          return true; // Block immediately
        }
      }
    }

    // Check category keywords if user enabled categories
    for (const categoryKey in BLOCK_CATEGORIES) {
      // Only check categories that user has ENABLED
      if (!this.blockCategories.includes(categoryKey)) {
        continue;
      }

      const category = BLOCK_CATEGORIES[categoryKey];
      for (const keyword of category.keywords) {
        const kw = keyword.toLowerCase();
        const kwNormalized = normalizeVietnamese(kw);

        // Skip short keywords (too generic)
        if (kw.length < 3) continue;

        // Normalize URL for Vietnamese matching
        const urlNormalized = normalizeVietnamese(url);
        const hostNormalized = normalizeVietnamese(hostname);
        const decodedUrlNormalized = normalizeVietnamese(decodedUrl);
        const decodedHostNormalized = normalizeVietnamese(decodedHost);

        // Check URL/host (no page text yet at this stage)
        if (
          url.includes(kw) ||
          hostname.includes(kw) ||
          decodedUrl.includes(kw) ||
          decodedHost.includes(kw) ||
          urlNormalized.includes(kwNormalized) ||
          hostNormalized.includes(kwNormalized) ||
          decodedUrlNormalized.includes(kwNormalized) ||
          decodedHostNormalized.includes(kwNormalized)
        ) {
          return true; // Block immediately
        }
      }
    }

    return false;
  }

  private isBlacklisted(hostname: string): boolean {
    // CRITICAL: Only USER whitelist can bypass category blocking
    // Built-in whitelist does NOT bypass user's explicit category choices
    if (this.isUserWhitelisted(hostname)) {
      return false; // Never block user-whitelisted domains
    }

    // Check exact domain match
    if (this.userBlacklist && isInList(hostname, this.userBlacklist)) {
      return true;
    }

    // Prepare URL and host for keyword matching
    const url = window.location.href.toLowerCase();
    const host = hostname.toLowerCase();

    // Decode URL to match encoded Vietnamese characters and spaces
    let decodedUrl = url;
    let decodedHost = host;
    try {
      // Replace + with space first (URL query string encoding)
      const urlWithSpaces = url.replace(/\+/g, ' ');
      const hostWithSpaces = host.replace(/\+/g, ' ');
      decodedUrl = decodeURIComponent(urlWithSpaces).toLowerCase();
      decodedHost = decodeURIComponent(hostWithSpaces).toLowerCase();
    } catch {
      // Keep original if decode fails
    }

    // Get page text once for all keyword checks (performance optimization)
    const pageText = (document.body?.innerText || '').toLowerCase();

    // Check user-defined blocked keywords with context awareness
    if (this.blockedKeywords && this.blockedKeywords.length > 0) {
      // CRITICAL FIX: DO NOT use augmented keywords for blocking!
      // Augmented keywords contain ALL categories (gambling, adult, etc.)
      // even if user didn't enable those categories
      // Only use USER-DEFINED keywords for blocking
      const allKeywordsToCheck = [...this.blockedKeywords];

      for (const keyword of allKeywordsToCheck) {
        const kw = keyword.toLowerCase();
        const kwNormalized = normalizeVietnamese(kw); // Normalize for Vietnamese matching

        // Smart keyword validation - prevent false positives
        if (!isValidKeywordForBlocking(kw, url)) {
          continue;
        }

        // Normalize URL/text for Vietnamese matching
        const urlNormalized = normalizeVietnamese(url);
        const hostNormalized = normalizeVietnamese(host);
        const decodedUrlNormalized = normalizeVietnamese(decodedUrl);
        const decodedHostNormalized = normalizeVietnamese(decodedHost);
        const pageTextNormalized = normalizeVietnamese(pageText);

        // Check URL/host AND page text (for keywords with spaces like "cờ bạc")
        // Match both original AND normalized (for Vietnamese diacritics)
        const matchedInUrl =
          url.includes(kw) ||
          host.includes(kw) ||
          decodedUrl.includes(kw) ||
          decodedHost.includes(kw) ||
          urlNormalized.includes(kwNormalized) ||
          hostNormalized.includes(kwNormalized) ||
          decodedUrlNormalized.includes(kwNormalized) ||
          decodedHostNormalized.includes(kwNormalized);

        const matchedInText = pageText.includes(kw) || pageTextNormalized.includes(kwNormalized);

        // PRIORITY 1: URL/Domain match (high confidence signal)
        if (matchedInUrl) {
          // NEW: Context-aware blocking - check if this is a false positive
          const contextAnalyzer = getContextAnalyzer();
          const urlContext = contextAnalyzer.analyzePageContext(window.location.href, pageText);

          // If safe OR neutral context, allow (stricter check)
          if (
            (urlContext.type === 'safe' && urlContext.confidence > 0.6) ||
            (urlContext.type === 'neutral' && urlContext.confidence > 0.7)
          ) {
            continue; // Skip this keyword, don't block
          }

          // High confidence: keyword in URL → Block
          return true;
        }

        // PRIORITY 2: Text match only (low confidence - VERY STRICT)
        if (matchedInText) {
          // Context check
          const contextAnalyzer = getContextAnalyzer();
          const urlContext = contextAnalyzer.analyzePageContext(window.location.href, pageText);

          // Skip if safe OR neutral context (not just safe)
          if (urlContext.type === 'safe' || urlContext.type === 'neutral') {
            continue; // Don't block educational/news content
          }

          // Count keyword occurrences in page text (frequency analysis)
          const regex = new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
          const matches = pageText.match(regex) || [];
          const count = matches.length;

          // EXTREMELY STRICT: Require 12+ occurrences to reduce false positives
          if (count < 12) {
            continue; // Low frequency likely informational, not promotional
          }

          // Check if keyword appears in title or meta (promotional signal)
          const title = document.title?.toLowerCase() || '';
          const metaDescription =
            document
              .querySelector('meta[name="description"]')
              ?.getAttribute('content')
              ?.toLowerCase() || '';

          const inTitle = title.includes(kw) || normalizeVietnamese(title).includes(kwNormalized);
          const inMeta =
            metaDescription.includes(kw) ||
            normalizeVietnamese(metaDescription).includes(kwNormalized);

          // EXTREMELY STRICT: Require title AND very high frequency (20+)
          // OR title+meta with high frequency (15+)
          if (inTitle && count >= 20) {
            return true; // Block: keyword in title + extremely high frequency
          }

          if (inTitle && inMeta && count >= 15) {
            return true; // Block: keyword in BOTH title+meta + high frequency
          }

          // Otherwise allow (not enough promotional signals)
          continue;
        }
      }
    }

    // NEW: Check against built-in blocked categories ONLY if user enabled them
    // User must explicitly enable each category to block
    for (const categoryKey in BLOCK_CATEGORIES) {
      // CRITICAL: Only check categories that user has ENABLED
      if (!this.blockCategories.includes(categoryKey)) {
        continue; // Skip this category - user didn't enable it
      }

      const category = BLOCK_CATEGORIES[categoryKey];
      for (const keyword of category.keywords) {
        const kw = keyword.toLowerCase();
        const kwNormalized = normalizeVietnamese(kw);

        // Smart keyword validation
        if (!isValidKeywordForBlocking(kw, url)) {
          continue;
        }

        // Normalize for Vietnamese matching
        const urlNormalized = normalizeVietnamese(url);
        const hostNormalized = normalizeVietnamese(host);
        const decodedUrlNormalized = normalizeVietnamese(decodedUrl);
        const decodedHostNormalized = normalizeVietnamese(decodedHost);
        const pageTextNormalized = normalizeVietnamese(pageText);

        // Check URL/host AND page text (for keywords with spaces)
        // Match both original AND normalized
        const matchedInUrl =
          url.includes(kw) ||
          host.includes(kw) ||
          decodedUrl.includes(kw) ||
          decodedHost.includes(kw) ||
          urlNormalized.includes(kwNormalized) ||
          hostNormalized.includes(kwNormalized) ||
          decodedUrlNormalized.includes(kwNormalized) ||
          decodedHostNormalized.includes(kwNormalized);

        const matchedInText = pageText.includes(kw) || pageTextNormalized.includes(kwNormalized);

        // PRIORITY 1: URL/domain match - High confidence blocking
        if (matchedInUrl) {
          // Check context before blocking
          const contextAnalyzer = getContextAnalyzer();
          const urlContext = contextAnalyzer.analyzePageContext(window.location.href, pageText);

          // If safe OR neutral context, allow (stricter check)
          if (
            (urlContext.type === 'safe' && urlContext.confidence > 0.6) ||
            (urlContext.type === 'neutral' && urlContext.confidence > 0.7)
          ) {
            continue; // Skip - safe/neutral context
          }

          // URL match is strong signal - block
          return true;
        }

        // PRIORITY 2: Page text match - Lower confidence, needs MUCH MORE evidence
        if (matchedInText) {
          // Get context analysis
          const contextAnalyzer = getContextAnalyzer();
          const urlContext = contextAnalyzer.analyzePageContext(window.location.href, pageText);

          // STRICT: If safe or neutral context, DON'T block (reduce false positives)
          if (urlContext.type === 'safe' || urlContext.type === 'neutral') {
            continue; // Skip - not enough evidence
          }

          // Additional checks for text-only matches
          // Count keyword frequency - if appears too many times, likely promotional
          const regex = new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
          const matches = pageText.match(regex) || [];
          const keywordCount = matches.length;

          // EXTREMELY STRICT: Require 12+ occurrences to reduce false positives
          if (keywordCount < 12) {
            continue; // Skip - keyword appears too rarely (likely just mentioned)
          }

          // Check if keyword in title or meta description (stronger signal)
          const title = document.title?.toLowerCase() || '';
          const metaDesc =
            document
              .querySelector('meta[name="description"]')
              ?.getAttribute('content')
              ?.toLowerCase() || '';
          const inTitle = title.includes(kw) || normalizeVietnamese(title).includes(kwNormalized);
          const inMeta =
            metaDesc.includes(kw) || normalizeVietnamese(metaDesc).includes(kwNormalized);

          // EXTREMELY STRICT: Require title AND very high frequency (20+)
          // OR title+meta with high frequency (15+)
          if (inTitle && keywordCount >= 20) {
            return true; // Block: keyword in title + extremely high frequency
          }

          if (inTitle && inMeta && keywordCount >= 15) {
            return true; // Block: keyword in BOTH title+meta + high frequency
          }

          // Otherwise, skip - not enough promotional signals
          continue;
        }
      }
    }

    return false;
  }

  private normalizeList(list: string[]): string[] {
    return list
      .filter((s) => typeof s === 'string')
      .map((s) => this.normalizeDomain(s))
      .filter((s): s is string => !!s);
  }

  private normalizeDomain(input: string): string | null {
    try {
      let s = input.trim().toLowerCase();
      // Remove protocol
      s = s.replace(/^https?:\/\//, '').replace(/^www\./, '');
      // Remove path/query/hash
      s = s.split('/')[0].split('?')[0].split('#')[0];
      // Basic domain validation
      if (!s || /\s/.test(s) || s.includes('..')) return null;
      return s;
    } catch {
      return null;
    }
  }

  private checkThirdPartyScripts() {
    // Only run if scriptBlocking is enabled (double check)
    if (!this.features.scriptBlocking) return;
    const currentDomain = window.location.hostname;
    const scripts = document.querySelectorAll('script[src]');

    let blockedCount = 0;
    scripts.forEach((script: Element) => {
      const src = script.getAttribute('src');
      if (src && !this.isSameDomain(src, currentDomain)) {
        blockedCount++;
      }
    });

    if (blockedCount > 0) {
      chrome.runtime
        .sendMessage({
          type: 'SCRIPT_BLOCKED',
        })
        .catch(() => {});
    }
  }

  private isSameDomain(url: string, currentDomain: string): boolean {
    try {
      if (url.startsWith('/') || url.startsWith('./')) {
        return true;
      }
      const urlObj = new URL(url, window.location.href);
      return urlObj.hostname === currentDomain;
    } catch {
      return false;
    }
  }

  private showWarning(reasons: string[], level: 'danger' | 'caution' = 'danger') {
    if (this.warningShown) return;
    this.warningShown = true;
    const t = CONTENT_TRANSLATIONS[this.language];

    // Create shadow host container
    const shadowHost = document.createElement('div');
    shadowHost.id = 'security-guardian-shadow-host';

    // Attach shadow DOM (isolated from page CSS)
    const shadowRoot = shadowHost.attachShadow({ mode: 'open' });

    // Create warning overlay inside shadow DOM
    const overlay = document.createElement('div');
    overlay.className = 'warning-overlay';

    let subtitle = t.subtitle;
    let message = t.warning;
    let color = '#DC2626';
    let showContinue = true;
    if (level === 'caution') {
      subtitle =
        this.language === 'vi'
          ? 'Trang web này có thể tiềm ẩn nguy cơ!'
          : 'This website may have potential risks!';
      message =
        this.language === 'vi'
          ? '<strong>Lưu ý:</strong> Trang web này có một số dấu hiệu không an toàn. Hãy cân nhắc trước khi nhập thông tin cá nhân.'
          : '<strong>Note:</strong> This site has some indicators of risk. Please be cautious before entering personal information.';
      color = '#F59E0B';
      showContinue = true;
    } else if (level === 'danger') {
      subtitle = t.subtitle;
      message = t.warning;
      color = '#DC2626';
      showContinue = true;
    }

    overlay.innerHTML = `
      <div class="warning-container">
        <div class="warning-icon" style="background: linear-gradient(135deg, ${color} 0%, #991B1B 100%);">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
            <line x1="12" y1="9" x2="12" y2="13"/>
            <line x1="12" y1="17" x2="12.01" y2="17"/>
          </svg>
        </div>

        <h1 class="warning-title" style="color:${color}">${t.title}</h1>
        <h2 class="warning-subtitle">${subtitle}</h2>

        <div class="warning-reasons">
          <p class="reasons-title">${t.detected}</p>
          <ul class="reasons-list">
            ${reasons.map((reason) => `<li>${reason}</li>`).join('')}
          </ul>
        </div>

        <div class="warning-message">
          <p>${message}</p>
        </div>

        <div class="trust-tip">
          <p>${t.trustTip}</p>
        </div>

        <div class="warning-buttons">
          <button class="btn-back">${t.back}</button>
          ${showContinue ? `<button class="btn-continue">${t.continue}</button>` : ''}
        </div>

        <p class="warning-footer">${t.protected}</p>
      </div>
    `;

    // Add complete isolated CSS inside shadow DOM with modern premium design
    const style = document.createElement('style');
    style.textContent = `
      /* Modern Premium Warning Overlay - Complete Isolation */
      * {
        margin: 0;
        padding: 0;
        box-sizing: border-box;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Helvetica Neue', sans-serif !important;
        line-height: 1.6;
        -webkit-font-smoothing: antialiased;
      }
      
      .warning-overlay {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        width: 100%;
        height: 100%;
        min-height: 100vh;
        min-height: -webkit-fill-available;
        background: linear-gradient(135deg, rgba(15, 23, 42, 0.97) 0%, rgba(30, 27, 75, 0.97) 100%);
        backdrop-filter: blur(20px);
        z-index: 2147483647;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 40px 20px;
        overflow-y: auto;
        animation: fadeIn 0.4s cubic-bezier(0.4, 0, 0.2, 1);
      }
      
      .warning-container {
        max-width: 640px;
        width: 100%;
        background: #ffffff;
        border-radius: 24px;
        padding: 56px;
        box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
        text-align: center;
        animation: slideUp 0.6s cubic-bezier(0.4, 0, 0.2, 1);
        position: relative;
        overflow: hidden;
        margin: auto;
      }
      
      .warning-container::before {
        content: '';
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 6px;
        background: linear-gradient(90deg, ${color} 0%, ${
      level === 'caution' ? '#D97706' : '#B91C1C'
    } 100%);
        border-radius: 24px 24px 0 0;
      }
      
      .warning-icon {
        width: 96px;
        height: 96px;
        border-radius: 50%;
        background: linear-gradient(135deg, ${color} 0%, ${
      level === 'caution' ? '#D97706' : '#B91C1C'
    } 100%);
        display: flex;
        align-items: center;
        justify-content: center;
        margin: 0 auto 32px;
        box-shadow: 0 10px 15px -3px rgba(220, 38, 38, 0.3), 0 0 0 12px ${
          level === 'caution' ? 'rgba(245, 158, 11, 0.15)' : 'rgba(220, 38, 38, 0.15)'
        };
        animation: pulse 2.5s ease-in-out infinite;
        flex-shrink: 0;
      }
      
      .warning-icon svg {
        display: block;
        filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.2));
      }
      
      .warning-title {
        font-size: 36px;
        font-weight: 800;
        color: ${color};
        margin: 0 0 12px 0;
        line-height: 1.2;
        letter-spacing: -0.5px;
      }
      
      .warning-subtitle {
        font-size: 20px;
        font-weight: 600;
        color: #64748b;
        margin: 0 0 32px 0;
        line-height: 1.4;
      }
      
      .warning-reasons {
        background: ${level === 'caution' ? '#FFFBEB' : '#FEF2F2'};
        border: 2px solid ${level === 'caution' ? '#FDE68A' : '#FECACA'};
        border-radius: 8px;
        padding: 24px 28px;
        margin-bottom: 28px;
        text-align: left;
        box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
        max-height: 350px;
        overflow-y: auto;
      }
      
      .warning-reasons::-webkit-scrollbar {
        width: 6px;
      }
      
      .warning-reasons::-webkit-scrollbar-track {
        background: transparent;
      }
      
      .warning-reasons::-webkit-scrollbar-thumb {
        background: ${level === 'caution' ? '#FCD34D' : '#FCA5A5'};
        border-radius: 10px;
      }
      
      .warning-reasons::-webkit-scrollbar-thumb:hover {
        background: ${level === 'caution' ? '#F59E0B' : '#EF4444'};
      }
      
      .reasons-title {
        font-size: 16px;
        color: ${level === 'caution' ? '#92400E' : '#991B1B'};
        font-weight: 700;
        margin: 0 0 16px 0;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }
      
      .reasons-list {
        margin: 0;
        padding-left: 24px;
        color: ${level === 'caution' ? '#78350F' : '#7F1D1D'};
        font-size: 15px;
        line-height: 1.8;
        list-style-type: none;
      }
      
      .reasons-list li {
        margin-bottom: 10px;
        position: relative;
        padding-left: 8px;
      }
      
      .reasons-list li::before {
        content: '⚠️';
        position: absolute;
        left: -24px;
        font-size: 14px;
      }
      
      .warning-message {
        background: linear-gradient(135deg, #F0F9FF 0%, #E0F2FE 100%);
        border-radius: 12px;
        padding: 20px 24px;
        margin-bottom: 20px;
        border: 1px solid #BAE6FD;
      }
      
      .warning-message p {
        font-size: 15px;
        color: #0C4A6E;
        margin: 0;
        line-height: 1.7;
      }
      
      .warning-message strong {
        font-weight: 700;
        color: #075985;
      }

      .trust-tip {
        background: linear-gradient(135deg, #FFF7ED 0%, #FFEDD5 100%);
        border-radius: 12px;
        padding: 16px 20px;
        margin-bottom: 32px;
        border: 1px solid #FED7AA;
        border-left: 4px solid #F97316;
      }
      
      .trust-tip p {
        font-size: 14px;
        color: #7C2D12;
        margin: 0;
        line-height: 1.7;
      }
      
      .trust-tip strong {
        font-weight: 700;
        color: #EA580C;
      }
      
      .warning-buttons {
        display: flex;
        gap: 16px;
        justify-content: center;
        flex-wrap: wrap;
      }
      
      button {
        border: none;
        padding: 16px 40px;
        border-radius: 12px;
        font-size: 16px;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        outline: none;
        position: relative;
        overflow: hidden;
      }
      
      button::before {
        content: '';
        position: absolute;
        top: 50%;
        left: 50%;
        width: 0;
        height: 0;
        border-radius: 50%;
        background: rgba(255, 255, 255, 0.3);
        transform: translate(-50%, -50%);
        transition: width 0.6s, height 0.6s;
      }
      
      button:active::before {
        width: 300px;
        height: 300px;
      }
      
      .btn-back {
        background: linear-gradient(135deg, ${color} 0%, ${
      level === 'caution' ? '#D97706' : '#B91C1C'
    } 100%);
        color: #ffffff;
        box-shadow: 0 6px 12px -2px ${
          level === 'caution' ? 'rgba(245, 158, 11, 0.4)' : 'rgba(220, 38, 38, 0.4)'
        };
      }
      
      .btn-back:hover {
        transform: translateY(-3px);
        box-shadow: 0 10px 15px -3px ${
          level === 'caution' ? 'rgba(245, 158, 11, 0.5)' : 'rgba(220, 38, 38, 0.5)'
        };
      }
      
      .btn-back:active {
        transform: translateY(-1px);
      }
      
      .btn-continue {
        background: #ffffff;
        color: ${color};
        border: 2px solid ${color};
        box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
      }
      
      .btn-continue:hover {
        background: ${level === 'caution' ? '#FFFBEB' : '#FEF2F2'};
        transform: translateY(-3px);
        box-shadow: 0 6px 12px -2px rgba(0, 0, 0, 0.15);
      }
      
      .btn-continue:active {
        transform: translateY(-1px);
      }
      
      .warning-footer {
        margin-top: 28px;
        font-size: 13px;
        color: #94a3b8;
        font-weight: 500;
      }
      
      @keyframes fadeIn {
        from { 
          opacity: 0; 
        }
        to { 
          opacity: 1; 
        }
      }
      
      @keyframes slideUp {
        from { 
          transform: translateY(40px) scale(0.95); 
          opacity: 0; 
        }
        to { 
          transform: translateY(0) scale(1); 
          opacity: 1; 
        }
      }
      
      @keyframes pulse {
        0%, 100% { 
          transform: scale(1); 
          box-shadow: 0 10px 15px -3px rgba(220, 38, 38, 0.3), 0 0 0 12px ${
            level === 'caution' ? 'rgba(245, 158, 11, 0.15)' : 'rgba(220, 38, 38, 0.15)'
          }; 
        }
        50% { 
          transform: scale(1.05); 
          box-shadow: 0 10px 15px -3px rgba(220, 38, 38, 0.4), 0 0 0 20px ${
            level === 'caution' ? 'rgba(245, 158, 11, 0)' : 'rgba(220, 38, 38, 0)'
          }; 
        }
      }
      
      @media (max-width: 640px) {
        .warning-overlay {
          padding: 30px 16px;
          align-items: flex-start;
        }
        
        .warning-container {
          padding: 40px 24px;
          border-radius: 20px;
          margin-top: 0;
        }
        
        .warning-icon {
          width: 72px;
          height: 72px;
          margin-bottom: 20px;
        }
        
        .warning-icon svg {
          width: 32px;
          height: 32px;
        }
        
        .warning-title {
          font-size: 24px;
        }
        
        .warning-subtitle {
          font-size: 16px;
          margin-bottom: 24px;
        }
        
        .warning-reasons {
          padding: 20px 20px;
          max-height: 250px;
          margin-bottom: 24px;
        }
        
        .reasons-title {
          font-size: 14px;
        }
        
        .reasons-list {
          font-size: 14px;
        }
        
        .warning-message {
          padding: 16px 20px;
          margin-bottom: 24px;
        }
        
        .warning-message p {
          font-size: 14px;
        }
        
        .warning-buttons {
          flex-direction: column;
          gap: 12px;
        }
        
        button {
          width: 100%;
          padding: 14px 32px;
          font-size: 15px;
        }
      }
    `;

    shadowRoot.appendChild(style);
    shadowRoot.appendChild(overlay);
    document.body.appendChild(shadowHost);

    const backBtn = shadowRoot.querySelector('.btn-back');
    backBtn?.addEventListener('click', () => {
      if (window.history.length > 1) {
        window.history.back();
      } else {
        window.close();
      }
    });
    const continueBtn = shadowRoot.querySelector('.btn-continue');
    continueBtn?.addEventListener('click', () => {
      overlay.style.animation = 'fadeIn 0.3s ease-in reverse';
      setTimeout(() => shadowHost.remove(), 300);
    });
  }
  // UPGRADED: Smart script blocking with dual strategy
  // Strategy 1: Always block ads/trackers (ad-blocking for all sites)
  // Strategy 2: Block suspicious scripts only on dangerous pages
  private blockThirdPartyScripts(pageAnalysisLevel: 'safe' | 'caution' | 'danger') {
    const hostname = window.location.hostname;
    const scripts = Array.from(document.querySelectorAll('script[src]'));
    const scriptAnalyzer = getScriptAnalyzer();
    let blockedCount = 0;
    const blockedScripts: string[] = [];

    scripts.forEach((script: Element) => {
      const src = (script as HTMLScriptElement).src;
      if (!src) return;

      // Smart analysis
      const analysis = scriptAnalyzer.analyzeScript(src, hostname);

      let shouldBlock = false;

      // Strategy 1: ALWAYS block ads and trackers (regardless of page safety)
      // This provides ad-blocking functionality for all sites
      if (analysis.category === 'ads' || analysis.category === 'analytics') {
        // Check if it's actually a tracker (not just analytics)
        if (analysis.riskScore >= 65) {
          // Ads are scored at 65+
          shouldBlock = true;
        }
      }

      // Strategy 2: Block suspicious/high-risk scripts ONLY on dangerous pages
      // This prevents breaking functionality on safe sites
      if (pageAnalysisLevel === 'danger' && analysis.shouldBlock) {
        shouldBlock = true;
      }

      // Execute blocking
      if (shouldBlock) {
        // Remove script from DOM
        script.parentNode?.removeChild(script);
        blockedCount++;
        blockedScripts.push(`${analysis.domain} (${analysis.category})`);
      }
    });

    if (blockedCount > 0) {
      console.log(`[Security] Blocked ${blockedCount} scripts:`, blockedScripts);
      chrome.runtime
        .sendMessage({
          type: 'SCRIPT_BLOCKED',
          count: blockedCount,
          scripts: blockedScripts,
        })
        .catch(() => {});
    }
  }

  // ===== ADVANCED DETECTION METHODS =====

  /**
   * Detect suspicious URL patterns (IP addresses, random strings, etc.)
   */
  private hasSuspiciousUrlPattern(): boolean {
    const hostname = window.location.hostname;

    // Check for IP address in URL
    const ipPattern = /^(\d{1,3}\.){3}\d{1,3}$/;
    if (ipPattern.test(hostname)) {
      return true;
    }

    // Check for excessive hyphens or numbers (e.g., paypal-verify-2024-secure.com)
    const hyphenCount = (hostname.match(/-/g) || []).length;
    if (hyphenCount > 3) {
      return true;
    }

    // Check for excessive numbers in domain
    const numberCount = (hostname.match(/\d/g) || []).length;
    if (numberCount > 4) {
      return true;
    }

    // Check for suspicious TLDs
    const suspiciousTlds = ['.tk', '.ml', '.ga', '.cf', '.gq', '.xyz', '.top'];
    if (suspiciousTlds.some((tld) => hostname.endsWith(tld))) {
      return true;
    }

    // Check for very long subdomain (e.g., verify-account-secure-login-paypal.example.com)
    const parts = hostname.split('.');
    if (parts.length > 4) {
      return true;
    }

    return false;
  }

  /**
   * Count fields that request sensitive information
   */
  private countSensitiveFields(): number {
    let count = 0;
    const inputs = document.querySelectorAll('input, textarea');

    inputs.forEach((input) => {
      const name = (input.getAttribute('name') || '').toLowerCase();
      const id = (input.getAttribute('id') || '').toLowerCase();
      const placeholder = (input.getAttribute('placeholder') || '').toLowerCase();
      const label = this.getLabelForInput(input as HTMLInputElement);

      const combined = `${name} ${id} ${placeholder} ${label}`.toLowerCase();

      // Check if any sensitive pattern matches
      if (SENSITIVE_FIELD_PATTERNS.some((pattern) => combined.includes(pattern))) {
        count++;
      }
    });

    return count;
  }

  /**
   * Get label text for an input element
   */
  private getLabelForInput(input: HTMLInputElement): string {
    const id = input.id;
    if (id) {
      const label = document.querySelector(`label[for="${id}"]`);
      if (label) return label.textContent || '';
    }

    // Check if input is wrapped in a label
    const parentLabel = input.closest('label');
    if (parentLabel) return parentLabel.textContent || '';

    return '';
  }

  /**
   * Detect hidden iframes from external domains
   */
  private hasHiddenExternalIframe(): boolean {
    const iframes = document.querySelectorAll('iframe');
    const currentHostname = window.location.hostname;

    for (const iframe of Array.from(iframes)) {
      try {
        const src = iframe.getAttribute('src') || '';
        if (!src) continue;

        const iframeUrl = new URL(src, window.location.href);
        const iframeHostname = iframeUrl.hostname;

        // Check if iframe is from external domain
        if (
          !endsWithDomain(iframeHostname, currentHostname) &&
          !this.isWhitelisted(iframeHostname)
        ) {
          // Check if iframe is hidden
          const style = window.getComputedStyle(iframe);
          const isHidden =
            style.display === 'none' ||
            style.visibility === 'hidden' ||
            style.opacity === '0' ||
            iframe.offsetWidth === 0 ||
            iframe.offsetHeight === 0 ||
            (iframe.style.width === '0px' && iframe.style.height === '0px');

          if (isHidden) {
            return true;
          }
        }
      } catch {
        // Ignore parsing errors
      }
    }

    return false;
  }

  /**
   * Check if page text contains any keywords from a list
   */
  private containsKeywords(text: string, keywords: string[]): boolean {
    return keywords.some((keyword) => text.includes(keyword.toLowerCase()));
  }

  /**
   * Detect countdown timers (common pressure tactic)
   */
  private hasCountdownTimer(pageText: string): boolean {
    // Check for common countdown patterns
    const countdownPatterns = [
      /\d+:\d+:\d+/, // 00:05:30
      /\d+\s*(hour|minute|second|giây|phút|giờ)s?\s*left/i,
      /expire[sd]?\s*in\s*\d+/i,
      /hết hạn\s*trong\s*\d+/i,
      /only\s*\d+\s*(hour|minute|second)/i,
    ];

    return countdownPatterns.some((pattern) => pattern.test(pageText));
  }

  /**
   * Detect automatic redirects (meta refresh or JavaScript)
   */
  private hasAutoRedirect(): boolean {
    // Check for meta refresh
    const metaRefresh = document.querySelector('meta[http-equiv="refresh"]');
    if (metaRefresh) {
      return true;
    }

    // Check for common redirect patterns in scripts
    const scripts = Array.from(document.querySelectorAll('script'));
    for (const script of scripts) {
      const content = script.textContent || '';
      if (
        content.includes('window.location') ||
        content.includes('location.href') ||
        content.includes('location.replace')
      ) {
        return true;
      }
    }

    return false;
  }

  private showHardBlock() {
    if (this.warningShown) return;
    this.warningShown = true;
    const t = CONTENT_TRANSLATIONS[this.language];

    // Create shadow host container
    const shadowHost = document.createElement('div');
    shadowHost.id = 'security-guardian-block-host';

    // Attach shadow DOM (isolated from page CSS)
    const shadowRoot = shadowHost.attachShadow({ mode: 'open' });

    // Create block overlay inside shadow DOM
    const overlay = document.createElement('div');
    overlay.className = 'block-overlay';

    overlay.innerHTML = `
      <div class="block-container">
        <div class="block-icon">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10"/>
            <line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>
          </svg>
        </div>

        <h1 class="block-title">${t.blockedTitle}</h1>
        <h2 class="block-subtitle">${t.blockedSubtitle}</h2>

        <div class="block-message">
          <p>${t.blockedMessage}</p>
          <p style="margin-top: 12px; font-weight: 600;">Domain: ${window.location.hostname}</p>
        </div>

        <div class="trust-tip">
          <p>${t.trustTip}</p>
        </div>

        <div class="block-buttons">
          <button class="btn-back">${t.back}</button>
        </div>

        <p class="block-footer">${t.protected}</p>
      </div>
    `;

    // Add complete isolated CSS inside shadow DOM - Match warning page style
    const style = document.createElement('style');
    style.textContent = `
      /* Modern Premium Block Overlay - Complete Isolation */
      * {
        margin: 0;
        padding: 0;
        box-sizing: border-box;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Helvetica Neue', sans-serif !important;
        line-height: 1.6;
        -webkit-font-smoothing: antialiased;
      }

      /* Full-page overlay - RED for maximum security alert */
      .block-overlay {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        width: 100%;
        height: 100%;
        min-height: 100vh;
        min-height: -webkit-fill-available;
        background: linear-gradient(135deg, rgba(220, 38, 38, 0.97) 0%, rgba(153, 27, 27, 0.97) 100%);
        backdrop-filter: blur(20px);
        z-index: 2147483647;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 40px 20px;
        overflow-y: auto;
        animation: fadeIn 0.4s cubic-bezier(0.4, 0, 0.2, 1);
      }

      /* Block container */
      .block-container {
        max-width: 640px;
        width: 100%;
        background: #ffffff;
        border-radius: 24px;
        padding: 56px;
        box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
        text-align: center;
        animation: slideUp 0.6s cubic-bezier(0.4, 0, 0.2, 1);
        position: relative;
        overflow: hidden;
        margin: auto;
      }

      .block-container::before {
        content: '';
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 6px;
        background: linear-gradient(90deg, #DC2626 0%, #B91C1C 100%);
        border-radius: 24px 24px 0 0;
      }

      /* Block icon */
      .block-icon {
        width: 96px;
        height: 96px;
        border-radius: 50%;
        background: linear-gradient(135deg, #DC2626 0%, #B91C1C 100%);
        display: flex;
        align-items: center;
        justify-content: center;
        margin: 0 auto 32px;
        box-shadow: 0 10px 15px -3px rgba(220, 38, 38, 0.3), 0 0 0 12px rgba(220, 38, 38, 0.15);
        animation: pulse 2.5s ease-in-out infinite;
        flex-shrink: 0;
      }

      .block-icon svg {
        display: block;
        filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.2));
      }

      /* Typography */
      .block-title {
        font-size: 36px;
        font-weight: 800;
        color: #DC2626;
        margin: 0 0 12px 0;
        line-height: 1.2;
        letter-spacing: -0.5px;
      }

      .block-subtitle {
        font-size: 20px;
        font-weight: 600;
        color: #64748b;
        margin: 0 0 32px 0;
        line-height: 1.4;
      }

      /* Block message */
      .block-message {
        background: linear-gradient(135deg, #FEF2F2 0%, #FEE2E2 100%);
        border: 2px solid #FECACA;
        border-radius: 12px;
        padding: 20px 24px;
        margin-bottom: 20px;
        text-align: left;
        box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
      }

      .block-message p {
        font-size: 15px;
        color: #7F1D1D;
        margin: 0;
        line-height: 1.7;
      }
      
      .block-message strong {
        font-weight: 700;
        color: #991B1B;
      }

      /* Trust Tip Box */
      .trust-tip {
        background: linear-gradient(135deg, #FFF7ED 0%, #FFEDD5 100%);
        border-radius: 12px;
        padding: 16px 20px;
        margin-bottom: 32px;
        border: 1px solid #FED7AA;
        border-left: 4px solid #F97316;
        text-align: left;
        box-shadow: 0 2px 4px -1px rgba(0, 0, 0, 0.05);
      }
      
      .trust-tip p {
        font-size: 14px;
        color: #7C2D12;
        margin: 0;
        line-height: 1.7;
      }
      
      .trust-tip strong {
        font-weight: 700;
        color: #EA580C;
      }

      /* Buttons */
      .block-buttons {
        display: flex;
        gap: 16px;
        justify-content: center;
        flex-wrap: wrap;
      }

      button {
        border: none;
        padding: 16px 40px;
        border-radius: 12px;
        font-size: 16px;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        outline: none;
        position: relative;
        overflow: hidden;
      }

      button::before {
        content: '';
        position: absolute;
        top: 50%;
        left: 50%;
        width: 0;
        height: 0;
        border-radius: 50%;
        background: rgba(255, 255, 255, 0.3);
        transform: translate(-50%, -50%);
        transition: width 0.6s, height 0.6s;
      }

      button:active::before {
        width: 300px;
        height: 300px;
      }

      .btn-back {
        background: linear-gradient(135deg, #DC2626 0%, #B91C1C 100%);
        color: #ffffff;
        box-shadow: 0 6px 12px -2px rgba(220, 38, 38, 0.4);
      }

      .btn-back:hover {
        transform: translateY(-3px);
        box-shadow: 0 10px 15px -3px rgba(220, 38, 38, 0.5);
      }

      .btn-back:active {
        transform: translateY(-1px);
      }

      .btn-manage {
        background: #ffffff;
        color: #DC2626;
        border: 2px solid #DC2626;
        box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
      }

      .btn-manage:hover {
        background: #FEF2F2;
        transform: translateY(-3px);
        box-shadow: 0 6px 12px rgba(220, 38, 38, 0.2);
      }

      .btn-manage:active {
        transform: translateY(-1px);
      }

      /* Footer */
      .block-footer {
        margin-top: 32px;
        font-size: 13px;
        color: #94A3B8;
        font-weight: 500;
        letter-spacing: 0.3px;
      }

      /* Animations */
      @keyframes fadeIn {
        from {
          opacity: 0;
        }
        to {
          opacity: 1;
        }
      }

      @keyframes slideUp {
        from {
          transform: translateY(30px);
          opacity: 0;
        }
        to {
          transform: translateY(0);
          opacity: 1;
        }
      }

      @keyframes pulse {
        0%, 100% {
          box-shadow: 0 10px 15px -3px rgba(220, 38, 38, 0.3), 0 0 0 12px rgba(220, 38, 38, 0.15);
        }
        50% {
          box-shadow: 0 10px 15px -3px rgba(220, 38, 38, 0.4), 0 0 0 16px rgba(220, 38, 38, 0.2);
        }
      }

      /* Responsive */
      @media (max-width: 640px) {
        .block-container {
          padding: 40px 28px;
          border-radius: 20px;
        }
        
        .block-title {
          font-size: 28px;
        }
        
        .block-subtitle {
          font-size: 16px;
        }
        
        .block-icon {
          width: 80px;
          height: 80px;
        }
        
        button {
          width: 100%;
          padding: 14px 32px;
        }
      }
    `;

    // Append style and overlay to shadow root
    shadowRoot.appendChild(style);
    shadowRoot.appendChild(overlay);

    // Append shadow host to page
    document.body.appendChild(shadowHost);

    // Event listeners
    const backBtn = shadowRoot.querySelector('.btn-back');
    backBtn?.addEventListener('click', () => {
      if (window.history.length > 1) {
        window.history.back();
      } else {
        window.close();
      }
    });
  }
}

// Initialize
const version = chrome.runtime.getManifest().version;
console.log(`[Security] Content Script v${version} loaded`);
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    new ContentAnalyzer();
  });
} else {
  new ContentAnalyzer();
}

// ===== Helper Utilities =====
const MULTI_LEVEL_TLDS = new Set(['co.uk', 'com.au', 'com.br', 'com.vn', 'co.jp']);

function getRegistrableDomain(hostname: string): string | null {
  try {
    const parts = hostname.toLowerCase().split('.').filter(Boolean);
    if (parts.length < 2) return hostname;
    const lastTwo = parts.slice(-2).join('.');
    const lastThree = parts.slice(-3).join('.');
    if (MULTI_LEVEL_TLDS.has(lastTwo) && parts.length >= 3) return lastThree;
    if (MULTI_LEVEL_TLDS.has(lastThree)) return lastThree;
    return lastTwo;
  } catch {
    return hostname;
  }
}

function endsWithDomain(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith('.' + domain);
}

function simplifyHomoglyphs(s: string): string {
  const map: Record<string, string> = {
    '0': 'o',
    '1': 'l',
    '3': 'e',
    '5': 's',
    '7': 't',
    '@': 'a',
    $: 's',
  };
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0080-\uFFFF]/g, '')
    .replace(/[01357@$]/g, (ch) => map[ch] || ch)
    .replace(/-/g, '');
}

function levenshtein(a: string, b: string): number {
  const m = a.length,
    n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = new Array(n + 1);
  for (let j = 0; j <= n; j++) dp[j] = j;
  for (let i = 1; i <= m; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      dp[j] = a[i - 1] === b[j - 1] ? prev : Math.min(prev + 1, dp[j] + 1, dp[j - 1] + 1);
      prev = tmp;
    }
  }
  return dp[n];
}

/**
 * Smart Script Analyzer
 * Phân tích thông minh third-party scripts để giảm false positives
 *
 * Features:
 * - Phân loại scripts theo mục đích (analytics, ads, social, CDN, malicious)
 * - Risk scoring dựa trên behavior patterns
 * - Whitelist thông minh cho legitimate services
 */

import { KNOWN_CDNS } from './data/whitelist';

export interface ScriptAnalysis {
  src: string;
  domain: string;
  category:
    | 'cdn'
    | 'analytics'
    | 'ads'
    | 'social'
    | 'payment'
    | 'security'
    | 'unknown'
    | 'suspicious';
  riskLevel: 'safe' | 'low' | 'medium' | 'high' | 'critical';
  riskScore: number; // 0-100
  reasons: string[];
  shouldBlock: boolean;
}

export class SmartScriptAnalyzer {
  // Known legitimate script patterns
  private legitimateScripts = {
    // Analytics & Monitoring
    analytics: [
      'google-analytics.com',
      'googletagmanager.com',
      'analytics.google.com',
      'doubleclick.net',
      'clarity.ms', // Microsoft Clarity
      'hotjar.com',
      'segment.com',
      'mixpanel.com',
      'amplitude.com',
      'heap.io',
      'fullstory.com',
    ],

    // Ads & Marketing (will be blocked if risk score is high)
    ads: [
      'googlesyndication.com',
      'adservice.google.com',
      'googleadservices.com',
      'doubleclick.net',
      'facebook.net',
      'ads-twitter.com',
      'linkedin.com/analytics',
      'adnxs.com', // AppNexus
      'advertising.com',
      'adsrvr.org', // The Trade Desk
      'criteo.com',
      'criteo.net',
      'outbrain.com',
      'taboola.com',
      'ad.doubleclick.net',
      'ads.yahoo.com',
      'advertising.amazon.com',
      'pubmatic.com',
      'rubiconproject.com',
      'openx.net',
      'media.net',
      'adsystem.com',
      'adroll.com',
      'bidswitch.net',
      'contextweb.com',
      'casalemedia.com',
      'advertising.microsoft.com',
      'serving-sys.com',
      'teads.tv',
      'amazon-adsystem.com',
      'adtech.de',
      'smartadserver.com',
      'adform.net',
      'imrworldwide.com',
      'scorecardresearch.com',
      'quantserve.com',
      'moatads.com',
      'adition.com',
      'adtelligent.com',
      'admixer.net',
      'admatic.com.tr',
      'adkernel.com',
    ],

    // Trackers (privacy concern)
    trackers: [
      'hotjar.com',
      'mouseflow.com',
      'luckyorange.com',
      'inspectlet.com',
      'clicktale.com',
      'crazyegg.com',
      'sessioncam.com',
      'quantcast.com',
      'scorecardresearch.com',
      'comscore.com',
      'Nielsen.com',
      'omtrdc.net', // Adobe Analytics
      'demdex.net', // Adobe Audience Manager
      'everesttech.net',
      'rlcdn.com', // RocketFuel
      'bluekai.com',
      'exelator.com',
      'advertising.com',
      'addthis.com',
      'sharethis.com',
    ],

    // Social Media
    social: [
      'facebook.com/plugins',
      'facebook.net',
      'twitter.com/widgets',
      'platform.twitter.com',
      'linkedin.com/embed',
      'youtube.com/iframe_api',
      'instagram.com/embed',
    ],

    // Payment Gateways
    payment: [
      'stripe.com',
      'paypal.com',
      'checkout.stripe.com',
      'js.stripe.com',
      'braintreegateway.com',
      'square.com',
    ],

    // Security & Auth
    security: ['recaptcha.net', 'google.com/recaptcha', 'hcaptcha.com', 'auth0.com', 'okta.com'],

    // Development & Performance
    development: [
      'unpkg.com',
      'jsdelivr.net',
      'cdnjs.cloudflare.com',
      'code.jquery.com',
      'ajax.googleapis.com',
      'fonts.googleapis.com',
      'polyfill.io',
    ],
  };

  // Suspicious script patterns
  private suspiciousPatterns = {
    // Crypto miners
    cryptoMiner: [
      'coinhive',
      'cryptonight',
      'minero',
      'miner',
      'webminer',
      'jsecoin',
      'cryptoloot',
      'coin-hive',
      'coinerra',
      'papoto',
      'minr',
      'crypto-loot',
      'webmine',
    ],

    // Data exfiltration
    exfiltration: [
      'logger',
      'keylog',
      'tracker',
      'steal',
      'harvest',
      'fingerprint',
      'evercookie',
      'supercookie',
    ],

    // Obfuscation indicators
    obfuscation: [
      /eval\s*\(/,
      /document\.write/,
      /window\.location\s*=/,
      /\.concat\(/,
      /String\.fromCharCode/,
      /atob\s*\(/,
      /btoa\s*\(/,
      /unescape\s*\(/,
      /decodeURIComponent\s*\(/,
    ],

    // Suspicious domains
    suspiciousDomains: [
      '.tk',
      '.ml',
      '.ga',
      '.cf',
      '.gq',
      '.xyz',
      '.top',
      '.icu',
      '.click',
      '.online',
      '.site',
      '.space',
    ],

    // Malicious keywords
    malicious: [
      'malware',
      'virus',
      'trojan',
      'backdoor',
      'ransomware',
      'spyware',
      'adware',
      'rootkit',
      'botnet',
      'exploit',
    ],
  };

  /**
   * Analyze a script and return detailed analysis
   */
  analyzeScript(scriptSrc: string, pageHostname: string): ScriptAnalysis {
    let domain = '';
    let category: ScriptAnalysis['category'] = 'unknown';
    let riskScore = 0;
    const reasons: string[] = [];

    try {
      const url = new URL(scriptSrc);
      domain = url.hostname.toLowerCase();

      // Check if it's a CDN (very safe)
      if (this.isCDN(domain)) {
        return {
          src: scriptSrc,
          domain,
          category: 'cdn',
          riskLevel: 'safe',
          riskScore: 0,
          reasons: ['Known trusted CDN'],
          shouldBlock: false,
        };
      }

      // Check if same domain as page (safe)
      if (domain === pageHostname || domain.endsWith('.' + pageHostname)) {
        return {
          src: scriptSrc,
          domain,
          category: 'unknown',
          riskLevel: 'safe',
          riskScore: 0,
          reasons: ['Same domain as page'],
          shouldBlock: false,
        };
      }

      // Categorize script
      category = this.categorizeScript(domain);

      // Calculate risk score based on category and patterns
      riskScore = this.calculateRiskScore(scriptSrc, domain, category, reasons);

      // Determine risk level
      let riskLevel: ScriptAnalysis['riskLevel'] = 'safe';
      if (riskScore >= 80) riskLevel = 'critical';
      else if (riskScore >= 60) riskLevel = 'high';
      else if (riskScore >= 40) riskLevel = 'medium';
      else if (riskScore >= 20) riskLevel = 'low';

      // Determine if should block
      const shouldBlock = riskLevel === 'high' || riskLevel === 'critical';

      return {
        src: scriptSrc,
        domain,
        category,
        riskLevel,
        riskScore,
        reasons,
        shouldBlock,
      };
    } catch {
      // Invalid URL or parsing error
      return {
        src: scriptSrc,
        domain: '',
        category: 'suspicious',
        riskLevel: 'medium',
        riskScore: 50,
        reasons: ['Invalid or malformed script URL'],
        shouldBlock: true,
      };
    }
  }

  /**
   * Check if domain is a known CDN
   */
  private isCDN(domain: string): boolean {
    return KNOWN_CDNS.some((cdn) => domain === cdn || domain.endsWith('.' + cdn));
  }

  /**
   * Categorize script based on domain
   */
  private categorizeScript(domain: string): ScriptAnalysis['category'] {
    if (this.matchesList(domain, this.legitimateScripts.analytics)) return 'analytics';
    if (this.matchesList(domain, this.legitimateScripts.ads)) return 'ads';
    if (this.matchesList(domain, this.legitimateScripts.trackers)) return 'analytics'; // Trackers as analytics
    if (this.matchesList(domain, this.legitimateScripts.social)) return 'social';
    if (this.matchesList(domain, this.legitimateScripts.payment)) return 'payment';
    if (this.matchesList(domain, this.legitimateScripts.security)) return 'security';
    if (this.matchesList(domain, this.legitimateScripts.development)) return 'cdn';

    // Check for suspicious patterns in domain
    if (this.hasSuspiciousDomainPattern(domain)) return 'suspicious';

    return 'unknown';
  }

  /**
   * Check if domain has suspicious patterns
   */
  private hasSuspiciousDomainPattern(domain: string): boolean {
    // Check suspicious TLDs
    if (this.suspiciousPatterns.suspiciousDomains.some((tld) => domain.endsWith(tld))) {
      return true;
    }

    // Check for crypto miner keywords
    if (this.suspiciousPatterns.cryptoMiner.some((keyword) => domain.includes(keyword))) {
      return true;
    }

    // Check for malicious keywords
    if (this.suspiciousPatterns.malicious.some((keyword) => domain.includes(keyword))) {
      return true;
    }

    // Check for excessive numbers (e.g., ad123456.com)
    const numberCount = (domain.match(/\d/g) || []).length;
    if (numberCount > 5) {
      return true;
    }

    // Check for random character patterns
    if (/[a-z]{2,}[0-9]{3,}[a-z]{2,}/i.test(domain)) {
      return true;
    }

    return false;
  }

  /**
   * Calculate risk score for a script
   */
  private calculateRiskScore(
    src: string,
    domain: string,
    category: ScriptAnalysis['category'],
    reasons: string[],
  ): number {
    let score = 0;

    // Base score by category
    switch (category) {
      case 'cdn':
      case 'security':
        score = 0;
        reasons.push(`Legitimate ${category} service`);
        break;
      case 'analytics':
      case 'payment':
        score = 5;
        reasons.push(`Known ${category} service`);
        break;
      case 'ads':
        score = 65; // INCREASED: Block ads by default (high risk = block)
        reasons.push('⚠️ Advertising network (blocked)');
        break;
      case 'social':
        score = 10;
        reasons.push('Social media integration');
        break;
      case 'unknown':
        score = 20; // BALANCED: Unknown but not necessarily malicious
        reasons.push('Unknown third-party script');
        break;
      case 'suspicious':
        score = 50; // BALANCED: Clear red flag
        reasons.push('Suspicious script pattern');
        break;
    }

    // ENHANCED: Check for tracker domains - Privacy concern
    const lowerDomain = domain.toLowerCase();
    if (this.matchesList(domain, this.legitimateScripts.trackers)) {
      score += 18; // BALANCED: Privacy invasion but not malicious
      reasons.push('⚠️ Tracking script detected (privacy risk)');
    }

    // ENHANCED: Check for malicious keywords in domain - CRITICAL THREAT
    const lowerSrc = src.toLowerCase();
    if (this.suspiciousPatterns.malicious.some((keyword) => lowerDomain.includes(keyword))) {
      score += 55; // CRITICAL: Strong indicator of malicious intent
      reasons.push('🚨 Malicious keyword detected in domain');
    }

    // Check for crypto mining patterns - CRITICAL THREAT
    if (this.suspiciousPatterns.cryptoMiner.some((p) => lowerSrc.includes(p))) {
      score += 45; // BALANCED: Serious threat
      reasons.push('⚠️ Possible crypto miner detected');
    }

    // Check for data exfiltration patterns - HIGH THREAT
    if (this.suspiciousPatterns.exfiltration.some((p) => lowerSrc.includes(p))) {
      score += 35; // BALANCED: Significant concern
      reasons.push('⚠️ Possible data exfiltration');
    }

    // ENHANCED: Check for suspicious domain patterns (from hasSuspiciousDomainPattern)
    if (this.hasSuspiciousDomainPattern(domain)) {
      // Only add if not already flagged by suspicious category
      if (category !== 'suspicious') {
        score += 30; // BALANCED: Multiple suspicious indicators
        reasons.push('⚠️ Suspicious domain pattern detected');
      }
    }

    // Check suspicious TLD - Context-aware
    if (this.suspiciousPatterns.suspiciousDomains.some((tld) => domain.endsWith(tld))) {
      if (score > 10) {
        // Add if already somewhat suspicious
        score += 20; // BALANCED: Moderate red flag
        reasons.push('⚠️ Suspicious domain extension');
      }
    }

    // Check for IP address domain
    if (/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(domain)) {
      score += 25; // BALANCED: Unusual but not always malicious
      reasons.push('⚠️ Script loaded from IP address');
    }

    // Check for very long random-looking domain
    if (domain.length > 35 && this.looksRandom(domain)) {
      // BALANCED threshold
      score += 18; // BALANCED: Suspicious pattern
      reasons.push('⚠️ Randomly generated domain');
    }

    // Check for obfuscation in URL
    if (this.hasObfuscation(src)) {
      score += 15; // BALANCED: Red flag
      reasons.push('⚠️ Obfuscated URL');
    }

    return Math.min(score, 100);
  }

  /**
   * Check if string matches any pattern in list
   */
  private matchesList(str: string, list: string[]): boolean {
    return list.some((pattern) => str.includes(pattern));
  }

  /**
   * Check if domain looks randomly generated
   */
  private looksRandom(domain: string): boolean {
    // Remove TLD
    const parts = domain.split('.');
    const mainPart = parts.slice(0, -1).join('');

    // Count consonant clusters (random domains have many)
    const consonantClusters = mainPart.match(/[bcdfghjklmnpqrstvwxyz]{3,}/gi) || [];

    // Count vowel-to-consonant ratio (random domains have poor ratio)
    const vowels = (mainPart.match(/[aeiou]/gi) || []).length;
    const consonants = (mainPart.match(/[bcdfghjklmnpqrstvwxyz]/gi) || []).length;
    const vowelRatio = vowels / (vowels + consonants);

    return consonantClusters.length > 2 || vowelRatio < 0.2;
  }

  /**
   * Check for obfuscation patterns in URL
   */
  private hasObfuscation(src: string): boolean {
    // Check for encoded characters
    const encodedChars = (src.match(/%[0-9a-f]{2}/gi) || []).length;
    if (encodedChars > 5) return true;

    // Check for very long query strings (possible base64 payloads)
    const url = new URL(src);
    if (url.search.length > 200) return true;

    return false;
  }

  /**
   * Analyze all scripts on page and return summary
   */
  analyzeAllScripts(pageHostname: string): {
    total: number;
    byCategory: Record<string, number>;
    byRiskLevel: Record<string, number>;
    criticalScripts: ScriptAnalysis[];
    shouldBlockAny: boolean;
  } {
    const scripts = Array.from(document.querySelectorAll('script[src]'));
    const analyses: ScriptAnalysis[] = [];

    scripts.forEach((script) => {
      const src = (script as HTMLScriptElement).src;
      if (src) {
        const analysis = this.analyzeScript(src, pageHostname);
        analyses.push(analysis);
      }
    });

    const byCategory: Record<string, number> = {};
    const byRiskLevel: Record<string, number> = {};

    analyses.forEach((analysis) => {
      byCategory[analysis.category] = (byCategory[analysis.category] || 0) + 1;
      byRiskLevel[analysis.riskLevel] = (byRiskLevel[analysis.riskLevel] || 0) + 1;
    });

    const criticalScripts = analyses.filter(
      (a) => a.riskLevel === 'critical' || a.riskLevel === 'high',
    );

    return {
      total: analyses.length,
      byCategory,
      byRiskLevel,
      criticalScripts,
      shouldBlockAny: criticalScripts.length > 0,
    };
  }
}

// Singleton instance
let scriptAnalyzerInstance: SmartScriptAnalyzer | null = null;

export function getScriptAnalyzer(): SmartScriptAnalyzer {
  if (!scriptAnalyzerInstance) {
    scriptAnalyzerInstance = new SmartScriptAnalyzer();
  }
  return scriptAnalyzerInstance;
}

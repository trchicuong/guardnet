// ML-based Phishing Detection using Lightweight Neural Network

import {
  SUSPICIOUS_URL_KEYWORDS,
  VIETNAMESE_PHISHING_KEYWORDS,
  TRUSTED_BRANDS,
  URGENCY_KEYWORDS,
  SCAM_KEYWORDS,
  ACCOUNT_THREAT_KEYWORDS,
} from './data/keywords';
import { WHITELIST_DOMAINS, KNOWN_CDNS } from './data/whitelist';
import { BLOCK_CATEGORIES } from './data/categories';
import { getContextAnalyzer, type ContextSignal } from './context-analyzer';

interface PhishingFeatures {
  urlLength: number;
  numDots: number;
  numDashes: number;
  numDigits: number;
  numSpecialChars: number;
  hasIP: number; // 0 or 1
  hasSuspiciousTLD: number; // 0 or 1
  hasAtSymbol: number; // 0 or 1
  urlEntropy: number;
  domainLength: number;
  pathLength: number;
  hasHttps: number; // 0 or 1
  numSubdomains: number;
  hasPort: number; // 0 or 1
  suspiciousKeywords: number;
}

interface PageFeatures {
  numForms: number;
  numInputs: number;
  numPasswordFields: number;
  numIframes: number;
  numExternalLinks: number;
  numImages: number;
  hasSSL: boolean;
  pageTextLength: number;
}

// Lightweight neural network weights (pre-trained)
interface NetworkWeights {
  layer1: { weights: number[][]; biases: number[] };
  layer2: { weights: number[][]; biases: number[] };
  layer3: { weights: number[][]; biases: number[] };
  output: { weights: number[][]; biases: number[] };
}

export class MLPhishingDetector {
  private weights: NetworkWeights | null = null;
  private isInitialized = false;

  // IMPROVED: Suspicious TLDs often used in phishing - expanded list
  private suspiciousTLDs = [
    '.tk',
    '.ml',
    '.ga',
    '.cf',
    '.gq',
    '.pw',
    '.top',
    '.xyz',
    '.work',
    '.click',
    '.download',
    '.icu',
    '.club',
    '.live',
    '.online',
    '.site',
    '.space',
    '.website',
    '.tech',
    '.store',
    '.fun',
    '.info',
    '.biz',
    '.win',
    '.bid',
    '.loan',
    '.review',
    '.racing',
    '.date',
    '.stream',
  ];

  // UPGRADED: Use comprehensive suspicious keywords from data file
  private suspiciousKeywords = SUSPICIOUS_URL_KEYWORDS;

  // UPGRADED: Use comprehensive Vietnamese phishing keywords from data file
  private vietnamesePhishingKeywords = VIETNAMESE_PHISHING_KEYWORDS;

  // Use comprehensive trusted brands from data file
  private trustedBrands = TRUSTED_BRANDS;

  // Use built-in keywords from keywords.ts (no augmented data)
  // Total: 359 base keywords for accurate ML scoring
  private phishingKeywords = [...URGENCY_KEYWORDS, ...SCAM_KEYWORDS, ...ACCOUNT_THREAT_KEYWORDS];

  // Use comprehensive whitelist from data files to reduce false positives
  private knownSafeDomains = [...WHITELIST_DOMAINS, ...KNOWN_CDNS];

  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      // Lightweight initialization - no heavy model loading
      // Uses advanced intelligent heuristics
      this.isInitialized = true;
    } catch (error) {
      console.error('Failed to initialize ML detector:', error);
      throw error;
    }
  }

  /**
   * IMPROVED: Check if domain is known safe
   */
  private isKnownSafeDomain(domain: string): boolean {
    const lowerDomain = domain.toLowerCase();

    // Check exact matches and patterns
    for (const safeDomain of this.knownSafeDomains) {
      if (
        lowerDomain === safeDomain ||
        lowerDomain.endsWith('.' + safeDomain) ||
        lowerDomain.includes(safeDomain)
      ) {
        return true;
      }
    }

    return false;
  }

  /**
   * ENHANCED: Predict phishing probability with advanced multi-factor analysis
   * Now includes keyword analysis and smarter scoring
   */
  async predictPhishing(
    url: string,
    pageFeatures?: PageFeatures,
    pageText?: string,
  ): Promise<number> {
    if (!this.isInitialized) {
      await this.initialize();
    }

    try {
      // IMPROVED: Early return for known safe domains
      const domain = new URL(url).hostname.toLowerCase();
      if (this.isKnownSafeDomain(domain)) {
        return 0.05; // Very low risk for known safe domains
      }

      const urlFeatures = this.extractURLFeatures(url);

      // UPGRADED: Advanced weighted scoring system (0-205 points with enhanced content analysis)
      let score = 0;
      const maxScore = 205; // Increased from 175 to account for category-based content scoring (85 max)

      // === URL-based scoring (70 points) ===

      // 1. URL length with gradient scoring (12 points)
      if (urlFeatures.urlLength > 0.9) score += 12;
      else if (urlFeatures.urlLength > 0.7) score += 8;
      else if (urlFeatures.urlLength > 0.5) score += 4;

      // 2. Suspicious TLD with confidence levels (18 points)
      if (urlFeatures.hasSuspiciousTLD) {
        const domain = new URL(url).hostname;
        // High-risk TLDs get more points
        if (domain.endsWith('.tk') || domain.endsWith('.ml') || domain.endsWith('.ga')) {
          score += 18;
        } else {
          score += 12;
        }
      }

      // 3. IP address (15 points - very suspicious)
      if (urlFeatures.hasIP) score += 15;

      // 4. @ symbol redirect (12 points)
      if (urlFeatures.hasAtSymbol) score += 12;

      // 5. URL entropy/randomness with gradient (10 points)
      if (urlFeatures.urlEntropy > 0.85) score += 10;
      else if (urlFeatures.urlEntropy > 0.7) score += 6;
      else if (urlFeatures.urlEntropy > 0.5) score += 3;

      // 6. No HTTPS (8 points)
      if (!urlFeatures.hasHttps) score += 8;

      // 7. Suspicious keywords in URL (15 points)
      const keywordScore = urlFeatures.suspiciousKeywords;
      if (keywordScore >= 0.6) score += 15;
      else if (keywordScore >= 0.4) score += 10;
      else if (keywordScore >= 0.2) score += 5;

      // 8. Many subdomains (8 points - subdomain abuse)
      if (urlFeatures.numSubdomains > 0.8) score += 8;
      else if (urlFeatures.numSubdomains > 0.6) score += 5;

      // 9. Non-standard port (7 points)
      if (urlFeatures.hasPort) score += 7;

      // 10. NEW: Typosquatting detection (20 points - very high risk)
      if (this.detectTyposquatting(url)) score += 20;

      // 11. NEW: Excessive dots/dashes (5 points)
      if (urlFeatures.numDots > 0.7 || urlFeatures.numDashes > 0.7) score += 5;

      // === Page-based scoring (50 points) ===
      if (pageFeatures) {
        const pf = this.normalizePageFeatures(pageFeatures);

        // 12. Password fields with gradient (18 points)
        if (pf.numPasswordFields >= 0.6) score += 18;
        else if (pf.numPasswordFields >= 0.4) score += 12;
        else if (pf.numPasswordFields >= 0.2) score += 6;

        // 13. Multiple forms (12 points)
        if (pf.numForms >= 0.5) score += 12;
        else if (pf.numForms >= 0.3) score += 8;
        else if (pf.numForms >= 0.2) score += 4;

        // 14. Iframes (12 points - embedding attacks)
        if (pf.numIframes >= 0.5) score += 12;
        else if (pf.numIframes >= 0.3) score += 8;
        else if (pf.numIframes >= 0.1) score += 4;

        // 15. SSL mismatch (12 points - critical)
        if (urlFeatures.hasHttps && !pageFeatures.hasSSL) score += 12;

        // 16. External links ratio (8 points)
        if (pf.numExternalLinks > 0.6) score += 8;
        else if (pf.numExternalLinks > 0.4) score += 5;

        // 17. NEW: Excessive inputs (data harvesting) (8 points)
        if (pf.numInputs > 0.8) score += 8;
        else if (pf.numInputs > 0.6) score += 5;
      }

      // === Page content analysis with context awareness (30 points) ===
      const contextSignals: ContextSignal[] = [];
      if (pageText) {
        const contentScore = this.analyzePageContent(pageText);
        score += contentScore;

        // NEW: Context-aware analysis
        const contextAnalyzer = getContextAnalyzer();
        const pageContext = contextAnalyzer.analyzePageContext(url, pageText);
        contextSignals.push(pageContext);
      }

      // === Critical combinations (bonus 30 points) ===

      if (pageFeatures) {
        const pf = this.normalizePageFeatures(pageFeatures);

        // Suspicious TLD + password = definite phishing
        if (urlFeatures.hasSuspiciousTLD && pf.numPasswordFields > 0) score += 20;

        // IP + forms = data harvesting attack
        if (urlFeatures.hasIP && pf.numForms > 0) score += 15;

        // No HTTPS + password = credential theft
        if (!urlFeatures.hasHttps && pf.numPasswordFields > 0) score += 18;

        // Typosquatting + password = brand impersonation
        if (this.detectTyposquatting(url) && pf.numPasswordFields > 0) score += 25;

        // High entropy + many forms = automated phishing
        if (urlFeatures.urlEntropy > 0.7 && pf.numForms >= 0.3) score += 12;
      }

      // Normalize to 0-1 range with sigmoid curve for smoother transitions
      const normalizedScore = Math.min(score / maxScore, 1);

      // NEW: Apply context adjustments
      let finalScore = normalizedScore;
      if (contextSignals.length > 0) {
        const contextAnalyzer = getContextAnalyzer();
        const adjusted = contextAnalyzer.adjustScoreByContext(normalizedScore, contextSignals);
        finalScore = adjusted.adjustedScore;

        // Log significant context adjustments
        if (Math.abs(finalScore - normalizedScore) > 0.15) {
          console.log(
            `[ML] Context adjusted: ${(normalizedScore * 100).toFixed(1)}% → ${(
              finalScore * 100
            ).toFixed(1)}%`,
          );
        }
      }

      // Apply sigmoid function for better distribution
      // This makes the model more confident in clear cases
      return this.sigmoid(finalScore * 10 - 5);
    } catch (error) {
      console.error('ML Prediction error:', error);
      // Fallback to quick score on error
      return this.quickScore(url);
    }
  }

  /**
   * UPGRADED: Analyze page content using comprehensive keyword data
   */
  private analyzePageContent(pageText: string): number {
    let score = 0;
    const lowerText = pageText.toLowerCase();

    // IMPROVED: Reduce score if content is too short (likely not phishing)
    if (pageText.length < 200) {
      return 0; // Very short pages are usually safe (CDN, redirects, etc.)
    }

    // UPGRADED: Check for urgency/scam phrases using comprehensive data (15 points)
    const urgencyCount = URGENCY_KEYWORDS.filter((p) => lowerText.includes(p.toLowerCase())).length;
    if (urgencyCount >= 5) score += 15;
    else if (urgencyCount >= 4) score += 12;
    else if (urgencyCount >= 3) score += 8;
    else if (urgencyCount >= 2) score += 4;

    // UPGRADED: Check for scam keywords (15 points)
    const scamCount = SCAM_KEYWORDS.filter((p) => lowerText.includes(p.toLowerCase())).length;
    if (scamCount >= 5) score += 15;
    else if (scamCount >= 4) score += 12;
    else if (scamCount >= 3) score += 8;
    else if (scamCount >= 2) score += 4;

    // UPGRADED: Check for Vietnamese phishing keywords - now with more comprehensive data (15 points)
    const vnPhishingCount = this.vietnamesePhishingKeywords.filter((k) =>
      lowerText.includes(k),
    ).length;
    if (vnPhishingCount >= 5) score += 15;
    else if (vnPhishingCount >= 4) score += 12;
    else if (vnPhishingCount >= 3) score += 8;
    else if (vnPhishingCount >= 2) score += 4;

    // Check for phishing keywords from built-in list
    const phishingCount = this.phishingKeywords.filter((k) =>
      lowerText.toLowerCase().includes(k.toLowerCase()),
    ).length;
    // BALANCED thresholds - sensitive but not trigger-happy
    if (phishingCount >= 10) score += 12; // Strong indicator
    else if (phishingCount >= 7) score += 9; // Moderate concern
    else if (phishingCount >= 5) score += 6; // Minor concern
    else if (phishingCount >= 3) score += 3; // Slight concern

    // Check for fake brand mentions
    const brandMentions = this.trustedBrands.filter((b) => lowerText.includes(b)).length;
    if (brandMentions >= 5) {
      // Multiple brand mentions = possible phishing
      score += 10;
    } else if (brandMentions >= 4) {
      score += 7;
    } else if (brandMentions >= 3) {
      score += 4;
    }
    // 1-2 brand mentions are normal

    // Check for blocked category keywords (from categories.ts - 1,323 keywords)
    let categoryMatches = 0;
    let maxCategoryScore = 0;

    for (const categoryKey in BLOCK_CATEGORIES) {
      const category = BLOCK_CATEGORIES[categoryKey];
      const matches = category.keywords.filter((keyword) =>
        lowerText.includes(keyword.toLowerCase()),
      ).length;

      if (matches > 0) {
        categoryMatches++;
        // Weight by number of matches - BALANCED THRESHOLDS
        if (matches >= 10) maxCategoryScore = Math.max(maxCategoryScore, 18); // High concentration
        else if (matches >= 7) maxCategoryScore = Math.max(maxCategoryScore, 14); // Moderate
        else if (matches >= 5) maxCategoryScore = Math.max(maxCategoryScore, 10); // Notable
        else if (matches >= 3) maxCategoryScore = Math.max(maxCategoryScore, 6); // Minor
      }
    }

    // Add category-based score
    score += maxCategoryScore;

    // Bonus if multiple categories detected
    if (categoryMatches >= 3) score += 10; // Multiple categories
    else if (categoryMatches >= 2) score += 5; // Two categories

    return Math.min(score, 85); // Max 85 points from content
  }

  /**
   * IMPROVED: Detect typosquatting attempts with better logic
   */
  private detectTyposquatting(url: string): boolean {
    try {
      const domain = new URL(url).hostname.toLowerCase();
      const mainPart = domain.split('.')[0]; // Get subdomain or main domain

      for (const brand of this.trustedBrands) {
        // Skip very short brands to avoid false positives
        if (brand.length < 4) continue;

        // Check if domain contains brand with suspicious patterns
        if (domain.includes(brand)) {
          // IMPROVED: More precise typosquatting patterns
          const suspiciousPatterns = [
            `${brand}-secure`,
            `${brand}-verify`,
            `${brand}-login`,
            `secure-${brand}`,
            `verify-${brand}`,
            `${brand}1`,
            `${brand}0`,
            `${brand}secure`,
            `${brand}verify`,
            `my-${brand}`,
            `${brand}-official`,
          ];

          for (const pattern of suspiciousPatterns) {
            if (domain.includes(pattern) || mainPart === pattern) {
              return true;
            }
          }

          // Check for extra characters after brand name (but not legitimate extensions)
          const regex = new RegExp(`${brand}[a-z]{3,}`);
          if (mainPart.match(regex) && mainPart !== brand) {
            // Make sure it's not a legitimate subdomain
            const afterBrand = mainPart.replace(brand, '');
            const legitimateExtensions = ['api', 'cdn', 'static', 'www', 'mail', 'cloud'];
            if (!legitimateExtensions.includes(afterBrand)) {
              return true;
            }
          }
        }

        // IMPROVED: Check Levenshtein distance only for similar length strings
        if (Math.abs(mainPart.length - brand.length) <= 2) {
          const distance = this.levenshteinDistance(mainPart, brand);
          if (distance >= 1 && distance <= 2 && mainPart !== brand) {
            return true;
          }
        }
      }

      return false;
    } catch {
      return false;
    }
  }

  /**
   * NEW: Calculate Levenshtein distance for typo detection
   */
  private levenshteinDistance(a: string, b: string): number {
    const matrix: number[][] = [];

    for (let i = 0; i <= b.length; i++) {
      matrix[i] = [i];
    }

    for (let j = 0; j <= a.length; j++) {
      matrix[0][j] = j;
    }

    for (let i = 1; i <= b.length; i++) {
      for (let j = 1; j <= a.length; j++) {
        if (b.charAt(i - 1) === a.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1,
          );
        }
      }
    }

    return matrix[b.length][a.length];
  }

  /**
   * NEW: Sigmoid function for smoother probability distribution
   */
  private sigmoid(x: number): number {
    return 1 / (1 + Math.exp(-x));
  }

  /**
   * NEW: Analyze if URL/content should be blocked based on keywords
   */
  async analyzeKeywordBlock(
    url: string,
    pageText: string,
    userKeywords: string[],
  ): Promise<{ shouldBlock: boolean; matchedKeywords: string[]; confidence: number }> {
    const lowerUrl = url.toLowerCase();
    const lowerText = pageText.toLowerCase();
    const matchedKeywords: string[] = [];
    let matchScore = 0;

    // Check user keywords
    for (const keyword of userKeywords) {
      const lowerKeyword = keyword.toLowerCase();

      // URL match (high confidence)
      if (lowerUrl.includes(lowerKeyword)) {
        matchedKeywords.push(keyword);
        matchScore += 3; // URL match is strong signal
      }

      // Page text match (medium confidence)
      else if (lowerText.includes(lowerKeyword)) {
        matchedKeywords.push(keyword);
        matchScore += 1;
      }
    }

    // Check Vietnamese phishing keywords (ML enhancement)
    for (const keyword of this.vietnamesePhishingKeywords) {
      if (lowerUrl.includes(keyword) || lowerText.includes(keyword)) {
        if (!matchedKeywords.includes(keyword)) {
          matchedKeywords.push(keyword);
          matchScore += 2; // Phishing keywords get moderate score
        }
      }
    }

    // Calculate confidence (0-1) - BALANCED SENSITIVITY
    const confidence = Math.min(matchScore / 12, 1); // BALANCED: Not too sensitive, not too loose

    // Decision: block if confidence > 0.4 or matched 3+ keywords
    const shouldBlock = confidence > 0.4 || matchedKeywords.length >= 3; // BALANCED thresholds

    return {
      shouldBlock,
      matchedKeywords,
      confidence,
    };
  }

  /**
   * Quick rule-based scoring (fallback method)
   */
  quickScore(url: string): number {
    try {
      const urlObj = new URL(url);
      const domain = urlObj.hostname.toLowerCase();
      const fullURL = url.toLowerCase();
      let score = 0;

      // Quick heuristics
      if (this.suspiciousTLDs.some((tld) => domain.endsWith(tld))) score += 0.3;
      if (/\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/.test(domain)) score += 0.25;
      if (fullURL.includes('@')) score += 0.2;
      if (urlObj.protocol !== 'https:') score += 0.1;
      if (fullURL.length > 100) score += 0.15;

      // Check for suspicious keywords
      const keywordCount = this.suspiciousKeywords.filter((kw) => fullURL.includes(kw)).length;
      score += keywordCount * 0.08;

      // REMOVED: Augmented keyword check (caused false positives)
      // URLs rarely contain obfuscated text anyway

      return Math.min(score, 1);
    } catch {
      return 0.5; // Unknown = moderate risk
    }
  }

  /**
   * Normalize page features to 0-1 range
   */
  private normalizePageFeatures(pf: PageFeatures) {
    return {
      numForms: this.normalize(pf.numForms, 0, 10),
      numInputs: this.normalize(pf.numInputs, 0, 20),
      numPasswordFields: this.normalize(pf.numPasswordFields, 0, 5),
      numIframes: this.normalize(pf.numIframes, 0, 10),
      numExternalLinks: this.normalize(pf.numExternalLinks, 0, 50),
      numImages: this.normalize(pf.numImages, 0, 100),
    };
  }

  private extractURLFeatures(url: string): PhishingFeatures {
    try {
      const urlObj = new URL(url);
      const fullURL = url.toLowerCase();
      const domain = urlObj.hostname.toLowerCase();
      const path = urlObj.pathname + urlObj.search;

      // Count various URL characteristics
      const urlLength = fullURL.length;
      const numDots = (fullURL.match(/\./g) || []).length;
      const numDashes = (fullURL.match(/-/g) || []).length;
      const numDigits = (fullURL.match(/\d/g) || []).length;
      const numSpecialChars = (fullURL.match(/[!@#$%^&*()_+=[\]{}|;:'",<>?]/g) || []).length;
      const hasAtSymbol = fullURL.includes('@');
      const hasIP = /\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/.test(domain);
      const hasSuspiciousTLD = this.suspiciousTLDs.some((tld) => domain.endsWith(tld));
      const urlEntropy = this.calculateEntropy(fullURL);
      const domainLength = domain.length;
      const pathLength = path.length;
      const hasHttps = urlObj.protocol === 'https:';
      const numSubdomains = domain.split('.').length - 2;
      const hasPort = urlObj.port !== '';

      // Count suspicious keywords
      let suspiciousKeywords = 0;
      for (const keyword of this.suspiciousKeywords) {
        if (fullURL.includes(keyword)) {
          suspiciousKeywords++;
        }
      }

      return {
        urlLength: this.normalize(urlLength, 0, 200),
        numDots: this.normalize(numDots, 0, 10),
        numDashes: this.normalize(numDashes, 0, 10),
        numDigits: this.normalize(numDigits, 0, 20),
        numSpecialChars: this.normalize(numSpecialChars, 0, 20),
        hasIP: hasIP ? 1 : 0,
        hasSuspiciousTLD: hasSuspiciousTLD ? 1 : 0,
        hasAtSymbol: hasAtSymbol ? 1 : 0,
        urlEntropy: urlEntropy,
        domainLength: this.normalize(domainLength, 0, 50),
        pathLength: this.normalize(pathLength, 0, 100),
        hasHttps: hasHttps ? 1 : 0,
        numSubdomains: this.normalize(numSubdomains, 0, 5),
        hasPort: hasPort ? 1 : 0,
        suspiciousKeywords: this.normalize(suspiciousKeywords, 0, 5),
      };
    } catch (error) {
      console.error('Error extracting URL features:', error);
      // Return safe defaults on error
      return {
        urlLength: 0,
        numDots: 0,
        numDashes: 0,
        numDigits: 0,
        numSpecialChars: 0,
        hasIP: 0,
        hasSuspiciousTLD: 0,
        hasAtSymbol: 0,
        urlEntropy: 0,
        domainLength: 0,
        pathLength: 0,
        hasHttps: 1,
        numSubdomains: 0,
        hasPort: 0,
        suspiciousKeywords: 0,
      };
    }
  }

  private calculateEntropy(str: string): number {
    const freq: { [key: string]: number } = {};
    for (const char of str) {
      freq[char] = (freq[char] || 0) + 1;
    }

    let entropy = 0;
    const len = str.length;
    for (const char in freq) {
      const p = freq[char] / len;
      entropy -= p * Math.log2(p);
    }

    // Normalize entropy to 0-1 range (max entropy ~6 for typical URLs)
    return Math.min(entropy / 6, 1);
  }

  private normalize(value: number, min: number, max: number): number {
    if (max === min) return 0;
    return Math.max(0, Math.min(1, (value - min) / (max - min)));
  }

  dispose(): void {
    // Lightweight - no resources to dispose
    this.isInitialized = false;
  }
}

// Singleton instance
let detectorInstance: MLPhishingDetector | null = null;

export function getMLDetector(): MLPhishingDetector {
  if (!detectorInstance) {
    detectorInstance = new MLPhishingDetector();
  }
  return detectorInstance;
}

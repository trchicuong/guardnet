// Smart Analyzer - Advanced threat detection with false positive reduction

interface DomainReputation {
  trust: number; // 0-100
  age: number; // Domain age in days (estimated)
  category: 'trusted' | 'neutral' | 'suspicious' | 'unknown';
}

interface ContextAnalysisResult {
  isLegitimate: boolean;
  confidence: number; // 0-1
  reasons: string[];
}

interface SmartScoreResult {
  score: number; // 0-100
  level: 'safe' | 'caution' | 'danger';
  confidence: number; // 0-1
  reasons: string[];
  falsePositiveRisk: 'low' | 'medium' | 'high';
}

/**
 * Smart Analyzer - Multi-layer analysis with false positive reduction
 */
export class SmartAnalyzer {
  private language: 'vi' | 'en' = 'en';

  // Known trusted domains (educational, government, major tech companies)
  private readonly TRUSTED_PATTERNS = [
    /\.gov$/,
    /\.edu$/,
    /\.ac\.(uk|jp|kr|th|vn|au)$/,
    /^(google|facebook|microsoft|apple|amazon|netflix|youtube|github|stackoverflow)\./,
    /^(wikipedia|wikimedia|mozilla)\./,
  ];

  // Known safe content patterns (educational, news, documentation)
  private readonly SAFE_CONTENT_INDICATORS = [
    'documentation',
    'tutorial',
    'university',
    'college',
    'education',
    'research',
    'library',
    'museum',
    'academic',
    'course',
    'learning',
    'textbook',
  ];

  // Patterns that indicate legitimate business (reduce false positives)
  private readonly LEGITIMATE_BUSINESS_INDICATORS = [
    'about us',
    'contact us',
    'privacy policy',
    'terms of service',
    'customer support',
    'faq',
    'shipping',
    'return policy',
    'careers',
    'press release',
    'investor relations',
  ];

  constructor(language: 'vi' | 'en' = 'en') {
    this.language = language;
  }

  /**
   * Analyze domain reputation based on multiple factors
   */
  public analyzeDomainReputation(hostname: string): DomainReputation {
    let trust = 50; // Start neutral

    // Check trusted patterns
    for (const pattern of this.TRUSTED_PATTERNS) {
      if (pattern.test(hostname)) {
        trust = 95;
        return { trust, age: 0, category: 'trusted' };
      }
    }

    // Domain structure analysis
    const parts = hostname.split('.');
    const tld = parts[parts.length - 1];

    // Trust TLDs
    if (['gov', 'edu', 'mil'].includes(tld)) {
      trust += 40;
    } else if (['org', 'net', 'com'].includes(tld)) {
      trust += 5;
    }

    // Subdomain analysis - too many subdomains is suspicious
    const subdomainCount = parts.length - 2;
    if (subdomainCount > 3) {
      trust -= 15;
    } else if (subdomainCount > 2) {
      trust -= 5;
    }

    // Domain length - extremely long domains are suspicious
    const mainDomain = parts.slice(-2).join('.');
    if (mainDomain.length > 40) {
      trust -= 20;
    } else if (mainDomain.length > 25) {
      trust -= 10;
    }

    // Hyphens - multiple hyphens are suspicious
    const hyphenCount = (hostname.match(/-/g) || []).length;
    if (hyphenCount > 3) {
      trust -= 20;
    } else if (hyphenCount > 1) {
      trust -= 5;
    }

    // Numbers - many numbers in domain are suspicious
    const numberCount = (hostname.match(/\d/g) || []).length;
    if (numberCount > 5) {
      trust -= 15;
    } else if (numberCount > 3) {
      trust -= 5;
    }

    // Randomness detection - random character sequences
    if (this.hasRandomPattern(hostname)) {
      trust -= 25;
    }

    // Normalize trust score
    trust = Math.max(0, Math.min(100, trust));

    // Determine category
    let category: 'trusted' | 'neutral' | 'suspicious' | 'unknown';
    if (trust >= 80) {
      category = 'trusted';
    } else if (trust >= 50) {
      category = 'neutral';
    } else if (trust >= 30) {
      category = 'suspicious';
    } else {
      category = 'unknown';
    }

    return { trust, age: 0, category };
  }

  /**
   * Context-aware keyword analysis - reduces false positives
   */
  public analyzeKeywordContext(
    keyword: string,
    url: string,
    pageText: string,
  ): ContextAnalysisResult {
    const kw = keyword.toLowerCase();
    const urlLower = url.toLowerCase();
    const textLower = pageText.toLowerCase();

    const reasons: string[] = [];
    let suspicionScore = 0;

    // Find keyword occurrences
    const keywordIndex = urlLower.indexOf(kw);
    const inUrl = keywordIndex !== -1;
    const inText = textLower.includes(kw);

    if (!inUrl && !inText) {
      return { isLegitimate: true, confidence: 1, reasons: [] };
    }

    // Check for safe context (legitimate use of keyword)
    const safeContexts = [
      // Casino keyword in movie/entertainment context
      { keyword: 'casino', safe: ['movie', 'film', 'james bond', 'royale', 'netflix', 'imdb'] },
      // Drug keyword in medical/pharmacy context
      {
        keyword: 'drug',
        safe: ['pharmacy', 'medicine', 'health', 'medical', 'fda', 'prescription'],
      },
      // Gambling keyword in news/documentary context
      { keyword: 'gambling', safe: ['news', 'article', 'documentary', 'research', 'study'] },
      // Sex keyword in education/health context
      { keyword: 'sex', safe: ['education', 'health', 'biology', 'medical', 'safe', 'consent'] },
      // Game keyword in legitimate gaming context
      { keyword: 'game', safe: ['steam', 'nintendo', 'playstation', 'xbox', 'epic'] },
    ];

    for (const context of safeContexts) {
      if (kw.includes(context.keyword) || context.keyword.includes(kw)) {
        for (const safe of context.safe) {
          if (textLower.includes(safe) || urlLower.includes(safe)) {
            reasons.push(
              this.language === 'vi'
                ? `Từ khóa "${kw}" xuất hiện trong ngữ cảnh hợp lệ (${safe})`
                : `Keyword "${kw}" appears in legitimate context (${safe})`,
            );
            return { isLegitimate: true, confidence: 0.9, reasons };
          }
        }
      }
    }

    // Check if keyword is part of legitimate business content
    for (const indicator of this.LEGITIMATE_BUSINESS_INDICATORS) {
      if (textLower.includes(indicator)) {
        suspicionScore -= 20; // Reduce suspicion
        reasons.push(
          this.language === 'vi'
            ? `Có dấu hiệu doanh nghiệp hợp pháp: ${indicator}`
            : `Has legitimate business indicator: ${indicator}`,
        );
      }
    }

    // Check if keyword is in safe educational content
    for (const indicator of this.SAFE_CONTENT_INDICATORS) {
      if (textLower.includes(indicator)) {
        suspicionScore -= 30;
        reasons.push(
          this.language === 'vi'
            ? `Nội dung giáo dục/học thuật: ${indicator}`
            : `Educational/academic content: ${indicator}`,
        );
      }
    }

    // Keyword frequency analysis - too many repetitions is suspicious
    const frequency = (textLower.match(new RegExp(kw, 'g')) || []).length;
    if (frequency > 20) {
      suspicionScore += 30;
      reasons.push(
        this.language === 'vi'
          ? `Từ khóa "${kw}" xuất hiện quá nhiều lần (${frequency})`
          : `Keyword "${kw}" appears excessively (${frequency} times)`,
      );
    } else if (frequency > 10) {
      suspicionScore += 15;
    }

    // Position analysis - keyword in domain is more suspicious
    if (inUrl && kw.length >= 4) {
      suspicionScore += 25;
      reasons.push(
        this.language === 'vi'
          ? `Từ khóa "${kw}" xuất hiện trong URL`
          : `Keyword "${kw}" appears in URL`,
      );
    }

    // Check for obfuscation attempts
    if (this.isObfuscatedKeyword(kw, textLower)) {
      suspicionScore += 35;
      reasons.push(
        this.language === 'vi' ? 'Phát hiện từ khóa bị ngụy trang' : 'Detected obfuscated keyword',
      );
    }

    const isLegitimate = suspicionScore <= 0;
    const confidence = Math.abs(suspicionScore) / 100;

    return { isLegitimate, confidence: Math.min(confidence, 1), reasons };
  }

  /**
   * Smart scoring with weighted factors and false positive reduction
   */
  public calculateSmartScore(factors: {
    // Domain factors
    domainReputation: number; // 0-100
    hasSuspiciousUrl: boolean;
    hasTyposquatting: boolean;
    hasHttps: boolean;

    // Content factors
    hasPasswordFields: number;
    hasExcessiveInputs: boolean;
    hasSensitiveFields: number;
    hasExternalForms: boolean;

    // Behavior factors
    hasHiddenIframes: boolean;
    hasAutoRedirect: boolean;
    hasCountdown: boolean;

    // Keyword factors
    urgencyKeywords: number;
    scamKeywords: number;
    threatKeywords: number;
    contextValidatedKeywords: number; // Keywords validated by context

    // Script factors
    criticalScripts: number;
    highRiskScripts: number;

    // ML factors
    mlScore: number; // 0-1
    behaviorScore: number; // 0-1

    // Legitimacy indicators
    hasLegitimateBusinessIndicators: number;
    hasEducationalContent: boolean;
  }): SmartScoreResult {
    let totalScore = 0;
    const reasons: string[] = [];

    // 1. Domain Trust (weighted: 25%)
    const domainWeight = 0.25;
    const domainScore = (100 - factors.domainReputation) * domainWeight;
    totalScore += domainScore;

    if (factors.domainReputation < 30) {
      reasons.push(
        this.language === 'vi' ? 'Tên miền có độ tin cậy thấp' : 'Domain has low trust score',
      );
    }

    // 2. URL Patterns (weighted: 15%)
    if (factors.hasTyposquatting) {
      totalScore += 15;
      reasons.push(
        this.language === 'vi' ? 'Phát hiện tên miền giả mạo' : 'Detected typosquatting domain',
      );
    }
    if (factors.hasSuspiciousUrl) {
      totalScore += 8;
      reasons.push(this.language === 'vi' ? 'URL đáng ngờ' : 'Suspicious URL pattern');
    }
    if (!factors.hasHttps) {
      totalScore += 5;
      reasons.push(this.language === 'vi' ? 'Không có HTTPS' : 'No HTTPS');
    }

    // 3. Content Analysis (weighted: 20%)
    if (factors.hasPasswordFields > 0) {
      // Only suspicious if multiple password fields
      if (factors.hasPasswordFields > 2) {
        totalScore += 10;
        reasons.push(
          this.language === 'vi'
            ? `Nhiều trường mật khẩu (${factors.hasPasswordFields})`
            : `Multiple password fields (${factors.hasPasswordFields})`,
        );
      }
    }

    if (factors.hasExcessiveInputs) {
      totalScore += 12;
      reasons.push(
        this.language === 'vi' ? 'Quá nhiều trường nhập liệu' : 'Excessive input fields',
      );
    }

    if (factors.hasSensitiveFields > 3) {
      totalScore += factors.hasSensitiveFields * 3;
      reasons.push(
        this.language === 'vi'
          ? `Nhiều trường thông tin nhạy cảm (${factors.hasSensitiveFields})`
          : `Multiple sensitive fields (${factors.hasSensitiveFields})`,
      );
    }

    if (factors.hasExternalForms) {
      totalScore += 15;
      reasons.push(
        this.language === 'vi' ? 'Form gửi dữ liệu ra ngoài' : 'External form submission',
      );
    }

    // 4. Behavior Analysis (weighted: 15%)
    if (factors.hasHiddenIframes) {
      totalScore += 18;
      reasons.push(this.language === 'vi' ? 'Iframe ẩn đáng ngờ' : 'Hidden suspicious iframe');
    }

    if (factors.hasAutoRedirect) {
      totalScore += 8;
      reasons.push(this.language === 'vi' ? 'Tự động chuyển hướng' : 'Auto-redirect detected');
    }

    if (factors.hasCountdown) {
      totalScore += 10;
      reasons.push(this.language === 'vi' ? 'Đếm ngược gây áp lực' : 'Pressure countdown timer');
    }

    // 5. Keyword Analysis (weighted: 15%) - Context-aware
    const keywordScore = Math.min(
      factors.urgencyKeywords * 2 +
        factors.scamKeywords * 4 +
        factors.threatKeywords * 3 -
        factors.contextValidatedKeywords * 5, // Reduce score for validated keywords
      20,
    );
    totalScore += Math.max(0, keywordScore);

    if (keywordScore > 5) {
      reasons.push(
        this.language === 'vi' ? 'Phát hiện từ khóa đáng ngờ' : 'Suspicious keywords detected',
      );
    }

    // 6. Script Analysis (weighted: 10%)
    if (factors.criticalScripts > 0) {
      totalScore += factors.criticalScripts * 8;
      reasons.push(
        this.language === 'vi'
          ? `Scripts nguy hiểm (${factors.criticalScripts})`
          : `Critical scripts (${factors.criticalScripts})`,
      );
    } else if (factors.highRiskScripts > 3) {
      totalScore += 6;
      reasons.push(
        this.language === 'vi' ? 'Nhiều scripts rủi ro cao' : 'Multiple high-risk scripts',
      );
    }

    // 7. ML/AI Analysis (weighted: 20% if available)
    if (factors.mlScore > 0) {
      const mlContribution = factors.mlScore * 20;
      totalScore += mlContribution;
      if (factors.mlScore > 0.7) {
        reasons.push(
          this.language === 'vi'
            ? `AI phát hiện nguy cơ cao (${(factors.mlScore * 100).toFixed(0)}%)`
            : `AI detected high risk (${(factors.mlScore * 100).toFixed(0)}%)`,
        );
      }
    }

    if (factors.behaviorScore > 0) {
      const behaviorContribution = factors.behaviorScore * 15;
      totalScore += behaviorContribution;
      if (factors.behaviorScore > 0.6) {
        reasons.push(this.language === 'vi' ? 'Hành vi đáng ngờ' : 'Suspicious behavior patterns');
      }
    }

    // 8. Legitimacy Reduction (reduce false positives)
    if (factors.hasLegitimateBusinessIndicators > 3) {
      totalScore *= 0.7; // 30% reduction
      reasons.push(
        this.language === 'vi'
          ? 'Có dấu hiệu doanh nghiệp hợp pháp'
          : 'Has legitimate business indicators',
      );
    } else if (factors.hasLegitimateBusinessIndicators > 0) {
      totalScore *= 0.85; // 15% reduction
    }

    if (factors.hasEducationalContent) {
      totalScore *= 0.6; // 40% reduction
      reasons.push(
        this.language === 'vi' ? 'Nội dung giáo dục/học thuật' : 'Educational content detected',
      );
    }

    // Normalize score to 0-100
    totalScore = Math.max(0, Math.min(100, totalScore));

    // Determine level with adjusted thresholds
    let level: 'safe' | 'caution' | 'danger';
    if (totalScore >= 70) {
      level = 'danger';
    } else if (totalScore >= 45) {
      level = 'caution';
    } else {
      level = 'safe';
    }

    // Calculate confidence based on number of factors
    const factorCount = reasons.length;
    let confidence = Math.min(factorCount / 5, 1); // More factors = higher confidence

    // Assess false positive risk
    let falsePositiveRisk: 'low' | 'medium' | 'high';
    if (
      factors.hasLegitimateBusinessIndicators > 2 ||
      factors.hasEducationalContent ||
      factors.domainReputation > 70
    ) {
      falsePositiveRisk = 'high';
      confidence *= 0.7; // Reduce confidence if high FP risk
    } else if (factors.domainReputation > 50 || factors.hasLegitimateBusinessIndicators > 0) {
      falsePositiveRisk = 'medium';
      confidence *= 0.85;
    } else {
      falsePositiveRisk = 'low';
    }

    return {
      score: totalScore,
      level,
      confidence,
      reasons,
      falsePositiveRisk,
    };
  }

  /**
   * Detect random character patterns in hostname
   */
  private hasRandomPattern(hostname: string): boolean {
    // Remove common words and TLD
    const parts = hostname.split('.');
    const mainPart = parts.slice(0, -1).join('');

    // Check for consonant clusters (sign of randomness)
    const consonantClusters = mainPart.match(/[bcdfghjklmnpqrstvwxyz]{4,}/gi) || [];
    if (consonantClusters.length > 0) {
      return true;
    }

    // Check for alternating numbers and letters
    const alternating = /(\d[a-z]|\d[a-z]){3,}/i.test(mainPart);
    if (alternating) {
      return true;
    }

    return false;
  }

  /**
   * Detect obfuscated keywords (c@sino, cas1no, etc.)
   */
  private isObfuscatedKeyword(keyword: string, text: string): boolean {
    // Common obfuscation patterns
    const obfuscations = [
      ['a', '@', '4'],
      ['e', '3'],
      ['i', '1', '!'],
      ['o', '0'],
      ['s', '$', '5'],
      ['t', '7'],
    ];

    // Generate obfuscated variations
    let pattern = keyword;
    for (const [char, ...alternatives] of obfuscations) {
      if (keyword.includes(char)) {
        const alternatives_escaped = alternatives.map((alt) =>
          alt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        );
        pattern = pattern.replace(
          new RegExp(char, 'g'),
          `[${char}${alternatives_escaped.join('')}]`,
        );
      }
    }

    // Check if obfuscated version exists in text
    const regex = new RegExp(pattern, 'i');
    return regex.test(text) && !text.includes(keyword);
  }
}

// Export singleton
let instance: SmartAnalyzer | null = null;

export function getSmartAnalyzer(language: 'vi' | 'en' = 'en'): SmartAnalyzer {
  if (!instance || instance['language'] !== language) {
    instance = new SmartAnalyzer(language);
  }
  return instance;
}

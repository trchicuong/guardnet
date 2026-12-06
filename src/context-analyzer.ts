/**
 * Context-Aware Analysis System
 * Phân tích ngữ cảnh để giảm false positives
 *
 * Examples:
 * - "hosting free" trên Vercel/Netlify → Safe context
 * - "free money" trên domain lạ → Suspicious context
 */

import { WHITELIST_DOMAINS, KNOWN_CDNS } from './data/whitelist';

export interface ContextSignal {
  type: 'safe' | 'suspicious' | 'neutral';
  confidence: number; // 0-1
  reason: string;
}

export class ContextAnalyzer {
  // Safe contexts: Legitimate use cases cho các từ khóa "nguy hiểm"
  private safeContextPatterns = {
    // "free" contexts
    free: {
      safeDomains: [
        'github.com',
        'vercel.com',
        'netlify.com',
        'heroku.com',
        'railway.app',
        'render.com',
        'fly.io',
        'cloudflare.com',
        'oracle.com', // Oracle free tier
        'mongodb.com', // MongoDB Atlas free
        'supabase.com',
        'planetscale.com',
        'neon.tech',
        'stackoverflow.com',
        'reddit.com',
        'medium.com',
      ],
      safeContextWords: [
        'hosting',
        'tier',
        'plan',
        'trial',
        'open source',
        'tutorial',
        'documentation',
        'github',
        'developer',
        'api',
        'cloud',
        'database',
      ],
    },

    // "win" contexts
    win: {
      safeDomains: ['github.com', 'stackoverflow.com', 'medium.com', 'reddit.com'],
      safeContextWords: ['windows', 'competition', 'contest', 'hackathon', 'award', 'developer'],
    },

    // "bonus" contexts
    bonus: {
      safeDomains: ['github.com', 'gitlab.com'],
      safeContextWords: ['feature', 'content', 'material', 'tutorial', 'tip'],
    },

    // "urgent" contexts
    urgent: {
      safeDomains: [
        'cdc.gov',
        'who.int',
        'weather.gov',
        'emergency.gov',
        'redcross.org',
        'news.google.com',
        'bbc.com',
        'cnn.com',
      ],
      safeContextWords: ['weather', 'alert', 'health', 'emergency', 'news', 'breaking'],
    },

    // "verify" contexts
    verify: {
      safeDomains: [
        'github.com',
        'gitlab.com',
        'google.com',
        'microsoft.com',
        'apple.com',
        'facebook.com',
        'twitter.com',
        'linkedin.com',
      ],
      safeContextWords: ['account', 'email', 'identity', 'authentication', '2fa', 'security'],
    },
  };

  // Suspicious context patterns
  private suspiciousPatterns = {
    // Kết hợp nguy hiểm
    dangerousCombinations: [
      ['free', 'money', 'now'],
      ['win', 'prize', 'claim'],
      ['urgent', 'verify', 'account'],
      ['congratulation', 'winner', 'claim'],
      ['suspended', 'verify', 'immediately'],
      ['expired', 'renew', 'now'],
      ['limited', 'offer', 'click'],
      ['free', 'bitcoin', 'earn'],
      ['win', 'iphone', 'free'],
    ],

    // Scam indicators
    scamIndicators: [
      'click here now',
      'act now',
      'limited time',
      'expires today',
      'last chance',
      'dont miss',
      'claim now',
      'verify immediately',
      'suspended account',
      'unusual activity',
    ],
  };

  /**
   * Analyze context for a keyword match
   */
  analyzeKeywordContext(
    keyword: string,
    url: string,
    pageText: string,
    surroundingText: string,
  ): ContextSignal {
    const domain = this.extractDomain(url);
    const lowerKeyword = keyword.toLowerCase();
    const lowerText = pageText.toLowerCase();
    const lowerSurrounding = surroundingText.toLowerCase();

    // Check if domain is whitelisted
    if (this.isWhitelistedDomain(domain)) {
      return {
        type: 'safe',
        confidence: 0.9,
        reason: `Trusted domain: ${domain}`,
      };
    }

    // Check for safe context patterns
    for (const [contextKey, patterns] of Object.entries(this.safeContextPatterns)) {
      if (lowerKeyword.includes(contextKey) || lowerSurrounding.includes(contextKey)) {
        // Check if on safe domain for this context
        if (patterns.safeDomains.some((d) => domain.includes(d))) {
          return {
            type: 'safe',
            confidence: 0.85,
            reason: `Safe context: "${contextKey}" on trusted platform`,
          };
        }

        // Check if surrounded by safe context words
        const safeWordsFound = patterns.safeContextWords.filter(
          (word) => lowerSurrounding.includes(word) || lowerText.includes(word),
        );

        if (safeWordsFound.length >= 2) {
          return {
            type: 'safe',
            confidence: 0.7,
            reason: `Safe context: "${contextKey}" with legitimate terms (${safeWordsFound
              .slice(0, 2)
              .join(', ')})`,
          };
        }
      }
    }

    // Check for suspicious combinations
    for (const combo of this.suspiciousPatterns.dangerousCombinations) {
      const matchCount = combo.filter((word) => lowerText.includes(word)).length;

      if (matchCount >= 2) {
        return {
          type: 'suspicious',
          confidence: 0.8 + matchCount * 0.05,
          reason: `Suspicious combination: ${combo
            .filter((w) => lowerText.includes(w))
            .join(' + ')}`,
        };
      }
    }

    // Check for scam indicators
    const scamIndicatorFound = this.suspiciousPatterns.scamIndicators.find((indicator) =>
      lowerText.includes(indicator),
    );

    if (scamIndicatorFound) {
      return {
        type: 'suspicious',
        confidence: 0.75,
        reason: `Scam indicator: "${scamIndicatorFound}"`,
      };
    }

    // No strong context signals
    return {
      type: 'neutral',
      confidence: 0.5,
      reason: 'No strong context signals',
    };
  }

  /**
   * Analyze overall page context
   */
  analyzePageContext(url: string, pageText: string): ContextSignal {
    const domain = this.extractDomain(url);
    const lowerText = pageText.toLowerCase();

    // Trusted domain
    if (this.isWhitelistedDomain(domain)) {
      return {
        type: 'safe',
        confidence: 0.95,
        reason: `Whitelisted domain: ${domain}`,
      };
    }

    // Educational/Documentation sites
    const eduIndicators = [
      'tutorial',
      'documentation',
      'guide',
      'learn',
      'course',
      'example',
      'demo',
    ];
    const eduCount = eduIndicators.filter((word) => lowerText.includes(word)).length;

    if (eduCount >= 3) {
      return {
        type: 'safe',
        confidence: 0.75,
        reason: 'Educational/documentation content',
      };
    }

    // Official business sites
    const businessIndicators = ['about us', 'contact', 'privacy policy', 'terms of service'];
    const businessCount = businessIndicators.filter((phrase) => lowerText.includes(phrase)).length;

    if (businessCount >= 3) {
      return {
        type: 'safe',
        confidence: 0.7,
        reason: 'Legitimate business indicators',
      };
    }

    // Scam page indicators
    const scamPageIndicators = [
      'click here to claim',
      'you have won',
      'congratulations you are',
      'verify your account now',
      'suspended account',
      'unusual activity detected',
      'confirm your identity',
      'limited time offer',
      'act now or lose',
    ];

    const scamCount = scamPageIndicators.filter((phrase) => lowerText.includes(phrase)).length;

    if (scamCount >= 2) {
      return {
        type: 'suspicious',
        confidence: 0.85,
        reason: 'Multiple scam indicators detected',
      };
    }

    return {
      type: 'neutral',
      confidence: 0.5,
      reason: 'Mixed or unclear context',
    };
  }

  /**
   * Calculate context-adjusted score
   * Reduces or increases score based on context
   */
  adjustScoreByContext(
    baseScore: number,
    contextSignals: ContextSignal[],
  ): { adjustedScore: number; explanation: string } {
    let adjustment = 0;
    const explanations: string[] = [];

    for (const signal of contextSignals) {
      if (signal.type === 'safe') {
        // Reduce score for safe contexts
        const reduction = baseScore * signal.confidence * 0.5; // Up to 50% reduction
        adjustment -= reduction;
        explanations.push(`-${reduction.toFixed(1)}: ${signal.reason}`);
      } else if (signal.type === 'suspicious') {
        // Increase score for suspicious contexts
        const increase = 15 * signal.confidence; // Up to +15 points
        adjustment += increase;
        explanations.push(`+${increase.toFixed(1)}: ${signal.reason}`);
      }
    }

    const adjustedScore = Math.max(0, Math.min(1, baseScore + adjustment / 100));

    return {
      adjustedScore,
      explanation: explanations.join('; '),
    };
  }

  /**
   * Check if domain is whitelisted
   */
  private isWhitelistedDomain(domain: string): boolean {
    const lowerDomain = domain.toLowerCase();

    return (
      WHITELIST_DOMAINS.some(
        (d) => lowerDomain === d || lowerDomain.endsWith('.' + d) || lowerDomain.includes(d),
      ) ||
      KNOWN_CDNS.some(
        (d) => lowerDomain === d || lowerDomain.endsWith('.' + d) || lowerDomain.includes(d),
      )
    );
  }

  /**
   * Extract domain from URL
   */
  private extractDomain(url: string): string {
    try {
      return new URL(url).hostname.toLowerCase();
    } catch {
      return '';
    }
  }

  /**
   * Get surrounding text for a keyword match
   */
  getSurroundingText(text: string, keyword: string, contextLength: number = 100): string {
    const index = text.toLowerCase().indexOf(keyword.toLowerCase());
    if (index === -1) return '';

    const start = Math.max(0, index - contextLength);
    const end = Math.min(text.length, index + keyword.length + contextLength);

    return text.slice(start, end);
  }
}

// Singleton instance
let contextAnalyzerInstance: ContextAnalyzer | null = null;

export function getContextAnalyzer(): ContextAnalyzer {
  if (!contextAnalyzerInstance) {
    contextAnalyzerInstance = new ContextAnalyzer();
  }
  return contextAnalyzerInstance;
}

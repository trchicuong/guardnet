/**
 * BALANCED Data Augmentation Script
 * Target: ~3,500 keywords (between moderate 956 and full 28,474)
 *
 * Strategy:
 * - Use ALL priority keywords (not just high priority)
 * - Increase variants per keyword: 8 → 15
 * - Enable MORE augmentation techniques
 * - Still keep it reasonable for analysis performance
 */

const fs = require('fs');
const path = require('path');

// Import original keyword categories
const keywordsPath = path.join(__dirname, '../src/data/keywords.ts');
const keywordsContent = fs.readFileSync(keywordsPath, 'utf-8');

// Configuration
const config = {
  maxVariantsPerKeyword: 15, // Increased from 8 to 15
  includeAllKeywords: true, // Include ALL keywords, not just high priority
  enabledTechniques: [
    'unaccent', // Remove accents: cờ bạc → co bac
    'leetspeak', // c@sino, cas1no
    'separators', // ca-si-no, ca_si_no (ENABLED)
    'combined', // casinoonline, casinovip (ENABLED)
    // 'genZ' - Still disabled, too random
  ],
};

// ========== KEYWORDS EXTRACTION ==========

function extractKeywords(content, varName) {
  const regex = new RegExp(`export const ${varName}\\s*=\\s*\\[([\\s\\S]*?)\\];`, 'm');
  const match = content.match(regex);
  if (!match) return [];
  const arrayContent = match[1];
  const keywords = arrayContent
    .split(',')
    .map((s) => s.trim().replace(/['"]/g, ''))
    .filter((s) => s.length > 0 && !s.startsWith('//'));
  return keywords;
}

// Get ALL keywords for balanced augmentation
const URGENCY_KEYWORDS = extractKeywords(keywordsContent, 'URGENCY_KEYWORDS');
const SCAM_KEYWORDS = extractKeywords(keywordsContent, 'SCAM_KEYWORDS');
const ACCOUNT_THREAT_KEYWORDS = extractKeywords(keywordsContent, 'ACCOUNT_THREAT_KEYWORDS');

// Combine all keywords
const ALL_KEYWORDS = [...URGENCY_KEYWORDS, ...SCAM_KEYWORDS, ...ACCOUNT_THREAT_KEYWORDS];

console.log('\n📊 BALANCED Data Augmentation Configuration:');
console.log('━'.repeat(60));
console.log(`Max variants per keyword: ${config.maxVariantsPerKeyword}`);
console.log(`Enabled techniques: ${config.enabledTechniques.join(', ')}`);
console.log(`Total source keywords: ${ALL_KEYWORDS.length}`);
console.log('━'.repeat(60));

// ========== AUGMENTATION TECHNIQUES ==========

// 1. Remove Vietnamese accents
const vietnameseAccentMap = {
  à: 'a',
  á: 'a',
  ả: 'a',
  ã: 'a',
  ạ: 'a',
  ă: 'a',
  ằ: 'a',
  ắ: 'a',
  ẳ: 'a',
  ẵ: 'a',
  ặ: 'a',
  â: 'a',
  ầ: 'a',
  ấ: 'a',
  ẩ: 'a',
  ẫ: 'a',
  ậ: 'a',
  è: 'e',
  é: 'e',
  ẻ: 'e',
  ẽ: 'e',
  ẹ: 'e',
  ê: 'e',
  ề: 'e',
  ế: 'e',
  ể: 'e',
  ễ: 'e',
  ệ: 'e',
  ì: 'i',
  í: 'i',
  ỉ: 'i',
  ĩ: 'i',
  ị: 'i',
  ò: 'o',
  ó: 'o',
  ỏ: 'o',
  õ: 'o',
  ọ: 'o',
  ô: 'o',
  ồ: 'o',
  ố: 'o',
  ổ: 'o',
  ỗ: 'o',
  ộ: 'o',
  ơ: 'o',
  ờ: 'o',
  ớ: 'o',
  ở: 'o',
  ỡ: 'o',
  ợ: 'o',
  ù: 'u',
  ú: 'u',
  ủ: 'u',
  ũ: 'u',
  ụ: 'u',
  ư: 'u',
  ừ: 'u',
  ứ: 'u',
  ử: 'u',
  ữ: 'u',
  ự: 'u',
  ỳ: 'y',
  ý: 'y',
  ỷ: 'y',
  ỹ: 'y',
  ỵ: 'y',
  đ: 'd',
};

function removeAccents(text) {
  return text
    .toLowerCase()
    .split('')
    .map((char) => vietnameseAccentMap[char] || char)
    .join('');
}

// 2. Leet speak variations
function leetSpeak(text) {
  const variants = [];
  const leetMap = {
    a: ['@', '4'],
    e: ['3'],
    i: ['1', '!'],
    o: ['0'],
    s: ['$', '5'],
    t: ['7'],
    l: ['1'],
    g: ['9'],
  };

  // Generate some combinations
  let variant1 = text;
  let variant2 = text;

  for (const [char, replacements] of Object.entries(leetMap)) {
    if (text.includes(char)) {
      // Variant 1: replace first occurrence
      variant1 = variant1.replace(char, replacements[0]);
      // Variant 2: replace all occurrences
      variant2 = variant2.replace(new RegExp(char, 'g'), replacements[0]);
    }
  }

  if (variant1 !== text) variants.push(variant1);
  if (variant2 !== text && variant2 !== variant1) variants.push(variant2);

  return variants;
}

// 3. Separator variations
function addSeparators(text) {
  if (text.length < 4) return []; // Skip short words

  const variants = [];
  const separators = ['-', '_', '.', ' '];

  // Insert separator at middle
  const mid = Math.floor(text.length / 2);

  separators.forEach((sep) => {
    const variant = text.slice(0, mid) + sep + text.slice(mid);
    variants.push(variant);
  });

  // Insert separator every 2-3 characters
  if (text.length >= 6) {
    const dashVariant = text.split('').reduce((acc, char, i) => {
      return acc + char + (i > 0 && i % 2 === 1 && i < text.length - 1 ? '-' : '');
    }, '');
    variants.push(dashVariant);
  }

  return variants;
}

// 4. Combined word variations
function combinedWords(text) {
  const variants = [];
  const commonSuffixes = ['online', 'vip', '247', '24h', 'club', 'pro', 'net', 'web', 'site'];
  const commonPrefixes = ['top', 'best', 'hot', 'new', 'real'];

  // Add 2-3 combinations only
  commonSuffixes.slice(0, 2).forEach((suffix) => {
    variants.push(text + suffix);
  });

  commonPrefixes.slice(0, 1).forEach((prefix) => {
    variants.push(prefix + text);
  });

  return variants;
}

// ========== MAIN AUGMENTATION ==========

function augmentKeyword(keyword) {
  const variants = new Set([keyword.toLowerCase()]);
  const techniques = config.enabledTechniques;

  // 1. Unaccent (always good for Vietnamese)
  if (techniques.includes('unaccent')) {
    const unaccented = removeAccents(keyword);
    if (unaccented !== keyword.toLowerCase()) {
      variants.add(unaccented);

      // Apply other techniques to unaccented version
      if (techniques.includes('leetspeak')) {
        leetSpeak(unaccented).forEach((v) => variants.add(v));
      }
      if (techniques.includes('separators')) {
        addSeparators(unaccented).forEach((v) => variants.add(v));
      }
      if (techniques.includes('combined')) {
        combinedWords(unaccented).forEach((v) => variants.add(v));
      }
    }
  }

  // 2. Leet speak on original
  if (techniques.includes('leetspeak')) {
    leetSpeak(keyword.toLowerCase()).forEach((v) => variants.add(v));
  }

  // 3. Separators on original
  if (techniques.includes('separators')) {
    addSeparators(keyword.toLowerCase()).forEach((v) => variants.add(v));
  }

  // 4. Combined words on original
  if (techniques.includes('combined')) {
    combinedWords(keyword.toLowerCase()).forEach((v) => variants.add(v));
  }

  // Limit to maxVariants
  const variantsArray = Array.from(variants);
  return variantsArray.slice(0, config.maxVariantsPerKeyword);
}

// ========== GENERATE AUGMENTED DATA ==========

console.log('\n🔄 Generating balanced augmented keywords...\n');

const augmentedKeywords = new Set();
const keywordStats = {};

ALL_KEYWORDS.forEach((keyword, index) => {
  const variants = augmentKeyword(keyword);
  variants.forEach((v) => augmentedKeywords.add(v));

  keywordStats[keyword] = variants.length;

  if ((index + 1) % 20 === 0) {
    console.log(`Progress: ${index + 1}/${ALL_KEYWORDS.length} keywords processed`);
  }
});

const finalKeywords = Array.from(augmentedKeywords).sort();

console.log('\n✅ Augmentation completed!');
console.log('━'.repeat(60));
console.log(`Original keywords: ${ALL_KEYWORDS.length}`);
console.log(`Generated keywords: ${finalKeywords.length}`);
console.log(
  `Average variants per keyword: ${(finalKeywords.length / ALL_KEYWORDS.length).toFixed(2)}`,
);
console.log(
  `Reduction vs full augmentation: ${((1 - finalKeywords.length / 28474) * 100).toFixed(1)}%`,
);
console.log('━'.repeat(60));

// ========== SAVE TO FILE ==========

const outputContent = `/**
 * BALANCED Augmented Keywords
 * Generated on: ${new Date().toISOString()}
 * 
 * Statistics:
 * - Source keywords: ${ALL_KEYWORDS.length}
 * - Generated keywords: ${finalKeywords.length}
 * - Average variants per keyword: ${(finalKeywords.length / ALL_KEYWORDS.length).toFixed(2)}
 * - Max variants per keyword: ${config.maxVariantsPerKeyword}
 * - Enabled techniques: ${config.enabledTechniques.join(', ')}
 * 
 * Performance:
 * - Memory: ~${Math.round((finalKeywords.length * 20) / 1024)}KB (estimated)
 * - Size vs moderate: ${((finalKeywords.length / 956) * 100).toFixed(0)}%
 * - Size vs full: ${((finalKeywords.length / 28474) * 100).toFixed(1)}%
 * 
 * Usage:
 * - ONLY for analysis/scoring (NOT for blocking)
 * - Used in content.ts line ~493 for augmented content detection
 * - Used in ml-phishing-detector.ts for enhanced detection
 */

export const BALANCED_AUGMENTED_KEYWORDS: string[] = [
${finalKeywords.map((kw) => `  '${kw}'`).join(',\n')}
];

// Keywords by source category (for debugging)
export const BALANCED_AUGMENTED_STATS = {
  totalKeywords: ${finalKeywords.length},
  sourceKeywords: ${ALL_KEYWORDS.length},
  averageVariants: ${(finalKeywords.length / ALL_KEYWORDS.length).toFixed(2)},
  techniques: [${config.enabledTechniques.map((t) => `'${t}'`).join(', ')}],
  generatedAt: '${new Date().toISOString()}',
};
`;

const outputPath = path.join(__dirname, '../src/data/augmented/balanced-augmented.ts');
fs.writeFileSync(outputPath, outputContent, 'utf-8');

console.log(`\n💾 Saved to: ${outputPath}`);
console.log('\n📈 Top 10 keywords by variant count:');
console.log('━'.repeat(60));

const topKeywords = Object.entries(keywordStats)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 10);

topKeywords.forEach(([kw, count], i) => {
  console.log(`${i + 1}. "${kw}" → ${count} variants`);
});

console.log('\n✨ Done! Now run: npm run build\n');

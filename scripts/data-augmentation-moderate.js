/**
 * MODERATE Data Augmentation - Reasonable keyword count
 *
 * Goal: Generate ~500-1000 quality augmented keywords (not 28,474!)
 * Strategy: Only augment HIGH-PRIORITY keywords with LIMITED variants
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ==================== CONFIGURATION ====================
const CONFIG = {
  inputDir: path.join(__dirname, '../src/data'),
  outputFile: path.join(__dirname, '../src/data/augmented/moderate-augmented.ts'),
  maxVariantsPerKeyword: 8, // REDUCED from 50 to 8 (reasonable)
  onlyHighPriorityKeywords: true, // Only augment important keywords
  enableUnaccenting: true,
  enableLeetSpeak: true, // Limited leet speak
  enableSeparators: false, // DISABLED (causes too many variants)
  enableCombined: false, // DISABLED (too aggressive)
  enableGenZTypo: false, // DISABLED (not reliable)
};

// ==================== VIETNAMESE DIACRITICS MAP ====================
const VIETNAMESE_MAP = {
  á: 'a',
  à: 'a',
  ả: 'a',
  ã: 'a',
  ạ: 'a',
  ă: 'a',
  ắ: 'a',
  ằ: 'a',
  ẳ: 'a',
  ẵ: 'a',
  ặ: 'a',
  â: 'a',
  ấ: 'a',
  ầ: 'a',
  ẩ: 'a',
  ẫ: 'a',
  ậ: 'a',
  é: 'e',
  è: 'e',
  ẻ: 'e',
  ẽ: 'e',
  ẹ: 'e',
  ê: 'e',
  ế: 'e',
  ề: 'e',
  ể: 'e',
  ễ: 'e',
  ệ: 'e',
  í: 'i',
  ì: 'i',
  ỉ: 'i',
  ĩ: 'i',
  ị: 'i',
  ó: 'o',
  ò: 'o',
  ỏ: 'o',
  õ: 'o',
  ọ: 'o',
  ô: 'o',
  ố: 'o',
  ồ: 'o',
  ổ: 'o',
  ỗ: 'o',
  ộ: 'o',
  ơ: 'o',
  ớ: 'o',
  ờ: 'o',
  ở: 'o',
  ỡ: 'o',
  ợ: 'o',
  ú: 'u',
  ù: 'u',
  ủ: 'u',
  ũ: 'u',
  ụ: 'u',
  ư: 'u',
  ứ: 'u',
  ừ: 'u',
  ử: 'u',
  ữ: 'u',
  ự: 'u',
  ý: 'y',
  ỳ: 'y',
  ỷ: 'y',
  ỹ: 'y',
  ỵ: 'y',
  đ: 'd',
};

// ==================== LEET SPEAK MAP (Limited) ====================
const LEET_MAP = {
  a: ['@', '4'], // Only 2 variants
  e: ['3'],
  i: ['1', '!'],
  o: ['0'],
  s: ['$', '5'],
  t: ['7'],
};

// ==================== HIGH-PRIORITY KEYWORDS ====================
// Only augment these critical keywords (not all keywords!)
const HIGH_PRIORITY_KEYWORDS = [
  // Phishing/Scam (TOP priority)
  'phishing',
  'scam',
  'hack',
  'login',
  'verify',
  'account',
  'suspended',
  'urgent',
  'click here',
  'confirm',
  'update',
  'security',

  // Vietnamese phishing
  'lừa đảo',
  'cảnh báo',
  'khẩn cấp',
  'xác nhận',
  'tài khoản',
  'bị khóa',
  'cập nhật',
  'đăng nhập',
  'trúng thưởng',

  // Gambling
  'casino',
  'cược',
  'baccarat',
  'poker',
  'slot',
  'jackpot',

  // Adult content (minimal)
  'porn',
  'sex',
  'xxx',

  // Drugs
  'ma túy',
  'thuốc lá',
  'cần sa',

  // Violence
  'vũ khí',
  'súng',
  'bomb',
];

// ==================== UTILITY FUNCTIONS ====================

function removeVietnameseTones(str) {
  return str
    .toLowerCase()
    .split('')
    .map((char) => VIETNAMESE_MAP[char] || char)
    .join('');
}

function generateLeetSpeak(word) {
  const variants = new Set([word]);

  // Only generate 2-3 leet variants (not all combinations)
  const chars = word.split('');

  // Single character replacement
  for (let i = 0; i < chars.length; i++) {
    const char = chars[i];
    const leetChars = LEET_MAP[char];

    if (leetChars) {
      for (const leetChar of leetChars.slice(0, 2)) {
        // Max 2 leet chars
        const newChars = [...chars];
        newChars[i] = leetChar;
        variants.add(newChars.join(''));
      }
    }
  }

  return Array.from(variants);
}

function augmentKeyword(keyword) {
  const variants = new Set([keyword.toLowerCase()]);

  // 1. Remove Vietnamese tones
  if (CONFIG.enableUnaccenting) {
    const unaccented = removeVietnameseTones(keyword);
    if (unaccented !== keyword.toLowerCase()) {
      variants.add(unaccented);

      // 2. Apply leet speak to unaccented version
      if (CONFIG.enableLeetSpeak) {
        const leetVariants = generateLeetSpeak(unaccented);
        leetVariants.forEach((v) => variants.add(v));
      }
    }
  }

  // 3. Apply leet speak to original
  if (CONFIG.enableLeetSpeak) {
    const leetVariants = generateLeetSpeak(keyword.toLowerCase());
    leetVariants.forEach((v) => variants.add(v));
  }

  // Limit to maxVariantsPerKeyword
  const result = Array.from(variants).slice(0, CONFIG.maxVariantsPerKeyword);
  return result;
}

// ==================== MAIN PROCESSING ====================

function loadKeywords() {
  const keywordsPath = path.join(CONFIG.inputDir, 'keywords.ts');
  const content = fs.readFileSync(keywordsPath, 'utf-8');

  const keywords = new Set();

  // Extract URGENCY_KEYWORDS
  const urgencyMatch = content.match(/export const URGENCY_KEYWORDS[^[]*\[([^\]]+)\]/s);
  if (urgencyMatch) {
    const matches = urgencyMatch[1].match(/'([^']+)'/g);
    if (matches) matches.forEach((m) => keywords.add(m.replace(/'/g, '')));
  }

  // Extract SCAM_KEYWORDS
  const scamMatch = content.match(/export const SCAM_KEYWORDS[^[]*\[([^\]]+)\]/s);
  if (scamMatch) {
    const matches = scamMatch[1].match(/'([^']+)'/g);
    if (matches) matches.forEach((m) => keywords.add(m.replace(/'/g, '')));
  }

  // Extract ACCOUNT_THREAT_KEYWORDS
  const accountMatch = content.match(/export const ACCOUNT_THREAT_KEYWORDS[^[]*\[([^\]]+)\]/s);
  if (accountMatch) {
    const matches = accountMatch[1].match(/'([^']+)'/g);
    if (matches) matches.forEach((m) => keywords.add(m.replace(/'/g, '')));
  }

  return Array.from(keywords);
}

function loadCategoryKeywords() {
  const categoriesPath = path.join(CONFIG.inputDir, 'categories.ts');
  const content = fs.readFileSync(categoriesPath, 'utf-8');

  const keywords = new Set();

  // Extract all keyword arrays from categories
  const keywordMatches = content.matchAll(/keywords:\s*\[([^\]]+)\]/gs);
  for (const match of keywordMatches) {
    const matches = match[1].match(/'([^']+)'/g);
    if (matches) {
      matches.forEach((m) => keywords.add(m.replace(/'/g, '')));
    }
  }

  return Array.from(keywords);
}

function main() {
  console.log('🚀 Starting MODERATE Data Augmentation...\n');

  // Load keywords
  const keywordsFromFile = loadKeywords();
  const categoryKeywords = loadCategoryKeywords();
  const allKeywords = [...new Set([...keywordsFromFile, ...categoryKeywords])];

  console.log(`📝 Loaded ${allKeywords.length} original keywords`);

  // Filter to high-priority keywords only
  let keywordsToAugment = allKeywords;
  if (CONFIG.onlyHighPriorityKeywords) {
    keywordsToAugment = allKeywords.filter((kw) => {
      return HIGH_PRIORITY_KEYWORDS.some((priority) => {
        return (
          kw.toLowerCase().includes(priority.toLowerCase()) ||
          priority.toLowerCase().includes(kw.toLowerCase())
        );
      });
    });
    console.log(`🎯 Filtered to ${keywordsToAugment.length} high-priority keywords`);
  }

  // Generate augmented keywords
  const augmentedKeywords = new Set();
  let processedCount = 0;

  for (const keyword of keywordsToAugment) {
    const variants = augmentKeyword(keyword);
    variants.forEach((v) => augmentedKeywords.add(v));
    processedCount++;

    if (processedCount % 10 === 0) {
      process.stdout.write(`\r🔄 Processing: ${processedCount}/${keywordsToAugment.length}`);
    }
  }

  console.log(`\n✅ Generated ${augmentedKeywords.size} augmented keywords\n`);

  // Calculate statistics
  const avgVariants = (augmentedKeywords.size / keywordsToAugment.length).toFixed(2);
  console.log(`📊 Statistics:`);
  console.log(`   - Original keywords: ${keywordsToAugment.length}`);
  console.log(`   - Augmented keywords: ${augmentedKeywords.size}`);
  console.log(`   - Average variants per keyword: ${avgVariants}`);
  console.log(
    `   - Reduction from old system: ${((1 - augmentedKeywords.size / 28474) * 100).toFixed(1)}%\n`,
  );

  // Generate TypeScript file
  const outputContent = `/**
 * MODERATE Augmented Keywords
 * Generated: ${new Date().toISOString()}
 * 
 * Original keywords: ${keywordsToAugment.length}
 * Augmented keywords: ${augmentedKeywords.size}
 * Reduction: ${((1 - augmentedKeywords.size / 28474) * 100).toFixed(1)}% smaller than old system
 * 
 * Techniques:
 * - Un-accenting (Vietnamese tones removal)
 * - Limited Leet Speak (a->@, e->3, etc.)
 * - Max ${CONFIG.maxVariantsPerKeyword} variants per keyword
 */

export const MODERATE_AUGMENTED_KEYWORDS: string[] = [
${Array.from(augmentedKeywords)
  .sort()
  .map((kw) => `  '${kw}'`)
  .join(',\n')}
];

// Export size info for monitoring
export const AUGMENTED_STATS = {
  totalKeywords: ${augmentedKeywords.size},
  originalKeywords: ${keywordsToAugment.length},
  averageVariants: ${avgVariants},
  techniques: ['un-accenting', 'leet-speak'],
  generatedAt: '${new Date().toISOString()}',
};
`;

  // Write to file
  const outputDir = path.dirname(CONFIG.outputFile);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  fs.writeFileSync(CONFIG.outputFile, outputContent, 'utf-8');

  console.log(`💾 Saved to: ${CONFIG.outputFile}`);
  console.log(`\n✨ MODERATE augmentation complete!`);
  console.log(
    `   ${augmentedKeywords.size} keywords (~${((augmentedKeywords.size / 28474) * 100).toFixed(
      1,
    )}% of old size)\n`,
  );
}

// Run
main();

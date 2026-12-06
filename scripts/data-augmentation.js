/**
 * Data Augmentation Script - Basic Rule-Based Approach
 *
 * Tự động sinh thêm dữ liệu từ keywords hiện có bằng các kỹ thuật:
 * - Thêm biến thể chính tả (typo, leet speak)
 * - Thêm prefix/suffix phổ biến
 * - Kết hợp từ khóa
 * - Sinh biến thể tiếng Việt (có dấu/không dấu)
 *
 * Usage: npm run augment
 * Output: src/data/augmented/*.ts
 * Growth: 2-3x keywords
 * Speed: ~1-2 seconds
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ==================== CONFIGURATION ====================
const CONFIG = {
  inputDir: path.join(__dirname, '../src/data'),
  outputDir: path.join(__dirname, '../src/data/augmented'),
  multiplier: 3, // Số lần nhân data
  enableLeetSpeak: true,
  enableTypos: true,
  enableVietnamese: true,
  enableCombinations: true,
};

// ==================== LEET SPEAK MAPPING ====================
const LEET_MAP = {
  a: ['@', '4'],
  e: ['3', '€'],
  i: ['1', '!', '|'],
  o: ['0', 'ø'],
  s: ['$', '5'],
  t: ['7', '+'],
  l: ['1', '|'],
  g: ['9'],
  b: ['8'],
  z: ['2'],
};

// ==================== VIETNAMESE DIACRITICS ====================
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

// ==================== COMMON PREFIXES/SUFFIXES ====================
const PREFIXES = [
  'free',
  'get',
  'win',
  'claim',
  'verify',
  'update',
  'secure',
  'official',
  'real',
  'new',
];
const SUFFIXES = ['now', 'here', 'online', 'fast', 'today', '2024', '2025', 'vn', 'com', 'net'];

// ==================== TYPO PATTERNS ====================
const TYPO_PATTERNS = [
  { from: 'ck', to: 'kc' },
  { from: 'ing', to: 'ink' },
  { from: 'th', to: 'ht' },
  { from: 'll', to: 'l' },
  { from: 'oo', to: 'o' },
  { from: 'ee', to: 'e' },
];

// ==================== AUGMENTATION FUNCTIONS ====================

/**
 * Chuyển sang leet speak
 */
function toLeetSpeak(word) {
  const variants = [word];
  let current = word.toLowerCase();

  // Thay thế 1-3 ký tự ngẫu nhiên
  const chars = current.split('');
  const positions = [];

  for (let i = 0; i < chars.length; i++) {
    if (LEET_MAP[chars[i]]) {
      positions.push(i);
    }
  }

  // Shuffle và lấy 1-3 vị trí
  const selectedPositions = positions
    .sort(() => 0.5 - Math.random())
    .slice(0, Math.min(3, positions.length));

  selectedPositions.forEach((pos) => {
    const replacements = LEET_MAP[chars[pos]];
    if (replacements && replacements.length > 0) {
      const replacement = replacements[Math.floor(Math.random() * replacements.length)];
      chars[pos] = replacement;
    }
  });

  const leetWord = chars.join('');
  if (leetWord !== word.toLowerCase()) {
    variants.push(leetWord);
  }

  return variants;
}

/**
 * Loại bỏ dấu tiếng Việt
 */
function removeVietnameseDiacritics(word) {
  return word
    .split('')
    .map((char) => VIETNAMESE_MAP[char] || char)
    .join('');
}

/**
 * Sinh typo variants
 */
function generateTypos(word) {
  const variants = [];

  TYPO_PATTERNS.forEach((pattern) => {
    if (word.includes(pattern.from)) {
      variants.push(word.replace(pattern.from, pattern.to));
    }
  });

  // Random character swap (đổi chỗ 2 ký tự liền kề)
  if (word.length > 3) {
    const pos = Math.floor(Math.random() * (word.length - 1));
    const chars = word.split('');
    [chars[pos], chars[pos + 1]] = [chars[pos + 1], chars[pos]];
    variants.push(chars.join(''));
  }

  return variants;
}

/**
 * Thêm prefix/suffix
 */
function addAffixes(word) {
  const variants = [];

  // Random prefix
  if (Math.random() > 0.7) {
    const prefix = PREFIXES[Math.floor(Math.random() * PREFIXES.length)];
    variants.push(`${prefix}${word}`);
    variants.push(`${prefix}-${word}`);
    variants.push(`${prefix}_${word}`);
  }

  // Random suffix
  if (Math.random() > 0.7) {
    const suffix = SUFFIXES[Math.floor(Math.random() * SUFFIXES.length)];
    variants.push(`${word}${suffix}`);
    variants.push(`${word}-${suffix}`);
    variants.push(`${word}_${suffix}`);
  }

  return variants;
}

/**
 * Kết hợp 2 từ ngẫu nhiên
 */
function combineWords(words, count = 50) {
  const combinations = [];

  for (let i = 0; i < count; i++) {
    const word1 = words[Math.floor(Math.random() * words.length)];
    const word2 = words[Math.floor(Math.random() * words.length)];

    if (word1 !== word2) {
      combinations.push(`${word1}${word2}`);
      combinations.push(`${word1}-${word2}`);
      combinations.push(`${word1}_${word2}`);
      combinations.push(`${word1}.${word2}`);
    }
  }

  return combinations;
}

/**
 * Augment một array keywords
 */
function augmentKeywords(keywords) {
  const augmented = new Set(keywords);
  const originalCount = keywords.length;

  keywords.forEach((keyword) => {
    // Leet speak
    if (CONFIG.enableLeetSpeak) {
      toLeetSpeak(keyword).forEach((variant) => augmented.add(variant));
    }

    // Vietnamese variants
    if (
      CONFIG.enableVietnamese &&
      /[áàảãạăắằẳẵặâấầẩẫậéèẻẽẹêếềểễệíìỉĩịóòỏõọôốồổỗộơớờởỡợúùủũụưứừửữựýỳỷỹỵđ]/.test(keyword)
    ) {
      augmented.add(removeVietnameseDiacritics(keyword));
    }

    // Typos
    if (CONFIG.enableTypos && keyword.length > 4) {
      generateTypos(keyword).forEach((variant) => augmented.add(variant));
    }

    // Affixes
    if (keyword.length > 3 && Math.random() > 0.8) {
      addAffixes(keyword).forEach((variant) => augmented.add(variant));
    }
  });

  // Combinations
  if (CONFIG.enableCombinations && keywords.length > 10) {
    const combinationCount = Math.min(100, Math.floor(keywords.length * 0.2));
    combineWords(keywords, combinationCount).forEach((combo) => augmented.add(combo));
  }

  const result = Array.from(augmented);
  console.log(
    `  ✓ Augmented: ${originalCount} → ${result.length} (+${result.length - originalCount})`,
  );

  return result;
}

// ==================== MAIN PROCESSING ====================

/**
 * Process categories.ts
 */
function augmentCategories() {
  console.log('\n📦 Processing categories.ts...');

  const filePath = path.join(CONFIG.inputDir, 'categories.ts');
  let content = fs.readFileSync(filePath, 'utf8');

  // Extract category objects
  const categoryRegex = /(\w+):\s*{[^}]*keywords:\s*\[([\s\S]*?)\]/g;
  let match;
  let newContent = content;

  while ((match = categoryRegex.exec(content)) !== null) {
    const categoryName = match[1];
    const keywordsStr = match[2];

    // Parse keywords
    const keywords = keywordsStr
      .split(',')
      .map((k) => k.trim().replace(/['"]/g, ''))
      .filter((k) => k.length > 0);

    console.log(`\n  Category: ${categoryName}`);
    const augmented = augmentKeywords(keywords);

    // Format new keywords
    const formattedKeywords = augmented.map((k) => `'${k}'`).join(',\n      ');

    // Replace in content
    const oldBlock = match[0];
    const newBlock = `${categoryName}: {
    enabled: true,
    keywords: [
      ${formattedKeywords}
    ]`;

    newContent = newContent.replace(oldBlock, newBlock);
  }

  // Save augmented file
  const outputPath = path.join(CONFIG.outputDir, 'categories.ts');
  fs.mkdirSync(CONFIG.outputDir, { recursive: true });
  fs.writeFileSync(outputPath, newContent, 'utf8');

  console.log(`\n  ✅ Saved to: ${outputPath}`);
}

/**
 * Process keywords.ts
 */
function augmentKeywordsFile() {
  console.log('\n📦 Processing keywords.ts...');

  const filePath = path.join(CONFIG.inputDir, 'keywords.ts');
  let content = fs.readFileSync(filePath, 'utf8');

  // Extract keyword arrays
  const arrayRegex = /export const (\w+):\s*string\[\]\s*=\s*\[([\s\S]*?)\];/g;
  let match;
  let newContent = content;

  while ((match = arrayRegex.exec(content)) !== null) {
    const arrayName = match[1];
    const arrayContent = match[2];

    // Skip certain arrays
    if (['ACCOUNT_THREAT_KEYWORDS', 'SENSITIVE_FIELD_PATTERNS'].includes(arrayName)) {
      console.log(`\n  Skipping: ${arrayName} (pattern-based)`);
      continue;
    }

    // Parse keywords
    const keywords = arrayContent
      .split(',')
      .map((k) => k.trim().replace(/['"]/g, ''))
      .filter((k) => k.length > 0);

    console.log(`\n  Array: ${arrayName}`);
    const augmented = augmentKeywords(keywords);

    // Format new keywords
    const formattedKeywords = augmented.map((k) => `  '${k}'`).join(',\n');

    // Replace in content
    const oldBlock = match[0];
    const newBlock = `export const ${arrayName}: string[] = [
${formattedKeywords}
];`;

    newContent = newContent.replace(oldBlock, newBlock);
  }

  // Save augmented file
  const outputPath = path.join(CONFIG.outputDir, 'keywords.ts');
  fs.writeFileSync(outputPath, newContent, 'utf8');

  console.log(`\n  ✅ Saved to: ${outputPath}`);
}

/**
 * Process whitelist.ts
 */
function augmentWhitelist() {
  console.log('\n📦 Processing whitelist.ts...');

  const filePath = path.join(CONFIG.inputDir, 'whitelist.ts');
  let content = fs.readFileSync(filePath, 'utf8');

  // Extract domain arrays
  const arrayRegex = /export const (\w+):\s*string\[\]\s*=\s*\[([\s\S]*?)\];/g;
  let match;
  let newContent = content;

  while ((match = arrayRegex.exec(content)) !== null) {
    const arrayName = match[1];
    const arrayContent = match[2];

    // Parse domains
    const domains = arrayContent
      .split(',')
      .map((d) => d.trim().replace(/['"]/g, ''))
      .filter((d) => d.length > 0);

    console.log(`\n  Array: ${arrayName}`);

    // For whitelist, only add common variations
    const augmented = new Set(domains);

    domains.forEach((domain) => {
      // Add www. variant
      if (!domain.startsWith('www.')) {
        augmented.add(`www.${domain}`);
      }

      // Add without www.
      if (domain.startsWith('www.')) {
        augmented.add(domain.replace('www.', ''));
      }

      // Add common subdomains for CDNs
      if (arrayName === 'KNOWN_CDNS') {
        const baseDomain = domain.replace(/^[^.]+\./, '');
        if (baseDomain !== domain) {
          ['static', 'cdn', 'assets', 'img', 'images'].forEach((sub) => {
            augmented.add(`${sub}.${baseDomain}`);
          });
        }
      }
    });

    const result = Array.from(augmented);
    console.log(
      `  ✓ Augmented: ${domains.length} → ${result.length} (+${result.length - domains.length})`,
    );

    // Format new domains
    const formattedDomains = result.map((d) => `  '${d}'`).join(',\n');

    // Replace in content
    const oldBlock = match[0];
    const newBlock = `export const ${arrayName}: string[] = [
${formattedDomains}
];`;

    newContent = newContent.replace(oldBlock, newBlock);
  }

  // Save augmented file
  const outputPath = path.join(CONFIG.outputDir, 'whitelist.ts');
  fs.writeFileSync(outputPath, newContent, 'utf8');

  console.log(`\n  ✅ Saved to: ${outputPath}`);
}

/**
 * Generate statistics report
 */
function generateReport() {
  console.log('\n' + '='.repeat(60));
  console.log('📊 DATA AUGMENTATION REPORT');
  console.log('='.repeat(60));

  const files = ['categories.ts', 'keywords.ts', 'whitelist.ts'];

  files.forEach((file) => {
    const originalPath = path.join(CONFIG.inputDir, file);
    const augmentedPath = path.join(CONFIG.outputDir, file);

    const originalContent = fs.readFileSync(originalPath, 'utf8');
    const augmentedContent = fs.readFileSync(augmentedPath, 'utf8');

    const originalLines = originalContent.split('\n').length;
    const augmentedLines = augmentedContent.split('\n').length;
    const originalSize = (fs.statSync(originalPath).size / 1024).toFixed(2);
    const augmentedSize = (fs.statSync(augmentedPath).size / 1024).toFixed(2);

    console.log(`\n📄 ${file}:`);
    console.log(
      `   Lines: ${originalLines} → ${augmentedLines} (+${augmentedLines - originalLines})`,
    );
    console.log(
      `   Size: ${originalSize} KB → ${augmentedSize} KB (+${(augmentedSize - originalSize).toFixed(
        2,
      )} KB)`,
    );
  });

  console.log('\n' + '='.repeat(60));
  console.log('✅ Augmentation complete!');
  console.log(`📁 Output directory: ${CONFIG.outputDir}`);
  console.log('\n💡 To use augmented data:');
  console.log('   1. Review files in src/data/augmented/');
  console.log('   2. Backup original files');
  console.log('   3. Copy augmented files to src/data/');
  console.log('   4. Run: npm run build');
  console.log('='.repeat(60) + '\n');
}

// ==================== RUN ====================

function main() {
  console.log('🚀 Starting Data Augmentation...\n');
  console.log('⚙️  Configuration:');
  console.log(`   Input: ${CONFIG.inputDir}`);
  console.log(`   Output: ${CONFIG.outputDir}`);
  console.log(`   Leet Speak: ${CONFIG.enableLeetSpeak}`);
  console.log(`   Typos: ${CONFIG.enableTypos}`);
  console.log(`   Vietnamese: ${CONFIG.enableVietnamese}`);
  console.log(`   Combinations: ${CONFIG.enableCombinations}`);

  try {
    augmentCategories();
    augmentKeywordsFile();
    augmentWhitelist();
    generateReport();
  } catch (error) {
    console.error('\n❌ Error:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

main();

/**
 * Advanced Data Augmentation with 5 Smart Techniques
 *
 * Techniques:
 * 1. Un-accenting (Loại bỏ dấu): ma túy -> ma tuy
 * 2. Leet Speak (Thay thế ký tự): casino -> c@sino, cas1no
 * 3. Separator Insertion (Chèn ký tự): sex -> s.ex, s-ex, s e x
 * 4. Combined (Kết hợp): ma túy -> m@.tuy, m@ t.uy
 * 5. GenZ Typo (Lặp ký tự): free -> freee, gái -> gáii
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ==================== CONFIGURATION ====================
const CONFIG = {
  inputDir: path.join(__dirname, '../src/data'),
  outputFile: path.join(__dirname, '../src/data/augmented-smart.json'),
  maxVariantsPerKeyword: 50, // Tăng lên vì có nhiều techniques
  enableUnaccenting: true,
  enableLeetSpeak: true,
  enableSeparators: true,
  enableCombined: true,
  enableGenZTypo: true,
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
  Á: 'A',
  À: 'A',
  Ả: 'A',
  Ã: 'A',
  Ạ: 'A',
  Ă: 'A',
  Ắ: 'A',
  Ằ: 'A',
  Ẳ: 'A',
  Ẵ: 'A',
  Ặ: 'A',
  Â: 'A',
  Ấ: 'A',
  Ầ: 'A',
  Ẩ: 'A',
  Ẫ: 'A',
  Ậ: 'A',
  É: 'E',
  È: 'E',
  Ẻ: 'E',
  Ẽ: 'E',
  Ẹ: 'E',
  Ê: 'E',
  Ế: 'E',
  Ề: 'E',
  Ể: 'E',
  Ễ: 'E',
  Ệ: 'E',
  Í: 'I',
  Ì: 'I',
  Ỉ: 'I',
  Ĩ: 'I',
  Ị: 'I',
  Ó: 'O',
  Ò: 'O',
  Ỏ: 'O',
  Õ: 'O',
  Ọ: 'O',
  Ô: 'O',
  Ố: 'O',
  Ồ: 'O',
  Ổ: 'O',
  Ỗ: 'O',
  Ộ: 'O',
  Ơ: 'O',
  Ớ: 'O',
  Ờ: 'O',
  Ở: 'O',
  Ỡ: 'O',
  Ợ: 'O',
  Ú: 'U',
  Ù: 'U',
  Ủ: 'U',
  Ũ: 'U',
  Ụ: 'U',
  Ư: 'U',
  Ứ: 'U',
  Ừ: 'U',
  Ử: 'U',
  Ữ: 'U',
  Ự: 'U',
  Ý: 'Y',
  Ỳ: 'Y',
  Ỷ: 'Y',
  Ỹ: 'Y',
  Ỵ: 'Y',
  Đ: 'D',
};

// ==================== LEET SPEAK MAP ====================
const LEET_MAP = {
  a: ['@', '4', 'Á'],
  e: ['3', '€', 'Ë'],
  i: ['1', '!', '|', 'Ï'],
  o: ['0', 'Ø', 'Ö'],
  s: ['$', '5', 'Š'],
  t: ['7', '+', 'Ť'],
  l: ['1', '|', 'Ł'],
  g: ['9', 'Ģ'],
  b: ['8', 'ß'],
  z: ['2', 'Ž'],
};

// ==================== AUGMENTATION TECHNIQUES ====================

class SmartAugmenter {
  constructor() {
    this.stats = {
      unaccented: 0,
      leetSpeak: 0,
      separators: 0,
      combined: 0,
      genZTypo: 0,
    };
  }

  /**
   * Technique 1: Un-accenting (Loại bỏ dấu)
   * ma túy -> ma tuy
   */
  unaccent(word) {
    return word
      .split('')
      .map((char) => VIETNAMESE_MAP[char] || char)
      .join('');
  }

  /**
   * Technique 2: Leet Speak (Thay thế ký tự)
   * casino -> c@sino, cas1no, c@s1n0
   * IMPORTANT: Áp dụng chủ yếu cho phiên bản không dấu
   */
  leetSpeak(word, maxSubstitutions = 3) {
    const variants = new Set();
    const chars = word.toLowerCase().split('');
    const positions = [];

    // Find all positions that can be substituted
    chars.forEach((char, i) => {
      if (LEET_MAP[char]) {
        positions.push(i);
      }
    });

    if (positions.length === 0) return [word];

    // Generate variants with 1-3 substitutions
    for (let numSubs = 1; numSubs <= Math.min(maxSubstitutions, positions.length); numSubs++) {
      const combinations = this.getCombinations(positions, numSubs);

      combinations.forEach((combo) => {
        const newChars = [...chars];
        combo.forEach((pos) => {
          const original = chars[pos];
          const replacements = LEET_MAP[original];
          if (replacements) {
            // Try each replacement
            replacements.forEach((replacement) => {
              const variant = [...chars];
              variant[pos] = replacement;
              variants.add(variant.join(''));
            });
          }
        });
      });
    }

    return Array.from(variants);
  }

  /**
   * Helper: Get combinations
   */
  getCombinations(arr, size) {
    if (size > arr.length || size <= 0) return [];
    if (size === arr.length) return [arr];
    if (size === 1) return arr.map((el) => [el]);

    const result = [];
    for (let i = 0; i <= arr.length - size; i++) {
      const head = arr.slice(i, i + 1);
      const tailCombos = this.getCombinations(arr.slice(i + 1), size - 1);
      tailCombos.forEach((combo) => result.push([...head, ...combo]));
    }
    return result;
  }

  /**
   * Technique 3: Separator Insertion (Chèn ký tự phân tách)
   * sex -> s.ex, se.x, s-ex, se-x, s e x, s.e.x
   */
  insertSeparators(word) {
    const variants = new Set();
    const separators = ['.', '-', '_', ' '];
    const chars = word.split('');

    if (chars.length < 2) return [word];

    separators.forEach((sep) => {
      // Insert once at each position
      for (let i = 1; i < chars.length; i++) {
        const variant = chars.slice(0, i).join('') + sep + chars.slice(i).join('');
        variants.add(variant);
      }

      // Full separation (only for short words < 6 chars)
      if (chars.length <= 5) {
        variants.add(chars.join(sep));
      }
    });

    return Array.from(variants);
  }

  /**
   * Technique 4: Combined Augmentation (Kết hợp kỹ thuật)
   * ma túy -> (1) ma tuy -> (2) m@ tuy -> (3) m@.tuy, m@ t.uy
   */
  combined(word) {
    const variants = new Set([word]);

    // Step 1: Unaccent
    const unaccented = this.unaccent(word);
    if (unaccented !== word) {
      variants.add(unaccented);
      this.stats.unaccented++;

      // Step 2: Apply leet speak on unaccented version
      const leet = this.leetSpeak(unaccented, 2);
      leet.forEach((v) => {
        variants.add(v);
        this.stats.leetSpeak++;

        // Step 3: Apply separators on leet version
        if (v.length <= 8) {
          // Only for reasonable lengths
          const withSeps = this.insertSeparators(v);
          withSeps.slice(0, 3).forEach((s) => {
            variants.add(s);
            this.stats.combined++;
          });
        }
      });

      // Also apply separators directly on unaccented
      const unaccentedSeps = this.insertSeparators(unaccented);
      unaccentedSeps.slice(0, 3).forEach((v) => {
        variants.add(v);
        this.stats.separators++;
      });
    }

    // Apply leet speak on original (if no Vietnamese chars)
    if (!this.hasVietnameseChars(word)) {
      const leet = this.leetSpeak(word, 2);
      leet.slice(0, 3).forEach((v) => {
        variants.add(v);
        this.stats.leetSpeak++;
      });
    }

    return Array.from(variants);
  }

  /**
   * Technique 5: GenZ Typo (Lặp ký tự)
   * free -> freee, gái -> gáii, phê -> phêê
   */
  genZTypo(word) {
    const variants = new Set();
    const chars = word.split('');
    const vowels = [
      'a',
      'e',
      'i',
      'o',
      'u',
      'á',
      'à',
      'ả',
      'ã',
      'ạ',
      'ă',
      'ắ',
      'ằ',
      'ẳ',
      'ẵ',
      'ặ',
      'â',
      'ấ',
      'ầ',
      'ẩ',
      'ẫ',
      'ậ',
      'é',
      'è',
      'ẻ',
      'ẽ',
      'ẹ',
      'ê',
      'ế',
      'ề',
      'ể',
      'ễ',
      'ệ',
      'í',
      'ì',
      'ỉ',
      'ĩ',
      'ị',
      'ó',
      'ò',
      'ỏ',
      'õ',
      'ọ',
      'ô',
      'ố',
      'ồ',
      'ổ',
      'ỗ',
      'ộ',
      'ơ',
      'ớ',
      'ờ',
      'ở',
      'ỡ',
      'ợ',
      'ú',
      'ù',
      'ủ',
      'ũ',
      'ụ',
      'ư',
      'ứ',
      'ừ',
      'ử',
      'ữ',
      'ự',
      'ý',
      'ỳ',
      'ỷ',
      'ỹ',
      'ỵ',
    ];

    // Repeat vowels (2-3 times)
    for (let i = 0; i < chars.length; i++) {
      if (vowels.includes(chars[i].toLowerCase())) {
        // Repeat 2 times
        const variant2 = [...chars];
        variant2.splice(i + 1, 0, chars[i]);
        variants.add(variant2.join(''));

        // Repeat 3 times (only for last vowel or very short words)
        if (i === chars.length - 1 || word.length <= 4) {
          const variant3 = [...chars];
          variant3.splice(i + 1, 0, chars[i], chars[i]);
          variants.add(variant3.join(''));
        }
      }
    }

    // Repeat last character (if consonant)
    const lastChar = chars[chars.length - 1];
    if (lastChar && !vowels.includes(lastChar.toLowerCase())) {
      variants.add(word + lastChar);
      variants.add(word + lastChar + lastChar);
    }

    return Array.from(variants);
  }

  /**
   * Check if word has Vietnamese characters
   */
  hasVietnameseChars(word) {
    return /[áàảãạăắằẳẵặâấầẩẫậéèẻẽẹêếềểễệíìỉĩịóòỏõọôốồổỗộơớờởỡợúùủũụưứừửữựýỳỷỹỵđ]/i.test(word);
  }

  /**
   * Generate all variants for a keyword
   */
  generateVariants(keyword) {
    const allVariants = new Set([keyword]);

    if (CONFIG.enableCombined) {
      // Combined technique includes un-accenting, leet speak, and separators
      const combined = this.combined(keyword);
      combined.forEach((v) => allVariants.add(v));
    } else {
      // Individual techniques
      if (CONFIG.enableUnaccenting) {
        const unaccented = this.unaccent(keyword);
        allVariants.add(unaccented);
        this.stats.unaccented++;
      }

      if (CONFIG.enableLeetSpeak) {
        const baseWord = CONFIG.enableUnaccenting ? this.unaccent(keyword) : keyword;
        const leet = this.leetSpeak(baseWord, 2);
        leet.forEach((v) => {
          allVariants.add(v);
          this.stats.leetSpeak++;
        });
      }

      if (CONFIG.enableSeparators) {
        const seps = this.insertSeparators(keyword);
        seps.forEach((v) => {
          allVariants.add(v);
          this.stats.separators++;
        });
      }
    }

    if (CONFIG.enableGenZTypo && keyword.length >= 3 && keyword.length <= 10) {
      const typos = this.genZTypo(keyword);
      typos.forEach((v) => {
        allVariants.add(v);
        this.stats.genZTypo++;
      });
    }

    // Limit to max variants
    return Array.from(allVariants).slice(0, CONFIG.maxVariantsPerKeyword);
  }

  /**
   * Report statistics
   */
  report() {
    console.log('\n📊 AUGMENTATION STATISTICS');
    console.log('='.repeat(60));
    console.log(`🔤 Un-accented: ${this.stats.unaccented} variants`);
    console.log(`🔀 Leet Speak: ${this.stats.leetSpeak} variants`);
    console.log(`📍 Separators: ${this.stats.separators} variants`);
    console.log(`🎯 Combined: ${this.stats.combined} variants`);
    console.log(`💬 GenZ Typo: ${this.stats.genZTypo} variants`);
  }
}

// ==================== SEMANTIC GROUPING ====================

class SemanticGrouper {
  constructor() {
    this.groups = {
      financial: ['bank', 'card', 'payment', 'money', 'account', 'transfer', 'wallet'],
      urgent: ['urgent', 'immediately', 'now', 'quick', 'fast', 'hurry', 'limited'],
      security: ['security', 'verify', 'confirm', 'update', 'secure', 'protect', 'locked'],
      prize: ['win', 'prize', 'reward', 'gift', 'bonus', 'congratulation', 'lucky'],
      threat: ['suspend', 'close', 'block', 'expire', 'cancel', 'terminate', 'restrict'],
    };
  }

  /**
   * Phân loại keyword vào nhóm semantic
   */
  classify(keyword) {
    const lower = keyword.toLowerCase();
    const matches = [];

    for (const [group, patterns] of Object.entries(this.groups)) {
      if (patterns.some((pattern) => lower.includes(pattern))) {
        matches.push(group);
      }
    }

    return matches;
  }

  /**
   * Generate combinations trong cùng nhóm semantic
   */
  generateSemanticCombinations(keywords, maxCombos = 100) {
    const grouped = {};

    // Group keywords
    keywords.forEach((keyword) => {
      const groups = this.classify(keyword);
      groups.forEach((group) => {
        if (!grouped[group]) grouped[group] = [];
        grouped[group].push(keyword);
      });
    });

    const combinations = new Set();

    // Combine within groups
    Object.entries(grouped).forEach(([group, words]) => {
      if (words.length < 2) return;

      const sampleSize = Math.min(maxCombos / Object.keys(grouped).length, 20);

      for (let i = 0; i < sampleSize; i++) {
        const word1 = words[Math.floor(Math.random() * words.length)];
        const word2 = words[Math.floor(Math.random() * words.length)];

        if (word1 !== word2) {
          combinations.add(`${word1}-${word2}`);
          combinations.add(`${word1}_${word2}`);
        }
      }
    });

    return Array.from(combinations);
  }
}

// ==================== MAIN PROCESSING ====================

async function processDataFiles() {
  console.log('🚀 Starting Advanced Data Augmentation with 5 Techniques...\n');
  console.log('✅ Techniques enabled:');
  console.log(`   1. Un-accenting: ${CONFIG.enableUnaccenting}`);
  console.log(`   2. Leet Speak: ${CONFIG.enableLeetSpeak}`);
  console.log(`   3. Separators: ${CONFIG.enableSeparators}`);
  console.log(`   4. Combined: ${CONFIG.enableCombined}`);
  console.log(`   5. GenZ Typo: ${CONFIG.enableGenZTypo}`);

  const augmenter = new SmartAugmenter();
  const grouper = new SemanticGrouper();
  const results = {};

  // Load all keywords from all files
  console.log('\n📖 Loading and analyzing data...');

  const allKeywords = [];

  // Load categories
  try {
    const categoriesPath = path.join(CONFIG.inputDir, 'categories.ts');
    const categoriesContent = fs.readFileSync(categoriesPath, 'utf8');
    const keywordMatches = categoriesContent.matchAll(/'([^']+)'/g);

    for (const match of keywordMatches) {
      allKeywords.push(match[1]);
    }
  } catch (error) {
    console.log('  ⚠️  Could not load categories.ts');
  }

  // Load keywords
  try {
    const keywordsPath = path.join(CONFIG.inputDir, 'keywords.ts');
    const keywordsContent = fs.readFileSync(keywordsPath, 'utf8');
    const keywordMatches = keywordsContent.matchAll(/'([^']+)'/g);

    for (const match of keywordMatches) {
      allKeywords.push(match[1]);
    }
  } catch (error) {
    console.log('  ⚠️  Could not load keywords.ts');
  }

  console.log(`  ✓ Loaded ${allKeywords.length} keywords`);

  // Generate variants with new techniques
  console.log('\n🔄 Generating variants with 5 smart techniques...');
  const augmentedKeywords = new Set();

  allKeywords.forEach((keyword, index) => {
    const variants = augmenter.generateVariants(keyword);
    variants.forEach((v) => augmentedKeywords.add(v));

    if ((index + 1) % 500 === 0) {
      console.log(`  Processed ${index + 1}/${allKeywords.length} keywords...`);
    }
  });

  results.augmented_keywords = Array.from(augmentedKeywords);
  console.log(`  ✓ Generated ${results.augmented_keywords.length} augmented variants`);

  // Show technique statistics
  augmenter.report();

  // Generate semantic combinations
  console.log('\n🔗 Generating semantic combinations...');
  const semanticCombos = grouper.generateSemanticCombinations(allKeywords, 200);
  results.semantic_combinations = semanticCombos;
  console.log(`  ✓ Generated ${semanticCombos.length} semantic combinations`);

  // Save results
  console.log('\n💾 Saving results...');
  const allUnique = new Set([...allKeywords, ...results.augmented_keywords, ...semanticCombos]);

  const outputData = {
    metadata: {
      generated_at: new Date().toISOString(),
      original_count: allKeywords.length,
      augmented_count: results.augmented_keywords.length,
      semantic_count: semanticCombos.length,
      total_unique: allUnique.size,
      growth_rate: ((allUnique.size / allKeywords.length - 1) * 100).toFixed(1) + '%',
      techniques: {
        unaccenting: CONFIG.enableUnaccenting,
        leetSpeak: CONFIG.enableLeetSpeak,
        separators: CONFIG.enableSeparators,
        combined: CONFIG.enableCombined,
        genZTypo: CONFIG.enableGenZTypo,
      },
    },
    original_keywords: allKeywords,
    augmented: results,
  };

  fs.writeFileSync(CONFIG.outputFile, JSON.stringify(outputData, null, 2), 'utf8');
  console.log(`  ✅ Saved to: ${CONFIG.outputFile}`);

  // Generate importable TypeScript file (safely escape strings)
  const tsOutputPath = path.join(CONFIG.inputDir, 'augmented', 'smart-augmented.ts');

  // Use JSON.stringify to safely escape all special characters (quotes, backslashes, newlines, etc.)
  // Then convert double quotes to single quotes for consistency with existing code style
  const formatKeyword = (k) => {
    // JSON.stringify escapes for double quotes: "text with \"quotes\""
    // We need to convert to single quotes: 'text with "quotes"'
    const jsonStr = JSON.stringify(k); // Returns: "text"
    const inner = jsonStr.slice(1, -1); // Remove outer quotes: text

    // Unescape \" (not needed in single quotes) and escape ' (needed in single quotes)
    const converted = inner
      .replace(/\\"/g, '"') // \" → " (no escape needed in single quotes)
      .replace(/'/g, "\\'"); // ' → \' (escape single quotes)

    return `'${converted}'`;
  };

  const tsContent = `/**
 * Auto-generated smart augmented keywords with 5 techniques
 * Generated: ${new Date().toISOString()}
 * 
 * Techniques:
 * 1. Un-accenting: ${CONFIG.enableUnaccenting}
 * 2. Leet Speak: ${CONFIG.enableLeetSpeak}
 * 3. Separators: ${CONFIG.enableSeparators}
 * 4. Combined: ${CONFIG.enableCombined}
 * 5. GenZ Typo: ${CONFIG.enableGenZTypo}
 * 
 * Statistics:
 * - Original: ${allKeywords.length} keywords
 * - Augmented: ${results.augmented_keywords.length} variants
 * - Semantic: ${semanticCombos.length} combinations
 * - Total Unique: ${allUnique.size}
 * - Growth Rate: ${outputData.metadata.growth_rate}
 */

export const AUGMENTED_KEYWORDS: string[] = [
${results.augmented_keywords.map((k) => `  ${formatKeyword(k)}`).join(',\n')}
];

export const SEMANTIC_COMBINATIONS: string[] = [
${semanticCombos.map((k) => `  ${formatKeyword(k)}`).join(',\n')}
];

export const ALL_AUGMENTED_KEYWORDS: string[] = [
  ...AUGMENTED_KEYWORDS,
  ...SEMANTIC_COMBINATIONS
];
`;

  fs.mkdirSync(path.dirname(tsOutputPath), { recursive: true });
  fs.writeFileSync(tsOutputPath, tsContent, 'utf8');
  console.log(`  ✅ TypeScript file: ${tsOutputPath}`);

  // Print summary
  console.log('\n' + '='.repeat(70));
  console.log('📊 AUGMENTATION SUMMARY');
  console.log('='.repeat(70));
  console.log(`Original Keywords: ${allKeywords.length}`);
  console.log(
    `Augmented Variants: ${results.augmented_keywords.length} (+${
      results.augmented_keywords.length - allKeywords.length
    })`,
  );
  console.log(`Semantic Combinations: ${semanticCombos.length}`);
  console.log(`Total Unique: ${allUnique.size}`);
  console.log(`Growth Rate: ${outputData.metadata.growth_rate}`);
  console.log('='.repeat(70));

  console.log('\n🎯 Techniques Applied:');
  console.log(`   ✅ Un-accenting (ma túy → ma tuy)`);
  console.log(`   ✅ Leet Speak (casino → c@sino, cas1no)`);
  console.log(`   ✅ Separators (sex → s.ex, s-ex, s e x)`);
  console.log(`   ✅ Combined (ma túy → m@.tuy, m@ t.uy)`);
  console.log(`   ✅ GenZ Typo (free → freee, gái → gáii)`);

  console.log('\n💡 Next steps:');
  console.log('   1. Review: src/data/augmented/smart-augmented.ts');
  console.log('   2. Data is already imported in:');
  console.log('      - ml-phishing-detector.ts (ML analysis)');
  console.log('      - content.ts (Local blocking & detection)');
  console.log('   3. Build extension: npm run build');
  console.log('   4. Test in browser (Load unpacked from dist/)');
  console.log('   ✅ No merge needed - Direct import approach!');
  console.log('='.repeat(70) + '\n');
}

// Run
processDataFiles().catch((error) => {
  console.error('\n❌ Error:', error.message);
  console.error(error.stack);
  process.exit(1);
});

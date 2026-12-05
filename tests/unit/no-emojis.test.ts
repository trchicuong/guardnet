import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const FORBIDDEN_FONTS_RE = /JetBrains Mono|ui-monospace|SFMono-Regular|font-family:\s*Inter\b/i;

function collectFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full));
    } else if (/\.(ts|tsx|html|css)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('UI & Codebase Quality Gate', () => {
  it('contains zero emojis and enforces a single unified Apple font across src/', () => {
    const srcDir = path.resolve(__dirname, '../../src');
    const files = collectFiles(srcDir);
    expect(files.length).toBeGreaterThan(10);

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      expect(EMOJI_RE.test(content), `Found emoji in ${file}`).toBe(false);
      expect(FORBIDDEN_FONTS_RE.test(content), `Found non-Apple font in ${file}`).toBe(false);
    }
  });
});

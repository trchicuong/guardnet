import { describe, expect, it } from 'vitest';
import { AhoCorasick } from '../../src/core/text/aho-corasick';
import { normalizeDomainInput, normalizeText } from '../../src/core/text/normalizer';

describe('Text Normalizer & Aho-Corasick Engine', () => {
  it('normalizes Vietnamese diacritics, đ, and leetspeak in one pass', () => {
    expect(normalizeText('Cờ bạc online')).toBe('co bac online');
    expect(normalizeText('C0 b@c')).toBe('co bac');
    expect(normalizeText('X@c m1nh t@i kh0@n ĐẶC BIỆT')).toBe('xac minh tai khoan dac biet');
    expect(normalizeText('C@s1n0 --- VIP!!')).toBe('casino vip');
  });

  it('strips zero-width characters and collapses spaced-letter obfuscation', () => {
    expect(normalizeText('s\u200Be\u200Bx')).toBe('sex');
    expect(normalizeText('p.o.r.n')).toBe('porn');
    expect(normalizeText('c.a.s.i.n.o online')).toBe('casino online');
    expect(normalizeText('l.ô đ.ề')).toBe('lode');
    expect(normalizeText('Chơi C A S I N O và s e x')).toBe('choi casino va sex');
  });

  it('normalizes user domain inputs safely and rejects invalid strings', () => {
    expect(normalizeDomainInput('https://Sub.Example.COM/login?a=1')).toBe('sub.example.com');
    expect(normalizeDomainInput('*.example.com')).toBe('example.com');
    expect(normalizeDomainInput('invalid domain with spaces')).toBeNull();
    expect(normalizeDomainInput('localhost')).toBeNull();
    expect(normalizeDomainInput('')).toBeNull();
  });

  it('matches obfuscated patterns via Aho-Corasick and enforces word boundaries', () => {
    const ac = new AhoCorasick([
      { pattern: 'co bac', tag: 'gambling', weight: 20 },
      { pattern: 'xac minh tai khoan', tag: 'phishing', weight: 25 },
      { pattern: 'sex', tag: 'adult', weight: 15 },
      { pattern: 'casino', tag: 'gambling', weight: 20 },
      { pattern: 'test', tag: 'custom', weight: 10 },
    ]);

    const hits = ac.search(normalizeText('Chơi C0 b@c và X@c m1nh t@i kh0@n ngay'));
    expect(hits.map((h) => h.pattern)).toEqual(['co bac', 'xac minh tai khoan']);

    const evadedHits = ac.search(normalizeText('Xem s\u200Bex tại c.a.s.i.n.o'));
    expect(evadedHits.map((h) => h.pattern)).toEqual(['sex', 'casino']);

    // Word boundary protection: "essex" must NOT match "sex"
    const boundaryHits = ac.search(normalizeText('Welcome to Essex University'));
    expect(boundaryHits).toEqual([]);

    // Regex metacharacters in raw input must never throw
    expect(() => {
      const normalized = normalizeText('[test(');
      return ac.search(normalized);
    }).not.toThrow();
    expect(ac.search(normalizeText('[test(')).map((m) => m.pattern)).toEqual(['test']);
  });
});

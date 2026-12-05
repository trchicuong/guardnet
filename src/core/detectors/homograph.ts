import type { ThreatSignal } from '../engine/types';

// UTS #39 inspired confusable skeleton mapping for common spoofing characters
const CONFUSABLE_MAP: Record<string, string> = {
  // Cyrillic
  '\u0430': 'a', // а
  '\u0435': 'e', // е
  '\u0456': 'i', // і
  '\u043e': 'o', // о
  '\u0440': 'p', // р
  '\u0441': 'c', // с
  '\u0443': 'y', // у
  '\u0445': 'x', // х
  '\u0455': 's', // ѕ
  '\u0458': 'j', // ј
  '\u04bb': 'h', // һ
  '\u04cf': 'l', // ӏ
  '\u0501': 'd', // ԁ
  '\u051b': 'q', // ԛ
  '\u051d': 'w', // ԝ
  // Greek
  '\u03b1': 'a', // α
  '\u03b2': 'b', // β
  '\u03b5': 'e', // ε
  '\u03b9': 'i', // ι
  '\u03ba': 'k', // κ
  '\u03bd': 'v', // ν
  '\u03bf': 'o', // ο
  '\u03c1': 'p', // ρ
  '\u03c2': 'c', // ς
  '\u03c3': 'o', // σ
  '\u03c4': 't', // τ
  '\u03c5': 'u', // υ
  '\u03c7': 'x', // χ
  // Leetspeak / ASCII visual lookalikes
  '0': 'o',
  '1': 'l',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
};

const PUNYCODE_BASE = 36;
const PUNYCODE_TMIN = 1;
const PUNYCODE_TMAX = 26;
const PUNYCODE_SKEW = 38;
const PUNYCODE_DAMP = 700;
const PUNYCODE_INITIAL_BIAS = 72;
const PUNYCODE_INITIAL_N = 128;

function adaptBias(delta: number, numPoints: number, firstTime: boolean): number {
  let d = firstTime ? Math.floor(delta / PUNYCODE_DAMP) : delta >> 1;
  d += Math.floor(d / numPoints);
  let k = 0;
  while (d > ((PUNYCODE_BASE - PUNYCODE_TMIN) * PUNYCODE_TMAX) >> 1) {
    d = Math.floor(d / (PUNYCODE_BASE - PUNYCODE_TMIN));
    k += PUNYCODE_BASE;
  }
  return Math.floor(k + ((PUNYCODE_BASE - PUNYCODE_TMIN + 1) * d) / (d + PUNYCODE_SKEW));
}

function decodeDigit(cp: number): number {
  if (cp >= 48 && cp <= 57) return cp - 22; // 0-9 -> 26-35
  if (cp >= 65 && cp <= 90) return cp - 65; // A-Z -> 0-25
  if (cp >= 97 && cp <= 122) return cp - 97; // a-z -> 0-25
  return PUNYCODE_BASE;
}

/**
 * RFC 3492 Bootstring Punycode decoder for a single "xn--" domain label.
 */
export function decodePunycodeLabel(label: string): string {
  const lower = label.toLowerCase();
  if (!lower.startsWith('xn--')) return lower;

  const input = lower.slice(4);
  const output: number[] = [];
  const delim = input.lastIndexOf('-');
  let pos = 0;

  if (delim >= 0) {
    for (let j = 0; j < delim; j++) {
      output.push(input.charCodeAt(j));
    }
    pos = delim + 1;
  }

  let n = PUNYCODE_INITIAL_N;
  let i = 0;
  let bias = PUNYCODE_INITIAL_BIAS;

  while (pos < input.length) {
    const oldi = i;
    let w = 1;
    let k = PUNYCODE_BASE;

    while (true) {
      if (pos >= input.length) return lower;
      const digit = decodeDigit(input.charCodeAt(pos++));
      if (digit >= PUNYCODE_BASE) return lower;
      i += digit * w;
      const t = k <= bias ? PUNYCODE_TMIN : k >= bias + PUNYCODE_TMAX ? PUNYCODE_TMAX : k - bias;
      if (digit < t) break;
      w *= PUNYCODE_BASE - t;
      k += PUNYCODE_BASE;
    }

    const outLen = output.length + 1;
    bias = adaptBias(i - oldi, outLen, oldi === 0);
    n += Math.floor(i / outLen);
    i %= outLen;
    output.splice(i, 0, n);
    i++;
  }

  try {
    return String.fromCodePoint(...output);
  } catch {
    return lower;
  }
}

export function decodeHostnameIdn(hostname: string): string {
  return hostname
    .toLowerCase()
    .split('.')
    .map((label) => decodePunycodeLabel(label))
    .join('.');
}

export function toConfusableSkeleton(input: string): string {
  const normalized = input
    .normalize('NFKC')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/rn/g, 'm')
    .replace(/vv/g, 'w');

  let out = '';
  for (const ch of normalized) {
    out += CONFUSABLE_MAP[ch] ?? ch;
  }
  return out;
}

function detectScripts(label: string): Set<string> {
  const scripts = new Set<string>();
  for (const ch of label) {
    const code = ch.codePointAt(0) ?? 0;
    if ((code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a)) {
      scripts.add('Latin');
    } else if (code >= 0x0400 && code <= 0x04ff) {
      scripts.add('Cyrillic');
    } else if (code >= 0x0370 && code <= 0x03ff) {
      scripts.add('Greek');
    } else if (code >= 0x00c0 && code <= 0x024f) {
      scripts.add('Latin');
    } else if (code > 0x7f && ch !== '-' && ch !== '.') {
      scripts.add('OtherNonAscii');
    }
  }
  return scripts;
}

export function analyzeHomograph(hostname: string): ThreatSignal[] {
  const signals: ThreatSignal[] = [];
  const lower = hostname.toLowerCase();
  const labels = lower.split('.').filter(Boolean);

  let hasPunycode = false;
  let hasMixedOrConfusableScript = false;

  for (const rawLabel of labels) {
    const isPuny = rawLabel.startsWith('xn--');
    if (isPuny) hasPunycode = true;

    const decoded = decodePunycodeLabel(rawLabel);
    const scripts = detectScripts(decoded);

    if (
      (scripts.has('Latin') && (scripts.has('Cyrillic') || scripts.has('Greek'))) ||
      (scripts.has('Cyrillic') && scripts.has('Greek'))
    ) {
      hasMixedOrConfusableScript = true;
    } else if (scripts.has('Cyrillic') || scripts.has('Greek')) {
      // Whole-label Cyrillic/Greek that maps cleanly to ASCII skeleton (e.g., all-Cyrillic "аррӏе")
      const skeleton = toConfusableSkeleton(decoded);
      if (/^[a-z0-9-]+$/.test(skeleton)) {
        hasMixedOrConfusableScript = true;
      }
    }
  }

  if (hasMixedOrConfusableScript) {
    signals.push({
      id: 'url.homograph.confusable_script',
      layer: 'url',
      category: 'phishing',
      severity: 'critical',
      weight: 65,
      evidence: decodeHostnameIdn(lower),
      i18nKey: 'signal.url.homograph',
      i18nParams: { domain: decodeHostnameIdn(lower) },
    });
  } else if (hasPunycode) {
    signals.push({
      id: 'url.idn_punycode',
      layer: 'url',
      category: 'phishing',
      severity: 'medium',
      weight: 20,
      evidence: decodeHostnameIdn(lower),
      i18nKey: 'signal.url.punycode',
      i18nParams: { domain: decodeHostnameIdn(lower) },
    });
  }

  return signals;
}

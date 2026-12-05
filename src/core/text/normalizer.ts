const ALWAYS_LEET_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
};

const INVISIBLE_CHARS_RE = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u00AD]/g;

function isAlphaNum(ch: string | undefined): boolean {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return (code >= 97 && code <= 122) || (code >= 48 && code <= 57);
}

function isAlpha(ch: string | undefined): boolean {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return code >= 97 && code <= 122;
}

/**
 * Collapse runs of 3+ single space-separated ASCII letters (e.g. "c a s i n o" -> "casino")
 * to defeat spaced/punctuated obfuscation such as "c.a.s.i.n.o", "p.o.r.n", or "l.o d.e".
 */
export function collapseSpacedLetters(normalized: string): string {
  if (!normalized) return '';
  const tokens = normalized.split(' ');
  const out: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i]!;
    if (tok.length === 1 && isAlpha(tok)) {
      let j = i;
      while (j < tokens.length && tokens[j]!.length === 1 && isAlpha(tokens[j]!)) {
        j++;
      }
      if (j - i >= 3) {
        out.push(tokens.slice(i, j).join(''));
        i = j;
        continue;
      }
    }
    out.push(tok);
    i++;
  }
  return out.join(' ');
}

/**
 * Normalize text in a single deterministic pipeline:
 * strip zero-width chars -> NFKC -> lowercase -> Vietnamese đ->d -> NFD strip combining marks
 * -> leetspeak fold -> collapse separators -> collapse spaced-letter evasion.
 */
export function normalizeText(input: string): string {
  if (!input) return '';

  const base = input
    .replace(INVISIBLE_CHARS_RE, '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  let folded = '';
  for (let i = 0; i < base.length; i++) {
    const ch = base[i]!;
    if (ch === '!') {
      const prev = base[i - 1];
      const next = base[i + 1];
      folded += isAlphaNum(prev) && isAlphaNum(next) ? 'i' : ' ';
      continue;
    }
    if (ch === '$') {
      const prev = base[i - 1];
      const next = base[i + 1];
      folded += isAlpha(next) || (isAlphaNum(prev) && isAlphaNum(next)) ? 's' : ' ';
      continue;
    }
    folded += ALWAYS_LEET_MAP[ch] ?? ch;
  }

  const collapsed = folded.replace(/[^a-z0-9]+/g, ' ').trim();
  return collapseSpacedLetters(collapsed);
}

/**
 * Normalize a user-supplied domain or URL string into a clean lowercase hostname.
 * Returns null if the input cannot be parsed as a valid hostname.
 */
export function normalizeDomainInput(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || /\s/.test(trimmed)) return null;

  let host = trimmed;
  if (/^[a-z][a-z0-9+.-]*:\/\//.test(host)) {
    try {
      host = new URL(host).hostname.toLowerCase();
    } catch {
      return null;
    }
  } else {
    host = host.split(/[/?#]/)[0]?.replace(/:\d+$/, '') ?? '';
  }

  host = host.replace(/^\*+\./, '').replace(/^\.+|\.+$/g, '');
  if (!host || host.length > 253) return null;
  if (!/^[a-z0-9.-]+$/.test(host) || host.includes('..')) return null;
  if (!host.includes('.')) return null;

  return host;
}

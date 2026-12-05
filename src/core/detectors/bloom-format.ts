/**
 * Shared Binary Bloom Filter format (GNBF v1) for GuardNet.
 * Used identically by both the build-time feed compiler and the MV3 runtime engine.
 *
 * Binary layout (Little-Endian):
 *   bytes 0..3   : ASCII "GNBF"
 *   bytes 4..5   : uint16 format version (1)
 *   bytes 6..7   : uint16 hash count k
 *   bytes 8..11  : uint32 bit count m
 *   bytes 12..end: bitset payload (ceil(m / 8) bytes)
 */

export const GNBF_MAGIC = 'GNBF';
export const GNBF_VERSION = 1;
export const GNBF_SEED = 0x474e4554; // "GNET"
export const GNBF_HEADER_BYTES = 12;

const textEncoder = new TextEncoder();

/**
 * Canonicalize a domain or domain+path string into a stable lookup key.
 * Lowercases hostname, strips leading/trailing dots, removes query/fragment and trailing slash.
 */
export function canonicalizeThreatKey(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withScheme);
    const host = parsed.hostname.toLowerCase().replace(/^\.+|\.+$/g, '');
    if (!host) return null;

    let pathname = '';
    try {
      pathname = decodeURIComponent(parsed.pathname);
    } catch {
      pathname = parsed.pathname;
    }
    pathname = pathname.replace(/\/+$/, '');

    if (!pathname || pathname === '/') {
      return host;
    }
    return `${host}${pathname.toLowerCase()}`;
  } catch {
    const hostOnly = trimmed
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .split(/[/?#]/)[0]
      ?.replace(/:\d+$/, '')
      .replace(/^\.+|\.+$/g, '');
    return hostOnly || null;
  }
}

function rotl32(x: number, r: number): number {
  return (x << r) | (x >>> (32 - r));
}

function fmix32(h: number): number {
  let x = h;
  x ^= x >>> 16;
  x = Math.imul(x, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return x >>> 0;
}

/**
 * Deterministic 128-bit MurmurHash3 (x86_128 variant) returning two independent
 * unsigned 32-bit hashes [h1, h2] suitable for Kirsch-Mitzenmacher double hashing.
 */
export function murmurHash3_128(key: Uint8Array, seed: number = GNBF_SEED): [number, number] {
  const len = key.length;
  const nblocks = len >>> 4;

  let h1 = seed >>> 0;
  let h2 = seed >>> 0;
  let h3 = seed >>> 0;
  let h4 = seed >>> 0;

  const c1 = 0x239b961b;
  const c2 = 0xab0e9789;
  const c3 = 0x38b34ae5;
  const c4 = 0xa1e38b93;

  const view = new DataView(key.buffer, key.byteOffset, key.byteLength);

  for (let i = 0; i < nblocks; i++) {
    const offset = i * 16;
    let k1 = view.getUint32(offset, true);
    let k2 = view.getUint32(offset + 4, true);
    let k3 = view.getUint32(offset + 8, true);
    let k4 = view.getUint32(offset + 12, true);

    k1 = Math.imul(k1, c1);
    k1 = rotl32(k1, 15);
    k1 = Math.imul(k1, c2);
    h1 ^= k1;
    h1 = rotl32(h1, 19);
    h1 = (h1 + h2) >>> 0;
    h1 = (Math.imul(h1, 5) + 0x561ccd1b) >>> 0;

    k2 = Math.imul(k2, c2);
    k2 = rotl32(k2, 16);
    k2 = Math.imul(k2, c3);
    h2 ^= k2;
    h2 = rotl32(h2, 17);
    h2 = (h2 + h3) >>> 0;
    h2 = (Math.imul(h2, 5) + 0x0bcaa747) >>> 0;

    k3 = Math.imul(k3, c3);
    k3 = rotl32(k3, 17);
    k3 = Math.imul(k3, c4);
    h3 ^= k3;
    h3 = rotl32(h3, 15);
    h3 = (h3 + h4) >>> 0;
    h3 = (Math.imul(h3, 5) + 0x96cd1c35) >>> 0;

    k4 = Math.imul(k4, c4);
    k4 = rotl32(k4, 18);
    k4 = Math.imul(k4, c1);
    h4 ^= k4;
    h4 = rotl32(h4, 13);
    h4 = (h4 + h1) >>> 0;
    h4 = (Math.imul(h4, 5) + 0x32ac3b17) >>> 0;
  }

  const tail = nblocks * 16;
  const rem = len & 15;
  let k1 = 0;
  let k2 = 0;
  let k3 = 0;
  let k4 = 0;

  if (rem >= 13) {
    if (rem >= 15) k4 ^= (key[tail + 14] ?? 0) << 16;
    if (rem >= 14) k4 ^= (key[tail + 13] ?? 0) << 8;
    k4 ^= key[tail + 12] ?? 0;
    k4 = Math.imul(k4, c4);
    k4 = rotl32(k4, 18);
    k4 = Math.imul(k4, c1);
    h4 ^= k4;
  }

  if (rem >= 9) {
    if (rem >= 12) k3 ^= (key[tail + 11] ?? 0) << 24;
    if (rem >= 11) k3 ^= (key[tail + 10] ?? 0) << 16;
    if (rem >= 10) k3 ^= (key[tail + 9] ?? 0) << 8;
    k3 ^= key[tail + 8] ?? 0;
    k3 = Math.imul(k3, c3);
    k3 = rotl32(k3, 17);
    k3 = Math.imul(k3, c4);
    h3 ^= k3;
  }

  if (rem >= 5) {
    if (rem >= 8) k2 ^= (key[tail + 7] ?? 0) << 24;
    if (rem >= 7) k2 ^= (key[tail + 6] ?? 0) << 16;
    if (rem >= 6) k2 ^= (key[tail + 5] ?? 0) << 8;
    k2 ^= key[tail + 4] ?? 0;
    k2 = Math.imul(k2, c2);
    k2 = rotl32(k2, 16);
    k2 = Math.imul(k2, c3);
    h2 ^= k2;
  }

  if (rem >= 1) {
    if (rem >= 4) k1 ^= (key[tail + 3] ?? 0) << 24;
    if (rem >= 3) k1 ^= (key[tail + 2] ?? 0) << 16;
    if (rem >= 2) k1 ^= (key[tail + 1] ?? 0) << 8;
    k1 ^= key[tail] ?? 0;
    k1 = Math.imul(k1, c1);
    k1 = rotl32(k1, 15);
    k1 = Math.imul(k1, c2);
    h1 ^= k1;
  }

  h1 ^= len;
  h2 ^= len;
  h3 ^= len;
  h4 ^= len;

  h1 = (h1 + h2) >>> 0;
  h1 = (h1 + h3) >>> 0;
  h1 = (h1 + h4) >>> 0;
  h2 = (h2 + h1) >>> 0;
  h3 = (h3 + h1) >>> 0;
  h4 = (h4 + h1) >>> 0;

  h1 = fmix32(h1);
  h2 = fmix32(h2);
  h3 = fmix32(h3);
  h4 = fmix32(h4);

  h1 = (h1 + h2) >>> 0;
  h1 = (h1 + h3) >>> 0;
  h1 = (h1 + h4) >>> 0;
  h2 = (h2 + h1) >>> 0;

  return [h1 >>> 0, h2 >>> 0];
}

export class BloomFilterWriter {
  private readonly bitSize: number;
  private readonly hashCount: number;
  private readonly bits: Uint8Array;
  private itemCount = 0;

  constructor(expectedItems: number, falsePositiveRate = 0.0001) {
    const n = Math.max(100, Math.floor(expectedItems));
    const p = Math.min(0.1, Math.max(1e-7, falsePositiveRate));
    const m = Math.ceil((-n * Math.log(p)) / (Math.LN2 * Math.LN2));
    const k = Math.max(1, Math.min(32, Math.round((m / n) * Math.LN2)));

    this.bitSize = m;
    this.hashCount = k;
    this.bits = new Uint8Array(Math.ceil(m / 8));
  }

  add(key: string): void {
    const canonical = canonicalizeThreatKey(key);
    if (!canonical) return;

    const bytes = textEncoder.encode(canonical);
    const [h1, h2] = murmurHash3_128(bytes, GNBF_SEED);
    for (let i = 0; i < this.hashCount; i++) {
      const bitIndex = ((h1 + Math.imul(i, h2)) >>> 0) % this.bitSize;
      const byteIndex = bitIndex >>> 3;
      this.bits[byteIndex] = (this.bits[byteIndex] ?? 0) | (1 << (bitIndex & 7));
    }
    this.itemCount++;
  }

  serialize(): Uint8Array {
    const out = new Uint8Array(GNBF_HEADER_BYTES + this.bits.length);
    for (let i = 0; i < 4; i++) {
      out[i] = GNBF_MAGIC.charCodeAt(i);
    }
    const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
    view.setUint16(4, GNBF_VERSION, true);
    view.setUint16(6, this.hashCount, true);
    view.setUint32(8, this.bitSize, true);
    out.set(this.bits, GNBF_HEADER_BYTES);
    return out;
  }

  getStats(): { bitSize: number; hashCount: number; itemCount: number } {
    return {
      bitSize: this.bitSize,
      hashCount: this.hashCount,
      itemCount: this.itemCount,
    };
  }
}

export class BloomFilterReader {
  readonly version: number;
  readonly bitSize: number;
  readonly hashCount: number;
  private readonly bits: Uint8Array;

  private constructor(version: number, bitSize: number, hashCount: number, bits: Uint8Array) {
    this.version = version;
    this.bitSize = bitSize;
    this.hashCount = hashCount;
    this.bits = bits;
  }

  static fromBuffer(buffer: ArrayBuffer | Uint8Array): BloomFilterReader {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    if (bytes.byteLength < GNBF_HEADER_BYTES) {
      throw new Error('Invalid GNBF buffer: too short for header');
    }

    const magic = String.fromCharCode(bytes[0] ?? 0, bytes[1] ?? 0, bytes[2] ?? 0, bytes[3] ?? 0);
    if (magic !== GNBF_MAGIC) {
      throw new Error(`Invalid GNBF magic: expected "${GNBF_MAGIC}", got "${magic}"`);
    }

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const version = view.getUint16(4, true);
    if (version !== GNBF_VERSION) {
      throw new Error(`Unsupported GNBF version: ${version}`);
    }

    const hashCount = view.getUint16(6, true);
    const bitSize = view.getUint32(8, true);

    if (hashCount === 0 || hashCount > 64) {
      throw new Error(`Invalid GNBF hashCount: ${hashCount}`);
    }
    if (bitSize === 0 || bitSize > 256_000_000) {
      throw new Error(`Invalid GNBF bitSize: ${bitSize}`);
    }

    const expectedPayloadBytes = Math.ceil(bitSize / 8);
    const actualPayloadBytes = bytes.byteLength - GNBF_HEADER_BYTES;
    if (actualPayloadBytes < expectedPayloadBytes) {
      throw new Error(
        `Truncated GNBF payload: expected ${expectedPayloadBytes} bytes, got ${actualPayloadBytes}`,
      );
    }

    const bits = bytes.subarray(GNBF_HEADER_BYTES, GNBF_HEADER_BYTES + expectedPayloadBytes);
    return new BloomFilterReader(version, bitSize, hashCount, bits);
  }

  has(key: string): boolean {
    const canonical = canonicalizeThreatKey(key);
    if (!canonical) return false;

    const bytes = textEncoder.encode(canonical);
    const [h1, h2] = murmurHash3_128(bytes, GNBF_SEED);
    for (let i = 0; i < this.hashCount; i++) {
      const bitIndex = ((h1 + Math.imul(i, h2)) >>> 0) % this.bitSize;
      const byteIndex = bitIndex >>> 3;
      const mask = 1 << (bitIndex & 7);
      if (((this.bits[byteIndex] ?? 0) & mask) === 0) {
        return false;
      }
    }
    return true;
  }
}

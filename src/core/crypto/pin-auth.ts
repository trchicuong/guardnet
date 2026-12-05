export const PIN_PBKDF2_ITERATIONS = 210_000;
export const LOCKOUT_SCHEDULE_MS = [30_000, 120_000, 600_000, 1_800_000] as const;
export const MAX_FAILED_ATTEMPTS_BEFORE_LOCK = 5;

export interface PinHashRecord {
  hash: string;
  salt: string;
  iterations: number;
}

export interface LockoutState {
  failedAttempts: number;
  lockedUntil: number | null;
}

const textEncoder = new TextEncoder();
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += (bytes[i] ?? 0).toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    return null;
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

async function derivePbkdf2Bits(
  secret: string,
  salt: Uint8Array,
  iterations: number,
): Promise<Uint8Array> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto SubtleCrypto API is unavailable');
  }
  const keyMaterial = await subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );
  const derived = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return new Uint8Array(derived);
}

export async function hashSecret(
  secret: string,
  iterations: number = PIN_PBKDF2_ITERATIONS,
): Promise<PinHashRecord> {
  if (!secret) {
    throw new Error('Secret must not be empty');
  }
  const salt = new Uint8Array(16);
  globalThis.crypto.getRandomValues(salt);
  const derived = await derivePbkdf2Bits(secret, salt, iterations);
  return {
    hash: bytesToHex(derived),
    salt: bytesToHex(salt),
    iterations,
  };
}

export async function verifySecret(secret: string, record: PinHashRecord): Promise<boolean> {
  if (!secret || !record.hash || !record.salt || record.iterations < 1) {
    return false;
  }
  const salt = hexToBytes(record.salt);
  const expected = hexToBytes(record.hash);
  if (!salt || !expected) return false;

  const derived = await derivePbkdf2Bits(secret, salt, record.iterations);
  return constantTimeEqual(derived, expected);
}

export function generateRecoveryCode(): string {
  const random = new Uint8Array(16);
  globalThis.crypto.getRandomValues(random);
  const chars: string[] = [];
  for (let i = 0; i < 16; i++) {
    const idx = (random[i] ?? 0) % RECOVERY_ALPHABET.length;
    chars.push(RECOVERY_ALPHABET[idx]!);
  }
  return `${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}-${chars.slice(12, 16).join('')}`;
}

export function normalizeRecoveryCodeInput(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isLockedOut(
  state: LockoutState,
  now: number = Date.now(),
): { locked: boolean; remainingMs: number } {
  if (state.lockedUntil === null || state.lockedUntil <= now) {
    return { locked: false, remainingMs: 0 };
  }
  return {
    locked: true,
    remainingMs: state.lockedUntil - now,
  };
}

export function recordPinFailure(state: LockoutState, now: number = Date.now()): LockoutState {
  const failedAttempts = state.failedAttempts + 1;
  if (failedAttempts < MAX_FAILED_ATTEMPTS_BEFORE_LOCK) {
    return { failedAttempts, lockedUntil: null };
  }
  const scheduleIdx = Math.min(
    failedAttempts - MAX_FAILED_ATTEMPTS_BEFORE_LOCK,
    LOCKOUT_SCHEDULE_MS.length - 1,
  );
  const durationMs = LOCKOUT_SCHEDULE_MS[scheduleIdx] ?? LOCKOUT_SCHEDULE_MS[0];
  return {
    failedAttempts,
    lockedUntil: now + durationMs,
  };
}

export function resetPinFailures(): LockoutState {
  return {
    failedAttempts: 0,
    lockedUntil: null,
  };
}

import { describe, expect, it } from 'vitest';
import {
  generateRecoveryCode,
  hashSecret,
  isLockedOut,
  LOCKOUT_SCHEDULE_MS,
  normalizeRecoveryCodeInput,
  PIN_PBKDF2_ITERATIONS,
  recordPinFailure,
  resetPinFailures,
  verifySecret,
} from '../../src/core/crypto/pin-auth';

describe('PBKDF2 PIN Auth & Lockout', () => {
  it('hashes PIN with 210k PBKDF2 iterations and verifies with constant-time compare', async () => {
    const record = await hashSecret('246810');
    expect(record.iterations).toBe(PIN_PBKDF2_ITERATIONS);
    expect(record.salt).toHaveLength(32); // 16 bytes hex
    expect(record.hash).toHaveLength(64); // 32 bytes hex

    expect(await verifySecret('246810', record)).toBe(true);
    expect(await verifySecret('000000', record)).toBe(false);
    expect(await verifySecret('', record)).toBe(false);

    // Different salts for identical PINs
    const record2 = await hashSecret('246810');
    expect(record2.salt).not.toBe(record.salt);
    expect(record2.hash).not.toBe(record.hash);
  });

  it('activates exponential lockout on 5th consecutive failure and clears on reset', () => {
    const t0 = 1_700_000_000_000;
    let state = resetPinFailures();

    for (let i = 1; i <= 4; i++) {
      state = recordPinFailure(state, t0);
      expect(state.failedAttempts).toBe(i);
      expect(isLockedOut(state, t0).locked).toBe(false);
    }

    // 5th failure triggers 30s lock
    state = recordPinFailure(state, t0);
    expect(state.failedAttempts).toBe(5);
    expect(isLockedOut(state, t0)).toEqual({
      locked: true,
      remainingMs: LOCKOUT_SCHEDULE_MS[0],
    });
    expect(isLockedOut(state, t0 + LOCKOUT_SCHEDULE_MS[0] + 1).locked).toBe(false);

    // 6th failure triggers 2m lock
    state = recordPinFailure(state, t0 + 40_000);
    expect(state.lockedUntil).toBe(t0 + 40_000 + LOCKOUT_SCHEDULE_MS[1]);

    const cleared = resetPinFailures();
    expect(cleared).toEqual({ failedAttempts: 0, lockedUntil: null });
  });

  it('generates 16-char grouped recovery codes and verifies normalized hashes', async () => {
    const code = generateRecoveryCode();
    expect(code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

    const normalized = normalizeRecoveryCodeInput(code);
    const rec = await hashSecret(normalized);
    expect(await verifySecret(normalizeRecoveryCodeInput(code.toLowerCase()), rec)).toBe(true);
    expect(await verifySecret('WRONG00000000000', rec)).toBe(false);
  });

  it('fails closed on corrupt or empty hash records and escalates lockout durations monotonically', async () => {
    expect(
      await verifySecret('1234', { hash: '', salt: 'aa'.repeat(16), iterations: 210_000 }),
    ).toBe(false);
    expect(
      await verifySecret('1234', { hash: 'aa'.repeat(32), salt: '', iterations: 210_000 }),
    ).toBe(false);
    expect(
      await verifySecret('1234', {
        hash: 'zz'.repeat(32),
        salt: 'aa'.repeat(16),
        iterations: 210_000,
      }),
    ).toBe(false);

    const t0 = 1_700_000_000_000;
    let state = resetPinFailures();
    for (let i = 0; i < 4; i++) {
      state = recordPinFailure(state, t0);
    }
    const durations: number[] = [];
    for (let step = 0; step < LOCKOUT_SCHEDULE_MS.length; step++) {
      state = recordPinFailure(state, t0);
      durations.push((state.lockedUntil ?? 0) - t0);
    }
    expect(durations).toEqual([...LOCKOUT_SCHEDULE_MS]);
  });
});

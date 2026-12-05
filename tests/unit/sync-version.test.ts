import { describe, expect, it } from 'vitest';
import {
  extractAppVersion,
  formatVersionFile,
  isValidExtensionVersion,
  resolveTargetVersion,
} from '../../scripts/sync-version';

describe('Version Synchronization Helpers', () => {
  it('validates Chrome extension X.Y.Z versions', () => {
    expect(isValidExtensionVersion('2.0.1')).toBe(true);
    expect(isValidExtensionVersion('10.20.30')).toBe(true);
    expect(isValidExtensionVersion('2.0')).toBe(false);
    expect(isValidExtensionVersion('v2.0.1')).toBe(false);
    expect(isValidExtensionVersion('2.0.1-beta.1')).toBe(false);
  });

  it('resolves current, bumped, and explicit target versions', () => {
    expect(resolveTargetVersion('2.0.1')).toBe('2.0.1');
    expect(resolveTargetVersion('2.0.1', 'patch')).toBe('2.0.2');
    expect(resolveTargetVersion('2.0.1', 'minor')).toBe('2.1.0');
    expect(resolveTargetVersion('2.0.1', 'major')).toBe('3.0.0');
    expect(resolveTargetVersion('2.0.1', '2.3.4')).toBe('2.3.4');
    expect(resolveTargetVersion('2.0.1', 'v2.3.4')).toBe('2.3.4');

    expect(() => resolveTargetVersion('2.0.1', '2.0')).toThrow();
    expect(() => resolveTargetVersion('2.0.1', 'abc')).toThrow();
    expect(() => resolveTargetVersion('2.0.1', '2.0.1-beta')).toThrow();
  });

  it('formats and extracts APP_VERSION consistently', () => {
    const content = formatVersionFile('2.0.1');
    expect(extractAppVersion(content)).toBe('2.0.1');
  });
});

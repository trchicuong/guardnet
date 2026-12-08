import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const VERSION_PATTERN = /^\d+\.\d+\.\d+$/;

interface PackageJson {
  version: string;
  [key: string]: unknown;
}

interface PackageLockJson {
  version?: string;
  packages?: Record<string, { version?: string; [key: string]: unknown }>;
  [key: string]: unknown;
}

export function isValidExtensionVersion(value: string): boolean {
  return VERSION_PATTERN.test(value);
}

export function resolveTargetVersion(currentVersion: string, input?: string): string {
  if (!isValidExtensionVersion(currentVersion)) {
    throw new Error(`Invalid current version "${currentVersion}". Expected X.Y.Z.`);
  }
  if (!input) {
    return currentVersion;
  }

  const parts = currentVersion.split('.').map((n) => Number.parseInt(n, 10));
  const major = parts[0] ?? 0;
  const minor = parts[1] ?? 0;
  const patch = parts[2] ?? 0;

  if (input === 'major') return `${major + 1}.0.0`;
  if (input === 'minor') return `${major}.${minor + 1}.0`;
  if (input === 'patch') return `${major}.${minor}.${patch + 1}`;

  const normalized = input.startsWith('v') ? input.slice(1) : input;
  if (!isValidExtensionVersion(normalized)) {
    throw new Error(`Invalid target version "${input}". Use X.Y.Z, vX.Y.Z, or patch/minor/major.`);
  }
  return normalized;
}

export function formatVersionFile(version: string): string {
  return `// Auto-synced by scripts/sync-version.ts from package.json\nexport const APP_VERSION = '${version}';\n`;
}

export function extractAppVersion(content: string): string | null {
  const match = /export\s+const\s+APP_VERSION\s*=\s*['"]([^'"]+)['"]/.exec(content);
  return match?.[1] ?? null;
}

function readJson<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

function writeJson(filePath: string, data: unknown): void {
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function syncJsonVersionFiles(filePath: string, targetVersion: string, label: string): boolean {
  if (!fs.existsSync(filePath)) return false;
  const parsed = readJson<PackageLockJson>(filePath);
  let changed = false;
  if (parsed.version !== targetVersion) {
    parsed.version = targetVersion;
    changed = true;
  }
  const rootPkg = parsed.packages?.[''];
  if (rootPkg && rootPkg.version !== targetVersion) {
    rootPkg.version = targetVersion;
    changed = true;
  }
  if (changed) {
    writeJson(filePath, parsed);
    console.log(`[GuardNet Version] Updated ${label} -> ${targetVersion}`);
  }
  return changed;
}

function runCheck(rootDir: string): number {
  const pkgPath = path.join(rootDir, 'package.json');
  const lockPath = path.join(rootDir, 'package-lock.json');
  const versionFilePath = path.join(rootDir, 'src', 'platform', 'version.ts');
  const landingPkgPath = path.join(rootDir, 'landing', 'package.json');
  const landingLockPath = path.join(rootDir, 'landing', 'package-lock.json');
  const landingConfigPath = path.join(rootDir, 'landing', 'src', 'config.ts');
  const modelPath = path.join(rootDir, 'data', 'models', 'phishing-gbdt-v1.json');

  const pkg = readJson<PackageJson>(pkgPath);
  const mismatches: string[] = [];

  if (!isValidExtensionVersion(pkg.version)) {
    mismatches.push(`package.json version "${pkg.version}" is not valid X.Y.Z`);
  }

  for (const [label, jsonPath] of [
    ['package-lock.json', lockPath],
    ['landing/package.json', landingPkgPath],
    ['landing/package-lock.json', landingLockPath],
  ] as const) {
    if (!fs.existsSync(jsonPath)) continue;
    const lock = readJson<PackageLockJson>(jsonPath);
    if (lock.version !== pkg.version) {
      mismatches.push(
        `${label} version (${lock.version ?? 'missing'}) !== package.json (${pkg.version})`,
      );
    }
    const rootPkg = lock.packages?.[''];
    if (rootPkg && rootPkg.version !== pkg.version) {
      mismatches.push(
        `${label} packages[""].version (${rootPkg.version ?? 'missing'}) !== package.json (${pkg.version})`,
      );
    }
  }

  if (!fs.existsSync(versionFilePath)) {
    mismatches.push('src/platform/version.ts is missing');
  } else {
    const appVersion = extractAppVersion(fs.readFileSync(versionFilePath, 'utf8'));
    if (appVersion !== pkg.version) {
      mismatches.push(
        `src/platform/version.ts APP_VERSION (${appVersion ?? 'missing'}) !== package.json (${pkg.version})`,
      );
    }
  }

  if (fs.existsSync(landingConfigPath)) {
    const landingCfg = fs.readFileSync(landingConfigPath, 'utf8');
    const match = /FALLBACK_VERSION\s*=\s*['"]v?(\d+\.\d+\.\d+)['"]/.exec(landingCfg);
    if (!match || match[1] !== pkg.version) {
      mismatches.push(
        `landing/src/config.ts FALLBACK_VERSION (${match?.[1] ?? 'missing'}) !== package.json (${pkg.version})`,
      );
    }
  }

  if (fs.existsSync(modelPath)) {
    const model = readJson<{ version?: string }>(modelPath);
    if (model.version !== pkg.version) {
      mismatches.push(
        `data/models/phishing-gbdt-v1.json version (${model.version ?? 'missing'}) !== package.json (${pkg.version})`,
      );
    }
  }

  if (mismatches.length > 0) {
    console.error('[GuardNet Version] Version drift detected:');
    for (const m of mismatches) {
      console.error(`  - ${m}`);
    }
    console.error('Run "npm run version:sync" to synchronize versions.');
    return 1;
  }

  console.log(`[GuardNet Version] OK: ${pkg.version}`);
  return 0;
}

function runSync(rootDir: string, targetArg?: string): number {
  const pkgPath = path.join(rootDir, 'package.json');
  const lockPath = path.join(rootDir, 'package-lock.json');
  const versionFilePath = path.join(rootDir, 'src', 'platform', 'version.ts');
  const landingPkgPath = path.join(rootDir, 'landing', 'package.json');
  const landingLockPath = path.join(rootDir, 'landing', 'package-lock.json');
  const landingConfigPath = path.join(rootDir, 'landing', 'src', 'config.ts');
  const modelPath = path.join(rootDir, 'data', 'models', 'phishing-gbdt-v1.json');

  const pkg = readJson<PackageJson>(pkgPath);
  const targetVersion = resolveTargetVersion(pkg.version, targetArg);

  if (pkg.version !== targetVersion) {
    pkg.version = targetVersion;
    writeJson(pkgPath, pkg);
  }

  syncJsonVersionFiles(lockPath, targetVersion, 'package-lock.json');
  syncJsonVersionFiles(landingPkgPath, targetVersion, 'landing/package.json');
  syncJsonVersionFiles(landingLockPath, targetVersion, 'landing/package-lock.json');

  if (fs.existsSync(landingConfigPath)) {
    const cfgRaw = fs.readFileSync(landingConfigPath, 'utf8');
    const updatedCfg = cfgRaw.replace(
      /(FALLBACK_VERSION\s*=\s*['"])v?\d+\.\d+\.\d+(['"])/,
      `$1v${targetVersion}$2`,
    );
    if (updatedCfg !== cfgRaw) {
      fs.writeFileSync(landingConfigPath, updatedCfg, 'utf8');
    }
  }

  if (fs.existsSync(modelPath)) {
    const model = readJson<Record<string, unknown>>(modelPath);
    if (model.version !== targetVersion) {
      model.version = targetVersion;
      fs.writeFileSync(modelPath, `${JSON.stringify(model)}\n`, 'utf8');
    }
  }

  fs.writeFileSync(versionFilePath, formatVersionFile(targetVersion), 'utf8');
  console.log(`[GuardNet Version] Synced all targets to ${targetVersion}`);
  return 0;
}

function main(): void {
  const args = process.argv.slice(2);
  if (args.includes('--check')) {
    process.exitCode = runCheck(ROOT_DIR);
    return;
  }
  const positionalArg = args.find((arg) => !arg.startsWith('-'));
  process.exitCode = runSync(ROOT_DIR, positionalArg);
}

const isMain = process.argv[1] ? path.resolve(__filename) === path.resolve(process.argv[1]) : false;

if (isMain) {
  main();
}

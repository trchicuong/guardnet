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

function runCheck(rootDir: string): number {
  const pkgPath = path.join(rootDir, 'package.json');
  const lockPath = path.join(rootDir, 'package-lock.json');
  const versionFilePath = path.join(rootDir, 'src', 'platform', 'version.ts');

  const pkg = readJson<PackageJson>(pkgPath);
  const mismatches: string[] = [];

  if (!isValidExtensionVersion(pkg.version)) {
    mismatches.push(`package.json version "${pkg.version}" is not valid X.Y.Z`);
  }

  if (fs.existsSync(lockPath)) {
    const lock = readJson<PackageLockJson>(lockPath);
    if (lock.version !== pkg.version) {
      mismatches.push(
        `package-lock.json root version (${lock.version ?? 'missing'}) !== package.json (${pkg.version})`,
      );
    }
    const rootPkg = lock.packages?.[''];
    if (rootPkg && rootPkg.version !== pkg.version) {
      mismatches.push(
        `package-lock.json packages[""].version (${rootPkg.version ?? 'missing'}) !== package.json (${pkg.version})`,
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

  const pkg = readJson<PackageJson>(pkgPath);
  const targetVersion = resolveTargetVersion(pkg.version, targetArg);

  if (pkg.version !== targetVersion) {
    pkg.version = targetVersion;
    writeJson(pkgPath, pkg);
  }

  if (fs.existsSync(lockPath)) {
    const lock = readJson<PackageLockJson>(lockPath);
    let lockChanged = false;
    if (lock.version !== targetVersion) {
      lock.version = targetVersion;
      lockChanged = true;
    }
    const rootPkg = lock.packages?.[''];
    if (rootPkg && rootPkg.version !== targetVersion) {
      rootPkg.version = targetVersion;
      lockChanged = true;
    }
    if (lockChanged) {
      writeJson(lockPath, lock);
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

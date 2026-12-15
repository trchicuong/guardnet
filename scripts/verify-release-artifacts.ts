import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as v from 'valibot';
import { BloomFilterReader } from '../src/core/detectors/bloom-format.js';
import { buildReleaseArchiveName } from '../src/platform/browser-env.js';
import { buildReleaseDownloadUrl } from '../src/platform/release-config.js';
import {
  type ThreatFeedManifest,
  ThreatFeedManifestSchema,
  UpdateManifestSchema,
} from '../src/platform/schemas.js';
import { parseSha256Sums } from '../src/platform/updater.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT = path.resolve(__dirname, '..');

const BASELINE_FEED_SOURCES = new Set(['supply-chain', 'baseline-phishing']);
const PROTECTED_SAFE_DOMAINS = [
  'safe.trchicuong.id.vn',
  'vietcombank.com.vn',
  'google.com',
  'github.com',
  'dienmayxanh.com',
  'youtube.com',
] as const;

export interface VerifyFeedOptions {
  feedDir?: string;
  minEntries?: number;
  minVnEntries?: number;
  minOnlineSources?: number;
}

export interface VerifiedFeedResult {
  manifest: ThreatFeedManifest;
  bloomBytes: number;
  onlineSourceCount: number;
}

export interface VerifyReleaseOptions {
  rootDir?: string;
  releasesDir?: string;
  expectedTag?: string;
  minEntries?: number;
  minVnEntries?: number;
  minOnlineSources?: number;
}

export interface VerifiedReleaseResult {
  version: string;
  zipName: string;
  zipBytes: number;
  zipSha256: string;
  firefoxZipName: string;
  firefoxZipBytes: number;
  firefoxZipSha256: string;
  feed: VerifiedFeedResult;
}

function resolveExistingFile(candidates: string[]): string | null {
  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      return filePath;
    }
  }
  return null;
}

export function verifyThreatFeedArtifacts(options: VerifyFeedOptions = {}): VerifiedFeedResult {
  const feedDir = path.resolve(options.feedDir ?? path.join(DEFAULT_ROOT, 'public', 'data'));
  const minEntries = options.minEntries ?? 100_000;
  const minVnEntries = options.minVnEntries ?? 1_000;
  const minOnlineSources = options.minOnlineSources ?? 4;

  const manifestPath = resolveExistingFile([
    path.join(feedDir, 'threat-feed.json'),
    path.join(feedDir, 'threat-feed-meta.json'),
  ]);
  if (!manifestPath) {
    throw new Error(`Threat feed manifest not found in ${feedDir}`);
  }

  const bloomPath = path.join(feedDir, 'bloom-v1.bin');
  if (!fs.existsSync(bloomPath)) {
    throw new Error(`Threat feed binary missing: ${bloomPath}`);
  }

  const rawManifest: unknown = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const parsed = v.safeParse(ThreatFeedManifestSchema, rawManifest);
  if (!parsed.success) {
    throw new Error(`Invalid threat feed manifest schema in ${path.basename(manifestPath)}`);
  }
  const manifest = parsed.output;

  const bloomBuf = fs.readFileSync(bloomPath);
  const actualSha = crypto.createHash('sha256').update(bloomBuf).digest('hex');
  if (actualSha.toLowerCase() !== manifest.sha256.toLowerCase()) {
    throw new Error(
      `Threat feed SHA-256 mismatch: expected ${manifest.sha256}, actual ${actualSha}`,
    );
  }

  const reader = BloomFilterReader.fromBuffer(bloomBuf);
  if (reader.bitSize !== manifest.bitSize) {
    throw new Error(
      `Threat feed bitSize mismatch: manifest=${manifest.bitSize}, binary=${reader.bitSize}`,
    );
  }
  if (reader.hashCount !== manifest.hashCount) {
    throw new Error(
      `Threat feed hashCount mismatch: manifest=${manifest.hashCount}, binary=${reader.hashCount}`,
    );
  }

  if (manifest.entryCount < minEntries) {
    throw new Error(
      `Threat feed entryCount ${manifest.entryCount} is below minimum floor ${minEntries}`,
    );
  }

  const vnCount = manifest.regionCounts?.vn ?? 0;
  if (vnCount < minVnEntries) {
    throw new Error(
      `Threat feed VN region count ${vnCount} is below minimum floor ${minVnEntries}`,
    );
  }

  const onlineSources = manifest.sources.filter((s) => !BASELINE_FEED_SOURCES.has(s));
  if (onlineSources.length < minOnlineSources) {
    throw new Error(
      `Active online feed sources (${onlineSources.length}) below minimum floor ${minOnlineSources}`,
    );
  }

  for (const safeDomain of PROTECTED_SAFE_DOMAINS) {
    if (reader.has(safeDomain)) {
      throw new Error(`Protected safe domain leaked into threat Bloom filter: ${safeDomain}`);
    }
  }

  return {
    manifest,
    bloomBytes: bloomBuf.byteLength,
    onlineSourceCount: onlineSources.length,
  };
}

export function formatFeedSummaryMarkdown(result: VerifiedFeedResult): string {
  const { manifest, bloomBytes, onlineSourceCount } = result;
  const sizeMb = (bloomBytes / (1024 * 1024)).toFixed(2);
  const vnCount = manifest.regionCounts?.vn ?? 0;
  const globalCount = manifest.regionCounts?.global ?? 0;
  const lines = [
    `### GuardNet Threat Feed \`${manifest.version}\``,
    '',
    `- **Total entries:** ${manifest.entryCount.toLocaleString('en-US')}`,
    `- **Vietnam entries:** ${vnCount.toLocaleString('en-US')}`,
    `- **Global entries:** ${globalCount.toLocaleString('en-US')}`,
    `- **Active online sources (${onlineSourceCount}):** ${manifest.sources.join(', ')}`,
    `- **Binary size:** ${sizeMb} MB (${bloomBytes} bytes)`,
    `- **SHA-256:** \`${manifest.sha256}\``,
  ];
  return `${lines.join('\n')}\n`;
}

export function verifyReleaseBundle(options: VerifyReleaseOptions = {}): VerifiedReleaseResult {
  const rootDir = path.resolve(options.rootDir ?? DEFAULT_ROOT);
  const releasesDir = path.resolve(options.releasesDir ?? path.join(rootDir, 'releases'));

  const pkgPath = path.join(rootDir, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version: string };
  const pkgVersion = pkg.version;

  if (options.expectedTag !== undefined) {
    if (!/^v\d+\.\d+\.\d+$/.test(options.expectedTag)) {
      throw new Error(
        `Release git tag "${options.expectedTag}" must match vX.Y.Z without pre-release suffixes`,
      );
    }
    const expected = `v${pkgVersion}`;
    if (options.expectedTag !== expected) {
      throw new Error(
        `Release tag "${options.expectedTag}" does not match package.json version "${expected}"`,
      );
    }
  }

  const zipName = buildReleaseArchiveName(pkgVersion, 'chrome');
  const firefoxZipName = buildReleaseArchiveName(pkgVersion, 'firefox');
  const zipPath = path.join(releasesDir, zipName);
  const firefoxZipPath = path.join(releasesDir, firefoxZipName);
  const updatePath = path.join(releasesDir, 'update.json');
  const sumsPath = path.join(releasesDir, 'SHA256SUMS.txt');

  for (const required of [zipPath, firefoxZipPath, updatePath, sumsPath]) {
    if (!fs.existsSync(required)) {
      throw new Error(`Missing release artifact: ${required}`);
    }
  }

  const rawUpdate: unknown = JSON.parse(fs.readFileSync(updatePath, 'utf8'));
  const parsedUpdate = v.safeParse(UpdateManifestSchema, rawUpdate);
  if (!parsedUpdate.success) {
    throw new Error('Invalid releases/update.json schema');
  }
  const updateManifest = parsedUpdate.output;
  if (updateManifest.latestVersion !== pkgVersion) {
    throw new Error(
      `update.json latestVersion "${updateManifest.latestVersion}" !== "${pkgVersion}"`,
    );
  }
  const expectedDownloadUrl = buildReleaseDownloadUrl(pkgVersion, zipName);
  if (updateManifest.downloadUrl !== expectedDownloadUrl) {
    throw new Error(
      `update.json downloadUrl "${updateManifest.downloadUrl}" !== "${expectedDownloadUrl}"`,
    );
  }

  const zipBuffer = fs.readFileSync(zipPath);
  const actualZipSha = crypto.createHash('sha256').update(zipBuffer).digest('hex');
  if (actualZipSha.toLowerCase() !== updateManifest.sha256.toLowerCase()) {
    throw new Error(
      `Zip SHA-256 mismatch vs update.json: expected ${updateManifest.sha256}, actual ${actualZipSha}`,
    );
  }

  const firefoxZipBuffer = fs.readFileSync(firefoxZipPath);
  const actualFirefoxZipSha = crypto.createHash('sha256').update(firefoxZipBuffer).digest('hex');

  const chromePlatform = updateManifest.platforms?.chrome;
  if (chromePlatform) {
    if (chromePlatform.downloadUrl !== expectedDownloadUrl) {
      throw new Error(
        `update.json platforms.chrome.downloadUrl "${chromePlatform.downloadUrl}" !== "${expectedDownloadUrl}"`,
      );
    }
    if (chromePlatform.sha256.toLowerCase() !== actualZipSha.toLowerCase()) {
      throw new Error(
        `Chrome zip SHA-256 mismatch vs update.json platforms.chrome: expected ${chromePlatform.sha256}, actual ${actualZipSha}`,
      );
    }
  }

  const firefoxPlatform = updateManifest.platforms?.firefox;
  if (!firefoxPlatform) {
    throw new Error('update.json is missing platforms.firefox entry');
  }
  const expectedFirefoxDownloadUrl = buildReleaseDownloadUrl(pkgVersion, firefoxZipName);
  if (firefoxPlatform.downloadUrl !== expectedFirefoxDownloadUrl) {
    throw new Error(
      `update.json platforms.firefox.downloadUrl "${firefoxPlatform.downloadUrl}" !== "${expectedFirefoxDownloadUrl}"`,
    );
  }
  if (firefoxPlatform.sha256.toLowerCase() !== actualFirefoxZipSha.toLowerCase()) {
    throw new Error(
      `Firefox zip SHA-256 mismatch vs update.json: expected ${firefoxPlatform.sha256}, actual ${actualFirefoxZipSha}`,
    );
  }

  const sumsContent = fs.readFileSync(sumsPath, 'utf8');
  const recordedSum = parseSha256Sums(sumsContent, zipName);
  if (!recordedSum || recordedSum.toLowerCase() !== actualZipSha.toLowerCase()) {
    throw new Error(
      `SHA256SUMS.txt mismatch for ${zipName}: expected ${actualZipSha}, got ${recordedSum ?? 'missing'}`,
    );
  }
  const recordedFirefoxSum = parseSha256Sums(sumsContent, firefoxZipName);
  if (
    !recordedFirefoxSum ||
    recordedFirefoxSum.toLowerCase() !== actualFirefoxZipSha.toLowerCase()
  ) {
    throw new Error(
      `SHA256SUMS.txt mismatch for ${firefoxZipName}: expected ${actualFirefoxZipSha}, got ${recordedFirefoxSum ?? 'missing'}`,
    );
  }

  const builtChromeManifestPath = path.join(rootDir, '.output', 'chrome-mv3', 'manifest.json');
  if (fs.existsSync(builtChromeManifestPath)) {
    const builtManifest = JSON.parse(fs.readFileSync(builtChromeManifestPath, 'utf8')) as {
      manifest_version?: number;
      version?: string;
      minimum_chrome_version?: string;
      browser_specific_settings?: unknown;
    };
    if (builtManifest.manifest_version !== 3) {
      throw new Error(
        `Built Chrome manifest_version must be 3, got ${builtManifest.manifest_version}`,
      );
    }
    if (builtManifest.version !== pkgVersion) {
      throw new Error(
        `Built Chrome manifest.json version "${builtManifest.version ?? 'missing'}" !== "${pkgVersion}"`,
      );
    }
    if (!builtManifest.minimum_chrome_version) {
      throw new Error('Built Chrome manifest.json must define minimum_chrome_version');
    }
    if (builtManifest.browser_specific_settings !== undefined) {
      throw new Error('Built Chrome manifest.json must not include browser_specific_settings');
    }
  }

  const builtFirefoxManifestPath = path.join(rootDir, '.output', 'firefox-mv3', 'manifest.json');
  if (fs.existsSync(builtFirefoxManifestPath)) {
    const builtFirefox = JSON.parse(fs.readFileSync(builtFirefoxManifestPath, 'utf8')) as {
      manifest_version?: number;
      version?: string;
      minimum_chrome_version?: string;
      permissions?: string[];
      background?: { scripts?: string[] };
      browser_specific_settings?: {
        gecko?: {
          id?: string;
          strict_min_version?: string;
          data_collection_permissions?: { required?: string[] };
        };
      };
    };
    if (builtFirefox.manifest_version !== 3) {
      throw new Error(
        `Built Firefox manifest_version must be 3, got ${builtFirefox.manifest_version}`,
      );
    }
    if (builtFirefox.version !== pkgVersion) {
      throw new Error(
        `Built Firefox manifest.json version "${builtFirefox.version ?? 'missing'}" !== "${pkgVersion}"`,
      );
    }
    if (builtFirefox.minimum_chrome_version !== undefined) {
      throw new Error('Built Firefox manifest.json must not include minimum_chrome_version');
    }
    if (builtFirefox.permissions?.includes('declarativeNetRequestFeedback')) {
      throw new Error('Built Firefox manifest.json must not include declarativeNetRequestFeedback');
    }
    const gecko = builtFirefox.browser_specific_settings?.gecko;
    if (gecko?.id !== 'guardnet@trchicuong.id.vn') {
      throw new Error(
        `Built Firefox manifest.json gecko.id mismatch: got "${gecko?.id ?? 'missing'}"`,
      );
    }
    if (!gecko?.strict_min_version) {
      throw new Error('Built Firefox manifest.json must define gecko.strict_min_version');
    }
    if (!gecko.data_collection_permissions?.required?.includes('none')) {
      throw new Error(
        'Built Firefox manifest.json must declare gecko.data_collection_permissions.required: ["none"]',
      );
    }
    if (
      !Array.isArray(builtFirefox.background?.scripts) ||
      builtFirefox.background.scripts.length === 0
    ) {
      throw new Error('Built Firefox MV3 manifest.json must define background.scripts');
    }
  }

  const feed = verifyThreatFeedArtifacts({
    feedDir: releasesDir,
    minEntries: options.minEntries,
    minVnEntries: options.minVnEntries,
    minOnlineSources: options.minOnlineSources,
  });

  return {
    version: pkgVersion,
    zipName,
    zipBytes: zipBuffer.byteLength,
    zipSha256: actualZipSha,
    firefoxZipName,
    firefoxZipBytes: firefoxZipBuffer.byteLength,
    firefoxZipSha256: actualFirefoxZipSha,
    feed,
  };
}

function getArgValue(args: string[], prefix: string): string | undefined {
  const hit = args.find((a) => a.startsWith(`${prefix}=`));
  return hit ? hit.slice(prefix.length + 1) : undefined;
}

function getIntArg(args: string[], prefix: string): number | undefined {
  const raw = getArgValue(args, prefix);
  if (raw === undefined) return undefined;
  const num = Number.parseInt(raw, 10);
  if (!Number.isFinite(num) || num < 0) {
    throw new Error(`Invalid numeric flag ${prefix}=${raw}`);
  }
  return num;
}

function main(): void {
  const args = process.argv.slice(2);
  const mode = getArgValue(args, '--mode') ?? 'release';
  const summaryFile = getArgValue(args, '--summary-file');
  const minEntries = getIntArg(args, '--min-entries');
  const minVnEntries = getIntArg(args, '--min-vn');
  const minOnlineSources = getIntArg(args, '--min-sources');

  let feedResult: VerifiedFeedResult;
  if (mode === 'feed') {
    const feedDir = getArgValue(args, '--feed-dir');
    feedResult = verifyThreatFeedArtifacts({
      feedDir,
      minEntries,
      minVnEntries,
      minOnlineSources,
    });
    console.log(
      `[GuardNet Verify] Threat feed OK: ${feedResult.manifest.version} (${feedResult.manifest.entryCount} entries, vn=${feedResult.manifest.regionCounts?.vn ?? 0}, sources=${feedResult.onlineSourceCount}, sha256=${feedResult.manifest.sha256.slice(0, 12)}...)`,
    );
  } else if (mode === 'release') {
    const releasesDir = getArgValue(args, '--releases-dir');
    const expectedTag = getArgValue(args, '--expected-tag');
    const rel = verifyReleaseBundle({
      releasesDir,
      expectedTag,
      minEntries,
      minVnEntries,
      minOnlineSources,
    });
    feedResult = rel.feed;
    console.log(
      `[GuardNet Verify] Release bundles OK: ${rel.zipName} (${rel.zipBytes} bytes, sha256=${rel.zipSha256.slice(0, 12)}...) & ${rel.firefoxZipName} (${rel.firefoxZipBytes} bytes, sha256=${rel.firefoxZipSha256.slice(0, 12)}...), feed=${feedResult.manifest.entryCount} entries`,
    );
  } else {
    throw new Error(`Unknown --mode="${mode}". Expected "feed" or "release".`);
  }

  const summaryMd = formatFeedSummaryMarkdown(feedResult);
  if (summaryFile) {
    const resolvedSummary = path.resolve(summaryFile);
    fs.mkdirSync(path.dirname(resolvedSummary), { recursive: true });
    fs.writeFileSync(resolvedSummary, summaryMd, 'utf8');
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n${summaryMd}`, 'utf8');
  }
}

const isMain = process.argv[1] ? path.resolve(__filename) === path.resolve(process.argv[1]) : false;
if (isMain) {
  try {
    main();
  } catch (err) {
    console.error('[GuardNet Verify] Failed:', err instanceof Error ? err.message : err);
    process.exit(1);
  }
}

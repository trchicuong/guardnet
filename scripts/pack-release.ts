import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import archiver from 'archiver';
import { type BrowserTarget, buildReleaseArchiveName } from '../src/platform/browser-env.js';
import { buildReleaseDownloadUrl, THREAT_FEED_BLOOM_URL } from '../src/platform/release-config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

async function packDirectoryToZip(sourceDir: string, zipPath: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const output = fs.createWriteStream(zipPath);
    const archive = archiver('zip', { zlib: { level: 9 } });

    output.on('close', () => resolve());
    output.on('error', reject);
    archive.on('error', reject);

    archive.pipe(output);
    archive.directory(sourceDir, false);
    void archive.finalize();
  });
}

async function main(): Promise<void> {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
    version: string;
  };

  const targets: Array<{
    id: BrowserTarget;
    buildDir: string;
    zipName: string;
  }> = [
    {
      id: 'chrome',
      buildDir: path.join(ROOT, '.output', 'chrome-mv3'),
      zipName: buildReleaseArchiveName(pkg.version, 'chrome'),
    },
    {
      id: 'firefox',
      buildDir: path.join(ROOT, '.output', 'firefox-mv3'),
      zipName: buildReleaseArchiveName(pkg.version, 'firefox'),
    },
  ];

  for (const target of targets) {
    if (!fs.existsSync(target.buildDir)) {
      throw new Error(
        `Build output ${path.relative(ROOT, target.buildDir)} not found. Run "npm run build" first.`,
      );
    }
  }

  const releasesDir = path.join(ROOT, 'releases');
  fs.mkdirSync(releasesDir, { recursive: true });

  const packed: Record<
    BrowserTarget,
    { zipName: string; bytes: number; sha256: string; downloadUrl: string }
  > = {} as Record<
    BrowserTarget,
    { zipName: string; bytes: number; sha256: string; downloadUrl: string }
  >;

  for (const target of targets) {
    const zipPath = path.join(releasesDir, target.zipName);
    await packDirectoryToZip(target.buildDir, zipPath);
    const zipBuffer = fs.readFileSync(zipPath);
    const sha256 = crypto.createHash('sha256').update(zipBuffer).digest('hex');
    packed[target.id] = {
      zipName: target.zipName,
      bytes: zipBuffer.byteLength,
      sha256,
      downloadUrl: buildReleaseDownloadUrl(pkg.version, target.zipName),
    };
  }

  const updateManifest = {
    latestVersion: pkg.version,
    downloadUrl: packed.chrome.downloadUrl,
    sha256: packed.chrome.sha256,
    releaseNotes: `GuardNet v${pkg.version} release`,
    publishedAt: new Date().toISOString(),
    platforms: {
      chrome: {
        downloadUrl: packed.chrome.downloadUrl,
        sha256: packed.chrome.sha256,
      },
      firefox: {
        downloadUrl: packed.firefox.downloadUrl,
        sha256: packed.firefox.sha256,
      },
    },
  };

  fs.writeFileSync(
    path.join(releasesDir, 'update.json'),
    `${JSON.stringify(updateManifest, null, 2)}\n`,
  );
  fs.writeFileSync(
    path.join(releasesDir, 'SHA256SUMS.txt'),
    `${packed.chrome.sha256}  ${packed.chrome.zipName}\n${packed.firefox.sha256}  ${packed.firefox.zipName}\n`,
  );

  // Copy compiled threat-feed artifacts for upload convenience
  const feedMetaSrc = path.join(ROOT, 'public', 'data', 'threat-feed-meta.json');
  const bloomSrc = path.join(ROOT, 'public', 'data', 'bloom-v1.bin');
  if (fs.existsSync(feedMetaSrc) && fs.existsSync(bloomSrc)) {
    const meta = JSON.parse(fs.readFileSync(feedMetaSrc, 'utf8')) as Record<string, unknown>;
    meta.bloomUrl = meta.bloomUrl ?? THREAT_FEED_BLOOM_URL;
    fs.writeFileSync(
      path.join(releasesDir, 'threat-feed.json'),
      `${JSON.stringify(meta, null, 2)}\n`,
    );
    fs.copyFileSync(bloomSrc, path.join(releasesDir, 'bloom-v1.bin'));
  }

  console.log(
    `[GuardNet] Packed ${packed.chrome.zipName} (${packed.chrome.bytes} bytes, sha256=${packed.chrome.sha256}) & ${packed.firefox.zipName} (${packed.firefox.bytes} bytes, sha256=${packed.firefox.sha256}) -> releases/`,
  );
}

main().catch((err) => {
  console.error('[GuardNet] Release packaging failed:', err);
  process.exit(1);
});

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import archiver from 'archiver';
import { buildReleaseDownloadUrl, THREAT_FEED_BLOOM_URL } from '../src/platform/release-config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

async function main(): Promise<void> {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
    version: string;
  };
  const buildDir = path.join(ROOT, '.output', 'chrome-mv3');
  if (!fs.existsSync(buildDir)) {
    throw new Error('Build output .output/chrome-mv3 not found. Run "npm run build" first.');
  }

  const releasesDir = path.join(ROOT, 'releases');
  fs.mkdirSync(releasesDir, { recursive: true });

  const zipName = `GuardNet-v${pkg.version}.zip`;
  const zipPath = path.join(releasesDir, zipName);

  await new Promise<void>((resolve, reject) => {
    const output = fs.createWriteStream(zipPath);
    const archive = archiver('zip', { zlib: { level: 9 } });

    output.on('close', () => resolve());
    output.on('error', reject);
    archive.on('error', reject);

    archive.pipe(output);
    archive.directory(buildDir, false);
    void archive.finalize();
  });

  const zipBuffer = fs.readFileSync(zipPath);
  const sha256 = crypto.createHash('sha256').update(zipBuffer).digest('hex');

  const updateManifest = {
    latestVersion: pkg.version,
    downloadUrl: buildReleaseDownloadUrl(pkg.version, zipName),
    sha256,
    releaseNotes: `GuardNet v${pkg.version} release`,
    publishedAt: new Date().toISOString(),
  };

  fs.writeFileSync(
    path.join(releasesDir, 'update.json'),
    `${JSON.stringify(updateManifest, null, 2)}\n`,
  );
  fs.writeFileSync(path.join(releasesDir, 'SHA256SUMS.txt'), `${sha256}  ${zipName}\n`);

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
    `[GuardNet] Packed ${zipName} (${zipBuffer.byteLength} bytes, sha256=${sha256}) -> releases/`,
  );
}

main().catch((err) => {
  console.error('[GuardNet] Release packaging failed:', err);
  process.exit(1);
});

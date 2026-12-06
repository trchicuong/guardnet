import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createWriteStream } from 'fs';
import archiver from 'archiver';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const packageJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const version = packageJson.version;

// Create timestamp (Unix timestamp in milliseconds)
const timestamp = Date.now(); // Example: 1761757200000

// Output file name
const outputFileName = `SecurityGuardian-v${version}-${timestamp}.zip`;
const outputPath = path.join(rootDir, outputFileName);

// Check if dist folder exists
if (!fs.existsSync(distDir)) {
  console.error('❌ Error: dist/ folder not found!');
  console.error('   Please run "npm run build" first.');
  process.exit(1);
}

// Create write stream
const output = createWriteStream(outputPath);
const archive = archiver('zip', {
  zlib: { level: 9 }, // Maximum compression
});

// Listen for completion
output.on('close', () => {
  const sizeInMB = (archive.pointer() / 1024 / 1024).toFixed(2);
  console.log(`\n✅ Release package created successfully!`);
  console.log(`📦 File: ${outputFileName}`);
  console.log(`📊 Size: ${sizeInMB} MB (${archive.pointer()} bytes)`);
  console.log(`\n📁 Package contents:`);
  console.log(`   ✓ dist/ (built extension)`);
  console.log(`   ✓ HUONGDAN.txt (Vietnamese guide)`);
  console.log(`   ✓ INSTALLATION.txt (English guide)`);
  console.log(`\n🎉 Ready to distribute!`);
});

// Handle errors
archive.on('error', (err) => {
  console.error('❌ Error creating package:', err.message);
  throw err;
});

// Pipe archive to output file
archive.pipe(output);

// Add files
console.log('📦 Creating release package...');
console.log(`   Version: ${version}`);
console.log(`   Timestamp: ${timestamp}`);
console.log('');

// Add dist directory
console.log('   Adding dist/...');
archive.directory(distDir, 'dist');

// Add instruction files
const huongdanPath = path.join(rootDir, 'HUONGDAN.txt');
const installationPath = path.join(rootDir, 'INSTALLATION.txt');

if (fs.existsSync(huongdanPath)) {
  console.log('   Adding HUONGDAN.txt...');
  archive.file(huongdanPath, { name: 'HUONGDAN.txt' });
} else {
  console.warn('   ⚠️  Warning: HUONGDAN.txt not found, skipping...');
}

if (fs.existsSync(installationPath)) {
  console.log('   Adding INSTALLATION.txt...');
  archive.file(installationPath, { name: 'INSTALLATION.txt' });
} else {
  console.warn('   ⚠️  Warning: INSTALLATION.txt not found, skipping...');
}

// Finalize the archive
archive.finalize();

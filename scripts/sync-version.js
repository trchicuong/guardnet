#!/usr/bin/env node
/**
 * Sync version from manifest.json to package.json
 * This ensures manifest.json is the single source of truth for version number
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Read manifest.json
const manifestPath = path.join(__dirname, '..', 'public', 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const version = manifest.version;

// Read package.json
const packagePath = path.join(__dirname, '..', 'package.json');
const packageJson = JSON.parse(fs.readFileSync(packagePath, 'utf8'));

// Update version if different
if (packageJson.version !== version) {
  packageJson.version = version;
  fs.writeFileSync(packagePath, JSON.stringify(packageJson, null, 2) + '\n', 'utf8');
  console.log(`✅ Version synced: ${version}`);
  console.log(`   manifest.json → package.json`);
} else {
  console.log(`✓ Version already in sync: ${version}`);
}

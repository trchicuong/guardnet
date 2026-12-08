# Contributing to GuardNet

Thank you for helping make open-source browser security safer and more transparent.

## Repository Layout & Branch Conventions

- **`main`**: Extension source (`src/`), declarative rulesets (`data/rulesets/`), ML model (`data/models/`), build/training scripts (`scripts/`), and unit/E2E tests (`tests/`).
- **`page`**: Standalone landing page source deployed to Netlify.

Open pull requests against `main` for extension changes or `page` for website updates.

## Architecture & Philosophy

1. **Zero Hardcoded Magic**: Put tunable detector lists, thresholds, and protection profiles in `data/rulesets/` (`detector-lists.json`, `scoring-policy.json`, `brands.json`, `categories.json`, `popular-domains.json`, `trusted-domains.json`) rather than scattering constants across TypeScript files.
2. **Clean Layer Boundaries**:
   - `src/core/` must remain 100% pure TypeScript with zero DOM, `window`, or `chrome.*` API dependencies.
   - `src/background/` holds modular Service Worker concerns (`engine-loader.ts`, `navigation-guard.ts`, `download-monitor.ts`, `rpc-handlers.ts`).
   - `src/platform/` manages MV3 storage mutexes, DNR reconciliation, feed sync, schemas, and updater logic.
   - `src/ui/` follows GuardNet's **Petrol-Teal + Emerald** brand design system synchronized with `landing/` (self-hosted `Be Vietnam Pro`, zero emojis, accessible contrast in Light & Dark modes).
3. **Bilingual Parity & Zero Emojis**: Keep `src/ui/i18n/en.ts` and `src/ui/i18n/vi.ts` structurally identical with properly accented Vietnamese and zero emojis anywhere in `src/`.

## Adding or Tuning Rulesets

- **New Brands**: Add entries to `data/rulesets/brands.json` (set `"ubiquitous": true` for major consumer/payment brands mentioned routinely across third-party sites).
- **Detector Lists & Context Exclusions**: Edit `data/rulesets/detector-lists.json`.
- **Threat Feed Sources**: Add or configure Vietnamese and global OSINT feeds in `data/rulesets/threat-feed-sources.json`, then run `npm run build:feeds -- --online`.
- **Sensitivity Profiles & Thresholds**: Tune `balanced`, `family`, or `strict` presets in `data/rulesets/scoring-policy.json`.
- **Two-Audience Copywriting Standard**: Keep end-user copy (`src/ui/i18n/en.ts`, `src/ui/i18n/vi.ts`, `src/ui/i18n/signal-messages.ts`, and `landing/src/i18n.ts`) plain, approachable, and free of developer jargon; reserve technical terminology (`eTLD+1`, `MV3 DNR`, `PBKDF2`, `BFCache`, `GBDT`) for code comments and developer documentation (`README.md`, `SECURITY.md`, `CONTRIBUTING.md`).

## Verification Checklist

Run the full verification suite before submitting a pull request:

```bash
npm run build:feeds
npm run version:check
npm run type-check
npm run lint
npm test
npm run build
npm run test:e2e
```

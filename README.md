# GuardNet v2.3

**GuardNet** is an open-source, 100% local-first Manifest V3 browser extension protecting against phishing, impersonation scams, dangerous scripts, runtime credential exfiltration, and malicious downloads without sending your browsing history to external servers.

---

## Architecture & Key Capabilities

- **Configurable Protection Profiles (`Balanced`, `Family`, `High Security`)**: Declarative JSON presets in `data/rulesets/scoring-policy.json` tailor detection sensitivity for everyday users, children/shared family PCs, or high-security workflows, with persisted `settings.applyFamilyCategories` control via `updateFamilyCategoriesPreset`.
- **Zero-Trust L0 Policy Gate & Local Reputation Prior**: Exact `eTLD+1` / subdomain boundary matching via `tldts` (prevents `paypal.com.evil.tk` whitelist bypasses), 15-minute hostname session bypasses, custom blocklists/keywords, and a compiled local popularity reputation Bloom filter (`reputation-v1.bin`).
- **L1 2-Tier Local Bloom Filter (`GNBF` v1, 865k+ VN & Global Indicators)**: 128-bit MurmurHash3 Bloom Filter compiled from 10 live Vietnamese and global feeds configured in `data/rulesets/threat-feed-sources.json` (VN Badsite Filter, ChongLuaDao Blocklist, OpenPhish, URLhaus Online, Phishing Filter, Phishing.Army, HaGeZi TIF Mini, CERT.PL, Phishing.Database, PhishDestroy) plus supply-chain advisories, verified via SHA-256 from GitHub Releases (`threat-feed-latest`). Uses 2-tier host/path matching and automatic bundled-vs-synced freshness arbitration (`loadActiveBloomFilter`) while offline `prebuild` preserves populated online Bloom artifacts.
- **L2 URL, IDN, Redirect-Chain & Shared-Hosting Defense**: RFC 3492 Punycode decoder, UTS #39 confusable script skeleton homograph detector, length-calibrated Damerau-Levenshtein typosquatting analyzer, Abused Free-Hosting / PaaS / Tunnel Guard (`abused-hosting.json`), URL-shortener and multi-hop redirect-chain tracker, OAuth-aware open-redirect trap check, and executable/APK path guard.
- **L3 DOM, Content & Brand Intelligence (85+ Brands)**: Memoized `O(N+Z)` Aho-Corasick scanning over zero-width stripped + spaced-letter de-obfuscated text, OAuth/commercial/editorial-aware impersonation shield, standalone non-`<form>` password input detection, cross-origin brand favicon check, visibility-aware form/overlay guards, SPA & BFCache (`pageshow`) rescanning, and 8 smart categories with protective-context suppression.
- **L4 On-Device GBDT Classifier & Corroboration-Gated Scoring**: Compact 40-tree Gradient Boosted Decision Tree model evaluating 26 URL, hosting, redirect, DOM, favicon, dead-link, runtime-ref, brand, and content signals directly in the Service Worker, paired with profile-aware corroboration gating.
- **L5 MV3 DNR Exfiltration Defense, ClickFix Guard & Download Guard**:
  - **Zero-CSP-Error Exfiltration Blocking**: Blocks `api.telegram.org/bot*`, Discord webhooks, and anonymous dropboxes natively via MV3 Declarative Net Request (`exfil_sinks.json`) + passive `ISOLATED`-world telemetry, avoiding `MAIN`-world `fetch`/`XHR` monkey-patching.
  - **ClickFix / Fake CAPTCHA Clipboard Guard**: Blocks hidden shell/LOLBin command injection (`powershell -enc`, `mshta`, `cmd /c`, `curl | bash`, `certutil`) into the clipboard when not copied from user-selected text.
  - **Real-Time Download Guard (`chrome.downloads.onCreated`)**: Detects and auto-pauses disguised double-extension executables (`*.pdf.exe`, `*.docx.scr`) and high-risk `.apk`/`.exe`/`.msi`/`.lnk`/`.iso` downloads from untrusted or abused-hosting origins.
- **Safe Navigation & BFCache Resilience**: Phase-aware "Go Back to Safety" navigation backed by `chrome.storage.session` (`guardnet_tab_last_committed`) jumps cleanly past Phase 2 blocked entries back to the user's previous safe page or search results.
- **Brand-Aligned Bilingual UI (EN / VI)**: Self-hosted offline `Be Vietnam Pro` typography and Petrol-Teal + Emerald theme synchronized with the GuardNet landing page, written in accessible everyday language across Popup, Options (with paginated Activity Log), Blocked interstitial, and Shadow-DOM warning banner.
- **Hardened Cryptographic PIN Lock**: Web Crypto `PBKDF2-HMAC-SHA256` (`210,000` iterations), mutex-serialized verification (`verifyPin`, `changePin`, `recoverPinWithCode`) with exponential lockout backoff, `assertTrustedExtensionSender` caller verification, `TRUSTED_CONTEXTS` session storage isolation, fail-closed checks, and non-bypassable `assertPinRequiredAlways` guards enforced in the Service Worker.

---

## Repository Branch Workflow

This repository uses two dedicated branches:

- `main`: Full Manifest V3 extension source code, declarative rulesets, threat feed builder, benchmark & E2E tests, and GitHub Actions workflows (`ci.yml`, `release.yml`, `sync-threat-feed.yml`).
- `page`: Standalone Vite + TypeScript landing page deployed on Netlify, dynamically linked to the latest archive and SHA-256 checksum on GitHub Releases.

---

## Local Development & Verification

```bash
npm install
npx tsx scripts/generate-baseline-model.ts  # Retrains the deterministic 40-tree / 26-feature GBDT model
npm run build:feeds -- --online         # Compiles 10 VN + Global threat feeds into bloom-v1.bin
npm run build:feeds                          # Compiles reputation-v1.bin & DNR rulesets (preserves online bloom-v1.bin)
npm run version:check                        # Verifies version parity across package.json, lockfiles, version.ts, landing & GBDT model
npm run type-check                           # Strict TypeScript check
npm run lint                                 # Biome lint & format check
npm test                                     # Vitest unit, regression, i18n-sync & v1-vs-v2 benchmarks
npm run build                                # Production MV3 build for Chrome (.output/chrome-mv3) & Firefox (.output/firefox-mv3)
npm run build:chrome                         # Production WXT MV3 build for Chromium only (.output/chrome-mv3)
npm run build:firefox                        # Production WXT MV3 build for Firefox only (.output/firefox-mv3)
npm run dev:firefox                          # Launch WXT MV3 dev mode in Firefox
npm run test:e2e                             # Playwright Chromium MV3 end-to-end suite
npm run pack                                 # Builds both platforms and packages releases/GuardNet-v<ver>.zip, GuardNet-firefox-v<ver>.zip, update.json, SHA256SUMS.txt
```

To install locally in Chrome/Edge/Cốc Cốc/Brave/Arc:

1. Run `npm run build` (or `npm run build:chrome`, or download and unzip `GuardNet-v<ver>.zip` from GitHub Releases).
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `.output/chrome-mv3` (or the extracted release directory).

To install locally in Firefox (140+):

1. Run `npm run build` (or `npm run build:firefox`, or download `GuardNet-firefox-v<ver>.zip` from GitHub Releases).
2. Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on...**, and select `.output/firefox-mv3/manifest.json` (or the `GuardNet-firefox-v<ver>.zip` archive).

---

## Disclaimer & License

GuardNet is provided as a local-first defensive tool on an "as-is" basis under the [MIT License](LICENSE). Automated phishing and content heuristics may occasionally flag unfamiliar websites; users retain full control via Whitelist, 15-minute temporary bypasses, and custom rules.

# GuardNet v2.2

**GuardNet** is an open-source, 100% local-first Manifest V3 browser extension protecting against phishing, impersonation scams, dangerous scripts, runtime credential exfiltration, and malicious downloads without sending your browsing history to external servers.

---

## Architecture & Key Capabilities

- **Zero-Trust L0 Policy Gate & Local Reputation Prior**: Exact `eTLD+1` / subdomain boundary matching via `tldts` (prevents `paypal.com.evil.tk` whitelist bypasses), 15-minute hostname session bypasses, custom blocklists/keywords, and a compiled local popularity reputation Bloom filter (`reputation-v1.bin`, built from curated global and Vietnamese legitimate domains excluding shared hosting) that lowers false positives without creating blind spots.
- **L1 2-Tier Local Bloom Filter (`GNBF` v1)**: 128-bit MurmurHash3 Bloom Filter compiled from OpenPhish, URLhaus (Malware-Filter), Phishing Filter, Phishing.Army, HaGeZi TIF Mini, and supply-chain advisories, verified via SHA-256 from GitHub Releases (`threat-feed-latest`). Uses 2-tier host/path matching so threats hosted on shared platforms (`pages.dev`, `github.io`, `sites.google.com`, etc.) are blocked precisely without collateral-blocking unrelated sites.
- **L2 URL, IDN, Redirect-Chain & Shared-Hosting Defense**: RFC 3492 Punycode decoder, UTS #39 confusable script skeleton homograph detector, tenant-aware Damerau-Levenshtein typosquatting analyzer (evaluates tenant subdomains on shared hosting while sparing benign portfolios), Abused Free-Hosting / PaaS / Tunnel Guard (`abused-hosting.json`), URL-shortener and multi-hop redirect-chain tracker, open-redirect trap check, and executable/APK path guard.
- **L3 DOM, Content & Expanded Brand Intelligence (85+ Brands)**: Single-pass `O(N+Z)` Aho-Corasick scanning over zero-width stripped + spaced-letter de-obfuscated text (`p.o.r.n`, `c.a.s.i.n.o`, `s\u200Bex`, `l.ô đ.ề`), OAuth-aware brand impersonation shield covering 85+ global & Vietnamese banks, wallets, crypto, telcos, and gov portals, cross-origin brand favicon check, dead-link clone heuristic (`>= 70%` dead links on login forms), inline exfil-sink & ClickFix lure scanning, `eTLD+1`-scoped external link analysis, CSRF-safe and infra-iframe-aware form/overlay guards, SPA dynamic form observer (`onHistoryStateUpdated` + `MutationObserver`), and 8 smart categories with editorial/academic suppression.
- **L4 On-Device GBDT Classifier (v2.2.0) & Corroboration-Gated Scoring**: Compact 40-tree Gradient Boosted Decision Tree model evaluating 26 URL, hosting, redirect, DOM, favicon, dead-link, runtime-ref, brand, and content signals directly in the Service Worker (trained with feature subsampling and L2 regularization), paired with corroboration-gated scoring that caps uncorroborated weak contextual signals at `<= 30` risk.
- **L5 Runtime Behavioral Guard (`MAIN` World) & Real-Time Download Guard**:
  - **Zero-Hour Credential Exfiltration Blocker**: Intercepts `fetch`, `XMLHttpRequest`, `navigator.sendBeacon`, and form `submit` attempts on pages with password/OTP fields that exfiltrate credentials to Telegram Bot API (`api.telegram.org/bot...`), Discord Webhooks, or anonymous webhook dropboxes.
  - **ClickFix / Fake CAPTCHA Clipboard Guard**: Blocks hidden shell/LOLBin command injection (`powershell -enc`, `mshta`, `cmd /c`, `curl | bash`, `certutil`) into the clipboard when not copied from user-selected text.
  - **Real-Time Download Guard (`chrome.downloads.onCreated`)**: Detects and auto-pauses disguised double-extension executables (`*.pdf.exe`, `*.docx.scr`) and high-risk `.apk`/`.exe`/`.msi`/`.lnk`/`.iso` downloads from untrusted or abused-hosting origins while exempting verified local `blob:` updates and trusted/popular sources.
- **Deterministic Full-DOM Rescan & Monotonic Tab State**: Rescanning captures a fresh live DOM snapshot and runs full Phase 2 analysis, while a monotonic state guard ensures `url_only` Phase 1 scans never overwrite `full_dom` results for the same URL (and the Popup transparently indicates `URL check only` when DOM inspection is unavailable).
- **MV3 Declarative Net Request (DNR)**: Priority-tiered static + dynamic rules (`malware_miners = 10`, whitelist `allow = 5`, `trackers = 2`, `ads = 1`) so whitelisted sites exempt trackers and ads while keeping `polyfill.io` and crypto miners blocked.
- **Cryptographic PIN Lock & Live Bilingual UI (EN / VI)**: Web Crypto `PBKDF2-HMAC-SHA256` (`210,000` iterations), exponential lockout backoff, single-use 16-character recovery codes enforced strictly in the Service Worker, and live-synchronized English / Vietnamese UI across Popup, Options, Blocked page, Shadow-DOM warning banner, Activity Log, and download/update notifications.

---

## Repository Branch Workflow

This repository uses two dedicated branches:

- `main`: Full Manifest V3 extension source code, threat feed builder, benchmark & E2E tests, and GitHub Actions workflows (`ci.yml`, `release.yml`, `sync-threat-feed.yml`).
- `page`: Standalone Vite + TypeScript landing page deployed on Netlify, dynamically linked to the latest archive and SHA-256 checksum on GitHub Releases.

---

## Local Development & Verification

```bash
npm install
npx tsx scripts/generate-baseline-model.ts  # Retrains the deterministic 40-tree / 26-feature GBDT model
npm run build:feeds                          # Compiles bloom-v1.bin, reputation-v1.bin & tiered DNR rulesets
npm run version:check                        # Verifies version parity across package.json, lockfile & version.ts
npm run type-check                           # Strict TypeScript check
npm run lint                                 # Biome lint & format check
npm test                                     # Vitest unit, runtime/download, i18n-sync & v1-vs-v2 benchmarks
npm run build                                # Production WXT MV3 build (.output/chrome-mv3)
npm run test:e2e                             # Playwright Chromium MV3 end-to-end suite
npm run pack                                 # Packages releases/GuardNet-v<ver>.zip, update.json, SHA256SUMS.txt
```

To install locally in Chrome/Edge/Brave:

1. Run `npm run build` (or download and unzip the latest release from GitHub Releases).
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `.output/chrome-mv3` (or the extracted release directory).

---

## License

Released under the [MIT License](LICENSE).

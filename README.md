# GuardNet v2.0

**GuardNet** is an open-source, 100% local-first Manifest V3 browser extension protecting against phishing, impersonation scams, dangerous scripts, and unwanted web categories without sending your browsing history to external servers.

---

## Architecture & Key Capabilities

- **Zero-Trust L0 Policy Gate**: Exact `eTLD+1` / subdomain boundary matching via `tldts` (prevents `paypal.com.evil.tk` whitelist bypasses), 15-minute hostname session bypasses, and custom blocklists/keywords.
- **L1 Binary Local Bloom Filter (`GNBF` v1)**: 128-bit MurmurHash3 Bloom Filter compiled from OpenPhish, URLHaus, ChongLuaDao, and supply-chain advisories, verified via SHA-256 from GitHub Releases (`threat-feed-latest`).
- **L2 URL, IDN & Brand Typo Defense**: RFC 3492 Punycode decoder, UTS #39 confusable script skeleton homograph detector, Damerau-Levenshtein typosquatting analyzer, open-redirect trap check, and executable/APK download guard.
- **L3 DOM, Content & Category Intelligence**: Single-pass `O(N+Z)` Aho-Corasick scanning over zero-width stripped + spaced-letter de-obfuscated text (`p.o.r.n`, `c.a.s.i.n.o`, `s\u200Bex`, `l.ô đ.ề`), cross-origin/hidden/fullscreen login overlay detection, and 8 smart categories with editorial/academic false-positive suppression.
- **L4 On-Device GBDT Classifier**: Compact 32-tree Gradient Boosted Decision Tree model evaluating 19 structural, brand, and content signals directly in the Service Worker.
- **MV3 Declarative Net Request (DNR)**: Priority-tiered static + dynamic rules keeping `polyfill.io` and crypto miners blocked even on whitelisted sites.
- **Cryptographic PIN Lock**: Web Crypto `PBKDF2-HMAC-SHA256` (`210,000` iterations), exponential lockout backoff, and single-use 16-character recovery codes enforced strictly in the Service Worker.

---

## Repository Branch Workflow

This repository uses two dedicated branches:

- `main`: Full Manifest V3 extension source code, threat feed builder, benchmark & E2E tests, and GitHub Actions workflows (`ci.yml`, `release.yml`, `sync-threat-feed.yml`).
- `page`: Standalone Vite + TypeScript landing page deployed on Netlify, dynamically linked to the latest archive and SHA-256 checksum on GitHub Releases.

---

## Local Development & Verification

```bash
npm install
npm run build:feeds   # Compiles local Bloom Filter & DNR rulesets
npm run type-check    # Strict TypeScript check
npm run lint          # Biome lint & format check
npm test              # Vitest unit & v1-vs-v2 benchmark suites
npm run build         # Production WXT MV3 build (.output/chrome-mv3)
npm run test:e2e      # Playwright Chromium MV3 end-to-end suite
npm run pack          # Packages releases/GuardNet-v<ver>.zip, update.json, SHA256SUMS.txt
```

To install locally in Chrome/Edge/Brave:

1. Run `npm run build` (or download and unzip the latest release from GitHub Releases).
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `.output/chrome-mv3` (or the extracted release directory).

---

## License

Released under the [MIT License](LICENSE).

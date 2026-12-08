# Security Policy

## Supported Versions

Only the latest release on the `main` branch (`2.3.x`) receives active security updates, GBDT baseline refreshes, and threat feed syncs.

## Privacy & Local-First Guarantee

- GuardNet performs URL, DOM, content, Bloom Filter, and GBDT ML analysis 100% locally in the browser.
- Browsing history, form fields, and visited URLs are never transmitted to any remote server.
- UI fonts (`Be Vietnam Pro` `.woff2` subsets) are bundled locally inside the extension package — zero external font or CDN calls are made at runtime.
- Network requests initiated by the extension are restricted strictly to downloading and SHA-256 verifying release artifacts and threat-feed updates from `github.com/trchicuong/guardnet` GitHub Releases.

## Defensive Architecture Guarantees

- **Zero-CSP-Error MV3 Exfiltration Defense**: Credential exfiltration sinks (`api.telegram.org/bot*`, Discord webhooks, and anonymous webhook dropboxes) are blocked natively in the browser network layer via MV3 Declarative Net Request (`exfil_sinks.json`) paired with passive `ISOLATED`-world telemetry, avoiding `MAIN`-world `fetch`/`XHR` monkey-patching.
- **BFCache & Safe Return Protection**: Restored BFCache pages trigger immediate Phase 2 re-evaluation on `pageshow (event.persisted)`, and the Blocked interstitial routes "Go Back to Safety" cleanly past post-load blocked URLs.
- **Cryptographic PIN Lock & Anti-Bypass Authorization Matrix**:
  - Security PINs and 16-character recovery codes are hashed with Web Crypto `PBKDF2-HMAC-SHA256` (`210,000` iterations), guarded by `pinAuthQueue` mutex serialization across `verifyPin`, `changePin`, and `recoverPinWithCode` with exponential lockout persisted atomically via `updateConfig()`.
  - `chrome.storage.session` access is restricted via `setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })`.
  - Privileged Service Worker RPCs verify extension origin via `assertTrustedExtensionSender` (`sender.id` + `sender.url`/`origin` prefix) so unprivileged content scripts are restricted exclusively to `analyzePageSnapshot`, `reportRuntimeThreat`, and `getContentUiPrefs`.
  - Admin mutations (`setupPin` when active, `disablePin`, `updateProtectedActions`, `importConfig`) enforce `assertPinRequiredAlways()` regardless of granular `protectedActions` checkboxes and fail closed on missing/corrupt hashes.
  - Permanent bypass-equivalent actions (`addWhitelistDomain`, `removeBlacklistDomain`, `removeBlockedKeyword`, `toggleBlockedCategory(false)`, `updateFamilyCategoriesPreset(false)` on Family mode) enforce `assertPinAuthorizedAny(['editLists', 'bypassBlock'])`, and profile downgrades enforce `assertPinAuthorized('disableProtection')`.

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for unpatched security vulnerabilities (such as PIN lock bypasses, whitelist/domain-matching bypasses, BFCache/navigation bypasses, CSP issues, or update integrity bugs).

Report vulnerabilities privately via GitHub Security Advisories on this repository or email the maintainer (`trchicuong06@gmail.com`). Include reproduction steps and impact; verified reports are prioritized and credited.

# Chrome Web Store Listing — GuardNet

> Last Updated: 2026-12-08

## Store Listing

**Extension Name**
GuardNet

**Short Description**
Local-first protection against phishing, fake bank logins, dangerous downloads, password theft, and unwanted content.

**Detailed Description**
GuardNet protects your browsing in real time right on your computer, without creating an account and without sending your browsing history to any server.

Key features
Scans website addresses and page content locally to catch lookalike domains, fake banking or payment logins, and common online scam patterns before you enter a password or one-time code.
Choose between three Protection Modes (Balanced, Family & Kids, or High Security) with one-switch child-safe filtering and clear safety indicators.
Blocks harmful code, hidden coin miners, privacy trackers, and intrusive ad networks automatically.
Prevents suspicious websites from copying hidden commands to your clipboard or sneaking login details to external chat services.
Automatically pauses disguised or risky app installers and downloads from untrusted websites.
Includes 8 one-click family content filters (Adult, Gambling, Social Media, Gaming, Streaming, Shopping, Violence, Drugs), a paginated Activity Log, custom trusted/blocked website lists, and an optional 4-6 digit Security PIN lock with a single-use recovery code.

How to use
Install GuardNet and pin it to your browser toolbar to view the safety status of the active website at a glance.
Open Settings to choose a Protection Mode, toggle content filters, trust or block specific websites, review your Activity Log, or enable a Security PIN.

Privacy commitment
Everything runs locally inside your browser. Your visited pages, searches, and form inputs never leave your device. If daily threat list updates are enabled, GuardNet only downloads verified public blocklists from GitHub Releases.

Support
Source code, issue tracking, and security policy: https://github.com/trchicuong/guardnet

**Category**
Productivity

**Single Purpose**
Protect users locally in the browser against phishing, scams, malicious scripts, unsafe downloads, and user-selected content categories.

**Primary Language**
English (with full Vietnamese localization)

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|---|---|---|---|
| Store Icon | 128×128 PNG | Ready | `public/icons/icon128.png` |
| Screenshot 1 | 1280×800 or 640×400 | Not created | — |
| Screenshot 2 | 1280×800 or 640×400 | Not created | — |
| Small Promo Tile | 440×280 | Not created | — |

## Permissions Justification

| Permission | Type | Justification |
|---|---|---|
| `storage` | permissions | Saves user preferences, protection profile, trusted/blocked site lists, blocked keywords, PIN hash, and local activity history in browser storage. |
| `tabs` | permissions | Reads the active tab's URL so the toolbar popup can display its safety score, and safely navigates a tab to the blocked interstitial page or back to safety when a threat is detected. |
| `declarativeNetRequest` | permissions | Blocks known malware scripts, crypto miners, trackers, ads, and credential-exfiltration webhook endpoints directly in the browser network layer without reading traffic on external servers. |
| `declarativeNetRequestFeedback` | permissions | Counts how many unwanted scripts or trackers were blocked on the current tab to display accurate per-tab statistics in the popup. (Note: primary distribution is via GitHub Releases; evaluate CWS review requirements before submission or remove if CWS restricts this permission.) |
| `alarms` | permissions | Schedules daily offline threat-list synchronization, app update checks, and 1-minute cleanup of expired 15-minute temporary site bypasses. |
| `downloads` | permissions | Inspects newly started downloads locally to pause disguised double-extension executables (such as `.pdf.exe`) or high-risk files from untrusted domains, and saves user-initiated update archives. |
| `notifications` | permissions | Alerts the user with a desktop notification when a risky download is paused or when a verified update is available. |
| `webNavigation` | permissions | Checks destination URLs before navigation completes, tracks multi-hop redirect chains, and detects single-page app route changes. |
| `<all_urls>` | host_permissions | Required so GuardNet can inspect page forms, brand cues, and clipboard lures locally on any website the user visits, without sending page data to remote servers. |
| `https://api.github.com/*`, `https://github.com/*`, `https://objects.githubusercontent.com/*`, `https://release-assets.githubusercontent.com/*` | host_permissions | Used exclusively to fetch and SHA-256 verify GuardNet's public threat-feed updates and release archives from `github.com/trchicuong/guardnet`. |

## Privacy & Data Use

**Does the extension collect user data?** No

- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes
- All browsing inspection, scoring, activity logging, and PIN verification remain strictly local on the user's device.

## Privacy Policy

**Privacy Policy URL**
https://github.com/trchicuong/guardnet/blob/main/SECURITY.md

## Distribution

**Visibility**: Public
**Regions**: All regions

## Developer Info

**Publisher Name**: trchicuong
**Contact Email**: trchicuong06@gmail.com
**Support URL**: https://github.com/trchicuong/guardnet/issues
**Homepage URL**: https://safe.trchicuong.id.vn

## Version History

| Version | Date | Changes | Status |
|---|---|---|---|
| 2.3.0 | 2026-12-08 | Added persisted Family 4-category filter control, hardened Service Worker PIN lock & anti-bypass matrix, expanded offline threat database to 865k+ Vietnamese & global indicators from 10 live sources, upgraded brand-mismatch/open-redirect/standalone-input intelligence, polished UI spacing & accessibility, and simplified end-user copy. | Draft |

## Review Notes

### Distribution Note
Primary distribution is currently via signed GitHub Releases (`GuardNet-v*.zip` + `SHA256SUMS.txt`). Before submitting to the Chrome Web Store, confirm whether `declarativeNetRequestFeedback` should be retained (it is currently used only to display per-tab blocked script counters locally; if CWS policy disallows it for non-developer builds, removing it only disables the per-tab script counter).

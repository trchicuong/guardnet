import * as v from 'valibot';
import { GITHUB_RELEASES_DOWNLOAD_BASE, isAllowedReleaseDownloadUrl } from './release-config';
import { APP_VERSION } from './version';

export { GITHUB_RELEASES_DOWNLOAD_BASE, isAllowedReleaseDownloadUrl as isAllowedRemoteUrl };

export const ThemeModeSchema = v.picklist(['light', 'dark', 'system']);
export const LanguageCodeSchema = v.picklist(['en', 'vi']);
export const ProtectionProfileSchema = v.picklist(['balanced', 'family', 'strict']);

export const ProtectionSettingsSchema = v.object({
  phishingDetection: v.boolean(),
  autoBlockCritical: v.boolean(),
  scriptBlocking: v.boolean(),
  blockAds: v.boolean(),
  blockTrackers: v.boolean(),
  blockMalwareMiners: v.boolean(),
  mlClassifier: v.boolean(),
  feedAutoSync: v.boolean(),
});

export const SettingsSchema = v.object({
  theme: ThemeModeSchema,
  language: LanguageCodeSchema,
  profile: v.optional(ProtectionProfileSchema, 'balanced'),
  applyFamilyCategories: v.optional(v.boolean(), true),
  protection: ProtectionSettingsSchema,
});

export const AccessControlSchema = v.object({
  whitelist: v.array(v.string()),
  blacklist: v.array(v.string()),
  blockedKeywords: v.array(v.string()),
  blockedCategories: v.array(v.string()),
});

export const ProtectedActionsSchema = v.object({
  disableProtection: v.boolean(),
  editLists: v.boolean(),
  bypassBlock: v.boolean(),
  manageData: v.boolean(),
});

export const PinAuthSchema = v.object({
  enabled: v.boolean(),
  hash: v.nullable(v.string()),
  salt: v.nullable(v.string()),
  iterations: v.number(),
  recoveryHash: v.nullable(v.string()),
  recoverySalt: v.nullable(v.string()),
  failedAttempts: v.number(),
  lockedUntil: v.nullable(v.number()),
  protectedActions: ProtectedActionsSchema,
});

export const StatsSchema = v.object({
  scriptsBlockedTotal: v.number(),
  threatsBlockedTotal: v.number(),
  warningsShownTotal: v.number(),
  lastResetAt: v.number(),
});

export const ActivityEntrySchema = v.object({
  id: v.string(),
  timestamp: v.number(),
  etldPlusOne: v.string(),
  verdict: v.picklist(['safe', 'caution', 'danger', 'blocked']),
  riskScore: v.number(),
  topSignalKey: v.string(),
});

export const UpdateStateSchema = v.object({
  currentVersion: v.string(),
  latestVersion: v.nullable(v.string()),
  downloadUrl: v.nullable(v.string()),
  sha256: v.nullable(v.string()),
  releaseNotes: v.nullable(v.string()),
  lastCheckedAt: v.nullable(v.number()),
  lastManualCheckAt: v.number(),
  hasUpdate: v.boolean(),
});

export const FeedStateSchema = v.object({
  activeVersion: v.string(),
  source: v.picklist(['bundled', 'synced']),
  entryCount: v.number(),
  lastSyncedAt: v.nullable(v.number()),
  lastError: v.nullable(v.string()),
  sources: v.optional(v.array(v.string()), []),
});

export const StoredConfigSchema = v.object({
  schemaVersion: v.literal(2),
  settings: SettingsSchema,
  accessControl: AccessControlSchema,
  pinAuth: PinAuthSchema,
  stats: StatsSchema,
  activityLog: v.array(ActivityEntrySchema),
  updateState: UpdateStateSchema,
  feedState: FeedStateSchema,
});

// Export bundle intentionally excludes pinAuth, stats, activityLog, updateState, feedState
export const ExportBundleSchema = v.object({
  schemaVersion: v.literal(2),
  exportedAt: v.number(),
  settings: SettingsSchema,
  accessControl: AccessControlSchema,
});

export const PlatformReleaseAssetSchema = v.object({
  downloadUrl: v.pipe(
    v.string(),
    v.check(
      isAllowedReleaseDownloadUrl,
      `downloadUrl must reside on ${GITHUB_RELEASES_DOWNLOAD_BASE}*`,
    ),
  ),
  sha256: v.pipe(v.string(), v.regex(/^[a-f0-9]{64}$/i)),
});

export const UpdateManifestSchema = v.object({
  latestVersion: v.string(),
  downloadUrl: v.pipe(
    v.string(),
    v.check(
      isAllowedReleaseDownloadUrl,
      `downloadUrl must reside on ${GITHUB_RELEASES_DOWNLOAD_BASE}*`,
    ),
  ),
  sha256: v.pipe(v.string(), v.regex(/^[a-f0-9]{64}$/i)),
  releaseNotes: v.optional(v.string()),
  publishedAt: v.optional(v.string()),
  platforms: v.optional(
    v.object({
      chrome: v.optional(PlatformReleaseAssetSchema),
      firefox: v.optional(PlatformReleaseAssetSchema),
    }),
  ),
});

export const GitHubReleaseAssetSchema = v.object({
  name: v.string(),
  browser_download_url: v.string(),
  size: v.number(),
});

export const GitHubReleaseSchema = v.object({
  tag_name: v.string(),
  name: v.optional(v.nullable(v.string())),
  body: v.optional(v.nullable(v.string())),
  published_at: v.optional(v.nullable(v.string())),
  prerelease: v.optional(v.boolean()),
  draft: v.optional(v.boolean()),
  assets: v.array(GitHubReleaseAssetSchema),
});

export const ThreatFeedManifestSchema = v.object({
  version: v.string(),
  generatedAt: v.string(),
  entryCount: v.number(),
  bitSize: v.number(),
  hashCount: v.number(),
  bloomUrl: v.pipe(
    v.string(),
    v.check(
      isAllowedReleaseDownloadUrl,
      `bloomUrl must reside on ${GITHUB_RELEASES_DOWNLOAD_BASE}*`,
    ),
  ),
  sha256: v.pipe(v.string(), v.regex(/^[a-f0-9]{64}$/i)),
  sources: v.array(v.string()),
  regionCounts: v.optional(
    v.object({
      vn: v.number(),
      global: v.number(),
    }),
  ),
});

export type StoredConfig = v.InferOutput<typeof StoredConfigSchema>;
export type ExportBundle = v.InferOutput<typeof ExportBundleSchema>;
export type UpdateManifest = v.InferOutput<typeof UpdateManifestSchema>;
export type GitHubRelease = v.InferOutput<typeof GitHubReleaseSchema>;
export type ThreatFeedManifest = v.InferOutput<typeof ThreatFeedManifestSchema>;
export type ActivityEntry = v.InferOutput<typeof ActivityEntrySchema>;
export type ProtectedActionKey = keyof v.InferOutput<typeof ProtectedActionsSchema>;

export function createDefaultConfig(currentVersion = APP_VERSION): StoredConfig {
  return {
    schemaVersion: 2,
    settings: {
      theme: 'system',
      language: 'en',
      profile: 'balanced',
      applyFamilyCategories: true,
      protection: {
        phishingDetection: true,
        autoBlockCritical: true,
        scriptBlocking: true,
        blockAds: true,
        blockTrackers: true,
        blockMalwareMiners: true,
        mlClassifier: true,
        feedAutoSync: true,
      },
    },
    accessControl: {
      whitelist: [],
      blacklist: [],
      blockedKeywords: [],
      blockedCategories: [],
    },
    pinAuth: {
      enabled: false,
      hash: null,
      salt: null,
      iterations: 210_000,
      recoveryHash: null,
      recoverySalt: null,
      failedAttempts: 0,
      lockedUntil: null,
      protectedActions: {
        disableProtection: true,
        editLists: true,
        bypassBlock: true,
        manageData: true,
      },
    },
    stats: {
      scriptsBlockedTotal: 0,
      threatsBlockedTotal: 0,
      warningsShownTotal: 0,
      lastResetAt: Date.now(),
    },
    activityLog: [],
    updateState: {
      currentVersion,
      latestVersion: null,
      downloadUrl: null,
      sha256: null,
      releaseNotes: null,
      lastCheckedAt: null,
      lastManualCheckAt: 0,
      hasUpdate: false,
    },
    feedState: {
      activeVersion: 'bundled',
      source: 'bundled',
      entryCount: 0,
      lastSyncedAt: null,
      lastError: null,
      sources: [],
    },
  };
}

export function buildExportBundle(config: StoredConfig): ExportBundle {
  return {
    schemaVersion: 2,
    exportedAt: Date.now(),
    settings: structuredClone(config.settings),
    accessControl: structuredClone(config.accessControl),
  };
}

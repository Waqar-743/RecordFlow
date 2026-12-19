/**
 * In-app update service for RecordFlow.
 *
 * Developer notes
 * ---------------
 * - Updates use the official Tauri v2 updater (`tauri-plugin-updater`). The app reads
 *   `latest.json` from the newest GitHub Release, downloads the signed installer and
 *   verifies its minisign signature against the public key in `src-tauri/tauri.conf.json`
 *   before anything is installed. An unsigned or tampered file is rejected by the plugin.
 * - On Windows, `Update.install()` launches the installer in passive mode, closes
 *   RecordFlow, and reopens the new version when the installer finishes.
 * - The release pipeline (.github/workflows/release.yml) produces `latest.json` and the
 *   `.sig` files. See docs/UPDATES.md for the full release and key-management guide.
 * - Outside the desktop app (`npm run dev` in a browser) there is no updater. Checks
 *   then report "unsupported" and never touch the network.
 *
 * Maintainer: Waqar Ahmed (https://github.com/Waqar-743)
 */
import { getVersion } from "@tauri-apps/api/app";
import { openUrl } from "@tauri-apps/plugin-opener";
import { check, type DownloadEvent, type Update } from "@tauri-apps/plugin-updater";
import { isTauriApp } from "../services/tauri.service";

/** Product and developer details shown in About and used by the update flow. */
export const APP_INFO = {
  name: "RecordFlow",
  tagline: "Free, open-source screen recorder and auto-zoom studio for Windows.",
  developer: "Waqar Ahmed",
  developerUrl: "https://waqarahmed.live/",
  repoUrl: "https://github.com/Waqar-743/RecordFlow",
  releasesUrl: "https://github.com/Waqar-743/RecordFlow/releases",
  latestReleaseUrl: "https://github.com/Waqar-743/RecordFlow/releases/latest",
  issuesUrl: "https://github.com/Waqar-743/RecordFlow/issues",
  websiteUrl: "https://waqar-743.github.io/RecordFlow/",
  firstReleaseYear: 2025,
} as const;

/** Used only when the native version API is unavailable (browser preview). Keep in sync with tauri.conf.json. */
export const FALLBACK_APP_VERSION = "1.4.0";

/** How long "Later" hides the pop-up for one specific version. */
export const SNOOZE_MS = 24 * 60 * 60 * 1000;
/** Background check cadence while the app stays open. */
export const AUTO_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
/** Delay before the first background check, so startup stays fast. */
export const FIRST_CHECK_DELAY_MS = 10 * 1000;

const PREFS_KEY = "recordflow.updates.v1";

export type { DownloadEvent, Update };

export interface UpdatePrefs {
  autoCheck: boolean;
  /** version -> epoch ms until which the pop-up stays hidden */
  snoozedUntil: Record<string, number>;
  lastCheckedAt: number | null;
}

const DEFAULT_PREFS: UpdatePrefs = { autoCheck: true, snoozedUntil: {}, lastCheckedAt: null };

export function readUpdatePrefs(): UpdatePrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<UpdatePrefs>;
    return {
      autoCheck: parsed.autoCheck !== false,
      snoozedUntil:
        parsed.snoozedUntil && typeof parsed.snoozedUntil === "object" ? parsed.snoozedUntil : {},
      lastCheckedAt: typeof parsed.lastCheckedAt === "number" ? parsed.lastCheckedAt : null,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function writeUpdatePrefs(next: UpdatePrefs): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    /* storage full or disabled: preferences simply won't persist */
  }
}

export function isSnoozed(prefs: UpdatePrefs, version: string, now = Date.now()): boolean {
  const until = prefs.snoozedUntil[version];
  return typeof until === "number" && until > now;
}

function parseSemver(version: string): [number, number, number] {
  const cleaned = version.trim().replace(/^v/i, "").split("-")[0];
  const parts = cleaned.split(".").map((n) => Number.parseInt(n, 10) || 0);
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

export function isNewerVersion(candidate: string, current: string): boolean {
  const a = parseSemver(candidate);
  const b = parseSemver(current);
  for (let i = 0; i < 3; i++) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }
  return false;
}

export function updatesSupported(): boolean {
  return isTauriApp();
}

export async function getAppVersion(): Promise<string> {
  if (!isTauriApp()) return FALLBACK_APP_VERSION;
  try {
    return await getVersion();
  } catch {
    return FALLBACK_APP_VERSION;
  }
}

/** Asks the release server for a newer signed build. Resolves to `null` when up to date. */
export async function checkForUpdate(): Promise<Update | null> {
  if (!isTauriApp()) return null;
  return check({ timeout: 20_000 });
}

/**
 * Turns Markdown release notes into a few short, plain-text highlights for the pop-up.
 * Bullet points win. Otherwise the first meaningful lines are used.
 */
export function summarizeReleaseNotes(body: string | undefined, max = 4): string[] {
  if (!body) return [];
  const clean = (line: string) =>
    line
      .replace(/^\s*(?:[-*+]|\d+\.)\s+/, "")
      .replace(/^#+\s*/, "")
      .replace(/\*\*|__|`/g, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .trim();
  const lines = body.split(/\r?\n/);
  const bullets = lines.filter((l) => /^\s*(?:[-*+]|\d+\.)\s+\S/.test(l)).map(clean);
  const picked = (bullets.length > 0 ? bullets : lines.map(clean)).filter(
    (l) => l.length > 0 && !/^(download|system requirements)\b/i.test(l),
  );
  return picked.slice(0, max).map((l) => shorten(l, 120));
}

/** Shortens text at a sentence end if possible, otherwise at a word boundary. */
function shorten(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const head = text.slice(0, limit);
  const sentenceEnd = Math.max(head.lastIndexOf(". "), head.lastIndexOf("! "), head.lastIndexOf("? "));
  if (sentenceEnd >= limit * 0.4) return head.slice(0, sentenceEnd + 1);
  const space = head.lastIndexOf(" ");
  return `${head.slice(0, space > 0 ? space : limit - 1).replace(/[\s,;:.-]+$/, "")}…`;
}

/** Maps low-level updater errors to messages a person can act on. */
export function describeUpdateError(error: unknown): string {
  const raw = String(error instanceof Error ? error.message : error ?? "");
  const text = raw.toLowerCase();
  if (/signature|minisign|pubkey|public key/.test(text)) {
    return "The download couldn't be verified as an official RecordFlow release, so it wasn't installed.";
  }
  if (/timed? ?out|timeout/.test(text)) {
    return "The update server took too long to respond. Check your connection and try again.";
  }
  if (/network|dns|connect|offline|unreachable|error sending request|failed to fetch/.test(text)) {
    return "Couldn't reach GitHub. Check your internet connection and try again.";
  }
  if (/404|not found|could not fetch a valid release json/.test(text)) {
    return "No update information is published for this version yet. Try again later.";
  }
  if (/permission|access is denied|elevat|uac|cancel/.test(text)) {
    return "Windows didn't allow the installer to run. Try again and accept the permission prompt.";
  }
  return raw ? `Something went wrong while updating: ${raw}` : "Something went wrong while updating.";
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  const mb = bytes / (1024 * 1024);
  return mb >= 10 ? `${mb.toFixed(0)} MB` : `${mb.toFixed(1)} MB`;
}

export function formatRelativeTime(epochMs: number | null, now = Date.now()): string {
  if (!epochMs) return "Never";
  const sec = Math.max(0, Math.round((now - epochMs) / 1000));
  if (sec < 60) return "Just now";
  const min = Math.round(sec / 60);
  if (min < 60) return `${min} min ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr} h ago`;
  const days = Math.round(hr / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isTauriApp()) {
    try {
      await openUrl(url);
      return;
    } catch {
      // Fallback below
    }
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

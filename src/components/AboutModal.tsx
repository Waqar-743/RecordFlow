import { useEffect, type ReactNode } from "react";
import type { AppUpdatesController } from "../hooks/useAppUpdates";
import { APP_INFO, formatRelativeTime, openExternalUrl } from "../utils/updates";
import {
  ArrowUpCircleIcon,
  BrandLogoIcon,
  CheckIcon,
  ExternalLinkIcon,
  InfoIcon,
  RefreshIcon,
  XIcon,
} from "./Icons";
import { ToggleSwitch } from "./ToggleSwitch";

type Props = {
  isOpen: boolean;
  onClose: () => void;
  updates: AppUpdatesController;
};

export function AboutModal({ isOpen, onClose, updates }: Props) {
  const { state } = updates;

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const year = new Date().getFullYear();
  const years = year > APP_INFO.firstReleaseYear ? `${APP_INFO.firstReleaseYear}–${year}` : `${year}`;
  const hasUpdate = ["available", "downloading", "ready"].includes(state.phase);

  const status: { text: string; tone: "ok" | "accent" | "muted" | "danger" } = (() => {
    switch (state.phase) {
      case "checking":
        return { text: "Checking for updates…", tone: "muted" };
      case "up-to-date":
        return { text: "You're on the latest version", tone: "ok" };
      case "available":
        return { text: `Version ${state.version} is available`, tone: "accent" };
      case "downloading":
        return { text: `Downloading version ${state.version}…`, tone: "accent" };
      case "ready":
        return { text: `Version ${state.version} is ready to install`, tone: "accent" };
      case "installing":
        return { text: "Installing…", tone: "accent" };
      case "error":
        return { text: state.error ?? "Last check failed", tone: "danger" };
      default:
        return { text: "Not checked yet", tone: "muted" };
    }
  })();
  const statusColor =
    status.tone === "ok"
      ? "var(--success)"
      : status.tone === "accent"
        ? "var(--accent)"
        : status.tone === "danger"
          ? "var(--danger)"
          : "var(--text-3)";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm select-none"
      style={{ background: "var(--scrim)" }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rf-about-title"
        className="rf-pop-in w-full max-w-md rounded-2xl p-5"
        style={{
          background: "var(--surface)",
          border: "1px solid var(--border-strong)",
          color: "var(--text)",
          boxShadow: "var(--shadow-lg)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="mb-5 flex items-start justify-between">
          <div className="flex items-center gap-3">
            <BrandLogoIcon className="h-11 w-11 shrink-0 rounded-xl" />
            <div>
              <h3 id="rf-about-title" className="text-base font-bold tracking-tight">
                {APP_INFO.name}
              </h3>
              <p className="font-mono text-[11px]" style={{ color: "var(--text-2)" }}>
                Version {state.currentVersion || "—"} · Windows x64
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5"
            style={{ color: "var(--text-2)" }}
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs leading-relaxed" style={{ color: "var(--text-2)" }}>
          {APP_INFO.tagline} Everything is recorded, edited and exported on your PC. No account, no watermark, no
          uploads.
        </p>

        {/* Updates */}
        <SectionLabel>Updates</SectionLabel>
        <div
          className="rounded-xl p-3"
          style={{ background: "var(--inset)", border: "1px solid var(--border)" }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: statusColor }}>
                {status.tone === "ok" ? (
                  <CheckIcon className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ArrowUpCircleIcon className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="truncate">{status.text}</span>
              </div>
              <div className="mt-0.5 text-[11px]" style={{ color: "var(--text-3)" }}>
                Last checked: {formatRelativeTime(state.lastCheckedAt)}
              </div>
            </div>
            {hasUpdate ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  updates.openPrompt();
                }}
                className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-opacity hover:opacity-90"
                style={{ background: "var(--accent)", color: "var(--accent-fg)" }}
              >
                View update
              </button>
            ) : (
              <button
                type="button"
                disabled={state.phase === "checking" || state.phase === "installing"}
                onClick={() => void updates.checkNow({ manual: true })}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50"
                style={{
                  background: "var(--surface-2)",
                  border: "1px solid var(--border-strong)",
                  color: "var(--text)",
                }}
              >
                <RefreshIcon className={`h-3.5 w-3.5 ${state.phase === "checking" ? "animate-spin" : ""}`} />
                Check for updates
              </button>
            )}
          </div>

          <div
            className="mt-3 flex items-center justify-between gap-3 pt-3"
            style={{ borderTop: "1px solid var(--border)" }}
          >
            <div>
              <div className="text-xs font-medium">Check automatically</div>
              <div className="text-[11px]" style={{ color: "var(--text-3)" }}>
                Quietly checks at startup and every 6 hours. Nothing installs without your OK.
              </div>
            </div>
            <ToggleSwitch
              size="sm"
              label="Check for updates automatically"
              checked={updates.autoCheck}
              disabled={!updates.supported}
              onChange={updates.setAutoCheck}
            />
          </div>
        </div>

        {/* Developer */}
        <SectionLabel>Developer</SectionLabel>
        <div className="grid grid-cols-2 gap-2">
          <LinkTile label="Built by" value={APP_INFO.developer} url={APP_INFO.developerUrl} />
          <LinkTile label="Source code" value="GitHub" url={APP_INFO.repoUrl} />
          <LinkTile label="Release notes" value="All versions" url={APP_INFO.releasesUrl} />
          <LinkTile label="Found a bug?" value="Report an issue" url={APP_INFO.issuesUrl} />
        </div>

        <div
          className="mt-5 flex items-center justify-between gap-2 pt-4 text-[10.5px]"
          style={{ borderTop: "1px solid var(--border)", color: "var(--text-3)" }}
        >
          <span>
            © {years} {APP_INFO.developer}. Free &amp; open source.
          </span>
          <button
            type="button"
            onClick={() => void openExternalUrl(APP_INFO.websiteUrl)}
            className="inline-flex items-center gap-1 hover:underline"
          >
            <InfoIcon className="h-3 w-3" />
            Website
          </button>
        </div>
      </div>
    </div>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <div
      className="mb-2 mt-5 text-[11px] font-semibold uppercase tracking-wider"
      style={{ color: "var(--text-3)" }}
    >
      {children}
    </div>
  );
}

function LinkTile({ label, value, url }: { label: string; value: string; url: string }) {
  return (
    <button
      type="button"
      onClick={() => void openExternalUrl(url)}
      className="group flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition-colors"
      style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}
    >
      <span className="min-w-0">
        <span className="block text-[10.5px]" style={{ color: "var(--text-3)" }}>
          {label}
        </span>
        <span className="block truncate text-xs font-semibold" style={{ color: "var(--text)" }}>
          {value}
        </span>
      </span>
      <ExternalLinkIcon
        className="h-3.5 w-3.5 shrink-0 opacity-60 transition-opacity group-hover:opacity-100"
        style={{ color: "var(--accent)" }}
      />
    </button>
  );
}

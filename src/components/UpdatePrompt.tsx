import { useEffect, useState, type ReactNode } from "react";
import type { AppUpdatesController } from "../hooks/useAppUpdates";
import { APP_INFO, formatBytes, openExternalUrl } from "../utils/updates";
import {
  AlertTriangleIcon,
  ArrowUpCircleIcon,
  CheckIcon,
  ExternalLinkIcon,
  SaveIcon,
  XIcon,
} from "./Icons";

type Props = {
  updates: AppUpdatesController;
  isRecording: boolean;
  hasProject: boolean;
  /** Saves the open Edit Studio project. Resolves to true when it was written. */
  onSaveProject: () => Promise<boolean>;
};

/**
 * Small, non-blocking update card in the bottom-right corner of the Studio window.
 * It never covers modals (z-40 < z-50) and never installs anything without a click.
 */
export function UpdatePrompt({ updates, isRecording, hasProject, onSaveProject }: Props) {
  const { state, promptOpen } = updates;
  const [saving, setSaving] = useState(false);
  const [savedForVersion, setSavedForVersion] = useState<string | null>(null);

  // "You're up to date" is a confirmation, not a task: let it fade away on its own.
  useEffect(() => {
    if (!promptOpen || state.phase !== "up-to-date") return;
    const t = window.setTimeout(updates.closePrompt, 4000);
    return () => window.clearTimeout(t);
  }, [promptOpen, state.phase, updates.closePrompt]);

  if (!promptOpen || state.phase === "idle") return null;

  const version = state.version ?? "";
  const percent =
    state.totalBytes && state.totalBytes > 0
      ? Math.min(100, Math.round((state.downloadedBytes / state.totalBytes) * 100))
      : null;

  const close = () => (state.phase === "available" ? updates.remindLater() : updates.closePrompt());

  let tone: "accent" | "success" | "danger" = "accent";
  let title = "";
  let subtitle: ReactNode = null;
  let body: ReactNode = null;
  let actions: ReactNode = null;

  switch (state.phase) {
    case "checking":
      title = "Checking for updates";
      subtitle = "Looking for a newer release on GitHub…";
      body = <ProgressBar percent={null} />;
      break;

    case "up-to-date":
      tone = "success";
      title = "You're up to date";
      subtitle = `RecordFlow ${state.currentVersion} is the latest version.`;
      break;

    case "available":
      title = "Update available";
      subtitle = (
        <>
          RecordFlow <strong style={{ color: "var(--text)" }}>{version}</strong> is out. You have{" "}
          {state.currentVersion}.
        </>
      );
      body = state.highlights.length > 0 && (
        <div>
          <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-3)" }}>
            What's new
          </div>
          <ul className="space-y-1">
            {state.highlights.map((line) => (
              <li key={line} className="flex gap-2 text-[11.5px] leading-snug" style={{ color: "var(--text-2)" }}>
                <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full" style={{ background: "var(--accent)" }} />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      );
      actions = (
        <>
          <LinkButton onClick={() => void openExternalUrl(`${APP_INFO.releasesUrl}/tag/v${version}`)}>
            Release notes
          </LinkButton>
          <span className="flex-1" />
          <SecondaryButton onClick={updates.remindLater}>Later</SecondaryButton>
          <PrimaryButton onClick={() => void updates.download()}>Download update</PrimaryButton>
        </>
      );
      break;

    case "downloading":
      title = `Downloading ${version}`;
      subtitle = "Keep working. We'll let you know when it's ready.";
      body = (
        <div>
          <ProgressBar percent={percent} />
          <div className="mt-1.5 flex justify-between font-mono text-[10.5px] tabular-nums" style={{ color: "var(--text-3)" }}>
            <span>
              {formatBytes(state.downloadedBytes)}
              {state.totalBytes ? ` of ${formatBytes(state.totalBytes)}` : ""}
            </span>
            <span>{percent !== null ? `${percent}%` : ""}</span>
          </div>
        </div>
      );
      actions = (
        <>
          <span className="flex-1" />
          <SecondaryButton onClick={updates.closePrompt}>Hide</SecondaryButton>
        </>
      );
      break;

    case "ready": {
      const projectSaved = savedForVersion === version;
      tone = "success";
      title = "Ready to install";
      subtitle = `RecordFlow ${version} is downloaded and verified.`;
      body = (
        <div className="space-y-2">
          <p className="text-[11.5px] leading-snug" style={{ color: "var(--text-2)" }}>
            RecordFlow will close, install the update and reopen in a few seconds.
          </p>
          {isRecording && (
            <Notice tone="warning">Finish or stop your recording to install. Your recording won't be interrupted.</Notice>
          )}
          {!isRecording && hasProject && !projectSaved && (
            <Notice
              tone="info"
              action={
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    setSaving(true);
                    try {
                      if (await onSaveProject()) setSavedForVersion(version);
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-opacity hover:opacity-85 disabled:opacity-50"
                  style={{ background: "var(--surface-3)", color: "var(--text)" }}
                >
                  <SaveIcon className="h-3 w-3" />
                  {saving ? "Saving…" : "Save project"}
                </button>
              }
            >
              Save your Edit Studio project first. Unsaved edits are lost on restart.
            </Notice>
          )}
          {projectSaved && hasProject && <Notice tone="success">Project saved. You're good to go.</Notice>}
        </div>
      );
      actions = (
        <>
          <span className="flex-1" />
          <SecondaryButton onClick={updates.closePrompt}>Later</SecondaryButton>
          <PrimaryButton
            disabled={isRecording}
            title={isRecording ? "Stop recording to install the update" : undefined}
            onClick={() => void updates.install()}
          >
            Restart &amp; install
          </PrimaryButton>
        </>
      );
      break;
    }

    case "installing":
      title = "Installing update…";
      subtitle = "RecordFlow will restart automatically.";
      body = <ProgressBar percent={null} />;
      break;

    case "error":
      tone = "danger";
      title =
        state.failedStep === "download"
          ? "Download didn't finish"
          : state.failedStep === "install"
            ? "Couldn't install the update"
            : "Couldn't check for updates";
      subtitle = state.error;
      actions = (
        <>
          <LinkButton onClick={() => void openExternalUrl(APP_INFO.latestReleaseUrl)}>Download manually</LinkButton>
          <span className="flex-1" />
          {updates.supported && <PrimaryButton onClick={() => void updates.retry()}>Try again</PrimaryButton>}
        </>
      );
      break;
  }

  const toneColor = tone === "success" ? "var(--success)" : tone === "danger" ? "var(--danger)" : "var(--accent)";
  const toneSoft = tone === "success" ? "var(--success-soft)" : tone === "danger" ? "var(--danger-soft)" : "var(--accent-soft)";
  const ToneIcon = tone === "success" ? CheckIcon : tone === "danger" ? AlertTriangleIcon : ArrowUpCircleIcon;
  const busy = state.phase === "checking" || state.phase === "installing";

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-labelledby="rf-update-title"
      aria-live="polite"
      className="rf-pop-in fixed bottom-5 right-5 z-40 w-[360px] max-w-[calc(100vw-2.5rem)] overflow-hidden rounded-2xl select-none"
      style={{
        background: "var(--surface)",
        border: "1px solid var(--border-strong)",
        boxShadow: "var(--shadow-lg)",
        color: "var(--text)",
      }}
    >
      <div className="h-0.5 w-full" style={{ background: toneColor }} />
      <div className="p-4">
        <div className="flex items-start gap-3">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            style={{ background: toneSoft, color: toneColor }}
          >
            <ToneIcon className={`h-4 w-4 ${busy ? "animate-pulse" : ""}`} />
          </div>
          <div className="min-w-0 flex-1 pt-0.5">
            <h2 id="rf-update-title" className="text-[13px] font-semibold leading-tight">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-1 text-[11.5px] leading-snug" style={{ color: "var(--text-2)" }}>
                {subtitle}
              </p>
            )}
          </div>
          {!busy && (
            <button
              type="button"
              onClick={close}
              aria-label={state.phase === "available" ? "Remind me later" : "Close"}
              className="-mr-1 -mt-1 rounded-md p-1 transition-opacity hover:opacity-70"
              style={{ color: "var(--text-3)" }}
            >
              <XIcon className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {body && <div className="mt-3">{body}</div>}
        {actions && <div className="mt-4 flex items-center gap-2">{actions}</div>}
      </div>
    </section>
  );
}

function ProgressBar({ percent }: { percent: number | null }) {
  return (
    <div
      className="relative h-1.5 w-full overflow-hidden rounded-full"
      style={{ background: "var(--surface-3)" }}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent ?? undefined}
    >
      <div
        className={`h-full rounded-full transition-[width] duration-300 ${percent === null ? "rf-indeterminate" : ""}`}
        style={{ width: percent === null ? "35%" : `${percent}%`, background: "var(--accent)" }}
      />
    </div>
  );
}

function Notice({
  tone,
  children,
  action,
}: {
  tone: "info" | "warning" | "success";
  children: ReactNode;
  action?: ReactNode;
}) {
  const color = tone === "warning" ? "var(--warning)" : tone === "success" ? "var(--success)" : "var(--accent)";
  const soft = tone === "warning" ? "var(--warning-soft)" : tone === "success" ? "var(--success-soft)" : "var(--accent-soft)";
  return (
    <div
      className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-[11px] leading-snug"
      style={{ background: soft, border: `1px solid ${color}`, color: "var(--text)" }}
    >
      <span className="flex-1">{children}</span>
      {action}
    </div>
  );
}

function PrimaryButton({
  children,
  onClick,
  disabled,
  title,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="rounded-lg px-3 py-1.5 text-xs font-semibold transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
      style={{ background: "var(--accent)", color: "var(--accent-fg)" }}
    >
      {children}
    </button>
  );
}

function SecondaryButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-lg px-3 py-1.5 text-xs font-medium transition-colors hover:opacity-85"
      style={{ background: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--text-2)" }}
    >
      {children}
    </button>
  );
}

function LinkButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline"
      style={{ color: "var(--text-2)" }}
    >
      {children}
      <ExternalLinkIcon className="h-3 w-3" />
    </button>
  );
}

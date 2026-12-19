import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AUTO_CHECK_INTERVAL_MS,
  FIRST_CHECK_DELAY_MS,
  SNOOZE_MS,
  checkForUpdate,
  describeUpdateError,
  getAppVersion,
  isSnoozed,
  readUpdatePrefs,
  summarizeReleaseNotes,
  updatesSupported,
  writeUpdatePrefs,
  type Update,
} from "../utils/updates";

/**
 * Update lifecycle:
 *
 *   idle ─check─▶ checking ─▶ up-to-date
 *                          └▶ available ─download─▶ downloading ─▶ ready ─install─▶ installing ─▶ (app restarts)
 *   any step can fail ─▶ error (Retry repeats the step that failed)
 *
 * Background checks are silent: a failed or empty check never interrupts the user.
 * Only a check the user started (toolbar, About, tray) reports "up to date" or errors.
 */
export type UpdatePhase =
  | "idle"
  | "checking"
  | "up-to-date"
  | "available"
  | "downloading"
  | "ready"
  | "installing"
  | "error";

export type UpdateStep = "check" | "download" | "install";

export interface AppUpdateState {
  phase: UpdatePhase;
  currentVersion: string;
  version: string | null;
  releaseDate: string | null;
  highlights: string[];
  downloadedBytes: number;
  totalBytes: number | null;
  error: string | null;
  failedStep: UpdateStep | null;
  lastCheckedAt: number | null;
}

export interface AppUpdatesController {
  state: AppUpdateState;
  supported: boolean;
  promptOpen: boolean;
  autoCheck: boolean;
  setAutoCheck: (enabled: boolean) => void;
  checkNow: (opts?: { manual?: boolean }) => Promise<void>;
  download: () => Promise<void>;
  install: () => Promise<void>;
  retry: () => Promise<void>;
  remindLater: () => void;
  openPrompt: () => void;
  closePrompt: () => void;
}

const BUSY: UpdatePhase[] = ["checking", "downloading", "installing"];

export function useAppUpdates({ isRecording }: { isRecording: boolean }): AppUpdatesController {
  const supported = updatesSupported();
  const initialPrefs = useRef(readUpdatePrefs()).current;

  const [state, setState] = useState<AppUpdateState>({
    phase: "idle",
    currentVersion: "",
    version: null,
    releaseDate: null,
    highlights: [],
    downloadedBytes: 0,
    totalBytes: null,
    error: null,
    failedStep: null,
    lastCheckedAt: initialPrefs.lastCheckedAt,
  });
  const [promptOpen, setPromptOpen] = useState(false);
  const [autoCheck, setAutoCheckState] = useState(initialPrefs.autoCheck);

  const updateRef = useRef<Update | null>(null);
  const phaseRef = useRef<UpdatePhase>("idle");
  const isRecordingRef = useRef(isRecording);
  const deferredOpenRef = useRef(false);
  isRecordingRef.current = isRecording;

  const patch = useCallback((next: Partial<AppUpdateState>) => {
    if (next.phase) phaseRef.current = next.phase;
    setState((prev) => ({ ...prev, ...next }));
  }, []);

  /** Opens the pop-up now, or as soon as the current recording ends. */
  const requestPrompt = useCallback(() => {
    if (isRecordingRef.current) {
      deferredOpenRef.current = true;
    } else {
      setPromptOpen(true);
    }
  }, []);

  useEffect(() => {
    void getAppVersion().then((v) => patch({ currentVersion: v }));
  }, [patch]);

  useEffect(() => {
    if (!isRecording && deferredOpenRef.current) {
      deferredOpenRef.current = false;
      setPromptOpen(true);
    }
  }, [isRecording]);

  // Release the native update resource when the Studio window goes away.
  useEffect(
    () => () => {
      void updateRef.current?.close().catch(() => {});
      updateRef.current = null;
    },
    [],
  );

  const checkNow = useCallback(
    async ({ manual = false }: { manual?: boolean } = {}) => {
      if (!supported) {
        if (manual) {
          patch({
            phase: "error",
            failedStep: "check",
            error: "Updates are available in the installed desktop app, not in the browser preview.",
          });
          setPromptOpen(true);
        }
        return;
      }
      const phase = phaseRef.current;
      if (BUSY.includes(phase)) {
        if (manual) setPromptOpen(true);
        return;
      }
      // A downloaded update is already waiting: just bring the prompt back.
      if (phase === "ready") {
        if (manual) setPromptOpen(true);
        return;
      }

      const previous = phase;
      patch({ phase: "checking", error: null, failedStep: null });
      if (manual) setPromptOpen(true);

      try {
        const update = await checkForUpdate();
        const now = Date.now();
        const prefs = readUpdatePrefs();
        writeUpdatePrefs({ ...prefs, lastCheckedAt: now });

        if (!update) {
          await updateRef.current?.close().catch(() => {});
          updateRef.current = null;
          patch({ phase: "up-to-date", version: null, highlights: [], lastCheckedAt: now });
          if (!manual) setPromptOpen(false);
          return;
        }

        if (updateRef.current && updateRef.current !== update) {
          await updateRef.current.close().catch(() => {});
        }
        updateRef.current = update;
        patch({
          phase: "available",
          currentVersion: update.currentVersion || state.currentVersion,
          version: update.version,
          releaseDate: update.date ?? null,
          highlights: summarizeReleaseNotes(update.body),
          downloadedBytes: 0,
          totalBytes: null,
          lastCheckedAt: now,
        });
        if (manual || !isSnoozed(prefs, update.version)) requestPrompt();
      } catch (err) {
        if (manual) {
          patch({ phase: "error", failedStep: "check", error: describeUpdateError(err) });
        } else {
          // Stay quiet in the background. The next scheduled check will try again.
          patch({ phase: previous === "error" ? "idle" : previous });
        }
      }
    },
    [patch, requestPrompt, state.currentVersion, supported],
  );

  const download = useCallback(async () => {
    const update = updateRef.current;
    if (!update || BUSY.includes(phaseRef.current)) return;
    patch({ phase: "downloading", downloadedBytes: 0, totalBytes: null, error: null, failedStep: null });
    let received = 0;
    try {
      await update.download((event) => {
        if (event.event === "Started") {
          patch({ totalBytes: event.data.contentLength ?? null });
        } else if (event.event === "Progress") {
          received += event.data.chunkLength;
          patch({ downloadedBytes: received });
        }
      });
      patch({ phase: "ready" });
      requestPrompt();
    } catch (err) {
      patch({ phase: "error", failedStep: "download", error: describeUpdateError(err) });
      setPromptOpen(true);
    }
  }, [patch, requestPrompt]);

  const install = useCallback(async () => {
    const update = updateRef.current;
    if (!update || phaseRef.current !== "ready") return;
    if (isRecordingRef.current) return; // UI also blocks this; never interrupt a recording.
    patch({ phase: "installing", error: null, failedStep: null });
    try {
      // Windows: launches the signed installer in passive mode and exits RecordFlow.
      // The installer reopens the new version when it finishes.
      await update.install();
    } catch (err) {
      patch({ phase: "error", failedStep: "install", error: describeUpdateError(err) });
      setPromptOpen(true);
    }
  }, [patch]);

  const retry = useCallback(async () => {
    const step = state.failedStep;
    if (step === "download" && updateRef.current) {
      phaseRef.current = "available";
      await download();
    } else if (step === "install" && updateRef.current) {
      phaseRef.current = "ready";
      patch({ phase: "ready", error: null, failedStep: null });
    } else {
      phaseRef.current = "idle";
      await checkNow({ manual: true });
    }
  }, [checkNow, download, patch, state.failedStep]);

  const remindLater = useCallback(() => {
    const version = state.version;
    if (version && state.phase === "available") {
      const prefs = readUpdatePrefs();
      writeUpdatePrefs({
        ...prefs,
        snoozedUntil: { ...prefs.snoozedUntil, [version]: Date.now() + SNOOZE_MS },
      });
    }
    deferredOpenRef.current = false;
    setPromptOpen(false);
  }, [state.phase, state.version]);

  const setAutoCheck = useCallback((enabled: boolean) => {
    setAutoCheckState(enabled);
    writeUpdatePrefs({ ...readUpdatePrefs(), autoCheck: enabled });
  }, []);

  // Quiet background checks: shortly after launch, then every few hours.
  const checkRef = useRef(checkNow);
  checkRef.current = checkNow;
  useEffect(() => {
    if (!supported || !autoCheck) return;
    const first = window.setTimeout(() => void checkRef.current(), FIRST_CHECK_DELAY_MS);
    const every = window.setInterval(() => void checkRef.current(), AUTO_CHECK_INTERVAL_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(every);
    };
  }, [autoCheck, supported]);

  // System tray → "Check for Updates".
  useEffect(() => {
    if (!supported) return;
    const unlisten = listen("recordflow-check-updates", () => {
      void checkRef.current({ manual: true });
    });
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, [supported]);

  return {
    state,
    supported,
    promptOpen,
    autoCheck,
    setAutoCheck,
    checkNow,
    download,
    install,
    retry,
    remindLater,
    openPrompt: () => setPromptOpen(true),
    closePrompt: () => setPromptOpen(false),
  };
}

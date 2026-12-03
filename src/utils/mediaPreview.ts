/**
 * Coordinates releasing browser/WebView2 `getUserMedia` preview streams before native
 * Windows recording opens the same physical webcam or microphone.
 * On Windows, Media Foundation / DirectShow denies exclusive camera access while
 * WebView2 still holds an open preview track.
 */

type ReleaseFn = () => void;

const releasers = new Set<ReleaseFn>();

export function registerPreviewReleaser(fn: ReleaseFn): () => void {
  releasers.add(fn);
  return () => {
    releasers.delete(fn);
  };
}

export async function releaseAllMediaPreviews(settleMs = 0): Promise<void> {
  const activeCount = releasers.size;
  for (const release of Array.from(releasers)) {
    try {
      release();
    } catch {
      /* ignore teardown errors */
    }
  }
  if (activeCount > 0 && settleMs > 0) {
    await new Promise((r) => window.setTimeout(r, settleMs));
  }
}

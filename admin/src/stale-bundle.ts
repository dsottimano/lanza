import { errorState, reportError } from "./errors";
import { hasUnsavedChanges } from "./ui/dirty";

// A release replaces every hashed chunk under /admin/assets, so a tab opened before
// it still names the old ones and the first screen it has not loaded yet fails to
// import (the missing file comes back as HTML). One reload fetches the new
// index.html. A sessionStorage timestamp stops a genuinely broken deploy from
// reloading forever, and unsaved work gets a prompt rather than a silent reload.
const KEY = "lanza.staleReload";
const GUARD_MS = 60_000;
const CHUNK_ERROR = /dynamically imported module|Importing a module script failed|Unable to preload CSS/i;
let handled = false;

export function isChunkLoadError(error: unknown): boolean {
  return error instanceof Error && CHUNK_ERROR.test(error.message);
}

function markReload(): boolean {
  try { sessionStorage.setItem(KEY, String(Date.now())); return true; } catch { return false; }
}

function reloadedRecently(): boolean {
  try { return Date.now() - (Number(sessionStorage.getItem(KEY)) || 0) < GUARD_MS; } catch { return true; }
}

export function reloadForUpdate(): void {
  markReload();
  location.reload();
}

/** True when `error` is a stale bundle and a reload, or a prompt for one, is under way. */
export function recoverStaleBundle(error: unknown): boolean {
  if (!isChunkLoadError(error)) return false;
  if (handled) return true;
  if (reloadedRecently()) return false;
  if (hasUnsavedChanges.value) {
    reportError("This screen was updated. Reload to continue.");
    errorState.reload = true;
  } else {
    if (!markReload()) return false;
    location.reload();
  }
  handled = true;
  return true;
}

/** Vite reports every failed lazy import, CSS included, through this event. */
export function watchStaleBundle(): void {
  window.addEventListener("vite:preloadError", (event) => {
    recoverStaleBundle((event as Event & { payload?: unknown }).payload);
  });
}

/** defineAsyncComponent's onError for the CMS's lazily loaded panes. */
export function paneLoadError(error: Error, retry: () => void, fail: () => void, attempts: number): void {
  if (recoverStaleBundle(error)) return fail();
  if (attempts <= 1) return retry();
  const dev = import.meta.env.DEV ? " In development, restart npm run dev." : "";
  reportError(new Error(`Couldn't load this screen (${error.message}). Reload the page to try again.${dev}`));
  fail();
}

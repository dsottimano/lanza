import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A release replaces every hashed chunk, so a tab opened before it fails on the
// first screen it has not loaded yet. These pin the one-reload recovery.
const STALE = new TypeError(
  "Failed to fetch dynamically imported module: https://example.com/admin/assets/EditorView-DVMUhVGi.js",
);

let reload: ReturnType<typeof vi.fn>;

async function load() {
  vi.resetModules();
  const stale = await import("./stale-bundle");
  const errors = await import("./errors");
  const dirty = await import("./ui/dirty");
  return { ...stale, ...errors, ...dirty };
}

beforeEach(() => {
  sessionStorage.clear();
  reload = vi.fn();
  vi.stubGlobal("location", { ...window.location, reload });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("stale bundle recovery", () => {
  it("recognises chunk-load failures from each browser and nothing else", async () => {
    const { isChunkLoadError } = await load();
    expect(isChunkLoadError(STALE)).toBe(true);
    expect(isChunkLoadError(new TypeError("Importing a module script failed."))).toBe(true);
    expect(isChunkLoadError(new TypeError("error loading dynamically imported module: x"))).toBe(true);
    expect(isChunkLoadError(new Error("Unable to preload CSS for /admin/assets/a.css"))).toBe(true);
    expect(isChunkLoadError(new Error("Save failed"))).toBe(false);
    expect(isChunkLoadError("Failed to fetch dynamically imported module")).toBe(false);
  });

  it("reloads once when nothing is unsaved, and repeated failures in the page do not reload twice", async () => {
    const { recoverStaleBundle, errorState } = await load();
    expect(recoverStaleBundle(STALE)).toBe(true);
    expect(recoverStaleBundle(STALE)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(errorState.message).toBeNull();
  });

  it("does not loop: a failure soon after the reload is a broken deploy and is reported", async () => {
    let s = await load();
    s.recoverStaleBundle(STALE);
    s = await load(); // the reloaded page
    expect(s.recoverStaleBundle(STALE)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("reloads again once the guard window has passed", async () => {
    sessionStorage.setItem("lanza.staleReload", String(Date.now() - 5 * 60_000));
    const { recoverStaleBundle } = await load();
    expect(recoverStaleBundle(STALE)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("never reloads without a way to record it", async () => {
    const { recoverStaleBundle } = await load();
    const denied = () => { throw new Error("denied"); };
    vi.stubGlobal("sessionStorage", { getItem: denied, setItem: denied });
    expect(recoverStaleBundle(STALE)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it("asks instead of reloading when there are unsaved changes", async () => {
    const { recoverStaleBundle, errorState, isDirty, reloadForUpdate } = await load();
    isDirty.value = true;
    expect(recoverStaleBundle(STALE)).toBe(true);
    expect(reload).not.toHaveBeenCalled();
    expect(errorState.message).toBe("This screen was updated. Reload to continue.");
    expect(errorState.reload).toBe(true);
    reloadForUpdate();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(Number(sessionStorage.getItem("lanza.staleReload"))).toBeGreaterThan(0);
    isDirty.value = false;
  });

  it("handles Vite's preload error event", async () => {
    const { watchStaleBundle } = await load();
    watchStaleBundle();
    const event = Object.assign(new Event("vite:preloadError", { cancelable: true }), { payload: STALE });
    window.dispatchEvent(event);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe("lazy pane load errors", () => {
  it("recovers a stale bundle without retrying or reporting", async () => {
    const { paneLoadError, errorState } = await load();
    const retry = vi.fn(), fail = vi.fn();
    paneLoadError(STALE, retry, fail, 1);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(retry).not.toHaveBeenCalled();
    expect(fail).toHaveBeenCalled();
    expect(errorState.message).toBeNull();
  });

  it("retries other failures once, then tells an owner to reload without developer advice", async () => {
    vi.stubEnv("DEV", false);
    const { paneLoadError, errorState } = await load();
    const retry = vi.fn(), fail = vi.fn();
    paneLoadError(new Error("Network down"), retry, fail, 1);
    expect(retry).toHaveBeenCalledTimes(1);
    paneLoadError(new Error("Network down"), retry, fail, 2);
    expect(fail).toHaveBeenCalled();
    expect(errorState.message).toBe("Couldn't load this screen (Network down). Reload the page to try again.");
  });

  it("keeps the dev server hint in development", async () => {
    vi.stubEnv("DEV", true);
    const { paneLoadError, errorState } = await load();
    paneLoadError(new Error("Network down"), vi.fn(), vi.fn(), 2);
    expect(errorState.message).toBe(
      "Couldn't load this screen (Network down). Reload the page to try again. In development, restart npm run dev.",
    );
  });
});

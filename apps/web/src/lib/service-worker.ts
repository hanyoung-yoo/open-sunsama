import { isDesktop } from "./desktop";

/** Same-origin files this page already loaded; the worker keeps the cacheable ones. */
export function loadedAssetUrls(names: readonly string[], origin: string): string[] {
  const urls = new Set<string>();
  for (const name of names) {
    try {
      const url = new URL(name, origin);
      if (url.origin === origin) urls.add(url.pathname);
    } catch {
      // not a URL
    }
  }
  return [...urls];
}

/**
 * Registers /sw.js on every start, not only when push is turned on, so the
 * app shell opens offline. Skipped in the dev server (no hashed assets,
 * and a cached shell would fight hot reload) and in the desktop app.
 */
export function registerAppServiceWorker(): void {
  if (import.meta.env.DEV || isDesktop()) return;
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  const register = () => {
    navigator.serviceWorker
      // The server caches /sw.js and /sw-routes.js for a day; updates
      // must not wait for that.
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then(() => navigator.serviceWorker.ready)
      .then((registration) => {
        // Files fetched before the worker took control never passed it.
        const names = [
          ...performance.getEntriesByType("resource").map((e) => e.name),
          ...Array.from(document.querySelectorAll<HTMLScriptElement>("script[src]"), (s) => s.src),
          ...Array.from(document.querySelectorAll<HTMLLinkElement>("link[href]"), (l) => l.href),
        ];
        registration.active?.postMessage({
          type: "CACHE_ASSETS",
          urls: loadedAssetUrls(names, window.location.origin),
        });
      })
      .catch((err) => console.warn("[sw] registration failed", err));
  };
  // After load, so registering never competes with the first paint.
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}

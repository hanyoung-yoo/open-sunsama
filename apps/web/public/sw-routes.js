/**
 * How the service worker treats a request. A classic script: sw.js loads
 * it with importScripts, and the unit tests import it.
 *
 * - "shell":   a page load under /app. Network first; offline, the last
 *              /app HTML (one SPA shell serves every /app route).
 * - "asset":   /assets/*, content-hashed by Vite. Cache first.
 * - "static":  icons, fonts and the manifest. Stale-while-revalidate.
 * - "network": everything else, untouched. The API above all: its
 *              responses are never cached here (React Query keeps them).
 */
(function (root) {
  var STATIC_FILES = [
    "/site.webmanifest",
    "/favicon.ico",
    "/favicon-16x16.png",
    "/favicon-32x32.png",
    "/apple-touch-icon.png",
    "/android-chrome-192x192.png",
    "/android-chrome-512x512.png",
    "/hycalendar-icon.svg",
  ];

  function swRoute(req) {
    if (req.method !== "GET") return "network";
    var url = new URL(req.url);
    if (url.origin !== req.origin) return "network";
    var path = url.pathname;
    if (req.mode === "navigate") {
      return path === "/app" || path.indexOf("/app/") === 0 ? "shell" : "network";
    }
    if (path.indexOf("/assets/") === 0) return "asset";
    if (path.indexOf("/fonts/") === 0 || STATIC_FILES.indexOf(path) !== -1) return "static";
    return "network";
  }

  root.swRoute = swRoute;
})(typeof self !== "undefined" ? self : globalThis);

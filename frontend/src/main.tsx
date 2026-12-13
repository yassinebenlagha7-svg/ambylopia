import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { api, LOCAL } from "./api";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .catch(() => {
        // Offline support is optional; the app works without it.
      });
  });
}

/**
 * Anonymous page-load timing for the proposal's "< 3 s" target (§7.4). Stored
 * with the other evaluation data in this browser; no identifiers are recorded.
 */
if (LOCAL && "PerformanceObserver" in window) {
  let lcp: number | null = null;
  try {
    new PerformanceObserver((list) => {
      lcp = list.getEntries().at(-1)?.startTime ?? lcp;
    }).observe({ type: "largest-contentful-paint", buffered: true });
  } catch {
    // LCP is not supported in every browser; load timing still works.
  }
  window.addEventListener("load", () => {
    setTimeout(() => {
      const nav = performance.getEntriesByType("navigation")[0] as
        PerformanceNavigationTiming | undefined;
      if (!nav || nav.loadEventEnd <= 0) return;
      void api("/perf", "POST", {
        page_load_ms: nav.loadEventEnd,
        dom_ready_ms: nav.domContentLoadedEventEnd,
        lcp_ms: lcp,
      }).catch(() => undefined);
    }, 1000);
  });
}

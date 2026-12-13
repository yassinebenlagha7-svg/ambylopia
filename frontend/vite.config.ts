import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/**
 * Static hosts such as GitHub Pages cannot send response headers, so the local
 * (browser-only) build carries its Content Security Policy as a meta tag. It
 * mirrors nginx.conf, plus the OpenAI API for the optional, opt-in AI coach.
 * frame-ancestors cannot be set by a meta tag; see docs/PAGES_SECURITY.md.
 */
const STATIC_CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "connect-src 'self' https://api.openai.com",
  "worker-src 'self' blob:",
  "media-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

function staticSecurityHeaders(): Plugin {
  return {
    name: "amblyplay-static-csp",
    apply: "build",
    transformIndexHtml(html) {
      if (process.env.VITE_BACKEND !== "local") return html;
      const charset = '<meta charset="UTF-8" />';
      return html.replace(
        charset,
        `${charset}\n    <meta http-equiv="Content-Security-Policy" content="${STATIC_CSP}" />\n    <meta name="referrer" content="no-referrer" />`,
      );
    },
  };
}

export default defineConfig({
  // "/" for the Docker image; "/<repository>/" for GitHub Pages (set in CI).
  base: process.env.VITE_BASE ?? "/",
  plugins: [react(), staticSecurityHeaders()],
  server: { port: 5173, proxy: { "/api": "http://127.0.0.1:8000" } },
  build: {
    rollupOptions: {
      output: {
        manualChunks: (id: string) =>
          id.includes("node_modules/phaser")
            ? "phaser"
            : id.includes("@mediapipe/tasks-vision")
              ? "vision"
              : undefined,
      },
    },
  },
});

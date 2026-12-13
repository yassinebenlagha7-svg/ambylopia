import { defineConfig } from "@playwright/test";

// Runs against the disposable stack from scripts/e2e-stack.sh (port 8181) by default.
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  // Generous: headless WebGL is software-rendered and slow on busy laptops.
  timeout: 240_000,
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:8181",
    headless: true,
    viewport: { width: 1440, height: 1000 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  reporter: [["list"], ["html", { open: "never" }]],
});

import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./output/playwright/results",
  reporter: [
    ["list"],
    ["html", { outputFolder: "./output/playwright/report", open: "never" }],
  ],
  workers: 1,
  timeout: 120000,
  expect: { timeout: 10000 },
  use: {
    baseURL: "http://127.0.0.1:8788",
    trace: "on",
    screenshot: "only-on-failure",
    ...devices["Desktop Chrome"],
    // A tone replaces the microphone, for the Speak mode.
    launchOptions: {
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
      ],
    },
  },
  webServer: [
    {
      command:
        "npx wrangler d1 migrations apply hadimar --local --config wrangler.api.jsonc --env local --persist-to .wrangler/e2e && npx wrangler dev --config wrangler.api.jsonc --env local --port 8787 --persist-to .wrangler/e2e",
      url: "http://127.0.0.1:8787/api/health",
      reuseExistingServer: false,
      timeout: 60000,
    },
    {
      // Wrangler opens each file in dist to watch it. With more than 10,240
      // open files, macOS starts no process (spawn EBADF), and dist has more
      // recordings than that. The script polls instead, which opens none.
      command: "npm run -s dev:frontend-worker",
      url: "http://127.0.0.1:8788",
      reuseExistingServer: false,
      timeout: 60000,
    },
    {
      command:
        'npx wrangler dev --config wrangler.api.jsonc --env "" --port 8790 --persist-to .wrangler/e2e-production',
      wait: { stdout: /Ready on http:\/\/localhost:8790/ },
      reuseExistingServer: false,
      timeout: 60000,
    },
  ],
});

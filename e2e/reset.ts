import { rm } from "node:fs/promises";
import path from "node:path";

async function resetTestStorage(): Promise<void> {
  await rm(path.resolve(".wrangler/e2e"), { recursive: true, force: true });
  await rm(path.resolve(".wrangler/e2e-production"), {
    recursive: true,
    force: true,
  });
  await rm(path.resolve("output/playwright/provider-requests.jsonl"), {
    force: true,
  });
}

await resetTestStorage();

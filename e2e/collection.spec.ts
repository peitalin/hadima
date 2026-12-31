import {
  test,
  expect,
  type APIRequestContext,
  type ConsoleMessage,
  type Page,
  type Route,
  type TestInfo,
  type Browser,
} from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import { z } from "zod";
import {
  backupSchema,
  importPreviewSchema,
  operationIdSchema,
  reviewSchema,
  reviewInputSchema,
  settingsSchema,
  snapshotSchema,
  studyResponseSchema,
  type ReviewInput,
  type StudyItem,
} from "../src/domain/model";

const api = "http://127.0.0.1:8787/api";
type TestContext = { page: Page; request: APIRequestContext; browser: Browser };
async function get<T>(
  request: APIRequestContext,
  route: string,
  schema: z.ZodType<T>,
): Promise<T> {
  const response = await request.get(`${api}${route}`);
  expect(response.ok()).toBeTruthy();
  const raw: unknown = await response.json();
  return schema.parse(raw);
}
function selfReview(
  item: StudyItem,
  rating: "again" | "good" = "good",
): ReviewInput {
  return reviewInputSchema.parse({
    kind: "self-rated",
    id: operationIdSchema.parse(crypto.randomUUID()),
    cardId: item.card.id,
    contentRevision: item.card.contentRevision,
    expectedVersion: item.progress.version,
    rating,
  });
}
function dispatchFocus(): void {
  window.dispatchEvent(new Event("focus"));
}
function pageWidth(): boolean {
  return document.documentElement.scrollWidth <= window.innerWidth;
}
function noScript(): boolean {
  return document.querySelector(".prompt script") === null;
}
function speaking(): boolean {
  return window.speechSynthesis.speaking;
}
function themeId(): string | undefined {
  return document.documentElement.dataset.theme;
}
async function loseFirstReview(
  state: { lost: boolean; ids: string[] },
  route: Route,
): Promise<void> {
  const body: unknown = route.request().postDataJSON();
  const parsed = z.object({ id: z.string() }).parse(body);
  state.ids.push(parsed.id);
  if (!state.lost) {
    state.lost = true;
    const response = await route.fetch();
    expect(response.ok()).toBeTruthy();
    await route.abort("failed");
  } else await route.continue();
}
function sentReviews(state: { ids: string[] }): number {
  return state.ids.length;
}
// Some cards of this test have no recording, so the server answers 404.
async function recordConsole(
  errors: string[],
  message: ConsoleMessage,
): Promise<void> {
  if (message.location().url.includes("/audio/japanese/")) return;
  if (message.type() === "error" && !message.text().includes("ERR_FAILED"))
    errors.push(message.text());
}

test(
  "Markdown → real audio → lost-response retry → two-device conflict → import changes → bilingual themes → portable restore",
  acceptance,
);

async function acceptance(
  { page, request, browser }: TestContext,
  info: TestInfo,
): Promise<void> {
  const errors: string[] = [];
  page.on("console", recordConsole.bind(null, errors));
  const denied = await request.get(`${api}/sync`, {
    headers: { Origin: "https://untrusted.example" },
  });
  expect(denied.status()).toBe(403);
  const production = await request.get("http://127.0.0.1:8790/api/health");
  expect(production.status()).toBe(401);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Your study desk is ready." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Try Everyday Japanese" }).click();
  await expect(
    page.getByRole("heading", { name: "Review import", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".import-counts")).toContainText("3");
  await page.getByRole("button", { name: "Apply import", exact: true }).click();
  await page.locator('[data-action="start-study"]').click();
  await expect(page.locator(".prompt")).toContainText("えきは どこですか。");
  const initial = await get(request, "/sync", snapshotSchema);
  expect(initial.cards).toHaveLength(3);
  expect(initial.media).toHaveLength(6);
  const etag = await request.get(`${api}/sync`, {
    headers: { "If-None-Match": `"collection-${initial.revision}"` },
  });
  expect(etag.status()).toBe(304);
  const recording = initial.cards[0]?.recordings[0];
  expect(recording).toBeDefined();
  const audio = await request.get(`${api}/media/${recording?.mediaId}`, {
    headers: { Range: "bytes=0-127" },
  });
  expect(audio.status()).toBe(206);
  expect((await audio.body()).length).toBe(128);
  await page.getByRole("button", { name: "Japanese · Play audio" }).click();
  await expect(
    page.getByRole("button", { name: /· Pause audio/ }),
  ).toBeVisible();
  // The speed steps by 0.1, from 0.7× to 1.1×.
  await page.getByRole("button", { name: "Slower" }).click();
  await expect(page.locator(".speed-value")).toHaveText("0.9×");
  await page.keyboard.press(">");
  await page.keyboard.press(">");
  await expect(page.locator(".speed-value")).toHaveText("1.1×");
  await page.keyboard.press("<");
  await page.keyboard.press("<");
  await expect(page.locator(".speed-value")).toHaveText("0.9×");
  await page.getByRole("button", { name: "Show reading" }).click();
  await expect(page.locator(".reading")).toHaveText("eki wa doko desu ka.");
  await page.locator('[data-action="answer-mode"][data-value="typed"]').click();
  await page.locator("#answer").fill("Where can I find the station?");
  await page.locator("#answer").press("Enter");
  await expect(page.getByRole("heading", { name: "Answer" })).toBeVisible();
  await expect(page.locator(".submitted p")).toHaveText(
    "Where can I find the station?",
  );
  await expect(page.locator("#feedback-heading")).toBeFocused();
  await page.getByRole("button", { name: "English · Play audio" }).click();
  await expect(
    page.getByRole("button", { name: /· Pause audio/ }),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("desktop-feedback.png"),
    fullPage: true,
  });
  // The first review response is lost. The next card shows at once, and the
  // outbox sends the same review again until the server answers.
  const lost: { lost: boolean; ids: string[] } = { lost: false, ids: [] };
  await page.route("**/api/reviews", loseFirstReview.bind(null, lost));
  await page.locator('[data-action="rating"][data-value="good"]').click();
  // A listening card shows its Japanese text beside its audio.
  await expect(page.locator(".prompt")).toContainText("みずを ください。");
  await expect.poll(sentReviews.bind(null, lost)).toBe(2);
  expect(lost.ids[0]).toBe(lost.ids[1]);
  const afterRetry = await get(request, "/export", backupSchema);
  expect(afterRetry.collection.reviews).toHaveLength(1);
  expect(afterRetry.collection.attempts).toHaveLength(1);
  expect(afterRetry.collection.attempts[0]?.evaluation.kind).toBe("unchecked");
  await page.getByRole("button", { name: "Japanese · Play audio" }).click();
  await page.getByRole("button", { name: "Show answer" }).click();
  await expect(page.locator(".prompt")).toContainText("みずを ください。");
  await page.locator('[data-action="rating"][data-value="again"]').click();
  await expect(page.locator(".prompt")).toContainText("いま なんじですか。");

  const secondContext = await browser.newContext();
  const second = await secondContext.newPage();
  await second.goto("http://127.0.0.1:8788");
  await second.locator('[data-action="start-study"]').click();
  await expect(second.locator(".prompt")).toContainText("いま なんじですか。");
  await second
    .locator('[data-action="answer-mode"][data-value="typed"]')
    .click();
  await second.locator("#answer").fill("What time is it now?");
  const queue = await get(request, "/study", studyResponseSchema);
  const time = queue.items.find(timeCard);
  if (!time) throw new Error("Expected time card");
  const staleInput = selfReview(time);
  const competing = await Promise.all([
    request.post(`${api}/reviews`, { data: staleInput }),
    request.post(`${api}/reviews`, { data: selfReview(time, "again") }),
  ]);
  expect(competing.map(responseStatus).sort()).toEqual([200, 409]);
  for (const response of competing)
    if (response.ok()) reviewSchema.parse(await response.json());
  await second.evaluate(dispatchFocus);
  await expect(second.locator(".stale-message")).toBeVisible();
  await expect(second.locator("#answer")).toHaveValue("What time is it now?");
  await second.screenshot({
    path: info.outputPath("device-conflict.png"),
    fullPage: true,
  });
  await second.getByRole("button", { name: "Reload current card" }).click();
  await expect(
    second.getByRole("heading", { name: "You’re up to date." }),
  ).toBeVisible();
  await secondContext.close();

  const source = await readFile("public/examples/everyday-japanese.md", "utf8");
  const header = source.slice(
    0,
    source.indexOf('<!-- card id="everyday-station"'),
  );
  const station = source
    .slice(
      source.indexOf('<!-- card id="everyday-station"'),
      source.indexOf('<!-- card id="everyday-water"'),
    )
    .replace("Where is the station?", "Where is the railway station?");
  const water = source.slice(
    source.indexOf('<!-- card id="everyday-water"'),
    source.indexOf('<!-- card id="everyday-time"'),
  );
  const edited =
    header +
    water +
    station +
    '\n<!-- card id="everyday-production" kind="production" prompt_language="en" answer_language="ja" -->\nWater, please. ![Water](water.png)::みずを ください。\n';
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=",
    "base64",
  );
  await page.getByRole("button", { name: "Library", exact: true }).click();
  await page
    .getByRole("button", { name: "Add new decks", exact: true })
    .click();
  await page
    .locator("input[type=file][name=import-files]")
    .first()
    .setInputFiles([
      {
        name: "my-japanese.md",
        mimeType: "text/markdown",
        buffer: Buffer.from(edited),
      },
      { name: "water.png", mimeType: "image/png", buffer: png },
    ]);
  await expect(page.locator(".import-changes")).toContainText("everyday-time");
  await expect(page.locator(".import-changes")).toContainText("Archived");
  await page.getByRole("button", { name: "Apply import", exact: true }).click();
  await page.locator('[data-action="start-study"]').click();
  await expect(page.locator(".prompt")).toContainText("Water, please.");
  await expect(page.locator(".prompt img")).toBeVisible();
  const changed = await get(request, "/sync", snapshotSchema);
  expect(changed.cards.find(timeCardIdentity)?.status).toBe("archived");
  expect(changed.progress.find(stationProgress)?.version).toBe(1);
  const unchangedInput = {
    files: [{ path: "my-japanese.md", content: edited }],
    media: [],
  };
  const previewResponse = await request.post(`${api}/import/preview`, {
    data: unchangedInput,
  });
  expect(previewResponse.ok()).toBeTruthy();
  const preview = importPreviewSchema.parse(await previewResponse.json());
  expect(preview.changes.every(isUnchanged)).toBeTruthy();
  const invalid = await request.post(`${api}/import/preview`, {
    data: {
      files: [
        {
          path: "my-japanese.md",
          content:
            edited +
            '\n<!-- card id="everyday-production" kind="recognition" -->\na::b\n',
        },
      ],
      media: [],
    },
  });
  expect(invalid.status()).toBe(400);
  const afterInvalid = await get(request, "/sync", snapshotSchema);
  expect(afterInvalid.contentRevision).toBe(changed.contentRevision);

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await expect.poll(page.evaluate.bind(page, themeId)).toBe("dark");
  await page.getByRole("button", { name: "Français", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Réglages" })).toBeVisible();
  await page.screenshot({
    path: info.outputPath("dark-french-settings.png"),
    fullPage: true,
  });
  await page.keyboard.press("Escape");
  await expect(page.locator(".settings-drawer")).toHaveCount(0);
  await page.getByRole("button", { name: "Aujourd’hui", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".prompt")).toContainText("Water, please.");
  await expect(page.locator("label[for=answer]")).toContainText("japonais");
  expect(await page.evaluate(pageWidth)).toBeTruthy();
  await page.screenshot({
    path: info.outputPath("mobile-french.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole("button", { name: "Réglages", exact: true }).click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter une sauvegarde" }).click();
  const download = await downloadPromise;
  const backupPath = info.outputPath("portable-backup.json");
  await download.saveAs(backupPath);
  const backup = backupSchema.parse(
    JSON.parse(await readFile(backupPath, "utf8")),
  );
  expect(backup.collection.reviews).toHaveLength(3);
  expect(backup.mediaFiles).toHaveLength(7);
  expect(backup.collection.attempts.length).toBeGreaterThan(0);
  // A backup made before the AI evaluator was removed still restores.
  const legacyPath = info.outputPath("legacy-backup.json");
  await writeFile(legacyPath, legacyBackup(await readFile(backupPath, "utf8")));
  const beforeRestore = await get(request, "/study", studyResponseSchema);
  const productionItem = beforeRestore.items.find(productionCard);
  if (!productionItem) throw new Error("Expected production card");
  const delayedWrite = selfReview(productionItem);
  const currentSettings = await get(request, "/settings", settingsSchema);
  const settingsResponse = await request.put(`${api}/settings`, {
    data: { ...currentSettings, timezone: "UTC" },
  });
  expect(settingsResponse.ok()).toBeTruthy();
  await page.evaluate(dispatchFocus);
  await page.locator("input[name=backup-file]").setInputFiles(legacyPath);
  await expect(page.locator(".restore-preview")).toBeVisible();
  await page
    .getByRole("button", {
      name: "Remplacer la collection par cette sauvegarde",
    })
    .click();
  // The confirmation is a toast.
  await expect(
    page.locator("[data-sonner-toast]").filter({
      hasText: "Collection restaurée.",
    }),
  ).toBeVisible();
  const rejectedDelayed = await request.post(`${api}/reviews`, {
    data: delayedWrite,
  });
  expect(rejectedDelayed.status()).toBe(409);
  const restored = await get(request, "/export", backupSchema);
  expect(restored.collection.reviews).toHaveLength(3);
  expect(restored.collection.attempts).toEqual(backup.collection.attempts);
  expect(restored.collection.settings.timezone).toBe(
    backup.collection.settings.timezone,
  );
  expect(restored.collection.settings.version).toBeGreaterThan(
    backup.collection.settings.version,
  );
  expect(
    restored.collection.progress.find(productionProgress)?.version,
  ).toBeGreaterThan(productionItem.progress.version);
  await writeFile(
    info.outputPath("restored-backup.json"),
    JSON.stringify(restored, null, 2),
  );
  await page.keyboard.press("Escape");
  await expect(page.locator(".settings-drawer")).toHaveCount(0);
  // Archived cards are in Trash.
  await page.getByRole("button", { name: "Corbeille", exact: true }).click();
  await expect(page.locator(".library-card")).toHaveCount(1);
  await page.getByRole("button", { name: "Détails", exact: true }).click();
  await expect(page.locator(".history-list li")).toHaveCount(1);
  expect(await page.evaluate(noScript)).toBeTruthy();
  // The Japanese answer has no recording. The device's Japanese voice speaks
  // it once when the answer shows, and its button shows the speech.
  await page.goto("/decks/everyday-japanese");
  await page
    .locator('[data-action="study-card"][data-value="everyday-production"]')
    .click();
  await expect(page.locator(".prompt")).toContainText("Water, please.");
  await page.locator('[data-action="reveal"]').click();
  const answerAudio = page.locator('[data-action="speak-answer"]');
  await expect(answerAudio).toHaveAccessibleName("Mettre la réponse en pause");
  await expect(answerAudio).toHaveAttribute("aria-pressed", "true");
  await expect.poll(page.evaluate.bind(page, speaking)).toBe(true);
  await page.screenshot({
    path: info.outputPath("japanese-answer-audio.png"),
    fullPage: true,
  });
  // The button resets when the speech ends. It plays and stops the answer.
  await expect(answerAudio).toHaveAttribute("aria-pressed", "false");
  await expect(answerAudio).toHaveAccessibleName("Écouter la réponse");
  await answerAudio.click();
  await expect(answerAudio).toHaveAttribute("aria-pressed", "true");
  await answerAudio.click();
  await expect(answerAudio).toHaveAttribute("aria-pressed", "false");
  // A Japanese answer with kanji plays the cached Chirp recording of its
  // kana, which here comes from the kana-only prompt.
  const kanjiInput = {
    files: [
      {
        path: "answer-audio.md",
        content:
          '---\ndeck_id: answer-audio\ntitle: Answer audio\nprompt_language: ja\nanswer_language: ja\n---\n\n<!-- card id="answer-audio-kaishain" kind="production" -->\nWrite in kanji: かいしゃいん\n?\n会社員\n**Category:** Write in kanji\n',
      },
    ],
    media: [],
  };
  const kanjiPreview = importPreviewSchema.parse(
    await (
      await request.post(`${api}/import/preview`, { data: kanjiInput })
    ).json(),
  );
  expect(
    (
      await request.post(`${api}/import/apply`, {
        data: {
          input: kanjiInput,
          expectedContentRevision: kanjiPreview.contentRevision,
        },
      })
    ).ok(),
  ).toBeTruthy();
  await page.goto("/decks/answer-audio");
  await page
    .locator('[data-action="study-card"][data-value="answer-audio-kaishain"]')
    .click();
  await page
    .locator('[data-action="answer-mode"][data-value="reveal"]')
    .click();
  const chirpAnswer = page.waitForResponse(
    (response) =>
      response.url().includes("/audio/japanese/") && response.status() === 200,
  );
  await page.locator('[data-action="reveal"]').click();
  expect(
    (await chirpAnswer).headers()["content-type"]?.startsWith("audio/"),
  ).toBe(true);
  await expect(page.locator('[data-action="speak-answer"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const artifact = {
    scenario: info.title,
    importedCards: initial.cards.length,
    reviewRetries: lost.ids,
    reviewsAfterRestore: restored.collection.reviews.length,
    mediaFiles: restored.mediaFiles.length,
    deniedOrigin: denied.status(),
    unconfiguredProduction: production.status(),
    delayedWriteAfterRestore: rejectedDelayed.status(),
    consoleErrors: errors,
  };
  await writeFile(
    info.outputPath("verification.json"),
    JSON.stringify(artifact, null, 2),
  );
  expect(errors).toEqual([]);
}
function timeCard(item: StudyItem): boolean {
  return item.card.id === "everyday-time";
}
function timeCardIdentity(card: { id: string }): boolean {
  return card.id === "everyday-time";
}
function stationProgress(progress: { cardId: string }): boolean {
  return progress.cardId === "everyday-station";
}
function productionProgress(progress: { cardId: string }): boolean {
  return progress.cardId === "everyday-production";
}
function productionCard(item: StudyItem): boolean {
  return item.card.id === "everyday-production";
}
function isUnchanged(change: { kind: string }): boolean {
  return change.kind === "unchanged";
}
function responseStatus(response: { status(): number }): number {
  return response.status();
}
// Attempts saved before the AI evaluator was removed hold its evidence, and
// a typed answer without an evaluator was "unavailable".
function legacyBackup(text: string) {
  const backup = JSON.parse(text);
  for (const attempt of backup.collection.attempts)
    attempt.evaluation =
      attempt.evaluation.kind === "classified"
        ? {
            kind: "classified",
            outcome: attempt.evaluation.outcome,
            evidence: {
              model: "answer-key-v1",
              confidence: 1,
              probabilities: {
                correct: 1,
                minor_issue: 0,
                partially_correct: 0,
                incorrect: 0,
                needs_review: 0,
              },
            },
          }
        : { kind: "unavailable", reason: "not-configured" };
  return JSON.stringify(backup);
}

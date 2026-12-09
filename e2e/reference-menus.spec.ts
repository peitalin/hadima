import {
  test,
  expect,
  type Page,
  type APIRequestContext,
  type TestInfo,
} from "@playwright/test";
import { readFile, readdir, writeFile } from "node:fs/promises";
import {
  importPreviewSchema,
  snapshotSchema,
  studyResponseSchema,
} from "../src/domain/model";
import { cardCategory, categories } from "../src/domain/categories";

const api = "http://127.0.0.1:8787/api";

test(
  "Syllabus categories, reveal cards, skip without review, synced favorites, shuffle, and saved ratings",
  menus,
);
async function snapshot(request: APIRequestContext) {
  return snapshotSchema.parse(await (await request.get(`${api}/sync`)).json());
}
async function menus(
  {
    page,
    request,
    browser,
  }: {
    page: Page;
    request: APIRequestContext;
    browser: import("@playwright/test").Browser;
  },
  info: TestInfo,
): Promise<void> {
  const files = [];
  for (const name of await readdir("decks/japanese-n5")) {
    if (name.endsWith(".md"))
      files.push({
        path: `japanese-n5/${name}`,
        content: await readFile(`decks/japanese-n5/${name}`, "utf8"),
      });
  }
  for (let offset = 0; offset < files.length; offset += 20) {
    const input = { files: files.slice(offset, offset + 20), media: [] };
    const response = await request.post(`${api}/import/preview`, {
      data: input,
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    const preview = importPreviewSchema.parse(await response.json());
    expect(
      (
        await request.post(`${api}/import/apply`, {
          data: { input, expectedContentRevision: preview.contentRevision },
        })
      ).ok(),
    ).toBeTruthy();
  }
  const before = await snapshot(request);
  const settings = before.settings;
  expect(
    (
      await request.put(`${api}/settings`, {
        data: {
          version: settings.version,
          locale: "en",
          themeId: "hollows",
          timezone: settings.timezone,
          favoriteCardIds: [],
        },
      })
    ).ok(),
  ).toBeTruthy();
  const parent = before.decks.find(isN5Root);
  expect(parent).toBeDefined();
  if (!parent) throw new Error("N5 root missing");
  const labels = categories(before.cards, before.decks, parent.id);
  for (const required of [
    "Hours",
    "Minutes",
    "Months",
    "Colors",
    "Restaurant",
    "Age",
    "Family",
    "Questions · interrogatives",
    "Adverbs & intensity",
  ])
    expect(labels).toContain(required);
  const audit = [];
  for (const category of [
    "Hours",
    "Minutes",
    "Months",
    "Colors",
    "Restaurant",
    "Age",
    "Family",
    "Questions · interrogatives",
    "Adverbs & intensity",
  ]) {
    const queue = studyResponseSchema.parse(
      await (
        await request.get(
          `${api}/study?deck=${parent.id}&mode=all&category=${encodeURIComponent(category)}`,
        )
      ).json(),
    );
    expect(queue.items.length).toBeGreaterThan(0);
    for (const item of queue.items)
      expect(cardCategory(item.card)).toBe(category);
    audit.push({ category, returned: queue.items.length });
  }
  await page.goto("/");
  await page.locator(".study-options-trigger").click();
  await page.locator("#collection").click();
  await page.locator(`[role="option"][data-value="${parent.id}"]`).click();
  await page.locator(".apply-study-options").click();
  await page.locator(".study-options-trigger").click();
  await page.locator('input[name="study-mode"][value="all"]').check();
  await page.locator(".apply-study-options").click();
  await page.locator(".deck-search-trigger").click();
  await page.locator("#deck-search input").fill("questions interrogatives");
  const categoryResult = page
    .locator(".deck-search-result")
    .filter({
      has: page.locator(".search-result-kind", { hasText: "Category" }),
    })
    .first();
  await expect(categoryResult).toContainText("Questions · interrogatives");
  await page.screenshot({
    path: info.outputPath("category-search.png"),
    fullPage: true,
  });
  await categoryResult.click();
  await page
    .locator('[data-action="answer-mode"][data-value="reveal"]')
    .click();
  await expect(page.locator("#answer")).toHaveCount(0);
  await expect(page.locator(".card-category")).toHaveText(
    "Questions · interrogatives",
  );
  await expect(page.locator("#card-prompt")).toContainText("なに");
  await page
    .getByRole("button", { name: "Add to favorites", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Remove from favorites", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Show answer", exact: true }).click();
  await expect(page.locator(".reference")).toContainText("what");
  const beforeSkip = await snapshot(request);
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await expect(page.locator("#card-prompt")).toContainText("だれ");
  const afterSkip = await snapshot(request);
  expect(afterSkip.progress).toEqual(beforeSkip.progress);
  await page.screenshot({
    path: info.outputPath("category-reveal.png"),
    fullPage: true,
  });
  const second = await browser.newPage();
  await second.goto("http://127.0.0.1:8788/");
  await second.locator(".study-options-trigger").click();
  await second.locator('input[name="study-mode"][value="favorites"]').check();
  await second.locator(".apply-study-options").click();
  await second.locator('[data-action="start-study"]').click();
  await expect(second.locator("#card-prompt")).toContainText("なに");
  await second.close();
  await page.locator(".study-options-trigger").click();
  await page.getByRole("switch", { name: "Shuffle cards" }).check();
  await page.locator(".apply-study-options").click();
  await page.locator(".study-options-trigger").click();
  await expect(
    page.getByRole("switch", { name: "Shuffle cards" }),
  ).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(page.locator(".card-category")).toHaveText(
    "Questions · interrogatives",
  );
  await page.locator(".study-options-trigger").click();
  await page.locator('input[name="study-mode"][value="favorites"]').check();
  await page.locator(".apply-study-options").click();
  await page.getByRole("button", { name: "Show answer", exact: true }).click();
  const favorite = (await snapshot(request)).settings.favoriteCardIds[0];
  await page.locator('[data-action="rating"][data-value="good"]').click();
  // The rating saves in the background. The session then continues with
  // another deck when one has cards, so wait for the saved schedule and the
  // continue notice instead of the end of the session.
  await expect
    .poll(scheduleState.bind(null, request, favorite))
    .not.toBe("new");
  await expect(page.locator(".notice.message")).toBeVisible();
  await page.locator(".study-options-trigger").click();
  await page.locator('input[name="study-mode"][value="all"]').check();
  await page.locator(".apply-study-options").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: info.outputPath("menus-mobile.png"),
    fullPage: true,
  });
  expect(await page.evaluate(horizontalOverflow)).toBe(false);
  // A phone session hides the app bar. Back shows it again.
  await expect(page.locator(".sidebar")).toBeHidden();
  await page.locator('[data-action="end-study"]').click();
  await page.locator('.sidebar-nav [data-action="library"]').click();
  await page.locator('input[name="search"]').fill("だれ");
  await page.locator('[data-action="study-card"]').first().click();
  await expect(page.locator("#card-prompt")).toContainText("だれ");
  const beforeReset = await snapshot(request);
  expect(
    (
      await request.post(`${api}/progress/reset`, {
        data: { expectedRevision: beforeReset.revision - 1 },
      })
    ).status(),
  ).toBe(409);
  await page.locator('[data-action="end-study"]').click();
  await page.locator('[data-action="settings"]').click();
  await page.locator(".reset-progress summary").click();
  page.once("dialog", cancelReset);
  await page.locator('[data-action="reset-progress"]').click();
  expect((await snapshot(request)).progress).toEqual(beforeReset.progress);
  page.once("dialog", confirmReset);
  await page.locator('[data-action="reset-progress"]').click();
  await expect(page.locator('[data-action="reset-progress"]')).toBeEnabled();
  const reset = await snapshot(request);
  expect(reset.cards).toEqual(beforeReset.cards);
  expect(reset.settings.favoriteCardIds).toEqual(
    beforeReset.settings.favoriteCardIds,
  );
  for (const progress of reset.progress)
    expect(progress.schedule.state).toBe("new");
  await writeFile(
    info.outputPath("syllabus-category-audit.json"),
    JSON.stringify(audit, null, 2),
  );
}
function isN5Root(deck: { id: string }): boolean {
  return deck.id === "n5-conversation-manual";
}
function hasId(id: string | undefined, progress: { cardId: string }): boolean {
  return progress.cardId === id;
}
async function scheduleState(
  request: APIRequestContext,
  cardId: string | undefined,
): Promise<string | undefined> {
  const current = await snapshot(request);
  return current.progress.find(hasId.bind(null, cardId))?.schedule.state;
}
function horizontalOverflow(): boolean {
  return document.documentElement.scrollWidth > window.innerWidth;
}

async function cancelReset(
  dialog: import("@playwright/test").Dialog,
): Promise<void> {
  await dialog.dismiss();
}
async function confirmReset(
  dialog: import("@playwright/test").Dialog,
): Promise<void> {
  await dialog.accept();
}

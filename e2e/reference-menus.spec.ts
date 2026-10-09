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
          dailyNewLimit: settings.dailyNewLimit,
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
  await page.locator("#deck").selectOption(parent.id);
  await page.locator("#study-mode").selectOption("all");
  await page.locator("#category").selectOption("Questions · interrogatives");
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
  await second.locator("#study-mode").selectOption("favorites");
  await expect(second.locator("#card-prompt")).toContainText("なに");
  await second.close();
  await page.getByRole("button", { name: "Shuffle", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Shuffle", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".card-category")).toHaveText(
    "Questions · interrogatives",
  );
  await page.locator("#study-mode").selectOption("favorites");
  await page.getByRole("button", { name: "Show answer", exact: true }).click();
  await page.locator('[data-action="rating"][data-value="good"]').click();
  await expect(page.locator(".review-card")).toHaveCount(0);
  const afterReview = await snapshot(request);
  const favorite = afterReview.settings.favoriteCardIds[0];
  expect(
    afterReview.progress.find(hasId.bind(null, favorite))?.schedule.state,
  ).not.toBe("new");
  await page.locator("#study-mode").selectOption("all");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: info.outputPath("menus-mobile.png"),
    fullPage: true,
  });
  expect(await page.evaluate(horizontalOverflow)).toBe(false);
  await page.locator('[data-action="library"]').click();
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

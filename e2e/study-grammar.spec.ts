import {
  test,
  expect,
  type APIRequestContext,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { readFile } from "node:fs/promises";
import { importPreviewSchema } from "../src/domain/model";

const api = "http://127.0.0.1:8787/api";
const lesson = [
  "00-genki-1.md",
  "12-1-words-1.md",
  "12-3-grammar.md",
  "12-4-listening.md",
];

test(
  "The grammar of a lesson opens from its decks and from a card, at the point of that card",
  grammar,
);

async function grammar(
  { page, request }: { page: Page; request: APIRequestContext },
  info: TestInfo,
): Promise<void> {
  await importLesson(request);
  const sheet = page.locator(".grammar-sheet");

  // A deck whose cards practice no grammar point has no button.
  await page.goto("/decks/genki-1-l12-words-1");
  await expect(page.locator(".deck-title-row")).toBeVisible();
  await expect(page.locator('main [data-action="grammar"]')).toHaveCount(0);

  // The listening deck shows the points of the grammar deck.
  await page.goto("/decks/genki-1-l12-listening");
  await page.locator('main [data-action="grammar"]').click();
  await expect(sheet).toBeVisible();
  await expect(sheet.locator("h2")).toHaveText("Lesson 12 · Grammar");
  await sheet
    .locator(".grammar-index button", { hasText: /^〜すぎる$/ })
    .click();
  const point = sheet.locator('[data-point="〜すぎる"]');
  await expect(point.locator("h3")).toBeInViewport();
  await expect(point.locator("h3")).toBeFocused();
  await expect(point.locator("table")).toBeVisible();
  await expect(point.locator(".grammar-examples > li")).toHaveCount(4);
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();

  // It opens at the top again.
  await page.locator('main [data-action="grammar"]').click();
  await expect(sheet.locator(".grammar-index")).toBeInViewport();
  await sheet.locator('[data-action="close-grammar"]').click();

  // On a small phone, the category of a card opens its own point.
  await page.setViewportSize({ width: 320, height: 640 });
  await page.locator('[data-action="study-deck"]').click();
  await page.locator('[data-action="reveal"]').click();
  const category = page.locator('[data-action="card-grammar"]');
  const title = (await category.innerText()).trim();
  // The prompt without its furigana.
  const front = await page.locator("#card-prompt").evaluate((node) => {
    const copy = node.cloneNode(true);
    if (!(copy instanceof Element)) return "";
    for (const reading of copy.querySelectorAll("rt, rp")) reading.remove();
    return copy.textContent.trim();
  });
  expect(front).not.toBe("");
  await category.click();
  const own = sheet.locator(`[data-point="${title}"] h3`);
  await expect(own).toBeInViewport();
  await expect(own).toBeFocused();
  for (const example of await sheet.locator(".play-line").all())
    expect(await example.getAttribute("aria-label")).not.toContain(front);
  expect(
    await sheet.evaluate((node) => node.scrollWidth <= node.clientWidth),
  ).toBe(true);
  await page.screenshot({ path: info.outputPath("card-grammar.png") });
  // The number keys rate the card, but not while the grammar is open.
  await page.keyboard.press("3");
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(category).toBeFocused();
  await expect(page.locator(".ratings")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
}

async function importLesson(request: APIRequestContext): Promise<void> {
  const files = [];
  for (const name of lesson)
    files.push({
      path: `genki-1/${name}`,
      content: await readFile(`decks/genki-1/${name}`, "utf8"),
    });
  const input = { files, media: [] };
  const response = await request.post(`${api}/import/preview`, { data: input });
  expect(response.ok(), await response.text()).toBeTruthy();
  const preview = importPreviewSchema.parse(await response.json());
  const applied = await request.post(`${api}/import/apply`, {
    data: { input, expectedContentRevision: preview.contentRevision },
  });
  expect(applied.ok(), await applied.text()).toBeTruthy();
}

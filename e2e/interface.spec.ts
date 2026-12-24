import {
  test,
  expect,
  type Page,
  type APIRequestContext,
  type TestInfo,
} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { writeFile } from "node:fs/promises";
import {
  snapshotSchema,
  importPreviewSchema,
  settingsSchema,
  studyResponseSchema,
} from "../src/domain/model";

const api = "http://127.0.0.1:8787/api";
const source = `---
deck_id: interface-review
title: Japanese · Questions and everyday conversation
prompt_language: ja
answer_language: en
---

<!-- card id="interface-what" kind="recognition" -->
なに / なん
?
what
**Romaji:** nani / nan
**Source:** Chapter 4 · Questions · line 257.
**Context:** {"usage": "何を asks what the action is about. Japanese puts the verb last; English puts tomorrow last here.", "phrases": [{"id": 1, "ja": "何を", "reading": "なにを", "en": "What"}, {"id": 2, "ja": "明日", "reading": "あした", "en": "tomorrow?"}, {"id": 3, "ja": "作りますか。", "reading": "つくりますか", "en": "will you make"}], "englishOrder": [1, 3, 2]}

<!-- card id="interface-long" kind="recognition" -->
もう少しゆっくり話していただけますか。
?
Could you speak a little more slowly?
**Direct:** A little more slowly, can (I) not receive (your) speaking?
**Words:** [["もう少し", "a little more"], ["ゆっくり", "slowly"], ["話していただけますか。", "can (I) not receive (your) speaking?"]]
**Reading:** もうすこしゆっくりはなしていただけますか。
**Notes:** A polite request when you need more time to understand.
**Source:** Classroom notes.
`;

test(
  "Compact review: exact answer, keyboard save, three themes, French, narrow layout, text resize, and accessibility",
  reviewInterface,
);

async function reviewInterface(
  { page, request }: { page: Page; request: APIRequestContext },
  info: TestInfo,
): Promise<void> {
  const before = snapshotSchema.parse(
    await (await request.get(`${api}/sync`)).json(),
  );
  const preferences = settingsSchema.parse({
    ...before.settings,
    locale: "en",
    themeId: "light",
  });
  expect(
    (await request.put(`${api}/settings`, { data: preferences })).ok(),
  ).toBeTruthy();
  const input = {
    files: [{ path: "interface-review.md", content: source }],
    media: [],
  };
  const preview = importPreviewSchema.parse(
    await (await request.post(`${api}/import/preview`, { data: input })).json(),
  );
  expect(
    (
      await request.post(`${api}/import/apply`, {
        data: { input, expectedContentRevision: preview.contentRevision },
      })
    ).ok(),
  ).toBeTruthy();
  await page.goto("/");
  await expect(page.locator(".deck-search-trigger")).toBeEnabled();
  await page.locator(".deck-search-trigger").focus();
  await page.keyboard.press("Meta+k");
  const finder = page.getByRole("dialog");
  await expect(finder).toBeVisible();
  await expect(finder.getByRole("searchbox")).toBeFocused();
  await finder.getByRole("searchbox").fill("no-matching-lesson-12345");
  await expect(finder.locator("[role=status]")).toContainText(
    "No decks or categories match",
  );
  await page.keyboard.press("Escape");
  await expect(finder).not.toBeVisible();
  await expect(page.locator(".deck-search-trigger")).toBeFocused();
  await page.keyboard.press("Control+k");
  await expect(finder.getByRole("searchbox")).toHaveValue("");
  await finder.getByRole("searchbox").fill("いただけますか");
  await expect(finder.locator(".deck-search-result")).toHaveCount(1);
  await finder.getByRole("searchbox").fill("いたたけますか");
  await expect(finder.locator(".deck-search-result")).toHaveCount(0);
  await finder.getByRole("searchbox").fill("more slowly");
  await expect(finder.locator(".deck-search-result")).toHaveCount(1);
  await finder.getByRole("searchbox").fill("everyday interface-review");
  await expect(finder.locator(".deck-search-result")).toHaveCount(1);
  const searchAudit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(searchAudit.violations).toEqual([]);
  await page.screenshot({
    path: info.outputPath("deck-search-desktop.png"),
    fullPage: true,
  });
  await page.keyboard.press("ArrowDown");
  await expect(finder.locator(".deck-search-result")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(finder).not.toBeVisible();
  await page.locator(".study-options-trigger").click();
  await expect(page.locator("#deck")).toHaveValue("interface-review");
  await page.keyboard.press("Escape");
  await expect(page.locator(".prompt")).toHaveText("なに / なん");
  const reviewsBefore = await completedReviews(request);
  await expect(page.getByRole("progressbar")).toHaveAttribute("value", "0");
  await page.locator('[data-action="answer-mode"][data-value="typed"]').click();
  await page.locator("[data-action=check]").click();
  await expect(page.locator("#answer")).toBeFocused();
  expect(await page.locator("#answer").evaluate(inputIsInvalid)).toBeTruthy();
  await page.locator("#answer").fill("what");
  await expect(page.locator(".study-options-trigger")).toContainText(
    "Scheduled",
  );
  await page.locator("#answer").press("Enter");
  await expect(page.locator("#feedback-heading")).toBeFocused();
  await expect(page.locator(".reference-row")).toHaveText("what");
  await expect(page.locator(".submitted")).toHaveCount(0);
  await expect(page.getByText("what", { exact: true })).toHaveCount(1);
  await expect(page.locator(".feedback")).not.toContainText("Source:");
  await expect(
    page.getByRole("button", { name: "Continue", exact: true }),
  ).toHaveCount(0);
  await expect(page.locator(".study-options-trigger")).toHaveCount(1);
  await page.screenshot({
    path: info.outputPath("simplified-review-desktop.png"),
    fullPage: true,
  });
  const evidence = [];
  for (const theme of ["Light", "Dark", "Village of Hollows"]) {
    await page.locator("[data-action=settings]").click();
    await page.getByRole("button", { name: theme, exact: true }).click();
    const settingsAudit = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(settingsAudit.violations).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(page.locator(".settings-drawer")).toHaveCount(0);
    await page.locator("[data-action=study]").click();
    await expect(page.locator(".reference-row")).toHaveText("what");
    const audit = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(audit.violations).toEqual([]);
    const pairs = await page.evaluate(renderedPairs);
    const measured = pairs.map(measurePair);
    for (const pair of measured)
      expect(pair.ratio, `${theme}: ${pair.role}`).toBeGreaterThanOrEqual(
        pair.threshold,
      );
    evidence.push({ theme, violations: audit.violations, contrast: measured });
  }
  await page.locator("[data-action=settings]").click();
  await page.getByRole("button", { name: "Français", exact: true }).click();
  await page
    .getByRole("button", { name: "Village des ombres", exact: true })
    .click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".settings-drawer")).toHaveCount(0);
  await page.locator("[data-action=study]").click();
  await page.setViewportSize({ width: 320, height: 800 });
  await expect.poll(pageFits.bind(null, page)).toBe(true);
  await page.screenshot({
    path: info.outputPath("simplified-review-mobile-fr.png"),
    fullPage: true,
  });
  const textResize = await page.addStyleTag({
    content: "html { font-size: 200% !important; }",
  });
  await expect.poll(pageFits.bind(null, page)).toBe(true);
  await expect(
    page.locator("[data-action=rating][data-value=good]"),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("text-resize-200.png"),
    fullPage: true,
  });
  await textResize.evaluate(removeStyle);
  await page.evaluate(setRtl);
  await expect.poll(pageFits.bind(null, page)).toBe(true);
  await page.evaluate(setLtr);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator("#feedback-heading").focus();
  await page.keyboard.press("Tab");
  await expect(
    page.locator("[data-action=rating][data-value=again]"),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(
    page.locator("[data-action=rating][data-value=good]"),
  ).toBeFocused();
  const focus = await page
    .locator("[data-action=rating][data-value=good]")
    .evaluate(focusIndicator);
  expect(focus.style).not.toBe("none");
  expect(focus.width).toBeGreaterThanOrEqual(2);
  await page.keyboard.press("Enter");
  await expect(page.locator("#answer")).toBeFocused();
  await expect(page.locator(".prompt rt")).toHaveText(["すこ", "はな"]);
  // A learner copies the prompt into a translator, so the reading stays out.
  expect(await page.locator(".prompt").evaluate(selectedText)).toBe(
    "もう少しゆっくり話していただけますか。",
  );
  await expect(page.getByRole("progressbar")).toHaveAttribute("value", "1");
  await expect
    .poll(completedReviews.bind(null, request))
    .toBe(reviewsBefore + 1);
  await page.setViewportSize({ width: 320, height: 800 });
  await expect.poll(pageFits.bind(null, page)).toBe(true);
  await page.screenshot({
    path: info.outputPath("furigana-mobile.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator("[data-action=reveal]").click();
  await expect(page.locator(".reference-row")).toHaveText(
    "A little more slowly, can (I) not receive (your) speaking?",
  );
  await expect(page.locator(".word-chunk [lang=ja]")).toHaveText([
    "もう少し",
    "ゆっくり",
    "話していただけますか。",
  ]);
  await expect(page.locator(".answer-second")).toHaveText(
    "Could you speak a little more slowly?",
  );
  await expect(page.locator(".reference-row")).not.toContainText("Source:");
  await page.locator("[data-action=rating][data-value=hard]").click();
  // This deck has no more cards, so the session continues with another deck
  // when one has cards. Return to this deck before changing the mode.
  await expect(page.locator(".notice.message")).toBeVisible();
  await expect
    .poll(completedReviews.bind(null, request))
    .toBe(reviewsBefore + 2);
  await page.locator(".study-options-trigger").click();
  await page.locator("#collection").click();
  await page.locator('[role="option"][data-value="interface-review"]').click();
  await page.locator('input[name="study-mode"][value="hard"]').check();
  await page.locator(".apply-study-options").click();
  await expect(page.locator(".prompt rt")).toHaveText(["すこ", "はな"]);
  await page.locator(".study-options-trigger").click();
  await page.locator('input[name="study-mode"][value="new"]').check();
  await page.locator(".apply-study-options").click();
  await expect(
    page.getByRole("heading", { name: "Aucun mot dans ce mode" }),
  ).toBeVisible();
  await page.locator(".study-options-trigger").click();
  await page.locator('input[name="study-mode"][value="scheduled"]').check();
  await page.locator(".apply-study-options").click();
  await expect(
    page.getByRole("heading", { name: "Vous êtes à jour." }),
  ).toBeVisible();
  await page.locator(".study-options-trigger").click();
  await page.locator('input[name="study-mode"][value="all"]').check();
  await page.locator(".apply-study-options").click();
  await expect(page.locator(".prompt")).toHaveText("なに / なん");
  await page.screenshot({
    path: info.outputPath("study-modes.png"),
    fullPage: true,
  });
  const hardQueue = studyResponseSchema.parse(
    await (
      await request.get(`${api}/study?deck=interface-review&mode=hard`)
    ).json(),
  );
  expect(hardQueue.items.map(studyCardId)).toEqual(["interface-long"]);
  expect((await request.get(`${api}/study?mode=unknown`)).status()).toBe(400);
  await page.locator("[data-action=library]").click();
  await expect(page.locator("#main")).toBeFocused();
  await page
    .locator('[data-action="open-deck"][data-value="interface-review"]')
    .first()
    .click();
  await expect(page.locator(".library-card")).toHaveCount(2);
  await expect(page.locator(".library-prompt rt")).toHaveText(["すこ", "はな"]);
  await expect(page.locator(".deck-sources")).not.toHaveAttribute("open", "");
  await page.screenshot({
    path: info.outputPath("simplified-library.png"),
    fullPage: true,
  });
  await page.locator("[data-action=stats]").click();
  // The year heatmap ends today, and today has reviews. The page is French.
  await expect(page.locator(".heatmap .heat-today")).toHaveCount(1);
  await expect(page.locator(".heatmap .chart-readout")).toHaveText(
    /: \d+ révisions?$/,
  );
  await page.screenshot({
    path: info.outputPath("focused-progress-desktop.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 320, height: 800 });
  await expect.poll(pageFits.bind(null, page)).toBe(true);
  await page.screenshot({
    path: info.outputPath("focused-progress-mobile.png"),
    fullPage: true,
  });
  // Exercise menus and filters in French with enlarged text, then inspect import.
  for (const destination of ["settings", "library", "stats", "import"]) {
    await page.locator(`[data-action=${destination}]`).first().click();
    if (destination === "stats")
      await expect(page.locator(".heatmap .heat-today")).toHaveCount(1);
    const enlarged = await page.addStyleTag({
      content: "html { font-size: 200% !important; }",
    });
    await expect.poll(pageFits.bind(null, page), destination).toBe(true);
    await page.screenshot({
      path: info.outputPath(`polish-${destination}-mobile.png`),
      fullPage: true,
    });
    await enlarged.evaluate(removeStyle);
    const audit = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(audit.violations, destination).toEqual([]);
    if (destination === "settings") {
      await page.keyboard.press("Escape");
      await expect(page.locator(".settings-drawer")).toHaveCount(0);
    }
    if (destination === "stats")
      await page.locator("[data-action=library]").click();
  }
  await page
    .locator("input[name=import-files]")
    .first()
    .setInputFiles({
      name: "interface-review.md",
      mimeType: "text/markdown",
      buffer: Buffer.from(source),
    });
  await expect(page.locator(".import-changes")).toBeVisible();
  await page.locator(".import-changes").focus();
  await expect(page.locator(".import-changes")).toBeFocused();
  const enlargedPreview = await page.addStyleTag({
    content: "html { font-size: 200% !important; }",
  });
  await expect.poll(pageFits.bind(null, page)).toBe(true);
  await page.screenshot({
    path: info.outputPath("polish-import-preview-mobile.png"),
    fullPage: true,
  });
  await enlargedPreview.evaluate(removeStyle);
  // Cancel returns to the file choice. The import dialog stays open.
  await page.locator("[data-action=cancel-import]").click();
  await expect(page.locator(".import-preview")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator(".import-modal")).not.toBeVisible();
  await page.locator("[data-action=library]").click();
  await page.locator("input[name=search]").fill("no-matching-card-12345");
  await expect(page.locator(".library-card")).toHaveCount(0);
  await page.locator("[data-action=clear-filters]").click();
  await expect(page.locator("input[name=search]")).toHaveValue("");
  await expect(page.locator(".library-card").first()).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator("[data-action=settings]").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator(".learning-drawer")).toHaveCSS(
    "transform",
    "matrix(1, 0, 0, 1, 0, 0)",
  );
  await page.screenshot({
    path: info.outputPath("polish-settings-desktop.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 320, height: 800 });
  await page.keyboard.press("Escape");
  await expect(page.locator(".settings-drawer")).toHaveCount(0);
  await page.locator(".deck-search-trigger").click();
  await page
    .getByRole("dialog")
    .getByRole("searchbox")
    .fill("interface-review");
  await expect.poll(pageFits.bind(null, page)).toBe(true);
  await page.screenshot({
    path: info.outputPath("deck-search-mobile-fr.png"),
    fullPage: true,
  });
  await page.keyboard.press("Escape");
  const after = snapshotSchema.parse(
    await (await request.get(`${api}/sync`)).json(),
  );
  expect(after.progress.find(isReviewedCard)?.version).toBe(1);
  await writeFile(
    info.outputPath("interface-verification.json"),
    JSON.stringify(
      {
        evidence,
        narrowWidth: 320,
        textResize: "200%",
        rtlOverflow: false,
        keyboardSave: true,
        duplicateAnswer: false,
        focus,
        reviewVersion: 1,
      },
      null,
      2,
    ),
  );
}
async function completedReviews(request: APIRequestContext): Promise<number> {
  const stats: unknown = await (await request.get(`${api}/stats`)).json();
  if (
    typeof stats !== "object" ||
    stats === null ||
    !("reviews" in stats) ||
    typeof stats.reviews !== "number"
  )
    throw new Error("Unexpected stats response");
  return stats.reviews;
}
function isReviewedCard(progress: { cardId: string }): boolean {
  return progress.cardId === "interface-what";
}
function inputIsInvalid(element: HTMLElement): boolean {
  return element instanceof HTMLTextAreaElement && !element.validity.valid;
}
function fitsViewport(): boolean {
  return document.documentElement.scrollWidth <= innerWidth;
}
// Charts take their width from a resize observer, so a check right after a
// resize waits for the next layout.
async function pageFits(page: Page): Promise<boolean> {
  return page.evaluate(fitsViewport);
}
function setRtl(): void {
  document.documentElement.dir = "rtl";
}
function setLtr(): void {
  document.documentElement.dir = "ltr";
}
function removeStyle(element: HTMLElement): void {
  element.remove();
}
function selectedText(element: HTMLElement): string {
  const selection = getSelection();
  selection?.selectAllChildren(element);
  const text = selection?.toString().trim() ?? "";
  selection?.removeAllRanges();
  return text;
}
function focusIndicator(element: HTMLElement): {
  style: string;
  width: number;
} {
  const style = getComputedStyle(element);
  return { style: style.outlineStyle, width: parseFloat(style.outlineWidth) };
}
type ColorPair = {
  role: string;
  foreground: string;
  background: string;
  threshold: number;
};
function renderedPairs(): ColorPair[] {
  const card = document.querySelector(".review-card");
  const rating = document.querySelector(".rating");
  const legend = document.querySelector(".rating-fieldset legend");
  if (!card || !rating || !legend) throw new Error("Missing review controls");
  const surface = getComputedStyle(card).backgroundColor;
  const control = getComputedStyle(rating);
  return [
    {
      role: "Control boundary",
      foreground: control.borderTopColor,
      background: surface,
      threshold: 3,
    },
    {
      role: "Rating label",
      foreground: control.color,
      background: surface,
      threshold: 4.5,
    },
    {
      role: "Secondary text",
      foreground: getComputedStyle(legend).color,
      background: surface,
      threshold: 4.5,
    },
  ];
}
function luminance(color: string): number {
  const channels = color.match(/[\d.]+/g);
  if (!channels || channels.length < 3)
    throw new Error(`Unsupported computed color: ${color}`);
  const values = channels.slice(0, 3).map(linearChannel);
  return (
    (values[0] ?? 0) * 0.2126 +
    (values[1] ?? 0) * 0.7152 +
    (values[2] ?? 0) * 0.0722
  );
}
function linearChannel(value: string): number {
  const channel = Number(value) / 255;
  return channel <= 0.04045
    ? channel / 12.92
    : ((channel + 0.055) / 1.055) ** 2.4;
}
function measurePair(pair: ColorPair): ColorPair & { ratio: number } {
  const foreground = luminance(pair.foreground);
  const background = luminance(pair.background);
  return {
    ...pair,
    ratio:
      (Math.max(foreground, background) + 0.05) /
      (Math.min(foreground, background) + 0.05),
  };
}

function studyCardId(item: { card: { id: string } }): string {
  return item.card.id;
}

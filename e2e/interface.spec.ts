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
**Reading:** もうすこしゆっくりはなしていただけますか。
**Notes:** A polite request when you need more time to understand.
**Source:** Classroom notes.
`;

test(
  "Compact review: exact answer, keyboard save, five themes, French, narrow layout, text resize, and accessibility",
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
    themeId: "sage",
    dailyNewLimit: 100,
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
    "No lessons or decks match",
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
  await expect(page.locator("#deck")).toHaveValue("interface-review");
  await expect(page.locator(".prompt")).toHaveText("なに / なん");
  await expect(
    page.locator(".progress-widget").nth(1).locator("strong"),
  ).not.toHaveText("—");
  const reviewsBefore = Number(
    (
      await page
        .locator(".progress-widget")
        .nth(1)
        .locator("strong")
        .innerText()
    ).replaceAll(",", ""),
  );
  await expect(page.getByRole("progressbar")).toHaveAttribute("value", "0");
  await page.locator("[data-action=check]").click();
  await expect(page.locator("#answer")).toBeFocused();
  expect(await page.locator("#answer").evaluate(inputIsInvalid)).toBeTruthy();
  await page.locator("#answer").fill("what");
  await expect(page.locator(".header #deck")).toHaveValue("interface-review");
  await expect(page.locator(".header #study-mode")).toHaveValue("scheduled");
  await page.locator("#answer").press("Enter");
  await expect(page.locator("#feedback-heading")).toBeFocused();
  await expect(page.locator(".reference-row")).toHaveText("what");
  await expect(page.locator(".submitted")).toHaveCount(0);
  await expect(page.getByText("what", { exact: true })).toHaveCount(1);
  await expect(page.locator(".feedback")).not.toContainText("Source:");
  await expect(
    page.getByRole("button", { name: "Continue", exact: true }),
  ).toHaveCount(0);
  await expect(page.locator("#deck")).toHaveCount(1);
  await page.screenshot({
    path: info.outputPath("simplified-review-desktop.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "Word context", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("何を");
  await expect(page.getByRole("dialog").locator("ruby")).toHaveCount(3);
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Word context", exact: true }),
  ).toBeFocused();
  await page
    .getByRole("button", { name: "English translation", exact: true })
    .click();
  const translation = page.getByRole("dialog");
  await expect(
    translation.locator('[lang="ja"] [data-phrase="1"]'),
  ).toContainText("何を");
  await expect(
    translation.locator('[lang="en"] [data-phrase="1"]'),
  ).toContainText("What");
  await expect(translation.locator('[lang="en"] .phrase-chip')).toHaveText([
    "1What",
    "3will you make",
    "2tomorrow?",
  ]);
  const drawerAudit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(drawerAudit.violations).toEqual([]);
  await page.screenshot({
    path: info.outputPath("translation-drawer.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 320, height: 740 });
  await expect(translation).toBeVisible();
  await translation.getByRole("button", { name: "Close", exact: true }).click();
  await page.setViewportSize({ width: 1280, height: 900 });
  const evidence = [];
  for (const theme of [
    "Sage",
    "Plum",
    "Pastel",
    "Night",
    "Village of Hollows",
  ]) {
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
  await page.getByRole("button", { name: "Pastel", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".settings-drawer")).toHaveCount(0);
  await page.locator("[data-action=study]").click();
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await page.evaluate(fitsViewport)).toBeTruthy();
  await page.screenshot({
    path: info.outputPath("simplified-review-mobile-fr.png"),
    fullPage: true,
  });
  const textResize = await page.addStyleTag({
    content: "html { font-size: 200% !important; }",
  });
  expect(await page.evaluate(fitsViewport)).toBeTruthy();
  await expect(
    page.locator("[data-action=rating][data-value=good]"),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("text-resize-200.png"),
    fullPage: true,
  });
  await textResize.evaluate(removeStyle);
  await page.evaluate(setRtl);
  expect(await page.evaluate(fitsViewport)).toBeTruthy();
  await page.evaluate(setLtr);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator("#feedback-heading").focus();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "En contexte", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Traduction anglaise", exact: true }),
  ).toBeFocused();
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
  await expect(page.getByRole("progressbar")).toHaveAttribute("value", "1");
  await expect(
    page.locator(".progress-widget").nth(1).locator("strong"),
  ).toHaveText(String(reviewsBefore + 1));
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await page.evaluate(fitsViewport)).toBeTruthy();
  await page.screenshot({
    path: info.outputPath("furigana-mobile.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator("[data-action=reveal]").click();
  await expect(page.locator(".reference-row")).toHaveText(
    "Could you speak a little more slowly?",
  );
  await expect(page.locator(".reference-row")).not.toContainText("Source:");
  await page.getByText("Notes", { exact: true }).click();
  await expect(page.locator(".feedback details[open]")).toContainText(
    "A polite request",
  );
  await page.locator("[data-action=rating][data-value=hard]").click();
  await expect(page.locator(".review-card")).toHaveCount(0);
  await page.locator("#study-mode").selectOption("hard");
  await expect(page.locator(".prompt rt")).toHaveText(["すこ", "はな"]);
  await page.locator("#study-mode").selectOption("new");
  await expect(
    page.getByRole("heading", { name: "Aucun mot dans ce mode" }),
  ).toBeVisible();
  await page.locator("#study-mode").selectOption("scheduled");
  await expect(
    page.getByRole("heading", { name: "Vous êtes à jour." }),
  ).toBeVisible();
  await page.locator("#study-mode").selectOption("all");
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
  await expect(page.locator(".library-card")).toHaveCount(2);
  await expect(page.locator(".library-prompt rt")).toHaveText(["すこ", "はな"]);
  await expect(page.locator(".deck-sources")).not.toHaveAttribute("open", "");
  await page.screenshot({
    path: info.outputPath("simplified-library.png"),
    fullPage: true,
  });
  await page.locator("[data-action=stats]").click();
  await expect(page.locator(".activity-chart li")).toHaveCount(7);
  await expect(page.locator(".activity-chart li").last()).not.toHaveAttribute(
    "aria-label",
    /: 0$/,
  );
  await page.screenshot({
    path: info.outputPath("focused-progress-desktop.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await page.evaluate(fitsViewport)).toBeTruthy();
  await page.screenshot({
    path: info.outputPath("focused-progress-mobile.png"),
    fullPage: true,
  });
  // Exercise menus and filters in French with enlarged text, then inspect import.
  for (const destination of ["settings", "library", "stats", "import"]) {
    await page.locator(`[data-action=${destination}]`).first().click();
    if (destination === "stats")
      await expect(page.locator(".activity-chart li")).toHaveCount(7);
    const enlarged = await page.addStyleTag({
      content: "html { font-size: 200% !important; }",
    });
    expect(await page.evaluate(fitsViewport), destination).toBeTruthy();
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
  expect(await page.evaluate(fitsViewport)).toBeTruthy();
  await page.screenshot({
    path: info.outputPath("polish-import-preview-mobile.png"),
    fullPage: true,
  });
  await enlargedPreview.evaluate(removeStyle);
  await page.locator("[data-action=cancel-import]").click();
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
  expect(await page.evaluate(fitsViewport)).toBeTruthy();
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
function isReviewedCard(progress: { cardId: string }): boolean {
  return progress.cardId === "interface-what";
}
function inputIsInvalid(element: HTMLElement): boolean {
  return element instanceof HTMLTextAreaElement && !element.validity.valid;
}
function fitsViewport(): boolean {
  return document.documentElement.scrollWidth <= innerWidth;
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

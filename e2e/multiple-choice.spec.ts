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
  backupSchema,
  reviewSchema,
  settingsSchema,
} from "../src/domain/model";

const api = "http://127.0.0.1:8787/api";
const source = `---
deck_id: choice-review
title: Choice review
prompt_language: ja
answer_language: en
---
<!-- card id="choice-flour" kind="recognition" -->
小麦粉
?
flour
**Words:** [["小麦粉", "flour"]]
**Reading:** こむぎこ

<!-- card id="choice-sugar" kind="recognition" -->
砂糖
?
sugar
**Words:** [["砂糖", "sugar"]]

<!-- card id="choice-egg" kind="recognition" -->
卵
?
egg!
**Words:** [["卵", "egg!"]]

<!-- card id="choice-milk" kind="recognition" -->
牛乳
?
milk
**Words:** [["牛乳", "milk"]]

<!-- card id="choice-milk-again" kind="recognition" -->
ミルク
?
milk.
**Words:** [["ミルク", "milk."]]
`;

function hiddenHeight(): number {
  return document.documentElement.scrollHeight - window.innerHeight;
}
test(
  "Multiple choice: wrong and correct answers, persisted evaluation, FSRS, keyboard and narrow layout",
  reviewChoices,
);
async function reviewChoices(
  { page, request }: { page: Page; request: APIRequestContext },
  info: TestInfo,
): Promise<void> {
  const input = {
    files: [{ path: "choice-review.md", content: source }],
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
  await startChoiceReview(page);
  await expect(page.locator("#answer")).toHaveCount(0);
  await expect(page.locator(".answer-choice")).toHaveCount(4);
  // In Choice mode, Space plays the prompt, as Enter does.
  const play = page.locator(".play-prompt");
  await expect(play).toHaveAttribute("aria-pressed", "false", {
    timeout: 15_000,
  });
  await page.evaluate(blurFocus);
  await page.keyboard.press("Space");
  await expect(play).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".answer-choice")).toHaveCount(4);
  await expect(
    page.getByRole("button", { name: "English translation", exact: true }),
  ).toHaveCount(0);
  const before = snapshotSchema.parse(
    await (await request.get(`${api}/sync`)).json(),
  );
  const prompt = await page.locator(".prompt").innerText();
  const card = before.cards.find(matchesPrompt.bind(null, prompt));
  if (!card) throw new Error("Fixture card missing");
  const correct = card.back.split("\n")[0];
  const wrong = page
    .locator(".answer-choice")
    .filter({ hasNotText: correct ?? "" })
    .first();
  await wrong.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#feedback-heading")).toContainText("Incorrect");
  // A choice also shows the Japanese part by part, as the other formats do.
  await expect(page.locator(".word-chunk")).toHaveCount(1);
  // Enter chooses the suggested rating: Again after a wrong answer.
  await page.evaluate(blurFocus);
  await page.keyboard.press("Enter");
  await expect(page.locator(".answer-choice")).toHaveCount(4);
  const secondPrompt = await page.locator(".prompt").innerText();
  const secondCard = before.cards.find(matchesPrompt.bind(null, secondPrompt));
  if (!secondCard) throw new Error("Second card missing");
  // On a phone the whole question fits: the bar has one row, and the page does
  // not scroll. The sizes are the screen without the bars of the browser.
  for (const [width, height] of [
    [390, 664],
    [375, 548],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.locator(".answer-choice").last()).toBeInViewport({
      ratio: 1,
    });
    await expect.poll(page.evaluate.bind(page, hiddenHeight)).toBe(0);
    const bar = await page.locator(".study-bar").boundingBox();
    expect(bar?.height).toBeLessThanOrEqual(60);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const audit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(audit.violations).toEqual([]);
  await page.screenshot({
    path: info.outputPath("multiple-choice-mobile.png"),
    fullPage: true,
  });
  await page
    .locator(".answer-choice")
    .filter({ hasText: secondCard.back.split("\n")[0] ?? "" })
    .click();
  await expect(page.locator("#feedback-heading")).toContainText("Correct");
  // Space replays the prompt. Enter then chooses Good after a correct answer.
  await page.evaluate(blurFocus);
  await page.keyboard.press("Space");
  await expect(play).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Enter");
  await expect(page.locator(".answer-choice")).toHaveCount(4);
  // Ratings save in the background, so wait until both reach the server.
  // A large collection from an earlier test makes each save slower.
  await expect
    .poll(choiceReviewCount.bind(null, request), { timeout: 30_000 })
    .toBe(2);
  const after = backupSchema.parse(
    await (await request.get(`${api}/export`)).json(),
  ).collection;
  const attempts = after.attempts.filter(isChoiceAttempt);
  expect(attempts).toHaveLength(2);
  expect(attempts.map(attemptOutcome).sort()).toEqual(["correct", "incorrect"]);
  const reviews = after.reviews.filter(isChoiceReview);
  expect(reviews).toHaveLength(2);
  expect(reviews.map(reviewRating).sort()).toEqual(["again", "good"]);
  await writeFile(
    info.outputPath("multiple-choice-history.json"),
    JSON.stringify({ attempts, reviews }, null, 2),
  );
  await page.locator('[data-action="answer-mode"][data-value="typed"]').click();
  await expect(page.locator("#answer")).toBeVisible();
}
test(
  "Multiple choice in Village of Hollows: retry pose, reduced motion, phone ratings, learner correction",
  correctWrongChoice,
);
async function correctWrongChoice(
  { page, request }: { page: Page; request: APIRequestContext },
  info: TestInfo,
): Promise<void> {
  const original = settingsSchema.parse(
    await (await request.get(`${api}/settings`)).json(),
  );
  expect(
    (
      await request.put(`${api}/settings`, {
        data: { ...original, themeId: "hollows" },
      })
    ).ok(),
  ).toBeTruthy();
  const reviewsBefore = await choiceReviewCount(request);
  await page.goto("/");
  await startChoiceReview(page);
  await expect(page.locator(".hollow-companion")).toHaveClass(/mood-neutral/);
  const snapshot = snapshotSchema.parse(
    await (await request.get(`${api}/sync`)).json(),
  );
  const prompt = await page.locator(".prompt").innerText();
  const card = snapshot.cards.find(matchesPrompt.bind(null, prompt));
  if (!card) throw new Error("Fixture card missing");
  await page
    .locator(".answer-choice")
    .filter({ hasNotText: card.back.split("\n")[0] ?? "" })
    .first()
    .click();
  await expect(page.locator("#feedback-heading")).toContainText("Incorrect");
  await expect(page.locator(".pose-retry")).toHaveCSS("opacity", "1");
  await expect(page.locator(".pose-retry")).not.toHaveCSS("transform", "none");
  const retryMotion = await page
    .locator(".hollow-companion")
    .evaluate(sampleMaaMotion);
  expect(retryMotion.start).not.toBe(retryMotion.middle);
  await page.locator(".hollow-companion").evaluate(finishMaaMotion);
  // The companion peeks above the card edge.
  const companion = await page.locator(".hollow-companion").boundingBox();
  const review = await page.locator(".review-card").boundingBox();
  if (!companion || !review) throw new Error("Missing peeking companion");
  expect(companion.y).toBeLessThan(review.y);
  expect(companion.y + companion.height).toBeLessThanOrEqual(review.y + 3);
  await page.screenshot({
    path: info.outputPath("hollows-retry.png"),
    fullPage: true,
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".hollow-companion")).toHaveCSS(
    "animation-name",
    "none",
  );
  await expect(page.locator(".pose-retry")).toHaveCSS("transform", "none");
  // On a phone the session hides the app bar, and the ratings stick to the
  // bottom edge. So every rating is in view without a scroll, also in the
  // small window of a phone browser.
  await page.setViewportSize({ width: 375, height: 548 });
  await expect(page.locator(".sidebar")).toBeHidden();
  for (const rating of ["again", "hard", "good", "easy"]) {
    const box = await page
      .locator(`[data-action=rating][data-value=${rating}]`)
      .boundingBox();
    if (!box) throw new Error(`Missing ${rating} rating`);
    expect(box.y + box.height).toBeLessThanOrEqual(548);
  }
  await page.screenshot({ path: info.outputPath("hollows-phone-retry.png") });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  // Good after a wrong choice disputes the answer key.
  await page.locator("[data-action=rating][data-value=good]").click();
  await expect(page.locator(".answer-choice")).toHaveCount(4);
  await expect
    .poll(choiceReviewCount.bind(null, request), { timeout: 30_000 })
    .toBe(reviewsBefore + 1);
  // The export orders reviews by ID. Sort them by time to get the newest.
  const saved = backupSchema
    .parse(await (await request.get(`${api}/export`)).json())
    .collection.reviews.filter(isChoiceReview)
    .sort(byReviewTime)
    .at(-1);
  if (!saved || saved.input.kind !== "evaluated")
    throw new Error("Expected evaluated review");
  expect(saved.input.assessment).toBe("incorrect");
  expect(saved.input.correction).toEqual({
    kind: "corrected",
    outcome: "correct",
  });
  expect(saved.input.rating).toBe("good");
  // The same review again returns the saved review. A changed review with
  // the same id is refused.
  const duplicate = await request.post(`${api}/reviews`, {
    data: saved.input,
  });
  expect(duplicate.ok()).toBeTruthy();
  expect(reviewSchema.parse(await duplicate.json())).toEqual(saved);
  const reused = await request.post(`${api}/reviews`, {
    data: { ...saved.input, correction: { kind: "none" } },
  });
  expect(reused.status()).toBe(409);
  const latest = settingsSchema.parse(
    await (await request.get(`${api}/settings`)).json(),
  );
  expect(
    (
      await request.put(`${api}/settings`, {
        data: { ...latest, themeId: original.themeId },
      })
    ).ok(),
  ).toBeTruthy();
}
async function startChoiceReview(page: Page): Promise<void> {
  await page.locator(".study-options-trigger").click();
  await page.locator("#collection").click();
  await page.locator('[role="option"][data-value="choice-review"]').click();
  await page.locator(".apply-study-options").click();
  await page.locator(".study-options-trigger").click();
  await page.locator('input[name="study-mode"][value="all"]').check();
  await page.locator(".apply-study-options").click();
  await page.locator('[data-action="start-study"]').click();
  await page
    .locator('[data-action="answer-mode"][data-value="choice"]')
    .click();
}
async function choiceReviewCount(request: APIRequestContext): Promise<number> {
  const backup = backupSchema.parse(
    await (await request.get(`${api}/export`)).json(),
  );
  return backup.collection.reviews.filter(isChoiceReview).length;
}
function matchesPrompt(prompt: string, card: { front: string }): boolean {
  return prompt.replaceAll(/\s/g, "").startsWith(card.front);
}
function isChoiceAttempt(attempt: { rubricVersion: string }): boolean {
  return attempt.rubricVersion === "choice-v1";
}
function attemptOutcome(
  attempt: import("../src/domain/model").AnswerAttempt,
): string {
  return attempt.evaluation.kind === "classified"
    ? attempt.evaluation.outcome
    : attempt.evaluation.kind;
}
function isChoiceReview(review: import("../src/domain/model").Review): boolean {
  return review.content.deckId === "choice-review";
}
function byReviewTime(
  first: import("../src/domain/model").Review,
  second: import("../src/domain/model").Review,
): number {
  return first.reviewedAt - second.reviewedAt;
}
function reviewRating(review: import("../src/domain/model").Review): string {
  return review.input.rating;
}
function blurFocus(): void {
  if (document.activeElement instanceof HTMLElement)
    document.activeElement.blur();
}
function sampleMaaMotion(element: HTMLElement): {
  start: string;
  middle: string;
} {
  const animation = element.getAnimations()[0];
  if (!animation) throw new Error("Maa reaction animation is missing");
  animation.pause();
  animation.currentTime = 0;
  const start = getComputedStyle(element).transform;
  animation.currentTime = 150;
  return { start, middle: getComputedStyle(element).transform };
}
function finishMaaMotion(element: HTMLElement): void {
  for (const animation of element.getAnimations()) animation.finish();
}

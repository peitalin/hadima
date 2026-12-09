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
**Reading:** こむぎこ

<!-- card id="choice-sugar" kind="recognition" -->
砂糖
?
sugar

<!-- card id="choice-egg" kind="recognition" -->
卵
?
egg

<!-- card id="choice-milk" kind="recognition" -->
牛乳
?
milk
`;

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
  // Enter chooses the suggested rating: Again after a wrong answer.
  await page.evaluate(blurFocus);
  await page.keyboard.press("Enter");
  await expect(page.locator(".answer-choice")).toHaveCount(4);
  const secondPrompt = await page.locator(".prompt").innerText();
  const secondCard = before.cards.find(matchesPrompt.bind(null, secondPrompt));
  if (!secondCard) throw new Error("Second card missing");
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
function reviewRating(review: import("../src/domain/model").Review): string {
  return review.input.rating;
}
function blurFocus(): void {
  if (document.activeElement instanceof HTMLElement)
    document.activeElement.blur();
}

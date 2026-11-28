import {
  test,
  expect,
  type Page,
  type Route,
  type APIRequestContext,
  type TestInfo,
} from "@playwright/test";
import { writeFile } from "node:fs/promises";
import {
  attemptSchema,
  backupSchema,
  importPreviewSchema,
  operationIdSchema,
  reviewInputSchema,
  reviewSchema,
  snapshotSchema,
  studyResponseSchema,
  type AnswerAttempt,
  type Outcome,
  type StudyItem,
} from "../src/domain/model";

const base = "http://127.0.0.1:8797";
const source = `---
deck_id: evaluator-exercises
title: Meaning and recall
prompt_language: ja
answer_language: en
---

Ordinary notes::do not generate cards.

\`\`\`md
<!-- card id="excluded" kind="recognition" -->
example::only
\`\`\`

<!-- card id="station" kind="recognition" -->
えきは どこですか。::Where is the station?

<!-- card id="french" kind="recognition" answer_language="fr" -->
えきは どこですか。::Où est la gare ?

<!-- card id="production" kind="production" prompt_language="en" answer_language="ja" -->
Where is the station?::えきは どこですか。

<!-- card id="extra" kind="recognition" -->
みず::water
`;
type Context = { page: Page; request: APIRequestContext };
async function forward(route: Route): Promise<void> {
  const url = route.request().url().replace("http://127.0.0.1:8787", base);
  await route.fulfill({ response: await route.fetch({ url }) });
}
async function attempt(
  request: APIRequestContext,
  item: StudyItem,
  answer: string,
): Promise<AnswerAttempt> {
  const response = await request.post(`${base}/api/answer-attempts`, {
    data: {
      id: operationIdSchema.parse(crypto.randomUUID()),
      cardId: item.card.id,
      contentRevision: item.card.contentRevision,
      expectedVersion: item.progress.version,
      answer,
    },
  });
  expect(response.ok()).toBeTruthy();
  return attemptSchema.parse(await response.json());
}
async function savedReviews(request: APIRequestContext): Promise<number> {
  const response = await request.get(`${base}/api/export`);
  return backupSchema.parse(await response.json()).collection.reviews.length;
}
async function queue(request: APIRequestContext) {
  const response = await request.get(`${base}/api/study`);
  expect(response.ok()).toBeTruthy();
  return studyResponseSchema.parse(await response.json());
}
function findStation(item: StudyItem): boolean {
  return item.card.id === "station";
}
function isSuccessfulState(attempt: AnswerAttempt): boolean {
  return attempt.evaluation.kind === "classified";
}
function readingTag(card: { id: string }): boolean {
  return card.id === "excluded";
}
function documentWidth(): boolean {
  return document.documentElement.scrollWidth <= innerWidth;
}
// The page lays out again after a resize, so the check waits for it.
async function pageFits(page: Page): Promise<boolean> {
  return page.evaluate(documentWidth);
}

test(
  "Jev transport, all classifications, learner correction, stale evaluation, timeout, and controlled-time due reviews",
  evaluatorAcceptance,
);
async function evaluatorAcceptance(
  { page, request }: Context,
  info: TestInfo,
): Promise<void> {
  const input = { files: [{ path: "meaning.md", content: source }], media: [] };
  const previewResponse = await request.post(`${base}/api/import/preview`, {
    data: input,
  });
  expect(previewResponse.ok()).toBeTruthy();
  const preview = importPreviewSchema.parse(await previewResponse.json());
  expect(preview.cards).toHaveLength(4);
  expect(preview.cards.some(readingTag)).toBeFalsy();
  const imported = await request.post(`${base}/api/import/apply`, {
    data: { input, expectedContentRevision: preview.contentRevision },
  });
  expect(imported.ok()).toBeTruthy();
  const initial = await queue(request);
  const station = initial.items.find(findStation);
  if (!station) throw new Error("Missing station");
  const evidence: AnswerAttempt[] = [];
  for (const answer of [
    "Where is the station?",
    "Where is teh station?",
    "The station.",
    "A glass of water.",
    "It could mean several things.",
    "invalid provider response",
  ])
    evidence.push(await attempt(request, station, answer));
  const outcomes: Outcome[] = [];
  for (const result of evidence)
    if (result.evaluation.kind === "classified")
      outcomes.push(result.evaluation.outcome);
  expect(outcomes).toEqual([
    "correct",
    "minor_issue",
    "partially_correct",
    "incorrect",
  ]);
  expect(evidence[4]?.evaluation.kind).toBe("needs-review");
  expect(evidence[5]?.evaluation).toEqual({
    kind: "unavailable",
    reason: "invalid-response",
  });
  expect(evidence.filter(isSuccessfulState)).toHaveLength(4);
  const first = evidence[0];
  if (!first) throw new Error("Missing attempt");
  const retry = await request.post(`${base}/api/answer-attempts`, {
    data: {
      id: first.id,
      cardId: first.cardId,
      contentRevision: first.contentRevision,
      expectedVersion: first.progressVersion,
      answer: first.submittedText,
    },
  });
  expect(attemptSchema.parse(await retry.json())).toEqual(first);
  await page.route("http://127.0.0.1:8787/api/**", forward);
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page
    .getByRole("button", { name: "Village of Hollows", exact: true })
    .click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".settings-drawer")).toHaveCount(0);
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await page.locator('[data-action="start-study"]').click();
  await expect(page.locator(".hollow-companion")).toHaveClass(/mood-neutral/);
  await expect(page.locator(".prompt")).toContainText("えきは どこですか。");
  await page.locator('[data-action="answer-mode"][data-value="typed"]').click();
  await page.locator("#answer").fill("A glass of water.");
  await page.locator("#answer").press("Enter");
  await expect(page.getByRole("heading", { name: "Incorrect" })).toBeVisible();
  await expect(page.locator(".pose-retry")).toHaveCSS("opacity", "1");
  await expect(page.locator(".pose-retry")).not.toHaveCSS("transform", "none");
  await expect(page.locator(".prompt")).toHaveCSS("text-align", "start");
  const retryMotion = await page
    .locator(".hollow-companion")
    .evaluate(sampleMaaMotion);
  expect(retryMotion.start).not.toBe(retryMotion.middle);
  await page.screenshot({
    path: info.outputPath("maa-despair-motion.png"),
    fullPage: true,
  });
  await page.locator(".hollow-companion").evaluate(finishMaaMotion);
  const companion = await page.locator(".hollow-companion").boundingBox();
  const card = await page.locator(".review-card").boundingBox();
  if (!companion || !card) throw new Error("Missing peeking companion");
  expect(companion.y).toBeLessThan(card.y);
  expect(companion.y + companion.height).toBeLessThanOrEqual(card.y + 3);
  await page.screenshot({
    path: info.outputPath("hollows-retry.png"),
    fullPage: true,
  });
  await expect(
    page.locator("[data-action=rating][data-value=good]"),
  ).toBeDisabled();
  await page.getByText("Correct this assessment", { exact: true }).click();
  await page.locator("#assessment").click();
  await page.locator('[role="option"][data-value="correct"]').click();
  await expect(page.locator(".pose-success")).toHaveCSS("opacity", "1");
  await expect(page.locator(".pose-success")).not.toHaveCSS(
    "transform",
    "none",
  );
  await expect(
    page.getByRole("heading", { name: "Correct", exact: true }),
  ).toBeVisible();
  const successMotion = await page
    .locator(".hollow-companion")
    .evaluate(sampleMaaMotion);
  expect(successMotion.start).not.toBe(successMotion.middle);
  await page.screenshot({
    path: info.outputPath("maa-celebrate-motion.png"),
    fullPage: true,
  });
  await page.locator(".hollow-companion").evaluate(finishMaaMotion);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".hollow-companion")).toHaveCSS(
    "animation-name",
    "none",
  );
  await expect(page.locator(".pose-success")).toHaveCSS("transform", "none");
  await expect(page.locator(".pose-success")).toHaveCSS(
    "transition-duration",
    "0s",
  );
  await page.screenshot({
    path: info.outputPath("hollows-success.png"),
    fullPage: true,
  });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(
    page.locator("[data-action=rating][data-value=good]"),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Français", exact: true }).click();
  await page
    .getByRole("button", { name: "Village des ombres", exact: true })
    .click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".settings-drawer")).toHaveCount(0);
  // Settings is a drawer, so the session stays under it.
  await expect(page.locator(".submitted p")).toHaveText("A glass of water.");
  await page.screenshot({
    path: info.outputPath("hollows-french-correction.png"),
    fullPage: true,
  });
  await page.locator("[data-action=rating][data-value=good]").click();
  await expect(page.locator("#answer")).toBeVisible();
  // The review saves in the background.
  await expect.poll(savedReviews.bind(null, request)).toBe(1);
  const savedResponse = await request.get(`${base}/api/export`);
  const saved = backupSchema.parse(await savedResponse.json());
  expect(saved.collection.reviews).toHaveLength(1);
  const review = saved.collection.reviews[0];
  if (!review || review.input.kind !== "evaluated")
    throw new Error("Expected evaluated review");
  expect(review.input.assessment).toBe("incorrect");
  expect(review.input.correction).toEqual({
    kind: "corrected",
    outcome: "correct",
  });
  expect(review.input.rating).toBe("good");
  const duplicate = await request.post(`${base}/api/reviews`, {
    data: review.input,
  });
  expect(duplicate.ok()).toBeTruthy();
  expect(reviewSchema.parse(await duplicate.json())).toEqual(review);
  const reused = await request.post(`${base}/api/reviews`, {
    data: { ...review.input, correction: { kind: "none" } },
  });
  expect(reused.status()).toBe(409);
  const stale = await request.post(`${base}/api/reviews`, {
    data: reviewInputSchema.parse({
      kind: "evaluated",
      id: operationIdSchema.parse(crypto.randomUUID()),
      cardId: first.cardId,
      expectedVersion: first.progressVersion,
      contentRevision: first.contentRevision,
      rating: "good",
      attemptId: first.id,
      assessment: "correct",
      correction: { kind: "none" },
    }),
  });
  expect(stale.status()).toBe(409);

  // These responses test the transport and failure flow, not linguistic accuracy.
  await page.locator("#answer").fill("It could mean several things.");
  await page
    .getByRole("button", { name: "Vérifier la réponse", exact: true })
    .click();
  await expect(
    page.getByText("La vérification hésite. Choisissez votre évaluation.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.locator(".submitted p")).toHaveText(
    "It could mean several things.",
  );
  await page.locator("[data-action=rating][data-value=hard]").click();
  await page.locator("#answer").fill("simulate timeout");
  await page
    .getByRole("button", { name: "Vérifier la réponse", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Vérification du sens…", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByText(
      "La vérification est indisponible. Évaluez votre rappel ci-dessous.",
      { exact: true },
    ),
  ).toBeVisible({ timeout: 22000 });
  await expect(page.locator(".submitted p")).toHaveText("simulate timeout");
  const beforeRating = backupSchema.parse(
    await (await request.get(`${base}/api/export`)).json(),
  );
  expect(beforeRating.collection.reviews).toHaveLength(2);
  expect(
    beforeRating.collection.attempts.find(timeoutAttempt)?.evaluation,
  ).toEqual({ kind: "unavailable", reason: "timeout" });
  await page.locator("[data-action=rating][data-value=easy]").click();
  await page
    .getByRole("button", { name: "Voir la réponse", exact: true })
    .click();
  await page.locator("[data-action=rating][data-value=again]").click();
  // No card is due now, so the session continues with all-word practice.
  await expect(page.locator(".notice.message")).toBeVisible();
  await expect.poll(savedReviews.bind(null, request)).toBe(4);
  const afterRatings = backupSchema.parse(
    await (await request.get(`${base}/api/export`)).json(),
  );
  expect(afterRatings.collection.reviews.map(reviewRating).sort()).toEqual([
    "again",
    "easy",
    "good",
    "hard",
  ]);
  const initialDue = await queue(request);
  expect(initialDue.totalDue).toBe(0);
  const advanced = Date.parse("2026-10-09T00:20:00Z");
  expect(
    (
      await request.post(`${base}/__fixture/time`, {
        data: { timestamp: advanced },
      })
    ).ok(),
  ).toBeTruthy();
  const due = await queue(request);
  expect(due.totalDue).toBe(3);
  expect(due.newAvailable).toBe(0);
  // Scheduled mode loads the cards that are due now.
  await page.locator(".study-options-trigger").click();
  await page.locator('input[name="study-mode"][value="scheduled"]').check();
  await page.locator(".apply-study-options").click();
  await expect(page.locator(".review-card")).toBeVisible();
  await expect(page.locator(".session-count")).toHaveText("0/3");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(pageFits.bind(null, page)).toBe(true);
  await page.screenshot({
    path: info.outputPath("hollows-mobile-review.png"),
    fullPage: true,
  });
  const dueStation = due.items.find(findStation);
  if (!dueStation) throw new Error("Expected due station");
  const staleAttempt = await attempt(
    request,
    dueStation,
    "Where is the station?",
  );
  const editedInput = {
    files: [
      {
        path: "meaning.md",
        content: source.replace(
          "Where is the station?",
          "Where is the railway station?",
        ),
      },
    ],
    media: [],
  };
  const editPreview = importPreviewSchema.parse(
    await (
      await request.post(`${base}/api/import/preview`, { data: editedInput })
    ).json(),
  );
  expect(
    (
      await request.post(`${base}/api/import/apply`, {
        data: {
          input: editedInput,
          expectedContentRevision: editPreview.contentRevision,
        },
      })
    ).ok(),
  ).toBeTruthy();
  const staleContent = await request.post(`${base}/api/reviews`, {
    data: reviewInputSchema.parse({
      kind: "evaluated",
      id: operationIdSchema.parse(crypto.randomUUID()),
      cardId: staleAttempt.cardId,
      expectedVersion: staleAttempt.progressVersion,
      contentRevision: staleAttempt.contentRevision,
      rating: "good",
      attemptId: staleAttempt.id,
      assessment: "correct",
      correction: { kind: "none" },
    }),
  });
  expect(staleContent.status()).toBe(409);
  const storedAttempt = attemptSchema.parse(
    await (
      await request.get(`${base}/api/answer-attempts/${staleAttempt.id}`)
    ).json(),
  );
  expect(storedAttempt.content.back).toBe("Where is the station?");
  const final = snapshotSchema.parse(
    await (await request.get(`${base}/api/sync`)).json(),
  );
  await writeFile(
    info.outputPath("evaluator-evidence.json"),
    JSON.stringify(
      {
        controlledTime: advanced,
        model: "fixture-jev-v1",
        rubric: "meaning-v1",
        editedCardReviewStatus: staleContent.status(),
        attempts: afterRatings.collection.attempts,
        reviews: afterRatings.collection.reviews,
        dueCardIds: due.items.map(studyIdentity),
        snapshot: final,
      },
      null,
      2,
    ),
  );
}
function reviewRating(review: { input: { rating: string } }): string {
  return review.input.rating;
}
function studyIdentity(item: StudyItem): string {
  return item.card.id;
}
function timeoutAttempt(attempt: AnswerAttempt): boolean {
  return attempt.submittedText === "simulate timeout";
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

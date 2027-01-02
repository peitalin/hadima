import {
  expect,
  test,
  type APIRequestContext,
  type Page,
  type Route,
  type TestInfo,
} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import {
  backupSchema,
  importPreviewSchema,
  newOperationId,
  snapshotSchema,
  speakingSchema,
  studyResponseSchema,
  type Backup,
} from "../src/domain/model";

const api = "http://127.0.0.1:8787/api";
const deck = `---
deck_id: speak-known
title: Known sentences
prompt_language: ja
answer_language: en
---

<!-- card id="speak-known-manager" kind="recognition" -->
店長に聞いてください。
?
Please ask the manager.
**Direct:** To the manager, please ask.
**Words:** [["店長に", "to the manager"], ["聞いてください。", "please ask"]]
**Reading:** てんちょうにきいてください。
**Category:** 〜てください
`;

test.use({ permissions: ["microphone"] });
test(
  "Speak mode: answer a customer, record a voice, say a known sentence, and keep its reading schedule",
  speak,
);

async function speak(
  { page, request }: { page: Page; request: APIRequestContext },
  info: TestInfo,
): Promise<void> {
  await importCards(request);
  // The session has two items: a conversation card and the known sentence.
  await page.route("**/api/study?mode=speak**", shortSession);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/study");
  await speechOff(page, info);
  await page.locator('[data-action="speak"]').click();
  const count = page.locator(".session-count");
  const card = page.locator(".review-card");
  const reveal = page.locator('[data-action="reveal"]');
  const record = page.locator('[data-action="record"]');
  const voice = page.locator('[data-action="play-voice"]');
  await expect(count).toHaveText("0/2");
  await expect(page.locator(".answer-format")).toHaveCount(0);

  // The cue is in English. The Japanese line plays, and shows on request.
  await expect(page.locator("#card-prompt")).toContainText("Say that");
  await expect(page.locator(".heard-line")).toHaveCount(0);
  await fitsScreen(page);
  await accessible(page, info, "speak-question");
  await page.locator('[data-action="reading"]').click();
  await expect(page.locator(".heard-line")).toBeVisible();

  await record.click();
  await expect(record).toHaveText("Stop");
  await page.waitForTimeout(600);
  await record.click();
  await voice.click();
  await expect(voice).toHaveAttribute("aria-pressed", "true");
  await expect(voice).toHaveAttribute("aria-pressed", "false");
  // The answer also ends a recording, and the learner can play it.
  await record.click();
  await expect(record).toHaveText("Stop");
  await page.waitForTimeout(300);
  await reveal.click();
  await expect(record).toHaveText("Record");
  await expect(voice).toBeVisible();
  await expect(page.locator(".word-line")).toBeVisible();
  await expect(page.locator(".ratings")).toBeInViewport({ ratio: 1 });
  await accessible(page, info, "speak-answer");
  // A failed item comes back at the end of the session.
  await page.locator('[data-action="rating"][data-value="again"]').click();
  await expect(count).toHaveText("1/3");

  // A known sentence shows its direct translation, and no Japanese.
  await expect(page.locator("#card-prompt")).toHaveText(
    "To the manager, please ask.",
  );
  await expect(voice).toHaveCount(0);
  await expect(page.locator(".play-prompt")).toHaveCount(0);
  expect(await card.innerText()).not.toMatch(/[ぁ-ん]/);
  await fitsScreen(page);
  await page.evaluate(blurFocus);
  await page.keyboard.press("Enter");
  await expect(page.locator(".word-line")).toContainText("please ask");
  await expect(page.locator(".word-line ruby")).toHaveCount(2);
  await page.locator('[data-action="rating"][data-value="hard"]').click();

  await expect(count).toHaveText("2/3");
  await expect(page.locator("#card-prompt")).toContainText("Say that");
  await reveal.click();
  await page.locator('[data-action="rating"][data-value="good"]').click();
  await expect(page.locator("[data-sonner-toast]")).toContainText(
    "You finished the speaking practice.",
  );
  // Today shows the normal session again.
  await expect(page.locator('[data-action="start-study"]')).toBeVisible();
  await page.screenshot({ path: info.outputPath("today.png") });

  const backup = await exported(request);
  const spoken = backup.collection.speaking.filter(knownSentence);
  expect(spoken).toHaveLength(1);
  expect(spoken[0]?.rating).toBe("hard");
  expect(spoken[0]?.progress.version).toBe(1);
  // The reading schedule has its one review.
  expect(backup.collection.progress.find(knownSentence)?.version).toBe(1);
  await retryAndRestore(request, backup);
}

// On a train, the learner turns speech off. A conversation card then asks like
// the other cards, and a speaking session ends.
async function speechOff(page: Page, info: TestInfo): Promise<void> {
  const normal = "**/api/study?mode=scheduled**";
  await page.route(normal, conversationOnly);
  await page.reload();
  const speech = page.getByRole("switch", { name: "I can speak now" });
  const speak = page.locator('[data-action="speak"]');
  const start = page.locator('[data-action="start-study"]');
  const stop = page.locator('[data-action="stop-speaking"]');
  const toast = page.locator("[data-sonner-toast]");
  await speech.click();
  await expect(speak).toBeDisabled();
  await accessible(page, info, "speech-off");
  // The device keeps the choice.
  await page.reload();
  await expect(speech).not.toBeChecked();

  await start.click();
  await expect(page.locator("#card-prompt")).toHaveAttribute("lang", "ja");
  await expect(page.locator(".cue-line")).toContainText("Say that");
  await expect(page.locator('[data-action="record"]')).toHaveCount(0);
  await page
    .locator('[data-action="answer-mode"][data-value="choice"]')
    .click();
  await expect(page.locator(".answer-choice")).toHaveCount(4);
  await fitsScreen(page);
  await accessible(page, info, "quiet-question");
  await page.locator('[data-action="end-study"]').click();
  await speech.click();
  await expect(speak).toBeEnabled();

  // The card itself can turn speech off, and the message turns it on again.
  await start.click();
  await stop.click();
  await expect(page.locator(".answer-choice")).toHaveCount(4);
  await toast.getByRole("button", { name: "Turn on" }).click();
  await expect(stop).toBeVisible();
  await page.locator('[data-action="end-study"]').click();

  await speak.click();
  await stop.click();
  await expect(start).toBeVisible();
  await expect(speech).not.toBeChecked();
  await expect(toast).toContainText("Speaking is off.");
  await speech.click();
  await expect(toast).toHaveCount(0);
  await page.unroute(normal);
}

async function importCards(request: APIRequestContext): Promise<void> {
  const files = [{ path: "speak.md", content: deck }];
  for (const name of ["00-bakery-cafe.md", "11-speak.md"])
    files.push({
      path: `bakery-cafe/${name}`,
      content: await readFile(`decks/bakery-cafe/${name}`, "utf8"),
    });
  const input = { files, media: [] };
  const preview = importPreviewSchema.parse(
    await (await request.post(`${api}/import/preview`, { data: input })).json(),
  );
  const applied = await request.post(`${api}/import/apply`, {
    data: { input, expectedContentRevision: preview.contentRevision },
  });
  const snapshot = snapshotSchema.parse(await applied.json());
  const card = snapshot.cards.find((item) => item.id === "speak-known-manager");
  // Easy gives a new card an interval of more than a week.
  const review = await request.post(`${api}/reviews`, {
    data: {
      kind: "self-rated",
      id: newOperationId(),
      cardId: card?.id,
      rating: "easy",
      expectedVersion: 0,
      contentRevision: card?.contentRevision,
    },
  });
  expect(review.ok(), await review.text()).toBeTruthy();
}
// A retry returns the saved entry, an old version is refused, and a restore
// keeps the speaking schedule.
async function retryAndRestore(
  request: APIRequestContext,
  backup: Backup,
): Promise<void> {
  const saved = backup.collection.speaking.find(knownSentence);
  const card = backup.collection.cards.find(
    (item) => item.id === "speak-known-manager",
  );
  const data = {
    id: saved?.reviewId,
    cardId: saved?.cardId,
    rating: "hard",
    expectedVersion: 0,
    contentRevision: card?.contentRevision,
  };
  const retry = await request.post(`${api}/speaking`, { data });
  expect(speakingSchema.parse(await retry.json())).toEqual(saved);
  const stale = await request.post(`${api}/speaking`, {
    data: { ...data, id: newOperationId() },
  });
  expect(stale.status()).toBe(409);
  const restored = await request.post(`${api}/restore`, {
    data: { backup, expectedRevision: backup.collection.revision },
  });
  expect(restored.ok(), await restored.text()).toBeTruthy();
  const after = (await exported(request)).collection.speaking;
  expect(after).toHaveLength(backup.collection.speaking.length);
  expect(after.find(knownSentence)?.progress.schedule).toEqual(
    saved?.progress.schedule,
  );
}
async function exported(request: APIRequestContext): Promise<Backup> {
  const response = await request.get(`${api}/export`);
  return backupSchema.parse(await response.json());
}
async function shortSession(route: Route): Promise<void> {
  const response = await route.fetch();
  const session = studyResponseSchema.parse(await response.json());
  const conversation = session.items.find((item) => !item.speaking);
  const sentence = session.items.find((item) => knownSentence(item.progress));
  await route.fulfill({
    response,
    json: { ...session, items: [conversation, sentence] },
  });
}
async function conversationOnly(route: Route): Promise<void> {
  const response = await route.fetch({ url: `${api}/study?mode=speak` });
  const session = studyResponseSchema.parse(await response.json());
  const items = session.items.filter((item) => !item.speaking).slice(0, 1);
  await route.fulfill({ response, json: { ...session, items } });
}
function knownSentence(entry: { cardId: string }): boolean {
  return entry.cardId === "speak-known-manager";
}
async function fitsScreen(page: Page): Promise<void> {
  await expect(page.locator('[data-action="reveal"]')).toBeInViewport({
    ratio: 1,
  });
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= window.innerWidth &&
        document.documentElement.scrollHeight <= window.innerHeight,
    ),
  ).toBe(true);
}
async function accessible(
  page: Page,
  info: TestInfo,
  name: string,
): Promise<void> {
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations).toEqual([]);
  await page.screenshot({
    path: info.outputPath(`${name}.png`),
    animations: "disabled",
  });
}
function blurFocus(): void {
  if (document.activeElement instanceof HTMLElement)
    document.activeElement.blur();
}

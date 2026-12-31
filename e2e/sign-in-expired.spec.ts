import {
  expect,
  test,
  type APIRequestContext,
  type Page,
  type Route,
  type TestInfo,
} from "@playwright/test";
import { importPreviewSchema } from "../src/domain/model";

const api = "http://127.0.0.1:8787/api";
const deck = `---
deck_id: sign-in
title: Sign-in
prompt_language: ja
answer_language: ja
---

<!-- card id="sign-in-kaishain" kind="production" -->
Write in kanji: かいしゃいん
?
会社員
**Category:** Write in kanji
`;

test(
  "An expired sign-in asks the learner to sign in, keeps the answers, and never uses the device voice",
  expiredSignIn,
);

async function expiredSignIn(
  { page, request }: { page: Page; request: APIRequestContext },
  info: TestInfo,
): Promise<void> {
  // A missing recording is not the app page, which a browser would keep.
  const missing = await request.get("/audio/japanese/missing.mp3");
  expect(missing.status()).toBe(404);
  expect(missing.headers()["cache-control"]).toBe("no-store");

  await importDeck(request);
  await page.addInitScript(countSpeech);
  await page.goto("/decks/sign-in");
  const card = page.locator(
    '[data-action="study-card"][data-value="sign-in-kaishain"]',
  );
  const answerAudio = page.locator('[data-action="speak-answer"]');
  const signIn = page.locator("[data-sonner-toast] [data-button]");
  await card.click();
  await page
    .locator('[data-action="answer-mode"][data-value="reveal"]')
    .click();

  // The network fails for a recording only.
  await page.route("**/audio/japanese/**", dropped);
  await page.locator('[data-action="reveal"]').click();
  await expect(page.locator("[data-sonner-toast]")).toContainText(
    "The recording could not load",
  );
  await expect(answerAudio).toHaveAttribute("aria-pressed", "false");
  await expect(signIn).toHaveCount(0);

  // Cloudflare Access redirects every request to its login page.
  await page.unroute("**/audio/japanese/**", dropped);
  await page.route("**/audio/japanese/**", loginPage);
  await page.route("**/api/**", loginPage);
  await answerAudio.click();
  await expect(signIn).toHaveText("Sign in");
  // On a small phone, the message leaves the ratings free.
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(page.locator(".ratings")).toBeInViewport({ ratio: 1 });
  await page.screenshot({
    path: info.outputPath("signed-out-session.png"),
    animations: "disabled",
  });
  await page.locator('[data-action="rating"][data-value="good"]').click();
  await expect.poll(page.evaluate.bind(page, unsent)).toBeGreaterThan(0);
  await expect(page.locator(".sidebar-foot")).toHaveText("Signed out");
  for (const width of [320, 1200]) {
    await page.setViewportSize({ width, height: 700 });
    await page.screenshot({
      path: info.outputPath(`signed-out-${width}.png`),
      animations: "disabled",
    });
  }
  expect(await page.evaluate(spoken)).toBe(0);

  // After the sign-in, the app sends what it kept.
  await page.unroute("**/audio/japanese/**", loginPage);
  await page.unroute("**/api/**", loginPage);
  await Promise.all([page.waitForEvent("load"), signIn.click()]);
  await expect(page.locator(".sidebar-foot")).toHaveText("Synced");
  await expect.poll(page.evaluate.bind(page, unsent)).toBe(0);
  await expect(signIn).toHaveCount(0);
}
async function importDeck(request: APIRequestContext): Promise<void> {
  const input = { files: [{ path: "sign-in.md", content: deck }], media: [] };
  const response = await request.post(`${api}/import/preview`, { data: input });
  expect(response.ok(), await response.text()).toBeTruthy();
  const preview = importPreviewSchema.parse(await response.json());
  const applied = await request.post(`${api}/import/apply`, {
    data: { input, expectedContentRevision: preview.contentRevision },
  });
  expect(applied.ok(), await applied.text()).toBeTruthy();
}
async function dropped(route: Route): Promise<void> {
  await route.abort("failed");
}
async function loginPage(route: Route): Promise<void> {
  await route.fulfill({
    status: 302,
    headers: {
      location: "https://login.invalid/",
      "access-control-allow-origin": "http://127.0.0.1:8788",
      "access-control-allow-credentials": "true",
    },
  });
}
function countSpeech(): void {
  const speak = window.speechSynthesis.speak.bind(window.speechSynthesis);
  window.speechSynthesis.speak = (speech) => {
    sessionStorage.setItem(
      "spoken",
      String(Number(sessionStorage.getItem("spoken") ?? 0) + 1),
    );
    speak(speech);
  };
}
function spoken(): number {
  return Number(sessionStorage.getItem("spoken") ?? 0);
}
function unsent(): number {
  const saved: unknown = JSON.parse(
    localStorage.getItem("hadimar-outbox-v1") ?? "[]",
  );
  return Array.isArray(saved) ? saved.length : 0;
}

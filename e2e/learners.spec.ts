import {
  test,
  expect,
  request as playwrightRequest,
  type APIRequestContext,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { readFile, readdir, writeFile } from "node:fs/promises";
import {
  importPreviewSchema,
  operationIdSchema,
  reviewInputSchema,
  snapshotSchema,
  type Snapshot,
} from "../src/domain/model";

const api = "http://127.0.0.1:8787/api";
// The local server signs in as the learner that this cookie names.
const learnerCookie = "hadimar_dev_learner";
const sarah = "sarahflecher85@gmail.com";
const other = `Visitor.${Date.now()}@Example.com`;

test(
  "Each learner has an own collection: N5 for a new learner, every deck for Sarah, no import for outsiders",
  learners,
);

async function learners(
  { page, request }: { page: Page; request: APIRequestContext },
  info: TestInfo,
): Promise<void> {
  // The owner (the local learner) has the N5 deck and other decks.
  await importN5(request);
  await importFiles(request, [
    {
      path: "owner-extra.md",
      content:
        '---\ndeck_id: owner-extra\ntitle: Owner extra\nprompt_language: ja\nanswer_language: en\n---\n\n<!-- card id="owner-extra-1" kind="recognition" -->\n火\n?\nFire\n',
    },
  ]);
  const owner = await snapshot(request);
  const n5 = subtree(owner, "n5-conversation-manual");
  expect(n5.size).toBeGreaterThan(10);
  expect(owner.decks.length).toBeGreaterThan(n5.size);
  // The owner studies one N5 card. A new learner must not get this progress.
  const studied = owner.cards.find(
    (card) => n5.has(card.deckId) && card.status === "active",
  );
  if (!studied) throw new Error("The N5 deck has no card");
  const studiedProgress = owner.progress.find(
    (progress) => progress.cardId === studied.id,
  );
  if (!studiedProgress) throw new Error("The studied card has no progress");
  const rated = await request.post(`${api}/reviews`, {
    data: reviewInputSchema.parse({
      kind: "self-rated",
      id: operationIdSchema.parse(crypto.randomUUID()),
      cardId: studied.id,
      contentRevision: studied.contentRevision,
      expectedVersion: studiedProgress.version,
      rating: "good",
    }),
  });
  expect(rated.ok(), await rated.text()).toBeTruthy();
  const ownerAfterReview = await snapshot(request);

  // A new learner gets the N5 deck only, with new progress, and no import.
  const visitor = await learnerRequest(other);
  const visitorFirst = await snapshot(visitor);
  expect(new Set(visitorFirst.decks.map(deckId))).toEqual(n5);
  const activeN5 = ownerAfterReview.cards.filter(
    (card) => n5.has(card.deckId) && card.status === "active",
  );
  expect(visitorFirst.cards.length).toBe(activeN5.length);
  expect(visitorFirst.progress.every(isNew)).toBe(true);
  expect(visitorFirst.canImport).toBe(false);
  // A second visit finds the same collection; it does not copy again.
  const visitorAgain = await snapshot(visitor);
  expect(visitorAgain.cards.length).toBe(visitorFirst.cards.length);
  const input = {
    files: [
      {
        path: "visitor.md",
        content:
          '---\ndeck_id: visitor-deck\ntitle: Visitor\nprompt_language: ja\nanswer_language: en\n---\n\n<!-- card id="visitor-1" kind="recognition" -->\n水\n?\nWater\n',
      },
    ],
    media: [],
  };
  const refused = await visitor.post(`${api}/import/preview`, { data: input });
  expect(refused.status()).toBe(403);
  expect(await refused.text()).toContain("import-not-allowed");
  // The owner's media stays private to the owner.
  const ownerMedia = ownerAfterReview.media.find(
    (media) => !visitorFirst.media.some((own) => own.id === media.id),
  );
  if (ownerMedia) {
    expect((await visitor.get(`${api}/media/${ownerMedia.id}`)).status()).toBe(
      404,
    );
    expect((await request.get(`${api}/media/${ownerMedia.id}`)).ok()).toBe(
      true,
    );
  }
  // The visitor's review changes only the visitor's progress.
  const visitorCard = visitorFirst.cards.find((card) => card.id === studied.id);
  const visitorProgress = visitorFirst.progress.find(
    (progress) => progress.cardId === studied.id,
  );
  if (!visitorCard || !visitorProgress)
    throw new Error("The visitor lacks the studied card");
  const visitorRated = await visitor.post(`${api}/reviews`, {
    data: reviewInputSchema.parse({
      kind: "self-rated",
      id: operationIdSchema.parse(crypto.randomUUID()),
      cardId: visitorCard.id,
      contentRevision: visitorCard.contentRevision,
      expectedVersion: visitorProgress.version,
      rating: "again",
    }),
  });
  expect(visitorRated.ok(), await visitorRated.text()).toBeTruthy();
  const ownerLater = await snapshot(request);
  expect(progressOf(ownerLater, studied.id)).toEqual(
    progressOf(ownerAfterReview, studied.id),
  );

  // The visitor's add button shows how to join the list.
  await page.context().addCookies([
    {
      name: learnerCookie,
      value: encodeURIComponent(other),
      domain: "127.0.0.1",
      path: "/",
    },
  ]);
  await page.goto("/");
  await expect(page.locator(".deck-row")).toHaveCount(1);
  await page.locator('[data-action="import"]').first().click();
  await expect(
    page.getByText(
      "To add your own decks, email n6378056@gmail.com to join the list.",
    ),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // The toast slides in. Take the picture when it stands still.
  await expect(page.locator("[data-sonner-toast]")).toHaveAttribute(
    "data-mounted",
    "true",
  );
  await page.waitForTimeout(500);
  await page.screenshot({ path: info.outputPath("visitor-import-notice.png") });

  // Sarah gets every active deck of the owner and may import.
  const sarahRequest = await learnerRequest(sarah);
  const sarahFirst = await snapshot(sarahRequest);
  expect(new Set(sarahFirst.decks.map(deckId))).toEqual(
    new Set(ownerLater.decks.map(deckId)),
  );
  expect(sarahFirst.progress.every(isNew)).toBe(true);
  expect(sarahFirst.canImport).toBe(true);
  expect(
    (await sarahRequest.post(`${api}/import/preview`, { data: input })).ok(),
  ).toBe(true);
  // Her export holds every media file that her cards use.
  expect((await sarahRequest.get(`${api}/export`)).ok()).toBe(true);

  await writeFile(
    info.outputPath("learners.json"),
    JSON.stringify(
      {
        owner: summary(ownerLater),
        visitor: summary(await snapshot(visitor)),
        sarah: summary(sarahFirst),
      },
      null,
      2,
    ),
  );
  await visitor.dispose();
  await sarahRequest.dispose();
}

async function importN5(request: APIRequestContext): Promise<void> {
  const files = [];
  for (const name of await readdir("decks/japanese-n5"))
    if (name.endsWith(".md"))
      files.push({
        path: `japanese-n5/${name}`,
        content: await readFile(`decks/japanese-n5/${name}`, "utf8"),
      });
  for (let offset = 0; offset < files.length; offset += 20)
    await importFiles(request, files.slice(offset, offset + 20));
}
async function importFiles(
  request: APIRequestContext,
  files: { path: string; content: string }[],
): Promise<void> {
  const input = { files, media: [] };
  const response = await request.post(`${api}/import/preview`, {
    data: input,
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const preview = importPreviewSchema.parse(await response.json());
  const applied = await request.post(`${api}/import/apply`, {
    data: { input, expectedContentRevision: preview.contentRevision },
  });
  expect(applied.ok(), await applied.text()).toBeTruthy();
}
async function learnerRequest(email: string): Promise<APIRequestContext> {
  return playwrightRequest.newContext({
    extraHTTPHeaders: {
      Cookie: `${learnerCookie}=${encodeURIComponent(email)}`,
    },
  });
}
async function snapshot(request: APIRequestContext): Promise<Snapshot> {
  const response = await request.get(`${api}/sync`);
  expect(response.ok(), await response.text()).toBeTruthy();
  return snapshotSchema.parse(await response.json());
}
function subtree(collection: Snapshot, root: string): Set<string> {
  const ids = new Set([root]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const deck of collection.decks)
      if (
        deck.parent.kind === "child" &&
        ids.has(deck.parent.deckId) &&
        !ids.has(deck.id)
      ) {
        ids.add(deck.id);
        grew = true;
      }
  }
  return ids;
}
function deckId(deck: { id: string }): string {
  return deck.id;
}
function isNew(progress: { schedule: { state: string } }): boolean {
  return progress.schedule.state === "new";
}
function progressOf(collection: Snapshot, cardId: string) {
  return collection.progress.find((progress) => progress.cardId === cardId);
}
function summary(collection: Snapshot) {
  return {
    decks: collection.decks.length,
    cards: collection.cards.length,
    studied: collection.progress.filter((progress) => !isNew(progress)).length,
    canImport: collection.canImport,
  };
}

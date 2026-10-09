import {
  test,
  expect,
  type APIRequestContext,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { writeFile } from "node:fs/promises";
import {
  snapshotSchema,
  importPreviewSchema,
  studyResponseSchema,
  type Card,
} from "../src/domain/model";

const api = "http://127.0.0.1:8787/api";
function bulkSource(count: number): string {
  let source =
    "---\ndeck_id: bulk-n5\ntitle: N5 — 703 questions\nprompt_language: ja\nanswer_language: en\n---\n\n# Vocabulary\n\nThese notes stay in the exported source.\n\n";
  for (let index = 1; index <= count; index++)
    source += `<!-- card id="bulk-${index}" kind="recognition" -->\n語彙 ${index}::word${index}\n\n`;
  return source;
}
function isBulk(card: Card): boolean {
  return card.deckId === "bulk-n5";
}
type Context = { page: Page; request: APIRequestContext };
test(
  "Import 703 stable Markdown cards, browse in pages, search, and reject an oversized replacement atomically",
  largeImport,
);
async function largeImport(
  { page, request }: Context,
  info: TestInfo,
): Promise<void> {
  const before = snapshotSchema.parse(
    await (await request.get(`${api}/sync`)).json(),
  );
  const source = bulkSource(703);
  const input = { files: [{ path: "n5.md", content: source }], media: [] };
  const previewResponse = await request.post(`${api}/import/preview`, {
    data: input,
  });
  expect(previewResponse.ok()).toBeTruthy();
  const preview = importPreviewSchema.parse(await previewResponse.json());
  expect(preview.cards).toHaveLength(703);
  const response = await request.post(`${api}/import/apply`, {
    data: { input, expectedContentRevision: preview.contentRevision },
  });
  expect(response.ok()).toBeTruthy();
  const imported = snapshotSchema.parse(await response.json());
  expect(imported.cards.filter(isBulk)).toHaveLength(703);
  expect(imported.cards.length).toBe(before.cards.length + 703);
  const queue = studyResponseSchema.parse(
    await (await request.get(`${api}/study?deck=bulk-n5`)).json(),
  );
  expect(queue.items.length).toBeGreaterThan(0);
  expect(queue.items.length).toBeLessThanOrEqual(20);
  expect(queue.totalDue).toBe(0);
  await page.goto("/?page=library");
  await page.locator("select[name=deck]").selectOption("bulk-n5");
  await expect(page.locator(".library-card")).toHaveCount(50);
  await page.locator("[data-action=more-cards]").click();
  await expect(page.locator(".library-card")).toHaveCount(100);
  await page.locator("input[name=search]").fill("word703");
  await expect(page.locator(".library-card")).toHaveCount(1);
  await expect(page.locator(".library-card")).toContainText("語彙 703");
  const invalid = await request.post(`${api}/import/preview`, {
    data: { files: [{ path: "n5.md", content: bulkSource(1001) }], media: [] },
  });
  expect(invalid.status()).toBe(400);
  const after = snapshotSchema.parse(
    await (await request.get(`${api}/sync`)).json(),
  );
  expect(after.contentRevision).toBe(imported.contentRevision);
  expect(after.cards.filter(isBulk)).toHaveLength(703);
  await page.screenshot({
    path: info.outputPath("large-library-search.png"),
    fullPage: true,
  });
  await writeFile(
    info.outputPath("large-import-evidence.json"),
    JSON.stringify(
      {
        cards: 703,
        sourceBytes: Buffer.byteLength(source),
        queueSize: queue.items.length,
        oversizedImportStatus: invalid.status(),
        contentRevision: after.contentRevision,
        sourcePreserved: after.decks.some(matchesSource.bind(null, source)),
      },
      null,
      2,
    ),
  );
}
function matchesSource(source: string, deck: { source: string }): boolean {
  return deck.source === source;
}

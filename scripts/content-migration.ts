// Write a D1 migration that makes the same changes as a Markdown import of one
// deck folder. The importer compares the folder with one collection of a
// SQLite copy of the database, normally the production backup. The migration
// then applies the changes to every collection that holds the root deck, so
// the copies of learners get the same content with their own progress.
//
// npm run content-migration -- --database <copy.sqlite> --decks decks/genki-1 \
//   --root genki-1 --out migrations/0016_name.sql --comment "First line" ...
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { parseArgs } from "node:util";
import {
  collectionSchema,
  type Card,
  type ImportPreview,
} from "../src/domain/model";
import { initialProgress, schedulerConfig } from "../src/domain/scheduler";
import { prepareImport } from "../src/server/importer";

const { values } = parseArgs({
  options: {
    database: { type: "string" },
    decks: { type: "string" },
    root: { type: "string" },
    out: { type: "string" },
    collection: { type: "string", default: "1" },
    comment: { type: "string", multiple: true, default: [] },
  },
});
function option(name: "database" | "decks" | "root" | "out"): string {
  const value = values[name];
  if (!value) throw new Error(`Give --${name}`);
  return value;
}
const database = option("database");
const folder = option("decks");
const root = option("root");
const out = option("out");

const db = new DatabaseSync(database, { readOnly: true });
const collectionId = Number(values.collection);
function payloads(table: string): unknown[] {
  return db
    .prepare(`SELECT payload FROM ${table} WHERE collection_id = ?`)
    .all(collectionId)
    .map((row) => JSON.parse(String(row.payload)));
}
const header = db
  .prepare("SELECT content_revision, settings FROM collection WHERE id = ?")
  .get(collectionId);
if (!header) throw new Error(`Collection ${collectionId} is missing`);
const collection = collectionSchema.parse({
  revision: 0,
  contentRevision: header.content_revision,
  settings: JSON.parse(String(header.settings)),
  decks: payloads("decks"),
  cards: payloads("cards"),
  progress: [],
  reviews: [],
  attempts: [],
  media: payloads("media"),
  schedulerConfig,
});

// Each deck keeps the source path of its first import, such as
// japanese-baking/00-japanese-baking.md, so the files take the folder of the
// stored root deck. A new root deck uses the path from the project folder.
const storedRoot = collection.decks.find((deck) => deck.id === root);
const prefix = storedRoot
  ? dirname(storedRoot.sourcePath)
  : relative(process.cwd(), folder);
const files = readdirSync(folder)
  .filter((name) => name.endsWith(".md"))
  .sort()
  .map((name) => ({
    path: join(prefix, name),
    content: readFileSync(join(folder, name), "utf8"),
  }));
const result = await prepareImport({ files, media: [] }, collection, {
  cards: Infinity,
  bytes: Infinity,
});
if (!result.ok) throw new Error(result.error.join("\n"));
const { preview } = result.value;
if (!preview.decks.some((deck) => deck.id === root))
  throw new Error(`The folder has no deck ${root}`);

// IDs go into SQL text, so they must stay inside the ID alphabet.
function id(value: string): string {
  if (!/^[\w.-]+$/.test(value)) throw new Error(`Unsafe ID: ${value}`);
  return `'${value}'`;
}
function json(value: unknown): string {
  return `'${JSON.stringify(value).replaceAll("'", "''")}'`;
}
// The collections that hold the root deck and the given deck.
function scope(deckId: string): string {
  return `collection_id IN (SELECT collection_id FROM decks WHERE id = ${id(root)}) AND collection_id IN (SELECT collection_id FROM decks WHERE id = ${id(deckId)})`;
}

const comment = values.comment.flatMap((text) => text.split("\n"));
const lines = [...comment.map((line) => `-- ${line}`), ""];
const due = Date.now();
const counts: Record<string, number> = {};
const decks = [...preview.decks].sort((a, b) =>
  a.sourcePath.localeCompare(b.sourcePath, "en", { numeric: true }),
);
// A new deck is added to each collection, then every changed deck is set.
// A new root deck goes to every collection that has decks, so a learner's
// collection gets it. An empty collection gets nothing; import the folder
// there. The other decks follow the root deck.
for (const deck of decks) {
  const previous = collection.decks.find((d) => d.id === deck.id);
  if (JSON.stringify(previous) === JSON.stringify(deck)) continue;
  const kind = previous ? "deck edit" : "deck add";
  counts[kind] = (counts[kind] ?? 0) + 1;
  const holders =
    deck.id === root && !storedRoot
      ? "SELECT DISTINCT collection_id FROM decks"
      : `SELECT collection_id FROM decks WHERE id = ${id(root)}`;
  lines.push(
    `INSERT OR IGNORE INTO decks (collection_id, id, payload) SELECT collection_id, ${id(deck.id)}, ${json(deck)} FROM (${holders});`,
    `UPDATE decks SET payload = ${json(deck)} WHERE id = ${id(deck.id)} AND ${scope(root)};`,
    "",
  );
}

const cards = new Map(preview.cards.map((card) => [card.id, card]));
for (const change of preview.changes) {
  if (change.kind === "archive") {
    counts.archive = (counts.archive ?? 0) + 1;
    lines.push(
      `UPDATE cards SET payload = json_set(payload, '$.status', 'archived') WHERE id = ${id(change.cardId)} AND ${scope(root)};`,
      "",
    );
    continue;
  }
  const card = cards.get(change.cardId);
  if (!card) throw new Error(`The preview has no card ${change.cardId}`);
  // An import stores every submitted card. An unchanged card still gets its
  // new file and line when a deck file is renamed or cards are added above.
  const previous = collection.cards.find((c) => c.id === card.id);
  const kind =
    change.kind === "unchanged" &&
    JSON.stringify(previous) !== JSON.stringify(card)
      ? "new place"
      : change.kind;
  counts[kind] = (counts[kind] ?? 0) + 1;
  if (kind !== "unchanged") lines.push(...cardStatements(change, card), "");
}
// An active card is added where a copy lacks it, with new progress. Copies
// hold only active cards, so a reactivated card can be missing there.
function cardStatements(
  change: ImportPreview["changes"][number],
  card: Card,
): string[] {
  const statements: string[] = [];
  if (card.status === "active") {
    const progress = initialProgress(card.id, due);
    statements.push(
      `INSERT OR IGNORE INTO cards (collection_id, id, payload) SELECT collection_id, ${id(card.id)}, ${json(card)} FROM decks WHERE id = ${id(card.deckId)} AND ${scope(card.deckId)};`,
      `INSERT OR IGNORE INTO progress (collection_id, id, payload) SELECT collection_id, id, ${json(progress)} FROM cards WHERE id = ${id(card.id)} AND ${scope(card.deckId)};`,
    );
  }
  if (change.kind !== "add")
    statements.push(
      `UPDATE cards SET payload = ${json(card)} WHERE id = ${id(card.id)} AND ${scope(card.deckId)};`,
    );
  return statements;
}

lines.push(
  `UPDATE collection SET sync_revision = sync_revision + 1, content_revision = content_revision + 1 WHERE id IN (SELECT collection_id FROM decks WHERE id = ${id(root)});`,
  "",
);
writeFileSync(out, lines.join("\n"));
console.log(counts);

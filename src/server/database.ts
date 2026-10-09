import { z } from "zod";
import {
  attemptSchema,
  cardSchema,
  deckSchema,
  mediaSchema,
  progressSchema,
  reviewSchema,
  schedulerConfigSchema,
  settingsSchema,
  newOperationId,
  assertNever,
  type AnswerAttempt,
  type Card,
  type Collection,
  type Deck,
  type Media,
  type Progress,
  type Review,
  type Settings,
} from "../domain/model";
import { schedulerConfig } from "../domain/scheduler";

const payloadRowsSchema = z.array(z.strictObject({ payload: z.string() }));
const headerSchema = z.strictObject({
  sync_revision: z.number().int(),
  content_revision: z.number().int(),
  settings: z.string(),
});
const tables = [
  "decks",
  "cards",
  "progress",
  "reviews",
  "attempts",
  "media",
] as const;
type Table = (typeof tables)[number];
export type Mutation =
  | {
      kind: "import";
      decks: Deck[];
      cards: Card[];
      progress: Progress[];
      media: Media[];
    }
  | { kind: "review"; review: Review }
  | { kind: "attempt"; attempt: AnswerAttempt }
  | { kind: "settings"; settings: Settings }
  | { kind: "restore"; collection: Collection };

function decodeRows<T>(raw: unknown, schema: z.ZodType<T>): T[] {
  const rows = payloadRowsSchema.parse(raw);
  const result: T[] = [];
  for (const row of rows) result.push(schema.parse(JSON.parse(row.payload)));
  return result;
}

export async function readCollection(db: D1Database): Promise<Collection> {
  const statements = [
    db.prepare(
      "SELECT sync_revision,content_revision,settings FROM collection WHERE id=1",
    ),
  ];
  for (const table of tables)
    statements.push(db.prepare(`SELECT payload FROM ${table} ORDER BY id`));
  statements.push(
    db
      .prepare("SELECT payload FROM scheduler_configs WHERE id=?")
      .bind(schedulerConfig.id),
  );
  const rows = await db.batch(statements);
  const header = headerSchema.parse(rows[0]?.results[0]);
  const configs = decodeRows(rows[7]?.results, schedulerConfigSchema);
  return {
    revision: header.sync_revision,
    contentRevision: header.content_revision,
    settings: settingsSchema.parse(JSON.parse(header.settings)),
    decks: decodeRows(rows[1]?.results, deckSchema),
    cards: decodeRows(rows[2]?.results, cardSchema),
    progress: decodeRows(rows[3]?.results, progressSchema),
    reviews: decodeRows(rows[4]?.results, reviewSchema),
    attempts: decodeRows(rows[5]?.results, attemptSchema),
    media: decodeRows(rows[6]?.results, mediaSchema),
    schedulerConfig: configs[0] ?? schedulerConfig,
  };
}

type Persisted = Deck | Card | Progress | Review | AnswerAttempt | Media;
function upsertMany(
  db: D1Database,
  table: Table,
  values: Persisted[],
  operation: string,
): D1PreparedStatement {
  let identity = "$.id";
  if (table === "progress") identity = "$.cardId";
  if (table === "reviews") identity = "$.input.id";
  return db
    .prepare(
      `INSERT INTO ${table}(id,payload) SELECT json_extract(value,?),value FROM json_each(?) WHERE EXISTS(SELECT 1 FROM collection WHERE id=1 AND last_operation=?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload`,
    )
    .bind(identity, JSON.stringify(values), operation);
}

export async function commit(
  db: D1Database,
  current: Collection,
  mutation: Mutation,
): Promise<boolean> {
  const operation = newOperationId();
  let settings = current.settings;
  if (mutation.kind === "settings") settings = mutation.settings;
  if (mutation.kind === "restore") settings = mutation.collection.settings;
  const contentChange =
    mutation.kind === "import" || mutation.kind === "restore";
  const statements = [
    db
      .prepare(
        "UPDATE collection SET sync_revision=sync_revision+1,content_revision=content_revision+?,last_operation=?,settings=? WHERE id=1 AND sync_revision=?",
      )
      .bind(
        contentChange ? 1 : 0,
        operation,
        JSON.stringify(settings),
        current.revision,
      ),
  ];
  let decks: Deck[] = [];
  let cards: Card[] = [];
  let progress: Progress[] = [];
  let reviews: Review[] = [];
  let attempts: AnswerAttempt[] = [];
  let media: Media[] = [];
  switch (mutation.kind) {
    case "import":
      decks = mutation.decks;
      cards = mutation.cards;
      progress = mutation.progress;
      media = mutation.media;
      break;
    case "review":
      reviews = [mutation.review];
      progress = [mutation.review.after];
      break;
    case "attempt":
      attempts = [mutation.attempt];
      break;
    case "settings":
      break;
    case "restore":
      for (const table of [
        "reviews",
        "attempts",
        "progress",
        "cards",
        "decks",
        "media",
      ] as const)
        statements.push(
          db
            .prepare(
              `DELETE FROM ${table} WHERE EXISTS(SELECT 1 FROM collection WHERE last_operation=?)`,
            )
            .bind(operation),
        );
      decks = mutation.collection.decks;
      cards = mutation.collection.cards;
      progress = mutation.collection.progress;
      reviews = mutation.collection.reviews;
      attempts = mutation.collection.attempts;
      media = mutation.collection.media;
      break;
    default:
      assertNever(mutation);
  }
  if (decks.length) statements.push(upsertMany(db, "decks", decks, operation));
  if (cards.length) statements.push(upsertMany(db, "cards", cards, operation));
  if (progress.length)
    statements.push(upsertMany(db, "progress", progress, operation));
  if (reviews.length)
    statements.push(upsertMany(db, "reviews", reviews, operation));
  if (attempts.length)
    statements.push(upsertMany(db, "attempts", attempts, operation));
  if (media.length) statements.push(upsertMany(db, "media", media, operation));
  statements.push(
    db
      .prepare(
        "INSERT INTO scheduler_configs(id,payload) SELECT ?,? WHERE EXISTS(SELECT 1 FROM collection WHERE last_operation=?) ON CONFLICT(id) DO NOTHING",
      )
      .bind(schedulerConfig.id, JSON.stringify(schedulerConfig), operation),
  );
  const results = await db.batch(statements);
  return results[0]?.meta.changes === 1;
}

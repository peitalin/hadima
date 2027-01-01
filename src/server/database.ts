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
  speakingSchema,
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
  type Speaking,
} from "../domain/model";
import { initialProgress, schedulerConfig } from "../domain/scheduler";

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
  "speaking",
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
  | { kind: "speaking"; speaking: Speaking }
  | { kind: "settings"; settings: Settings }
  | { kind: "restore"; collection: Collection };

function decodeRows<T>(raw: unknown, schema: z.ZodType<T>): T[] {
  const rows = payloadRowsSchema.parse(raw);
  const result: T[] = [];
  for (const row of rows) result.push(schema.parse(JSON.parse(row.payload)));
  return result;
}

// Each learner has one collection. Every row of a collection table carries its
// collection_id.
export type CollectionId = number & { readonly __collection: unique symbol };
export type Owner = { collectionId: CollectionId; canImport: boolean };

export async function readCollection(
  db: D1Database,
  owner: CollectionId,
): Promise<Collection> {
  const statements = [
    db
      .prepare(
        "SELECT sync_revision,content_revision,settings FROM collection WHERE id=?",
      )
      .bind(owner),
  ];
  for (const table of tables)
    statements.push(
      db
        .prepare(
          `SELECT payload FROM ${table} WHERE collection_id=? ORDER BY id`,
        )
        .bind(owner),
    );
  statements.push(
    db
      .prepare("SELECT payload FROM scheduler_configs WHERE id=?")
      .bind(schedulerConfig.id),
  );
  const rows = await db.batch(statements);
  const header = headerSchema.parse(rows[0]?.results[0]);
  const configs = decodeRows(rows[8]?.results, schedulerConfigSchema);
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
    speaking: decodeRows(rows[7]?.results, speakingSchema),
    schedulerConfig: configs[0] ?? schedulerConfig,
  };
}

type Persisted =
  | Deck
  | Card
  | Progress
  | Review
  | AnswerAttempt
  | Media
  | Speaking;
function upsertMany(
  db: D1Database,
  owner: CollectionId,
  table: Table,
  values: Persisted[],
  operation: string,
): D1PreparedStatement {
  let identity = "$.id";
  if (table === "progress" || table === "speaking") identity = "$.cardId";
  if (table === "reviews") identity = "$.input.id";
  return db
    .prepare(
      `INSERT INTO ${table}(collection_id,id,payload) SELECT ?1,json_extract(value,?2),value FROM json_each(?3) WHERE EXISTS(SELECT 1 FROM collection WHERE id=?1 AND last_operation=?4) ON CONFLICT(collection_id,id) DO UPDATE SET payload=excluded.payload`,
    )
    .bind(owner, identity, JSON.stringify(values), operation);
}

export async function commit(
  db: D1Database,
  owner: CollectionId,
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
        "UPDATE collection SET sync_revision=sync_revision+1,content_revision=content_revision+?,last_operation=?,settings=? WHERE id=? AND sync_revision=?",
      )
      .bind(
        contentChange ? 1 : 0,
        operation,
        JSON.stringify(settings),
        owner,
        current.revision,
      ),
  ];
  let decks: Deck[] = [];
  let cards: Card[] = [];
  let progress: Progress[] = [];
  let reviews: Review[] = [];
  let attempts: AnswerAttempt[] = [];
  let media: Media[] = [];
  let speaking: Speaking[] = [];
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
    case "speaking":
      speaking = [mutation.speaking];
      break;
    case "settings":
      break;
    case "restore":
      for (const table of [
        "reviews",
        "attempts",
        "speaking",
        "progress",
        "cards",
        "decks",
        "media",
      ] as const)
        statements.push(
          db
            .prepare(
              `DELETE FROM ${table} WHERE collection_id=?1 AND EXISTS(SELECT 1 FROM collection WHERE id=?1 AND last_operation=?2)`,
            )
            .bind(owner, operation),
        );
      decks = mutation.collection.decks;
      cards = mutation.collection.cards;
      progress = mutation.collection.progress;
      reviews = mutation.collection.reviews;
      attempts = mutation.collection.attempts;
      media = mutation.collection.media;
      speaking = mutation.collection.speaking;
      break;
    default:
      assertNever(mutation);
  }
  if (decks.length)
    statements.push(upsertMany(db, owner, "decks", decks, operation));
  if (cards.length)
    statements.push(upsertMany(db, owner, "cards", cards, operation));
  if (progress.length)
    statements.push(upsertMany(db, owner, "progress", progress, operation));
  if (reviews.length)
    statements.push(upsertMany(db, owner, "reviews", reviews, operation));
  if (attempts.length)
    statements.push(upsertMany(db, owner, "attempts", attempts, operation));
  if (media.length)
    statements.push(upsertMany(db, owner, "media", media, operation));
  if (speaking.length)
    statements.push(upsertMany(db, owner, "speaking", speaking, operation));
  statements.push(
    db
      .prepare(
        "INSERT INTO scheduler_configs(id,payload) SELECT ?,? WHERE EXISTS(SELECT 1 FROM collection WHERE id=? AND last_operation=?) ON CONFLICT(id) DO NOTHING",
      )
      .bind(
        schedulerConfig.id,
        JSON.stringify(schedulerConfig),
        owner,
        operation,
      ),
  );
  const results = await db.batch(statements);
  return results[0]?.meta.changes === 1;
}

const learnerSchema = z.strictObject({
  collection_id: z.number().int().nullable(),
  can_import: z.number().int(),
  starter_collection_id: z.number().int().nullable(),
  starter_decks: z.string().nullable(),
});
type LearnerRow = z.infer<typeof learnerSchema>;
async function learnerRow(
  db: D1Database,
  email: string,
): Promise<LearnerRow | null> {
  const row = await db
    .prepare(
      "SELECT collection_id,can_import,starter_collection_id,starter_decks FROM learners WHERE email=?",
    )
    .bind(email)
    .first();
  return row ? learnerSchema.parse(row) : null;
}
// The collection of a signed-in learner. An email without a row takes the
// '*' starter. A learner without a collection gets one now.
export async function ownerFor(
  db: D1Database,
  learner: string,
): Promise<Owner> {
  const email = learner.toLowerCase();
  let row = await learnerRow(db, email);
  if (!row) {
    await db
      .prepare(
        "INSERT INTO learners(email,can_import,starter_collection_id,starter_decks) SELECT ?,can_import,starter_collection_id,starter_decks FROM learners WHERE email='*' ON CONFLICT(email) DO NOTHING",
      )
      .bind(email)
      .run();
    row = await learnerRow(db, email);
  }
  if (!row) throw new Error("The starter learner is missing");
  const collectionId =
    row.collection_id ?? (await createCollection(db, email, row));
  return {
    collectionId: collectionId as CollectionId,
    canImport: row.can_import === 1,
  };
}
const newSettings: Settings = settingsSchema.parse({
  version: 0,
  locale: "en",
  themeId: "hollows",
  chartAccentId: null,
  timezone: "Asia/Tokyo",
  favoriteCardIds: [],
});
// The new collection copies the starter decks, their subdecks, their active
// cards and their media, with new progress. D1 copies the rows itself, so a
// large starter costs no Worker memory. Two first requests at once each make
// a collection; only one claims the learner, and the other is removed.
async function createCollection(
  db: D1Database,
  email: string,
  row: LearnerRow,
): Promise<number> {
  const created = z
    .strictObject({ id: z.number().int() })
    .parse(
      await db
        .prepare("INSERT INTO collection(settings) VALUES(?) RETURNING id")
        .bind(JSON.stringify(newSettings))
        .first(),
    );
  const id = created.id;
  const claimed =
    "EXISTS(SELECT 1 FROM learners WHERE email=?2 AND collection_id=?1)";
  const statements = [
    db
      .prepare(
        "UPDATE learners SET collection_id=?1 WHERE email=?2 AND collection_id IS NULL",
      )
      .bind(id, email),
  ];
  if (row.starter_collection_id !== null) {
    const source = row.starter_collection_id;
    statements.push(
      db
        .prepare(
          `WITH RECURSIVE tree(id) AS (
            SELECT id FROM decks WHERE collection_id=?3 AND (
              (?4 IS NULL AND json_extract(payload,'$.parent.kind')='root')
              OR id IN (SELECT value FROM json_each(?4)))
            UNION
            SELECT d.id FROM decks d JOIN tree t
              ON json_extract(d.payload,'$.parent.deckId')=t.id
            WHERE d.collection_id=?3)
          INSERT INTO decks(collection_id,id,payload)
          SELECT ?1,id,payload FROM decks
          WHERE collection_id=?3 AND id IN tree AND ${claimed}`,
        )
        .bind(id, email, source, row.starter_decks),
      db
        .prepare(
          `INSERT INTO cards(collection_id,id,payload)
          SELECT ?1,id,payload FROM cards
          WHERE collection_id=?3 AND status='active'
            AND deck_id IN (SELECT id FROM decks WHERE collection_id=?1)
            AND ${claimed}`,
        )
        .bind(id, email, source),
      db
        .prepare(
          `INSERT INTO progress(collection_id,id,payload)
          SELECT ?1,id,json_set(?3,'$.cardId',id) FROM cards
          WHERE collection_id=?1 AND ${claimed}`,
        )
        .bind(
          id,
          email,
          JSON.stringify(initialProgress("starter" as Card["id"], Date.now())),
        ),
      db
        .prepare(
          `INSERT INTO media(collection_id,id,payload)
          SELECT ?1,id,payload FROM media
          WHERE collection_id=?3 AND ${claimed} AND id IN (
            SELECT json_extract(r.value,'$.mediaId')
              FROM cards c, json_each(c.payload,'$.recordings') r
              WHERE c.collection_id=?1
            UNION
            SELECT json_extract(i.value,'$.mediaId')
              FROM cards c, json_each(c.payload,'$.images') i
              WHERE c.collection_id=?1
            UNION
            SELECT json_extract(p.value,'$.mediaId')
              FROM decks d, json_each(d.payload,'$.mediaPaths') p
              WHERE d.collection_id=?1)`,
        )
        .bind(id, email, source),
    );
  }
  await db.batch(statements);
  const claimedRow = await learnerRow(db, email);
  if (claimedRow?.collection_id === id) return id;
  await db
    .prepare(
      "DELETE FROM collection WHERE id=?1 AND NOT EXISTS(SELECT 1 FROM learners WHERE collection_id=?1)",
    )
    .bind(id)
    .run();
  if (claimedRow?.collection_id == null)
    throw new Error("The learner has no collection");
  return claimedRow.collection_id;
}

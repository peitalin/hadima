-- Each learner gets their own collection. Every table gains a collection_id,
-- and the existing collection (id 1) keeps all of its rows.
--
-- The learners table maps a signed-in email to a collection. A learner with no
-- collection gets one at the first sign-in: a copy of the starter decks of the
-- starter collection, with new progress. The '*' row is the starter for an
-- email that has no row of its own.
--
-- Only a learner with can_import may import decks or restore a backup, because
-- these write media to R2 and many rows to D1.
--
-- A later content migration must set collection_id on each row that it adds.

PRAGMA defer_foreign_keys = true;

CREATE TABLE collection_new (
  id INTEGER PRIMARY KEY,
  sync_revision INTEGER NOT NULL DEFAULT 0,
  content_revision INTEGER NOT NULL DEFAULT 0,
  last_operation TEXT NOT NULL DEFAULT '',
  settings TEXT NOT NULL CHECK (json_valid(settings))
);
INSERT INTO collection_new (id, sync_revision, content_revision, last_operation, settings)
SELECT id, sync_revision, content_revision, last_operation, settings FROM collection;

CREATE TABLE decks_new (
  collection_id INTEGER NOT NULL REFERENCES collection_new(id),
  id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload) AND json_extract(payload, '$.id') = id),
  PRIMARY KEY (collection_id, id)
);
INSERT INTO decks_new (collection_id, id, payload) SELECT 1, id, payload FROM decks;

CREATE TABLE cards_new (
  collection_id INTEGER NOT NULL,
  id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload) AND json_extract(payload, '$.id') = id),
  deck_id TEXT GENERATED ALWAYS AS (json_extract(payload, '$.deckId')) VIRTUAL,
  status TEXT GENERATED ALWAYS AS (json_extract(payload, '$.status')) VIRTUAL,
  PRIMARY KEY (collection_id, id),
  FOREIGN KEY (collection_id, deck_id) REFERENCES decks_new(collection_id, id)
);
INSERT INTO cards_new (collection_id, id, payload) SELECT 1, id, payload FROM cards;

CREATE TABLE progress_new (
  collection_id INTEGER NOT NULL,
  id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload) AND json_extract(payload, '$.cardId') = id),
  state TEXT GENERATED ALWAYS AS (json_extract(payload, '$.schedule.state')) VIRTUAL,
  due INTEGER GENERATED ALWAYS AS (json_extract(payload, '$.schedule.due')) VIRTUAL,
  PRIMARY KEY (collection_id, id),
  FOREIGN KEY (collection_id, id) REFERENCES cards_new(collection_id, id)
);
INSERT INTO progress_new (collection_id, id, payload) SELECT 1, id, payload FROM progress;

CREATE TABLE reviews_new (
  collection_id INTEGER NOT NULL,
  id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload) AND json_extract(payload, '$.input.id') = id),
  card_id TEXT GENERATED ALWAYS AS (json_extract(payload, '$.input.cardId')) VIRTUAL,
  reviewed_at INTEGER GENERATED ALWAYS AS (json_extract(payload, '$.reviewedAt')) VIRTUAL,
  PRIMARY KEY (collection_id, id),
  FOREIGN KEY (collection_id, card_id) REFERENCES cards_new(collection_id, id)
);
INSERT INTO reviews_new (collection_id, id, payload) SELECT 1, id, payload FROM reviews;

CREATE TABLE attempts_new (
  collection_id INTEGER NOT NULL,
  id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload) AND json_extract(payload, '$.id') = id),
  card_id TEXT GENERATED ALWAYS AS (json_extract(payload, '$.cardId')) VIRTUAL,
  PRIMARY KEY (collection_id, id),
  FOREIGN KEY (collection_id, card_id) REFERENCES cards_new(collection_id, id)
);
INSERT INTO attempts_new (collection_id, id, payload) SELECT 1, id, payload FROM attempts;

CREATE TABLE media_new (
  collection_id INTEGER NOT NULL REFERENCES collection_new(id),
  id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload) AND json_extract(payload, '$.id') = id),
  PRIMARY KEY (collection_id, id)
);
INSERT INTO media_new (collection_id, id, payload) SELECT 1, id, payload FROM media;

DROP TABLE attempts;
DROP TABLE reviews;
DROP TABLE progress;
DROP TABLE cards;
DROP TABLE decks;
DROP TABLE media;
DROP TABLE collection;

ALTER TABLE collection_new RENAME TO collection;
ALTER TABLE decks_new RENAME TO decks;
ALTER TABLE cards_new RENAME TO cards;
ALTER TABLE progress_new RENAME TO progress;
ALTER TABLE reviews_new RENAME TO reviews;
ALTER TABLE attempts_new RENAME TO attempts;
ALTER TABLE media_new RENAME TO media;

CREATE INDEX cards_deck_status ON cards(collection_id, deck_id, status);
CREATE INDEX progress_due ON progress(collection_id, state, due);
CREATE INDEX reviews_card_time ON reviews(collection_id, card_id, reviewed_at);
CREATE INDEX attempts_card ON attempts(collection_id, card_id);

CREATE TABLE learners (
  email TEXT PRIMARY KEY CHECK (email = lower(email)),
  collection_id INTEGER REFERENCES collection(id),
  can_import INTEGER NOT NULL DEFAULT 0 CHECK (can_import IN (0, 1)),
  starter_collection_id INTEGER,
  -- Root deck IDs to copy with their subdecks, or NULL for every deck.
  starter_decks TEXT CHECK (starter_decks IS NULL OR json_valid(starter_decks))
);
CREATE INDEX learners_collection ON learners(collection_id);
-- The owner keeps collection 1. The local learner of the dev server uses it too.
INSERT INTO learners (email, collection_id, can_import) VALUES
  ('n6378056@gmail.com', 1, 1),
  ('local-learner', 1, 1);
-- Sarah gets a copy of every deck of collection 1 at her first sign-in.
INSERT INTO learners (email, can_import, starter_collection_id, starter_decks) VALUES
  ('sarahflecher85@gmail.com', 1, 1, NULL);
-- Everyone else gets the Japanese N5 deck and may not import.
INSERT INTO learners (email, can_import, starter_collection_id, starter_decks) VALUES
  ('*', 0, 1, '["n5-conversation-manual"]');

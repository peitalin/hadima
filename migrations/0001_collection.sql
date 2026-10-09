PRAGMA foreign_keys = ON;

CREATE TABLE collection (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  sync_revision INTEGER NOT NULL DEFAULT 0,
  content_revision INTEGER NOT NULL DEFAULT 0,
  last_operation TEXT NOT NULL DEFAULT '',
  settings TEXT NOT NULL CHECK (json_valid(settings))
);
INSERT INTO collection (id, settings) VALUES (1, '{"version":0,"locale":"en","themeId":"sage","timezone":"Asia/Tokyo","dailyNewLimit":20}');

CREATE TABLE decks (id TEXT PRIMARY KEY, payload TEXT NOT NULL CHECK (json_valid(payload) AND json_extract(payload, '$.id') = id));
CREATE TABLE cards (
  id TEXT PRIMARY KEY,
  payload TEXT NOT NULL CHECK (json_valid(payload) AND json_extract(payload, '$.id') = id),
  deck_id TEXT GENERATED ALWAYS AS (json_extract(payload, '$.deckId')) VIRTUAL REFERENCES decks(id),
  status TEXT GENERATED ALWAYS AS (json_extract(payload, '$.status')) VIRTUAL
);
CREATE INDEX cards_deck_status ON cards(deck_id, status);
CREATE TABLE progress (
  id TEXT PRIMARY KEY REFERENCES cards(id),
  payload TEXT NOT NULL CHECK (json_valid(payload) AND json_extract(payload, '$.cardId') = id),
  state TEXT GENERATED ALWAYS AS (json_extract(payload, '$.schedule.state')) VIRTUAL,
  due INTEGER GENERATED ALWAYS AS (json_extract(payload, '$.schedule.due')) VIRTUAL
);
CREATE INDEX progress_due ON progress(state, due);
CREATE TABLE reviews (
  id TEXT PRIMARY KEY,
  payload TEXT NOT NULL CHECK (json_valid(payload) AND json_extract(payload, '$.input.id') = id),
  card_id TEXT GENERATED ALWAYS AS (json_extract(payload, '$.input.cardId')) VIRTUAL REFERENCES cards(id),
  reviewed_at INTEGER GENERATED ALWAYS AS (json_extract(payload, '$.reviewedAt')) VIRTUAL
);
CREATE INDEX reviews_card_time ON reviews(card_id, reviewed_at);
CREATE TABLE attempts (
  id TEXT PRIMARY KEY,
  payload TEXT NOT NULL CHECK (json_valid(payload) AND json_extract(payload, '$.id') = id),
  card_id TEXT GENERATED ALWAYS AS (json_extract(payload, '$.cardId')) VIRTUAL REFERENCES cards(id)
);
CREATE INDEX attempts_card ON attempts(card_id);
CREATE TABLE media (id TEXT PRIMARY KEY, payload TEXT NOT NULL CHECK (json_valid(payload) AND json_extract(payload, '$.id') = id));
CREATE TABLE scheduler_configs (id TEXT PRIMARY KEY, payload TEXT NOT NULL CHECK (json_valid(payload)));

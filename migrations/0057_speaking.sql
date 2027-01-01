-- The speaking schedule of a sentence that the learner can already read. It is
-- apart from the progress table, so a mistake in speech does not change when
-- the learner reads the card again. A card gets a row at its first speaking
-- review. A conversation card, with a Speak line, uses its normal progress.
CREATE TABLE speaking (
  collection_id INTEGER NOT NULL,
  id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload) AND json_extract(payload, '$.cardId') = id),
  PRIMARY KEY (collection_id, id),
  FOREIGN KEY (collection_id, id) REFERENCES cards(collection_id, id)
);

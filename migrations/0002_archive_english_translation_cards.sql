-- Retain progress and review history for retired English-to-Japanese cards.
UPDATE cards
SET payload = json_set(payload, '$.status', 'archived')
WHERE status = 'active' AND id IN (
  'baking-questions-6b9e8b365994cb38',
  'baking-questions-e0193925e7ba7180',
  'baking-questions-d8439f10da3c04c8',
  'baking-questions-aa46ca5c1f094c43',
  'baking-questions-5caec3648c4ca438',
  'baking-questions-b661b67a933fe185',
  'baking-questions-9b2f56eae2652907',
  'baking-questions-85ae66feaaaadbd5',
  'baking-questions-f3671a04e714b053',
  'baking-questions-4bcc469c1f0712f0',
  'n5-c21-e01edc72e15cc097',
  'n5-c21-5f9c629adb47f5af',
  'n5-c21-27c3290c56b35ae7',
  'n5-c21-0f6160027fe88d2a',
  'n5-c21-620c124552a1db27',
  'n5-c21-20cf1eb090b7c7ea',
  'n5-c21-f901e56256434723',
  'n5-c21-2ca3f8e6abac7068',
  'n5-c22-9023d6cf3c8b46f5',
  'n5-c22-bc7e460421e32de5',
  'n5-c22-a445ff6ff1a47961',
  'n5-c22-f915915b49639f7b',
  'n5-c22-7e74e884108b7f93',
  'n5-c22-5ac277d88cc82d6e',
  'n5-c22-ceb892f507243e86',
  'n5-c22-aa8c6127347e94af',
  'n5-c22-fd9c4f7b0b696e5d',
  'n5-c22-ca74c8e107922526'
);

UPDATE collection
SET sync_revision = sync_revision + 1,
    content_revision = content_revision + 1
WHERE id = 1;

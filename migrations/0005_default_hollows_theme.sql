-- Set the default for untouched settings, including newly created collections.
-- Preserve every saved settings selection.
UPDATE collection
SET settings = json_set(settings, '$.themeId', 'hollows', '$.version', 1),
    sync_revision = sync_revision + 1
WHERE json_extract(settings, '$.version') = 0
  AND json_extract(settings, '$.themeId') = 'sage';

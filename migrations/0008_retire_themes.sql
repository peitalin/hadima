-- Sage, Plum, Pastel, and Night are retired.
-- Night moves to Dark. The light accent themes move to Village of Hollows.
UPDATE collection
SET settings = json_set(
      settings,
      '$.themeId',
      CASE json_extract(settings, '$.themeId')
        WHEN 'night' THEN 'dark'
        ELSE 'hollows'
      END,
      '$.version',
      json_extract(settings, '$.version') + 1
    ),
    sync_revision = sync_revision + 1
WHERE json_extract(settings, '$.themeId') IN ('sage', 'plum', 'pastel', 'night');

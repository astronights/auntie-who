-- Run once, in the Cloudflare dashboard's D1 console.
CREATE TABLE IF NOT EXISTS families (
  view_id TEXT PRIMARY KEY,
  edit_hash TEXT NOT NULL,
  data TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  from_link INTEGER NOT NULL DEFAULT 0,
  counted INTEGER NOT NULL DEFAULT 0,
  -- Day of the last change, so that abandoned families can be found.
  updated_on TEXT NOT NULL DEFAULT ''
) WITHOUT ROWID;

-- Totals per day only. Nothing here points to a family.
CREATE TABLE IF NOT EXISTS counts (
  day TEXT NOT NULL,
  event TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, event)
) WITHOUT ROWID;

-- The title check: how many people gave each answer about a suggested title.
-- The Worker makes this one by itself if it is missing (CHECKS_TABLE in worker/index.js).
CREATE TABLE IF NOT EXISTS checks (
  language TEXT NOT NULL,
  title TEXT NOT NULL,
  answer TEXT NOT NULL,
  -- What they say instead, if they typed it.
  word TEXT NOT NULL DEFAULT '',
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (language, title, answer, word)
) WITHOUT ROWID;

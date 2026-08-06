-- MAGI
-- Shizuku discovery index. Non-authoritative: rows are hints built from Jetstream.
-- Every displayed record is re-fetched and verified live against its PDS before use.

CREATE TABLE IF NOT EXISTS bounties (
  uri           TEXT PRIMARY KEY,
  did           TEXT NOT NULL,
  rkey          TEXT NOT NULL,
  cid           TEXT NOT NULL,
  title         TEXT NOT NULL DEFAULT '',
  description   TEXT NOT NULL DEFAULT '',
  task_type     TEXT NOT NULL DEFAULT 'other',
  ethics_status TEXT NOT NULL DEFAULT 'notApplicable',
  award_title   TEXT NOT NULL DEFAULT '',
  closes_at     TEXT,
  created_at    TEXT,
  indexed_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_bounties_created ON bounties(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bounties_task ON bounties(task_type);

-- Full-text search over title + description, kept in sync via triggers.
-- trigram tokenizer gives substring matching that works for Japanese (CJK has no
-- word spaces) and English alike. Queries need >= 3 characters to match.
CREATE VIRTUAL TABLE IF NOT EXISTS bounties_fts USING fts5(
  title, description, content='bounties', content_rowid='rowid', tokenize='trigram'
);
CREATE TRIGGER IF NOT EXISTS bounties_ai AFTER INSERT ON bounties BEGIN
  INSERT INTO bounties_fts(rowid, title, description) VALUES (new.rowid, new.title, new.description);
END;
CREATE TRIGGER IF NOT EXISTS bounties_ad AFTER DELETE ON bounties BEGIN
  INSERT INTO bounties_fts(bounties_fts, rowid, title, description) VALUES ('delete', old.rowid, old.title, old.description);
END;
CREATE TRIGGER IF NOT EXISTS bounties_au AFTER UPDATE ON bounties BEGIN
  INSERT INTO bounties_fts(bounties_fts, rowid, title, description) VALUES ('delete', old.rowid, old.title, old.description);
  INSERT INTO bounties_fts(rowid, title, description) VALUES (new.rowid, new.title, new.description);
END;

CREATE TABLE IF NOT EXISTS submissions (
  submission_uri  TEXT PRIMARY KEY,
  bounty_uri      TEXT NOT NULL,
  submission_cid  TEXT NOT NULL,
  contributor_did TEXT NOT NULL,
  created_at      TEXT,
  indexed_at      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_submissions_bounty ON submissions(bounty_uri);

CREATE TABLE IF NOT EXISTS applications (
  uri           TEXT PRIMARY KEY,
  bounty_uri    TEXT NOT NULL,
  applicant_did TEXT NOT NULL,
  message       TEXT,
  created_at    TEXT,
  indexed_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_applications_bounty ON applications(bounty_uri);

-- Credentials, indexed so a contributor's inbox can show titles issued to them.
CREATE TABLE IF NOT EXISTS credentials (
  uri         TEXT PRIMARY KEY,
  issuer_did  TEXT NOT NULL,
  subject_did TEXT NOT NULL,
  bounty_uri  TEXT,
  award_title TEXT NOT NULL DEFAULT '',
  created_at  TEXT,
  indexed_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_credentials_subject ON credentials(subject_did);

CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);

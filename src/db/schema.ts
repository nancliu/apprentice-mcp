import type Database from 'better-sqlite3'

export function initSchema(db: Database.Database): void {
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  db.exec(`
    CREATE TABLE IF NOT EXISTS personas (
      id              TEXT PRIMARY KEY,
      name            TEXT NOT NULL UNIQUE,
      age_label       TEXT,
      cognitive_stage TEXT,
      traits          TEXT NOT NULL,
      is_builtin      INTEGER NOT NULL DEFAULT 0,
      created_at      TEXT NOT NULL,
      updated_at      TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS items (
      id            TEXT PRIMARY KEY,
      subject       TEXT NOT NULL,
      topic         TEXT,
      title         TEXT NOT NULL,
      content       TEXT NOT NULL,
      tags          TEXT,
      mastery_stage TEXT NOT NULL DEFAULT 'observe',
      persona_id    TEXT REFERENCES personas(id) ON DELETE SET NULL,
      metadata      TEXT,
      created_at    TEXT NOT NULL,
      updated_at    TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_items_subject ON items(subject);
    CREATE INDEX IF NOT EXISTS idx_items_persona ON items(persona_id);

    CREATE TABLE IF NOT EXISTS review_schedule (
      item_id         TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
      due_at          TEXT NOT NULL,
      stability       REAL NOT NULL,
      difficulty      REAL NOT NULL,
      reps            INTEGER NOT NULL DEFAULT 0,
      lapses          INTEGER NOT NULL DEFAULT 0,
      state           TEXT NOT NULL DEFAULT 'new',
      last_review     TEXT,
      scheduled_days  INTEGER NOT NULL DEFAULT 0,
      learning_steps  INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_review_schedule_due ON review_schedule(due_at);

    CREATE TABLE IF NOT EXISTS reviews (
      id             TEXT PRIMARY KEY,
      item_id        TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
      reviewed_at    TEXT NOT NULL,
      rating         TEXT NOT NULL,
      correct        INTEGER,
      time_spent_sec INTEGER,
      notes          TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_reviews_item ON reviews(item_id);

    CREATE TABLE IF NOT EXISTS error_patterns (
      id            TEXT PRIMARY KEY,
      item_id       TEXT REFERENCES items(id) ON DELETE SET NULL,
      category      TEXT NOT NULL,
      description   TEXT,
      occurred_at   TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_error_patterns_category ON error_patterns(category);
  `)
}

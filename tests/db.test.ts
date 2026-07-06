import { describe, it, expect, afterEach } from 'vitest'
import { getDb, resetDbForTests } from '../src/db/client.js'

describe('db schema', () => {
  afterEach(() => resetDbForTests())

  it('creates all tables on a fresh in-memory db', () => {
    const db = getDb(':memory:')
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all()
      .map((r: any) => r.name)
    expect(tables).toEqual(
      expect.arrayContaining(['personas', 'items', 'review_schedule', 'reviews', 'error_patterns'])
    )
  })

  it('enforces foreign keys (deleting an item cascades to review_schedule)', () => {
    const db = getDb(':memory:')
    db.prepare(
      `INSERT INTO items (id, subject, title, content, mastery_stage, created_at, updated_at)
       VALUES ('i1', 'test', 't', 'c', 'observe', '2026-01-01', '2026-01-01')`
    ).run()
    db.prepare(
      `INSERT INTO review_schedule (item_id, due_at, stability, difficulty, state)
       VALUES ('i1', '2026-01-02', 1, 1, 'new')`
    ).run()
    db.prepare('DELETE FROM items WHERE id = ?').run('i1')
    const remaining = db.prepare('SELECT * FROM review_schedule WHERE item_id = ?').all('i1')
    expect(remaining).toHaveLength(0)
  })
})

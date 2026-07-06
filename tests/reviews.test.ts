import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import type Database from 'better-sqlite3'
import { getDb, resetDbForTests } from '../src/db/client.js'
import { addItem } from '../src/tools/items.js'
import { getDueReviews, recordReview, ReviewError } from '../src/tools/reviews.js'

describe('reviews tool', () => {
  let db: Database.Database
  beforeEach(() => {
    db = getDb(':memory:')
  })
  afterEach(() => resetDbForTests())

  it('returns newly created items as due immediately (state=new has due_at=now)', () => {
    const item = addItem(db, { subject: 's', title: 't', content: 'c', personaId: 'vincent' })
    const due = getDueReviews(db, { limit: 20 })
    expect(due.map((d) => d.id)).toContain(item.id)
  })

  it('filters due reviews by personaId', () => {
    addItem(db, { subject: 's', title: 'a', content: 'c', personaId: 'mia' })
    addItem(db, { subject: 's', title: 'b', content: 'c', personaId: 'vincent' })
    const due = getDueReviews(db, { limit: 20, personaId: 'mia' })
    expect(due).toHaveLength(1)
  })

  it('records a review and pushes due_at into the future', () => {
    const item = addItem(db, { subject: 's', title: 't', content: 'c' })
    const updated = recordReview(db, { itemId: item.id, rating: 'good' })
    expect(new Date(updated.dueAt).getTime()).toBeGreaterThan(Date.now())
    expect(updated.lastReview).not.toBeNull()
    const history = db.prepare('SELECT * FROM reviews WHERE item_id = ?').all(item.id)
    expect(history).toHaveLength(1)
  })

  it('accumulates review history across repeated reviews', () => {
    const item = addItem(db, { subject: 's', title: 't', content: 'c' })
    recordReview(db, { itemId: item.id, rating: 'good' })
    const second = recordReview(db, { itemId: item.id, rating: 'good' })
    expect(second.reps).toBe(2)
    expect(second.state).toBe('review')
    const history = db.prepare('SELECT * FROM reviews WHERE item_id = ?').all(item.id)
    expect(history).toHaveLength(2)
  })

  it('throws for a non-existent item', () => {
    expect(() => recordReview(db, { itemId: 'missing', rating: 'good' })).toThrow(ReviewError)
  })
})

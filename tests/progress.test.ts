import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import type Database from 'better-sqlite3'
import { getDb, resetDbForTests } from '../src/db/client.js'
import { addItem } from '../src/tools/items.js'
import { recordReview } from '../src/tools/reviews.js'
import { getProgressSummary } from '../src/tools/progress.js'

describe('progress tool', () => {
  let db: Database.Database
  beforeEach(() => {
    db = getDb(':memory:')
  })
  afterEach(() => resetDbForTests())

  it('returns zeroed summary and null correctRate when there are no matching items', () => {
    const summary = getProgressSummary(db, { subject: 'nonexistent' })
    expect(summary.totalReviews).toBe(0)
    expect(summary.correctRate).toBeNull()
  })

  it('returns null correctRate when no reviews carry a correct flag', () => {
    const item = addItem(db, { subject: 's', title: 't', content: 'c' })
    recordReview(db, { itemId: item.id, rating: 'good' })
    const summary = getProgressSummary(db, { itemId: item.id })
    expect(summary.correctRate).toBeNull()
    expect(summary.totalReviews).toBe(1)
    expect(summary.ratingBreakdown.good).toBe(1)
  })

  it('computes correctRate from reviews with an explicit correct flag', () => {
    const item = addItem(db, { subject: 's', title: 't', content: 'c' })
    recordReview(db, { itemId: item.id, rating: 'good', correct: true })
    recordReview(db, { itemId: item.id, rating: 'again', correct: false })
    const summary = getProgressSummary(db, { itemId: item.id })
    expect(summary.correctRate).toBe(0.5)
  })

  it('aggregates masteryStageDistribution across a subject', () => {
    addItem(db, { subject: '数学', title: 'a', content: 'c', masteryStage: 'observe' })
    addItem(db, { subject: '数学', title: 'b', content: 'c', masteryStage: 'mastered' })
    const summary = getProgressSummary(db, { subject: '数学' })
    expect(summary.masteryStageDistribution.observe).toBe(1)
    expect(summary.masteryStageDistribution.mastered).toBe(1)
  })

  it('filters by personaId', () => {
    addItem(db, { subject: 's', title: 'a', content: 'c', personaId: 'mia' })
    addItem(db, { subject: 's', title: 'b', content: 'c', personaId: 'vincent' })
    const summary = getProgressSummary(db, { personaId: 'mia' })
    expect(
      Object.values(summary.masteryStageDistribution).reduce((sum, n) => sum + n, 0)
    ).toBe(1)
  })
})

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import type Database from 'better-sqlite3'
import { getDb, resetDbForTests } from '../src/db/client.js'
import { addItem } from '../src/tools/items.js'
import { recordError, getErrorPatterns, ErrorPatternError } from '../src/tools/errors.js'

describe('errors tool', () => {
  let db: Database.Database
  beforeEach(() => {
    db = getDb(':memory:')
  })
  afterEach(() => resetDbForTests())

  it('throws when itemId does not exist', () => {
    expect(() => recordError(db, { itemId: 'missing', category: 'x' })).toThrow(ErrorPatternError)
  })

  it('allows recording an error with no itemId (general pattern)', () => {
    const pattern = recordError(db, { category: '通用粗心' })
    expect(pattern.itemId).toBeNull()
  })

  it('aggregates counts by category, most frequent first', () => {
    const item = addItem(db, { subject: '数学', title: 't', content: 'c' })
    recordError(db, { itemId: item.id, category: '符号混淆' })
    recordError(db, { itemId: item.id, category: '符号混淆' })
    recordError(db, { itemId: item.id, category: '边界条件遗漏' })
    const summary = getErrorPatterns(db, { limit: 10 })
    expect(summary[0]?.category).toBe('符号混淆')
    expect(summary[0]?.count).toBe(2)
    expect(summary[0]?.recentExamples).toHaveLength(2)
  })

  it('filters by subject via joined item', () => {
    const itemA = addItem(db, { subject: '数学', title: 'a', content: 'c' })
    const itemB = addItem(db, { subject: '英语', title: 'b', content: 'c' })
    recordError(db, { itemId: itemA.id, category: 'x' })
    recordError(db, { itemId: itemB.id, category: 'y' })
    const summary = getErrorPatterns(db, { subject: '数学', limit: 10 })
    expect(summary.map((s) => s.category)).toEqual(['x'])
  })
})

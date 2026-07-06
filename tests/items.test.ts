import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import type Database from 'better-sqlite3'
import { getDb, resetDbForTests } from '../src/db/client.js'
import { addItem, listItems, updateItem, deleteItem, ItemError } from '../src/tools/items.js'

describe('items tool', () => {
  let db: Database.Database
  beforeEach(() => {
    db = getDb(':memory:')
  })
  afterEach(() => resetDbForTests())

  it('adds an item and initializes review_schedule with state=new', () => {
    const item = addItem(db, { subject: '强化学习', title: 'Q-learning', content: '...', personaId: 'vincent' })
    const schedule = db.prepare('SELECT * FROM review_schedule WHERE item_id = ?').get(item.id) as any
    expect(schedule.state).toBe('new')
    expect(item.masteryStage).toBe('observe')
  })

  it('rejects a non-existent personaId', () => {
    expect(() => addItem(db, { subject: 's', title: 't', content: 'c', personaId: 'no-such-id' })).toThrow(ItemError)
  })

  it('filters items by personaId and tag', () => {
    addItem(db, { subject: 's', title: 'a', content: 'c', personaId: 'mia', tags: ['fraction'] })
    addItem(db, { subject: 's', title: 'b', content: 'c', personaId: 'vincent', tags: ['rl'] })
    expect(listItems(db, { personaId: 'mia', limit: 50, offset: 0 })).toHaveLength(1)
    expect(listItems(db, { tag: 'rl', limit: 50, offset: 0 })).toHaveLength(1)
  })

  it('updates masteryStage and persona association', () => {
    const item = addItem(db, { subject: 's', title: 't', content: 'c' })
    const updated = updateItem(db, { itemId: item.id, masteryStage: 'independent', personaId: 'betty' })
    expect(updated.masteryStage).toBe('independent')
    expect(updated.personaId).toBe('betty')
  })

  it('throws when updating a non-existent item', () => {
    expect(() => updateItem(db, { itemId: 'missing', title: 'x' })).toThrow(ItemError)
  })

  it('cascades delete to review_schedule', () => {
    const item = addItem(db, { subject: 's', title: 't', content: 'c' })
    deleteItem(db, item.id)
    expect(db.prepare('SELECT * FROM review_schedule WHERE item_id = ?').get(item.id)).toBeUndefined()
  })
})

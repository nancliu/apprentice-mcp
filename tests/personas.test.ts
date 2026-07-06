import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import type Database from 'better-sqlite3'
import { getDb, resetDbForTests } from '../src/db/client.js'
import { listPersonas, upsertPersona, deletePersona, PersonaError } from '../src/tools/personas.js'

describe('personas tool', () => {
  let db: Database.Database
  beforeEach(() => {
    db = getDb(':memory:')
  })
  afterEach(() => resetDbForTests())

  it('seeds exactly 3 builtin personas', () => {
    const personas = listPersonas(db, { isBuiltin: true })
    expect(personas.map((p) => p.name).sort()).toEqual(['文森', '米娅', '贝蒂'])
  })

  it('creates a custom persona', () => {
    const created = upsertPersona(db, {
      name: '小宇',
      ageLabel: '6 岁',
      traits: { comprehends: ['颜色形状'], misconceptions: ['数字守恒'], tone: '很短', questionStyle: '为什么呀' },
    })
    expect(created.isBuiltin).toBe(false)
    expect(listPersonas(db)).toHaveLength(4)
  })

  it('rejects modifying a builtin persona', () => {
    expect(() =>
      upsertPersona(db, {
        id: 'mia',
        name: '米娅改名',
        traits: { comprehends: [], misconceptions: [], tone: '', questionStyle: '' },
      })
    ).toThrow(PersonaError)
  })

  it('rejects deleting a builtin persona', () => {
    expect(() => deletePersona(db, 'vincent')).toThrow(PersonaError)
  })

  it('deletes a custom persona', () => {
    const created = upsertPersona(db, {
      name: '临时人设',
      traits: { comprehends: [], misconceptions: [], tone: '', questionStyle: '' },
    })
    deletePersona(db, created.id)
    expect(listPersonas(db).find((p) => p.id === created.id)).toBeUndefined()
  })
})

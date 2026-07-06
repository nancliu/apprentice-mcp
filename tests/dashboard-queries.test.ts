import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import type Database from 'better-sqlite3'
import { getDb, resetDbForTests } from '../src/db/client.js'
import { addItem } from '../src/tools/items.js'
import { getMasteryDistributionReport } from '../src/dashboard/queries.js'

describe('getMasteryDistributionReport', () => {
  let db: Database.Database
  beforeEach(() => {
    db = getDb(':memory:')
  })
  afterEach(() => resetDbForTests())

  it('returns all-zero distribution when there are no items', () => {
    const report = getMasteryDistributionReport(db)
    expect(report.overall).toEqual({ observe: 0, imitate: 0, independent: 0, mastered: 0 })
    expect(report.bySubject).toEqual([])
    expect(report.byPersona).toEqual([])
  })

  it('aggregates overall counts across subjects and personas', () => {
    addItem(db, { subject: '数学', title: 'a', content: 'c', personaId: 'mia', masteryStage: 'observe' })
    addItem(db, { subject: '数学', title: 'b', content: 'c', personaId: 'vincent', masteryStage: 'mastered' })
    addItem(db, { subject: '英语', title: 'c', content: 'c', masteryStage: 'observe' })

    const report = getMasteryDistributionReport(db)
    expect(report.overall).toEqual({ observe: 2, imitate: 0, independent: 0, mastered: 1 })
  })

  it('groups by subject', () => {
    addItem(db, { subject: '数学', title: 'a', content: 'c', masteryStage: 'observe' })
    addItem(db, { subject: '数学', title: 'b', content: 'c', masteryStage: 'imitate' })
    addItem(db, { subject: '英语', title: 'c', content: 'c', masteryStage: 'mastered' })

    const report = getMasteryDistributionReport(db)
    const math = report.bySubject.find((s) => s.subject === '数学')
    expect(math?.distribution).toEqual({ observe: 1, imitate: 1, independent: 0, mastered: 0 })
  })

  it('groups items with no persona under "未指定人设"', () => {
    addItem(db, { subject: '数学', title: 'a', content: 'c' })
    const report = getMasteryDistributionReport(db)
    expect(report.byPersona).toEqual([
      {
        personaId: null,
        personaName: '未指定人设',
        distribution: { observe: 1, imitate: 0, independent: 0, mastered: 0 },
      },
    ])
  })

  it('groups by persona name for assigned items', () => {
    addItem(db, { subject: '数学', title: 'a', content: 'c', personaId: 'vincent', masteryStage: 'independent' })
    const report = getMasteryDistributionReport(db)
    expect(report.byPersona).toEqual([
      {
        personaId: 'vincent',
        personaName: '文森',
        distribution: { observe: 0, imitate: 0, independent: 1, mastered: 0 },
      },
    ])
  })
})

import type Database from 'better-sqlite3'
import type { MasteryStage } from '../types.js'

export type MasteryDistribution = Record<MasteryStage, number>

export interface MasteryDistributionReport {
  overall: MasteryDistribution
  bySubject: Array<{ subject: string; distribution: MasteryDistribution }>
  byPersona: Array<{ personaId: string | null; personaName: string; distribution: MasteryDistribution }>
}

function emptyDistribution(): MasteryDistribution {
  return { observe: 0, imitate: 0, independent: 0, mastered: 0 }
}

interface GroupedRow {
  subject: string
  personaId: string | null
  personaName: string | null
  masteryStage: MasteryStage
  count: number
}

export function getMasteryDistributionReport(db: Database.Database): MasteryDistributionReport {
  const rows = db
    .prepare(
      `
      SELECT
        i.subject       AS subject,
        i.persona_id    AS personaId,
        p.name          AS personaName,
        i.mastery_stage AS masteryStage,
        COUNT(*)        AS count
      FROM items i
      LEFT JOIN personas p ON p.id = i.persona_id
      GROUP BY i.subject, i.persona_id, i.mastery_stage
    `
    )
    .all() as GroupedRow[]

  const overall = emptyDistribution()
  const bySubjectMap = new Map<string, MasteryDistribution>()
  const byPersonaMap = new Map<
    string,
    { personaId: string | null; personaName: string; distribution: MasteryDistribution }
  >()

  for (const row of rows) {
    overall[row.masteryStage] += row.count

    const subjectDist = bySubjectMap.get(row.subject) ?? emptyDistribution()
    subjectDist[row.masteryStage] += row.count
    bySubjectMap.set(row.subject, subjectDist)

    const personaKey = row.personaId ?? '__unassigned__'
    const personaEntry = byPersonaMap.get(personaKey) ?? {
      personaId: row.personaId,
      personaName: row.personaName ?? '未指定人设',
      distribution: emptyDistribution(),
    }
    personaEntry.distribution[row.masteryStage] += row.count
    byPersonaMap.set(personaKey, personaEntry)
  }

  return {
    overall,
    bySubject: Array.from(bySubjectMap.entries()).map(([subject, distribution]) => ({ subject, distribution })),
    byPersona: Array.from(byPersonaMap.values()),
  }
}

import type Database from 'better-sqlite3'
import { z } from 'zod'
import type { MasteryStage, ReviewRating } from '../types.js'

export const getProgressSummaryInputSchema = z.object({
  itemId: z.string().optional(),
  subject: z.string().optional(),
  personaId: z.string().optional(),
})
export type GetProgressSummaryInput = z.infer<typeof getProgressSummaryInputSchema>

export interface ProgressSummary {
  totalReviews: number
  correctRate: number | null
  ratingBreakdown: Record<ReviewRating, number>
  masteryStageDistribution: Record<MasteryStage, number>
}

export function getProgressSummary(db: Database.Database, input: GetProgressSummaryInput): ProgressSummary {
  const itemClauses: string[] = []
  const itemParams: Record<string, unknown> = {}
  if (input.itemId) {
    itemClauses.push('id = @itemId')
    itemParams['itemId'] = input.itemId
  }
  if (input.subject) {
    itemClauses.push('subject = @subject')
    itemParams['subject'] = input.subject
  }
  if (input.personaId) {
    itemClauses.push('persona_id = @personaId')
    itemParams['personaId'] = input.personaId
  }
  const itemWhere = itemClauses.length ? `WHERE ${itemClauses.join(' AND ')}` : ''

  const matchedItems = db.prepare(`SELECT id, mastery_stage FROM items ${itemWhere}`).all(itemParams) as Array<{
    id: string
    mastery_stage: MasteryStage
  }>

  const masteryStageDistribution: ProgressSummary['masteryStageDistribution'] = {
    observe: 0,
    imitate: 0,
    independent: 0,
    mastered: 0,
  }
  for (const row of matchedItems) {
    masteryStageDistribution[row.mastery_stage]++
  }

  const ratingBreakdown: ProgressSummary['ratingBreakdown'] = { again: 0, hard: 0, good: 0, easy: 0 }
  let totalReviews = 0
  let correctCount = 0
  let correctKnown = 0

  if (matchedItems.length > 0) {
    const placeholders = matchedItems.map(() => '?').join(',')
    const reviewRows = db
      .prepare(`SELECT rating, correct FROM reviews WHERE item_id IN (${placeholders})`)
      .all(...matchedItems.map((r) => r.id)) as Array<{ rating: ReviewRating; correct: number | null }>

    for (const row of reviewRows) {
      totalReviews++
      ratingBreakdown[row.rating]++
      if (row.correct !== null) {
        correctKnown++
        if (row.correct === 1) correctCount++
      }
    }
  }

  return {
    totalReviews,
    correctRate: correctKnown > 0 ? correctCount / correctKnown : null,
    ratingBreakdown,
    masteryStageDistribution,
  }
}

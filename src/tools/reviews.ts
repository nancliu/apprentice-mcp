import type Database from 'better-sqlite3'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { scheduleReview } from '../fsrs/scheduler.js'
import type { Item, ReviewSchedule } from '../types.js'
import { rowToItem } from './shared.js'

export const getDueReviewsInputSchema = z.object({
  limit: z.number().int().positive().max(200).default(20),
  personaId: z.string().optional(),
})
export type GetDueReviewsInput = z.infer<typeof getDueReviewsInputSchema>

export const recordReviewInputSchema = z.object({
  itemId: z.string(),
  rating: z.enum(['again', 'hard', 'good', 'easy']),
  correct: z.boolean().optional(),
  timeSpentSec: z.number().int().nonnegative().optional(),
  notes: z.string().optional(),
})
export type RecordReviewInput = z.infer<typeof recordReviewInputSchema>

export class ReviewError extends Error {}

function rowToSchedule(row: any): ReviewSchedule {
  return {
    itemId: row.item_id,
    dueAt: row.due_at,
    stability: row.stability,
    difficulty: row.difficulty,
    reps: row.reps,
    lapses: row.lapses,
    state: row.state,
    lastReview: row.last_review,
    scheduledDays: row.scheduled_days,
    learningSteps: row.learning_steps,
  }
}

export function getDueReviews(
  db: Database.Database,
  input: GetDueReviewsInput
): Array<Item & { dueAt: string }> {
  const clauses = ['rs.due_at <= @now']
  const params: Record<string, unknown> = { now: new Date().toISOString(), limit: input.limit }
  if (input.personaId) {
    clauses.push('i.persona_id = @personaId')
    params['personaId'] = input.personaId
  }
  const rows = db
    .prepare(
      `
      SELECT i.*, rs.due_at as due_at
      FROM items i JOIN review_schedule rs ON rs.item_id = i.id
      WHERE ${clauses.join(' AND ')}
      ORDER BY rs.due_at ASC
      LIMIT @limit
    `
    )
    .all(params)
  return rows.map((row: any) => ({ ...rowToItem(row), dueAt: row.due_at }))
}

export function recordReview(db: Database.Database, input: RecordReviewInput): ReviewSchedule {
  const scheduleRow = db.prepare('SELECT * FROM review_schedule WHERE item_id = ?').get(input.itemId)
  if (!scheduleRow) throw new ReviewError(`item not found or has no schedule: ${input.itemId}`)

  const current = rowToSchedule(scheduleRow)
  const next = scheduleReview(current, input.rating)
  const reviewedAt = new Date().toISOString()

  const tx = db.transaction(() => {
    db.prepare(
      `
      UPDATE review_schedule
      SET due_at = @dueAt, stability = @stability, difficulty = @difficulty, reps = @reps,
          lapses = @lapses, state = @state, last_review = @lastReview,
          scheduled_days = @scheduledDays, learning_steps = @learningSteps
      WHERE item_id = @itemId
    `
    ).run({
      itemId: next.itemId,
      dueAt: next.dueAt,
      stability: next.stability,
      difficulty: next.difficulty,
      reps: next.reps,
      lapses: next.lapses,
      state: next.state,
      lastReview: next.lastReview,
      scheduledDays: next.scheduledDays,
      learningSteps: next.learningSteps,
    })

    db.prepare(
      `
      INSERT INTO reviews (id, item_id, reviewed_at, rating, correct, time_spent_sec, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `
    ).run(
      randomUUID(),
      input.itemId,
      reviewedAt,
      input.rating,
      input.correct === undefined ? null : input.correct ? 1 : 0,
      input.timeSpentSec ?? null,
      input.notes ?? null
    )
  })
  tx()

  return next
}

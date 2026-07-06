import type Database from 'better-sqlite3'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { Item } from '../types.js'
import { rowToItem } from './shared.js'
import { emptyReviewSchedule } from '../fsrs/scheduler.js'

const masteryStageEnum = z.enum(['observe', 'imitate', 'independent', 'mastered'])

export const addItemInputSchema = z.object({
  subject: z.string().min(1),
  topic: z.string().optional(),
  title: z.string().min(1),
  content: z.string().min(1),
  tags: z.array(z.string()).optional(),
  masteryStage: masteryStageEnum.optional(),
  personaId: z.string().optional(),
})
export type AddItemInput = z.infer<typeof addItemInputSchema>

export const listItemsInputSchema = z.object({
  subject: z.string().optional(),
  tag: z.string().optional(),
  masteryStage: masteryStageEnum.optional(),
  personaId: z.string().optional(),
  limit: z.number().int().positive().max(500).default(50),
  offset: z.number().int().nonnegative().default(0),
})
export type ListItemsInput = z.infer<typeof listItemsInputSchema>

export const updateItemInputSchema = z.object({
  itemId: z.string(),
  subject: z.string().optional(),
  topic: z.string().nullable().optional(),
  title: z.string().optional(),
  content: z.string().optional(),
  tags: z.array(z.string()).optional(),
  masteryStage: masteryStageEnum.optional(),
  personaId: z.string().nullable().optional(),
})
export type UpdateItemInput = z.infer<typeof updateItemInputSchema>

export const deleteItemInputSchema = z.object({
  itemId: z.string(),
})
export type DeleteItemInput = z.infer<typeof deleteItemInputSchema>

export class ItemError extends Error {}

function assertPersonaExists(db: Database.Database, personaId: string | null | undefined): void {
  if (!personaId) return
  const found = db.prepare('SELECT id FROM personas WHERE id = ?').get(personaId)
  if (!found) throw new ItemError(`persona not found: ${personaId}`)
}

export function addItem(db: Database.Database, input: AddItemInput): Item {
  assertPersonaExists(db, input.personaId)
  const id = randomUUID()
  const now = new Date().toISOString()
  const masteryStage = input.masteryStage ?? 'observe'

  const insertItem = db.prepare(`
    INSERT INTO items (id, subject, topic, title, content, tags, mastery_stage, persona_id, metadata, created_at, updated_at)
    VALUES (@id, @subject, @topic, @title, @content, @tags, @masteryStage, @personaId, NULL, @createdAt, @updatedAt)
  `)
  const insertSchedule = db.prepare(`
    INSERT INTO review_schedule (item_id, due_at, stability, difficulty, reps, lapses, state, last_review, scheduled_days, learning_steps)
    VALUES (@itemId, @dueAt, @stability, @difficulty, @reps, @lapses, @state, @lastReview, @scheduledDays, @learningSteps)
  `)

  const tx = db.transaction(() => {
    insertItem.run({
      id,
      subject: input.subject,
      topic: input.topic ?? null,
      title: input.title,
      content: input.content,
      tags: JSON.stringify(input.tags ?? []),
      masteryStage,
      personaId: input.personaId ?? null,
      createdAt: now,
      updatedAt: now,
    })
    const schedule = emptyReviewSchedule(id, new Date(now))
    insertSchedule.run({
      itemId: schedule.itemId,
      dueAt: schedule.dueAt,
      stability: schedule.stability,
      difficulty: schedule.difficulty,
      reps: schedule.reps,
      lapses: schedule.lapses,
      state: schedule.state,
      lastReview: schedule.lastReview,
      scheduledDays: schedule.scheduledDays,
      learningSteps: schedule.learningSteps,
    })
  })
  tx()

  return rowToItem(db.prepare('SELECT * FROM items WHERE id = ?').get(id))
}

export function listItems(db: Database.Database, input: ListItemsInput): Item[] {
  const clauses: string[] = []
  const params: Record<string, unknown> = { limit: input.limit, offset: input.offset }

  if (input.subject) {
    clauses.push('subject = @subject')
    params['subject'] = input.subject
  }
  if (input.masteryStage) {
    clauses.push('mastery_stage = @masteryStage')
    params['masteryStage'] = input.masteryStage
  }
  if (input.personaId) {
    clauses.push('persona_id = @personaId')
    params['personaId'] = input.personaId
  }
  if (input.tag) {
    clauses.push('tags LIKE @tag')
    params['tag'] = `%"${input.tag}"%`
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''
  const rows = db
    .prepare(`SELECT * FROM items ${where} ORDER BY created_at DESC LIMIT @limit OFFSET @offset`)
    .all(params)
  return rows.map(rowToItem)
}

export function updateItem(db: Database.Database, input: UpdateItemInput): Item {
  const existing = db.prepare('SELECT * FROM items WHERE id = ?').get(input.itemId)
  if (!existing) throw new ItemError(`item not found: ${input.itemId}`)
  if (input.personaId !== undefined) assertPersonaExists(db, input.personaId)

  const fields: string[] = []
  const params: Record<string, unknown> = { itemId: input.itemId, updatedAt: new Date().toISOString() }

  if (input.subject !== undefined) {
    fields.push('subject = @subject')
    params['subject'] = input.subject
  }
  if (input.topic !== undefined) {
    fields.push('topic = @topic')
    params['topic'] = input.topic
  }
  if (input.title !== undefined) {
    fields.push('title = @title')
    params['title'] = input.title
  }
  if (input.content !== undefined) {
    fields.push('content = @content')
    params['content'] = input.content
  }
  if (input.tags !== undefined) {
    fields.push('tags = @tags')
    params['tags'] = JSON.stringify(input.tags)
  }
  if (input.masteryStage !== undefined) {
    fields.push('mastery_stage = @masteryStage')
    params['masteryStage'] = input.masteryStage
  }
  if (input.personaId !== undefined) {
    fields.push('persona_id = @personaId')
    params['personaId'] = input.personaId
  }
  fields.push('updated_at = @updatedAt')

  db.prepare(`UPDATE items SET ${fields.join(', ')} WHERE id = @itemId`).run(params)
  return rowToItem(db.prepare('SELECT * FROM items WHERE id = ?').get(input.itemId))
}

export function deleteItem(db: Database.Database, itemId: string): void {
  const existing = db.prepare('SELECT id FROM items WHERE id = ?').get(itemId)
  if (!existing) throw new ItemError(`item not found: ${itemId}`)
  db.prepare('DELETE FROM items WHERE id = ?').run(itemId)
}

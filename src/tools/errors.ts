import type Database from 'better-sqlite3'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { ErrorPattern } from '../types.js'

export const recordErrorInputSchema = z.object({
  itemId: z.string().optional(),
  category: z.string().min(1),
  description: z.string().optional(),
  occurredAt: z.string().optional(),
})
export type RecordErrorInput = z.infer<typeof recordErrorInputSchema>

export const getErrorPatternsInputSchema = z.object({
  subject: z.string().optional(),
  itemId: z.string().optional(),
  limit: z.number().int().positive().max(200).default(20),
})
export type GetErrorPatternsInput = z.infer<typeof getErrorPatternsInputSchema>

export interface ErrorPatternSummary {
  category: string
  count: number
  recentExamples: ErrorPattern[]
}

export class ErrorPatternError extends Error {}

function rowToErrorPattern(row: any): ErrorPattern {
  return {
    id: row.id,
    itemId: row.item_id,
    category: row.category,
    description: row.description,
    occurredAt: row.occurred_at,
  }
}

export function recordError(db: Database.Database, input: RecordErrorInput): ErrorPattern {
  if (input.itemId) {
    const found = db.prepare('SELECT id FROM items WHERE id = ?').get(input.itemId)
    if (!found) throw new ErrorPatternError(`item not found: ${input.itemId}`)
  }
  const id = randomUUID()
  const occurredAt = input.occurredAt ?? new Date().toISOString()
  db.prepare(
    `
    INSERT INTO error_patterns (id, item_id, category, description, occurred_at)
    VALUES (?, ?, ?, ?, ?)
  `
  ).run(id, input.itemId ?? null, input.category, input.description ?? null, occurredAt)

  return {
    id,
    itemId: input.itemId ?? null,
    category: input.category,
    description: input.description ?? null,
    occurredAt,
  }
}

export function getErrorPatterns(db: Database.Database, input: GetErrorPatternsInput): ErrorPatternSummary[] {
  const clauses: string[] = []
  const params: Record<string, unknown> = {}
  if (input.itemId) {
    clauses.push('ep.item_id = @itemId')
    params['itemId'] = input.itemId
  }
  if (input.subject) {
    clauses.push('i.subject = @subject')
    params['subject'] = input.subject
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''

  const rows = db
    .prepare(
      `
      SELECT ep.* FROM error_patterns ep
      LEFT JOIN items i ON i.id = ep.item_id
      ${where}
      ORDER BY ep.occurred_at DESC
    `
    )
    .all(params) as any[]

  const byCategory = new Map<string, ErrorPattern[]>()
  for (const row of rows) {
    const pattern = rowToErrorPattern(row)
    const list = byCategory.get(pattern.category) ?? []
    list.push(pattern)
    byCategory.set(pattern.category, list)
  }

  return Array.from(byCategory.entries())
    .map(([category, examples]) => ({
      category,
      count: examples.length,
      recentExamples: examples.slice(0, 3),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, input.limit)
}

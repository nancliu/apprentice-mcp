import type Database from 'better-sqlite3'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { Persona, PersonaTraits } from '../types.js'

const traitsSchema = z.object({
  comprehends: z.array(z.string()),
  misconceptions: z.array(z.string()),
  tone: z.string(),
  questionStyle: z.string(),
})

export const upsertPersonaInputSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  ageLabel: z.string().optional(),
  cognitiveStage: z.string().optional(),
  traits: traitsSchema,
})
export type UpsertPersonaInput = z.infer<typeof upsertPersonaInputSchema>

export const listPersonasInputSchema = z.object({
  isBuiltin: z.boolean().optional(),
})
export type ListPersonasInput = z.infer<typeof listPersonasInputSchema>

export const deletePersonaInputSchema = z.object({
  personaId: z.string(),
})
export type DeletePersonaInput = z.infer<typeof deletePersonaInputSchema>

function rowToPersona(row: any): Persona {
  return {
    id: row.id,
    name: row.name,
    ageLabel: row.age_label,
    cognitiveStage: row.cognitive_stage,
    traits: JSON.parse(row.traits) as PersonaTraits,
    isBuiltin: row.is_builtin === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export class PersonaError extends Error {}

export function listPersonas(db: Database.Database, filter?: ListPersonasInput): Persona[] {
  const rows =
    filter?.isBuiltin === undefined
      ? db.prepare('SELECT * FROM personas ORDER BY is_builtin DESC, name ASC').all()
      : db
          .prepare('SELECT * FROM personas WHERE is_builtin = ? ORDER BY name ASC')
          .all(filter.isBuiltin ? 1 : 0)
  return rows.map(rowToPersona)
}

export function upsertPersona(db: Database.Database, input: UpsertPersonaInput): Persona {
  const now = new Date().toISOString()

  if (input.id) {
    const existing = db.prepare('SELECT * FROM personas WHERE id = ?').get(input.id) as any
    if (!existing) throw new PersonaError(`persona not found: ${input.id}`)
    if (existing.is_builtin === 1) {
      throw new PersonaError(`cannot modify builtin persona: ${existing.name}`)
    }
    db.prepare(
      `UPDATE personas SET name = ?, age_label = ?, cognitive_stage = ?, traits = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      input.name,
      input.ageLabel ?? null,
      input.cognitiveStage ?? null,
      JSON.stringify(input.traits),
      now,
      input.id
    )
    return rowToPersona(db.prepare('SELECT * FROM personas WHERE id = ?').get(input.id))
  }

  const id = randomUUID()
  db.prepare(
    `INSERT INTO personas (id, name, age_label, cognitive_stage, traits, is_builtin, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
  ).run(id, input.name, input.ageLabel ?? null, input.cognitiveStage ?? null, JSON.stringify(input.traits), now, now)
  return rowToPersona(db.prepare('SELECT * FROM personas WHERE id = ?').get(id))
}

export function deletePersona(db: Database.Database, personaId: string): void {
  const existing = db.prepare('SELECT * FROM personas WHERE id = ?').get(personaId) as any
  if (!existing) throw new PersonaError(`persona not found: ${personaId}`)
  if (existing.is_builtin === 1) {
    throw new PersonaError(`cannot delete builtin persona: ${existing.name}`)
  }
  db.prepare('DELETE FROM personas WHERE id = ?').run(personaId)
}

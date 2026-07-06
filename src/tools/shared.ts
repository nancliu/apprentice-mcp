import type { Item, MasteryStage } from '../types.js'

export function rowToItem(row: any): Item {
  return {
    id: row.id,
    subject: row.subject,
    topic: row.topic,
    title: row.title,
    content: row.content,
    tags: row.tags ? JSON.parse(row.tags) : [],
    masteryStage: row.mastery_stage as MasteryStage,
    personaId: row.persona_id,
    metadata: row.metadata ? JSON.parse(row.metadata) : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

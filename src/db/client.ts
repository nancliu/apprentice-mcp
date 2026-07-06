import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { homedir } from 'node:os'
import { initSchema } from './schema.js'
import { seedBuiltinPersonas } from './seed.js'

let dbInstance: Database.Database | null = null

export function resolveDbPath(): string {
  const override = process.env['APPRENTICE_MCP_DB_PATH']
  if (override) return override
  return join(homedir(), '.apprentice-mcp', 'data.db')
}

export function getDb(dbPath: string = resolveDbPath()): Database.Database {
  if (dbInstance) return dbInstance
  if (dbPath !== ':memory:') {
    mkdirSync(dirname(dbPath), { recursive: true })
  }
  dbInstance = new Database(dbPath)
  initSchema(dbInstance)
  seedBuiltinPersonas(dbInstance)
  return dbInstance
}

export function resetDbForTests(): void {
  dbInstance?.close()
  dbInstance = null
}

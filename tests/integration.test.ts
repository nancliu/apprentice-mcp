import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { createRequire } from 'node:module'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

const require = createRequire(import.meta.url)

// Boots the real MCP server as a child process (via tsx, so it runs straight
// from src/ without requiring a prior `npm run build`) and drives it through
// the actual stdio protocol, exactly like a real MCP client would.

function textOf(result: Awaited<ReturnType<Client['callTool']>>): string {
  const content = result.content as Array<{ type: string; text?: string }>
  const first = content[0]
  if (!first || first.type !== 'text' || typeof first.text !== 'string') {
    throw new Error(`expected a single text content block, got: ${JSON.stringify(result)}`)
  }
  return first.text
}

function jsonOf<T>(result: Awaited<ReturnType<Client['callTool']>>): T {
  return JSON.parse(textOf(result)) as T
}

describe('apprentice-mcp stdio server (integration)', () => {
  let client: Client
  let transport: StdioClientTransport

  beforeAll(async () => {
    const tsxCli = require.resolve('tsx/cli')
    transport = new StdioClientTransport({
      command: process.execPath,
      args: [tsxCli, 'src/index.ts'],
      env: { ...(process.env as Record<string, string>), APPRENTICE_MCP_DB_PATH: ':memory:' },
    })
    client = new Client({ name: 'apprentice-mcp-integration-test', version: '0.0.1' })
    await client.connect(transport)
  }, 20_000)

  afterAll(async () => {
    await client?.close()
  })

  it('exposes all 13 tools over the stdio protocol', async () => {
    const { tools } = await client.listTools()
    const names = tools.map((t) => t.name).sort()
    expect(names).toEqual(
      [
        'add_item',
        'delete_item',
        'delete_persona',
        'get_due_reviews',
        'get_error_patterns',
        'get_progress_summary',
        'list_items',
        'list_personas',
        'record_error',
        'record_review',
        'update_item',
        'upsert_persona',
      ].sort()
    )
  })

  it('lists the 3 builtin personas', async () => {
    const result = await client.callTool({ name: 'list_personas', arguments: {} })
    const personas = jsonOf<Array<{ name: string; isBuiltin: boolean }>>(result)
    expect(personas.filter((p) => p.isBuiltin).map((p) => p.name).sort()).toEqual(['文森', '米娅', '贝蒂'])
  })

  it('drives the full add_item -> get_due_reviews -> record_review -> get_progress_summary flow', async () => {
    const added = jsonOf<{ id: string; masteryStage: string }>(
      await client.callTool({
        name: 'add_item',
        arguments: {
          subject: '强化学习',
          title: 'Q-learning',
          content: '用 Q 表记录状态-动作价值',
          personaId: 'vincent',
        },
      })
    )
    expect(added.masteryStage).toBe('observe')

    const due = jsonOf<Array<{ id: string }>>(
      await client.callTool({ name: 'get_due_reviews', arguments: { limit: 10, personaId: 'vincent' } })
    )
    expect(due.map((d) => d.id)).toContain(added.id)

    const reviewed = jsonOf<{ state: string; reps: number }>(
      await client.callTool({
        name: 'record_review',
        arguments: { itemId: added.id, rating: 'good', correct: true },
      })
    )
    expect(reviewed.reps).toBe(1)

    const summary = jsonOf<{ totalReviews: number; correctRate: number | null }>(
      await client.callTool({ name: 'get_progress_summary', arguments: { itemId: added.id } })
    )
    expect(summary.totalReviews).toBe(1)
    expect(summary.correctRate).toBe(1)

    const updated = jsonOf<{ masteryStage: string }>(
      await client.callTool({
        name: 'update_item',
        arguments: { itemId: added.id, masteryStage: 'imitate' },
      })
    )
    expect(updated.masteryStage).toBe('imitate')

    await client.callTool({ name: 'delete_item', arguments: { itemId: added.id } })
    const dueAfterDelete = jsonOf<Array<{ id: string }>>(
      await client.callTool({ name: 'get_due_reviews', arguments: { limit: 10 } })
    )
    expect(dueAfterDelete.map((d) => d.id)).not.toContain(added.id)
  })

  it('records and aggregates error patterns', async () => {
    const added = jsonOf<{ id: string }>(
      await client.callTool({
        name: 'add_item',
        arguments: { subject: '数学', title: '分数加法', content: '通分再相加' },
      })
    )
    await client.callTool({
      name: 'record_error',
      arguments: { itemId: added.id, category: '忘记通分' },
    })
    await client.callTool({
      name: 'record_error',
      arguments: { itemId: added.id, category: '忘记通分' },
    })

    const patterns = jsonOf<Array<{ category: string; count: number }>>(
      await client.callTool({ name: 'get_error_patterns', arguments: { itemId: added.id, limit: 10 } })
    )
    expect(patterns[0]?.category).toBe('忘记通分')
    expect(patterns[0]?.count).toBe(2)
  })

  it('rejects modifying a builtin persona through the real tool call', async () => {
    const result = await client.callTool({
      name: 'upsert_persona',
      arguments: {
        id: 'mia',
        name: '米娅改名',
        traits: { comprehends: [], misconceptions: [], tone: '', questionStyle: '' },
      },
    })
    expect(result.isError).toBe(true)
  })
})

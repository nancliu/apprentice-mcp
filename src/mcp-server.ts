import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { getDb } from './db/client.js'
import {
  listPersonas,
  upsertPersona,
  deletePersona,
  listPersonasInputSchema,
  upsertPersonaInputSchema,
  deletePersonaInputSchema,
} from './tools/personas.js'
import {
  addItem,
  listItems,
  updateItem,
  deleteItem,
  addItemInputSchema,
  listItemsInputSchema,
  updateItemInputSchema,
  deleteItemInputSchema,
} from './tools/items.js'
import {
  getDueReviews,
  recordReview,
  getDueReviewsInputSchema,
  recordReviewInputSchema,
} from './tools/reviews.js'
import {
  recordError,
  getErrorPatterns,
  recordErrorInputSchema,
  getErrorPatternsInputSchema,
} from './tools/errors.js'
import { getProgressSummary, getProgressSummaryInputSchema } from './tools/progress.js'

function asToolResult(data: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] }
}

export async function startMcpServer(): Promise<void> {
  const db = getDb()
  const server = new McpServer({ name: 'apprentice-mcp', version: '0.1.0' })

  server.registerTool(
    'add_item',
    { description: '新增知识点/技能条目，自动初始化 FSRS 状态', inputSchema: addItemInputSchema.shape },
    async (input) => asToolResult(addItem(db, input))
  )
  server.registerTool(
    'list_items',
    { description: '按条件筛选查看知识点条目', inputSchema: listItemsInputSchema.shape },
    async (input) => asToolResult(listItems(db, input))
  )
  server.registerTool(
    'update_item',
    { description: '修改条目内容/标签/mastery_stage/关联人设', inputSchema: updateItemInputSchema.shape },
    async (input) => asToolResult(updateItem(db, input))
  )
  server.registerTool(
    'delete_item',
    { description: '删除知识点条目，级联删除其复习状态与历史', inputSchema: deleteItemInputSchema.shape },
    async ({ itemId }) => {
      deleteItem(db, itemId)
      return asToolResult({ ok: true })
    }
  )

  server.registerTool(
    'get_due_reviews',
    { description: '取出当前到期需要复习的条目，按到期时间升序', inputSchema: getDueReviewsInputSchema.shape },
    async (input) => asToolResult(getDueReviews(db, input))
  )
  server.registerTool(
    'record_review',
    { description: '记录一次练习结果，驱动 FSRS 更新复习计划', inputSchema: recordReviewInputSchema.shape },
    async (input) => asToolResult(recordReview(db, input))
  )

  server.registerTool(
    'record_error',
    { description: '记录一次错误分类', inputSchema: recordErrorInputSchema.shape },
    async (input) => asToolResult(recordError(db, input))
  )
  server.registerTool(
    'get_error_patterns',
    { description: '按类别汇总某主题/条目下反复出现的错误类型', inputSchema: getErrorPatternsInputSchema.shape },
    async (input) => asToolResult(getErrorPatterns(db, input))
  )

  server.registerTool(
    'get_progress_summary',
    { description: '生成复习次数、正确率趋势、mastery_stage 分布的统计报告', inputSchema: getProgressSummaryInputSchema.shape },
    async (input) => asToolResult(getProgressSummary(db, input))
  )

  server.registerTool(
    'list_personas',
    { description: '查看学徒人设列表（内置 3 个 + 全部自定义人设）', inputSchema: listPersonasInputSchema.shape },
    async (input) => asToolResult(listPersonas(db, input))
  )
  server.registerTool(
    'upsert_persona',
    { description: '新增或更新一个自定义学徒人设（内置人设禁止修改）', inputSchema: upsertPersonaInputSchema.shape },
    async (input) => asToolResult(upsertPersona(db, input))
  )
  server.registerTool(
    'delete_persona',
    { description: '删除一个自定义学徒人设（内置人设禁止删除）', inputSchema: deletePersonaInputSchema.shape },
    async ({ personaId }) => {
      deletePersona(db, personaId)
      return asToolResult({ ok: true })
    }
  )

  const transport = new StdioServerTransport()
  await server.connect(transport)
}

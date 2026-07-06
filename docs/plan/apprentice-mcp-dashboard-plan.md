# apprentice-mcp 可视化面板（里程碑 3）研发计划

> 依据 `docs/design/apprentice-mcp-design.md` 第 12 节。范围：新增 `apprentice-mcp dashboard` 子命令，v1 只做 mastery_stage 分布图（整体 / 按 subject / 按人设）。

**目标**：`npx apprentice-mcp dashboard` 一行命令，起本地 HTTP server，自动打开浏览器，展示当前所有知识点的掌握度分布。

**架构**：继续单一 TypeScript/Node 语言栈。Node 内置 `http` 手写路由（不引入 Express），前端原生 HTML +`<script type="module">`+ `Chart.js`（UMD 版本由本地 server 转发，不依赖 CDN、无构建步骤）。数据直接查同一个 SQLite 文件（已开启 WAL，支持与 MCP server 进程并发读）。

**技术栈**：在现有依赖基础上新增 `chart.js`（图表渲染）、`open`（自动打开默认浏览器）。

## 全局约束

- 不引入 Python/Streamlit/Gradio，不引入 Express 等 web 框架。
- server 监听端口 0（系统自动分配空闲端口），避免端口冲突。
- 数据只读，不新增写入型查询；直接复用 `src/db/client.ts` 的 `getDb()`。
- 前端资源（`public/index.html`/`public/app.js`）不经过 TypeScript 编译，但 `tsc` 不会自动拷贝非 `.ts` 文件到 `dist/`，需要额外的资源拷贝步骤。
- 现有 `bin` 入口（`dist/index.js`）不变，向后兼容——不带子命令时依旧直接起 MCP stdio server，不破坏已有的 Claude/Cursor 配置。

## 文件结构总览

```
apprentice-mcp/
├─ scripts/
│  └─ copy-assets.mjs         # 新增：build 时把 src/dashboard/public 拷到 dist/dashboard/public
├─ src/
│  ├─ index.ts                 # 改造：CLI 分发入口（dashboard 子命令 vs 默认 MCP server）
│  ├─ mcp-server.ts            # 新增：原 index.ts 里的 MCP 工具注册逻辑，导出 startMcpServer()
│  └─ dashboard/
│     ├─ server.ts             # 新增：http server，路由 + 静态资源转发
│     ├─ queries.ts            # 新增：mastery_stage 分布查询
│     └─ public/
│        ├─ index.html         # 新增：面板页面骨架
│        └─ app.js             # 新增：fetch 数据 + Chart.js 渲染
├─ tests/
│  ├─ dashboard-queries.test.ts
│  └─ dashboard-server.test.ts
```

依赖顺序：Task 0 → Task 1（查询层）→ Task 2（server，依赖 Task 1）→ Task 3（前端，依赖 Task 2 的 API 形状）→ Task 4（CLI 改造，依赖 Task 2）→ Task 5（README + 冒烟）。

---

## Task 0：安装依赖

```bash
npm install chart.js open
```

**验证**：`npm ls chart.js open` 能看到两个包都装上。

---

## Task 1：mastery_stage 分布查询层

**Files:**
- Create: `src/dashboard/queries.ts`
- Test: `tests/dashboard-queries.test.ts`

**Interfaces:**
- 产出：`getMasteryDistributionReport(db): MasteryDistributionReport`，Task 2 的 API 路由直接调用。

**Step 1：编写 `src/dashboard/queries.ts`**

```ts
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
  const byPersonaMap = new Map<string, { personaId: string | null; personaName: string; distribution: MasteryDistribution }>()

  for (const row of rows) {
    overall[row.masteryStage] += row.count

    const subjectDist = bySubjectMap.get(row.subject) ?? emptyDistribution()
    subjectDist[row.masteryStage] += row.count
    bySubjectMap.set(row.subject, subjectDist)

    const personaKey = row.personaId ?? '__unassigned__'
    const personaEntry =
      byPersonaMap.get(personaKey) ??
      { personaId: row.personaId, personaName: row.personaName ?? '未指定人设', distribution: emptyDistribution() }
    personaEntry.distribution[row.masteryStage] += row.count
    byPersonaMap.set(personaKey, personaEntry)
  }

  return {
    overall,
    bySubject: Array.from(bySubjectMap.entries()).map(([subject, distribution]) => ({ subject, distribution })),
    byPersona: Array.from(byPersonaMap.values()),
  }
}
```

**Step 2：写 `tests/dashboard-queries.test.ts`**

```ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import type Database from 'better-sqlite3'
import { getDb, resetDbForTests } from '../src/db/client.js'
import { addItem } from '../src/tools/items.js'
import { getMasteryDistributionReport } from '../src/dashboard/queries.js'

describe('getMasteryDistributionReport', () => {
  let db: Database.Database
  beforeEach(() => { db = getDb(':memory:') })
  afterEach(() => resetDbForTests())

  it('returns all-zero distribution when there are no items', () => {
    const report = getMasteryDistributionReport(db)
    expect(report.overall).toEqual({ observe: 0, imitate: 0, independent: 0, mastered: 0 })
    expect(report.bySubject).toEqual([])
    expect(report.byPersona).toEqual([])
  })

  it('aggregates overall counts across subjects and personas', () => {
    addItem(db, { subject: '数学', title: 'a', content: 'c', personaId: 'mia', masteryStage: 'observe' })
    addItem(db, { subject: '数学', title: 'b', content: 'c', personaId: 'vincent', masteryStage: 'mastered' })
    addItem(db, { subject: '英语', title: 'c', content: 'c', masteryStage: 'observe' })

    const report = getMasteryDistributionReport(db)
    expect(report.overall).toEqual({ observe: 2, imitate: 0, independent: 0, mastered: 1 })
  })

  it('groups by subject', () => {
    addItem(db, { subject: '数学', title: 'a', content: 'c', masteryStage: 'observe' })
    addItem(db, { subject: '数学', title: 'b', content: 'c', masteryStage: 'imitate' })
    addItem(db, { subject: '英语', title: 'c', content: 'c', masteryStage: 'mastered' })

    const report = getMasteryDistributionReport(db)
    const math = report.bySubject.find((s) => s.subject === '数学')
    expect(math?.distribution).toEqual({ observe: 1, imitate: 1, independent: 0, mastered: 0 })
  })

  it('groups items with no persona under "未指定人设"', () => {
    addItem(db, { subject: '数学', title: 'a', content: 'c' })
    const report = getMasteryDistributionReport(db)
    expect(report.byPersona).toEqual([
      { personaId: null, personaName: '未指定人设', distribution: { observe: 1, imitate: 0, independent: 0, mastered: 0 } },
    ])
  })

  it('groups by persona name for assigned items', () => {
    addItem(db, { subject: '数学', title: 'a', content: 'c', personaId: 'vincent', masteryStage: 'independent' })
    const report = getMasteryDistributionReport(db)
    expect(report.byPersona).toEqual([
      { personaId: 'vincent', personaName: '文森', distribution: { observe: 0, imitate: 0, independent: 1, mastered: 0 } },
    ])
  })
})
```

**Step 3**：`npm test` 确认新测试通过。

**Step 4：提交**

```bash
git add src/dashboard/queries.ts tests/dashboard-queries.test.ts
git commit -m "feat: add mastery distribution query for dashboard"
```

---

## Task 2：Dashboard HTTP Server

**Files:**
- Create: `src/dashboard/server.ts`
- Test: `tests/dashboard-server.test.ts`

**Interfaces:**
- 消费：`getMasteryDistributionReport`（Task 1）、`getDb`（已有）。
- 产出：`startDashboard(options?): Promise<{ url: string; close: () => void }>`，Task 4 的 CLI 分发直接调用；`options.openBrowser`/`options.port` 供测试传 `{ openBrowser: false, port: 0 }` 避免测试时弹浏览器和端口冲突。

**Step 1：编写 `src/dashboard/server.ts`**

```ts
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, extname, join } from 'node:path'
import { getDb } from '../db/client.js'
import { getMasteryDistributionReport } from './queries.js'

const require = createRequire(import.meta.url)
const __dirname = dirname(fileURLToPath(import.meta.url))
const PUBLIC_DIR = join(__dirname, 'public')

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
}

async function serveFile(res: ServerResponse, filePath: string, contentType: string): Promise<void> {
  try {
    const content = await readFile(filePath)
    res.writeHead(200, { 'Content-Type': contentType })
    res.end(content)
  } catch {
    res.writeHead(404)
    res.end('Not Found')
  }
}

export interface StartDashboardOptions {
  openBrowser?: boolean
  port?: number
}

export interface DashboardHandle {
  url: string
  close: () => void
}

export async function startDashboard(options: StartDashboardOptions = {}): Promise<DashboardHandle> {
  const db = getDb()

  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    void handleRequest(req, res, db)
  })

  await new Promise<void>((resolve) => server.listen(options.port ?? 0, resolve))
  const address = server.address()
  const port = typeof address === 'object' && address ? address.port : options.port
  const url = `http://localhost:${port}`

  if (options.openBrowser !== false) {
    const { default: open } = await import('open')
    open(url).catch(() => {
      console.error(`无法自动打开浏览器，请手动访问 ${url}`)
    })
  }

  console.log(`apprentice-mcp dashboard running at ${url}`)
  return { url, close: () => server.close() }
}

async function handleRequest(req: IncomingMessage, res: ServerResponse, db: ReturnType<typeof getDb>): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost')

  if (url.pathname === '/api/mastery-distribution') {
    const report = getMasteryDistributionReport(db)
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify(report))
    return
  }

  if (url.pathname === '/vendor/chart.js') {
    await serveFile(res, require.resolve('chart.js/dist/chart.umd.js'), CONTENT_TYPES['.js']!)
    return
  }

  if (url.pathname === '/app.js') {
    await serveFile(res, join(PUBLIC_DIR, 'app.js'), CONTENT_TYPES['.js']!)
    return
  }

  const ext = extname(url.pathname) || '.html'
  await serveFile(res, join(PUBLIC_DIR, 'index.html'), CONTENT_TYPES[ext] ?? CONTENT_TYPES['.html']!)
}
```

**Step 2：写 `tests/dashboard-server.test.ts`**

```ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { resetDbForTests } from '../src/db/client.js'
import { startDashboard, type DashboardHandle } from '../src/dashboard/server.js'

describe('dashboard server', () => {
  let handle: DashboardHandle

  beforeAll(async () => {
    process.env['APPRENTICE_MCP_DB_PATH'] = ':memory:'
    handle = await startDashboard({ openBrowser: false, port: 0 })
  })

  afterAll(() => {
    handle.close()
    resetDbForTests()
    delete process.env['APPRENTICE_MCP_DB_PATH']
  })

  it('serves the mastery distribution API as JSON', async () => {
    const res = await fetch(`${handle.url}/api/mastery-distribution`)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('application/json')
    const body = await res.json()
    expect(body).toHaveProperty('overall')
    expect(body).toHaveProperty('bySubject')
    expect(body).toHaveProperty('byPersona')
  })

  it('serves the index page', async () => {
    const res = await fetch(handle.url)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/html')
  })

  it('serves app.js', async () => {
    const res = await fetch(`${handle.url}/app.js`)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/javascript')
  })

  it('serves the vendored chart.js', async () => {
    const res = await fetch(`${handle.url}/vendor/chart.js`)
    expect(res.status).toBe(200)
  })
})
```

**Step 3**：`npm test` 全绿（这一步 `public/index.html`/`app.js` 还没建，先跑通 API/vendor 两个用例即可，index/app.js 两个用例留到 Task 3 完成后再一起绿）。

**Step 4：提交**

```bash
git add src/dashboard/server.ts tests/dashboard-server.test.ts
git commit -m "feat: add dashboard http server with mastery distribution API"
```

---

## Task 3：前端页面

**Files:**
- Create: `src/dashboard/public/index.html`
- Create: `src/dashboard/public/app.js`

**Step 1：编写 `src/dashboard/public/index.html`**

```html
<!doctype html>
<html lang="zh">
<head>
  <meta charset="utf-8" />
  <title>apprentice-mcp 掌握度面板</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 960px; margin: 2rem auto; padding: 0 1rem; color: #1f2937; }
    h1 { font-size: 1.4rem; }
    .charts { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 2rem; margin-top: 2rem; }
    .chart-card { border: 1px solid #e5e7eb; border-radius: 8px; padding: 1rem; }
    .chart-card h2 { font-size: 1rem; margin-top: 0; }
  </style>
</head>
<body>
  <h1>apprentice-mcp 掌握度分布</h1>
  <p>数据来自本地 SQLite，刷新页面即可看到最新进度。</p>
  <div class="charts">
    <div class="chart-card"><h2>整体分布</h2><canvas id="overall-chart"></canvas></div>
    <div class="chart-card"><h2>按主题分布</h2><canvas id="subject-chart"></canvas></div>
    <div class="chart-card"><h2>按人设分布</h2><canvas id="persona-chart"></canvas></div>
  </div>
  <script src="/vendor/chart.js"></script>
  <script type="module" src="/app.js"></script>
</body>
</html>
```

**Step 2：编写 `src/dashboard/public/app.js`**

```js
const STAGE_ORDER = ['observe', 'imitate', 'independent', 'mastered']
const STAGE_LABELS = { observe: '观察', imitate: '模仿', independent: '独立', mastered: '精通' }
const STAGE_COLORS = ['#93c5fd', '#60a5fa', '#3b82f6', '#1d4ed8']

function renderDoughnut(canvasId, distribution) {
  new Chart(document.getElementById(canvasId), {
    type: 'doughnut',
    data: {
      labels: STAGE_ORDER.map((s) => STAGE_LABELS[s]),
      datasets: [{ data: STAGE_ORDER.map((s) => distribution[s] ?? 0), backgroundColor: STAGE_COLORS }],
    },
  })
}

function renderStackedBar(canvasId, labels, distributions) {
  new Chart(document.getElementById(canvasId), {
    type: 'bar',
    data: {
      labels,
      datasets: STAGE_ORDER.map((stage, i) => ({
        label: STAGE_LABELS[stage],
        data: distributions.map((d) => d[stage] ?? 0),
        backgroundColor: STAGE_COLORS[i],
      })),
    },
    options: { responsive: true, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } } },
  })
}

async function main() {
  const report = await fetch('/api/mastery-distribution').then((res) => res.json())

  renderDoughnut('overall-chart', report.overall)
  renderStackedBar(
    'subject-chart',
    report.bySubject.map((s) => s.subject),
    report.bySubject.map((s) => s.distribution)
  )
  renderStackedBar(
    'persona-chart',
    report.byPersona.map((p) => p.personaName),
    report.byPersona.map((p) => p.distribution)
  )
}

main()
```

**Step 3**：重新跑 `npm test`，Task 2 里两个原本跳过断言的用例（index/app.js）现在应该完全通过。

**Step 4：提交**

```bash
git add src/dashboard/public
git commit -m "feat: add dashboard frontend (vanilla html + chart.js)"
```

---

## Task 4：CLI 分发改造

**Files:**
- Create: `src/mcp-server.ts`（把现有 `src/index.ts` 的内容整体搬过来，包一层导出函数）
- Modify: `src/index.ts`（改成分发 dashboard / MCP server 的 CLI 入口）
- Create: `scripts/copy-assets.mjs`
- Modify: `package.json`（`build` 脚本、新依赖）

**Step 1：新建 `src/mcp-server.ts`**，把当前 `src/index.ts` 顶层代码整体移入，套一层：

```ts
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { getDb } from './db/client.js'
import {
  listPersonas, upsertPersona, deletePersona,
  listPersonasInputSchema, upsertPersonaInputSchema, deletePersonaInputSchema,
} from './tools/personas.js'
import {
  addItem, listItems, updateItem, deleteItem,
  addItemInputSchema, listItemsInputSchema, updateItemInputSchema, deleteItemInputSchema,
} from './tools/items.js'
import { getDueReviews, recordReview, getDueReviewsInputSchema, recordReviewInputSchema } from './tools/reviews.js'
import { recordError, getErrorPatterns, recordErrorInputSchema, getErrorPatternsInputSchema } from './tools/errors.js'
import { getProgressSummary, getProgressSummaryInputSchema } from './tools/progress.js'

function asToolResult(data: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] }
}

export async function startMcpServer(): Promise<void> {
  const db = getDb()
  const server = new McpServer({ name: 'apprentice-mcp', version: '0.1.0' })

  server.registerTool('add_item', { description: '新增知识点/技能条目，自动初始化 FSRS 状态', inputSchema: addItemInputSchema.shape }, async (input) => asToolResult(addItem(db, input)))
  server.registerTool('list_items', { description: '按条件筛选查看知识点条目', inputSchema: listItemsInputSchema.shape }, async (input) => asToolResult(listItems(db, input)))
  server.registerTool('update_item', { description: '修改条目内容/标签/mastery_stage/关联人设', inputSchema: updateItemInputSchema.shape }, async (input) => asToolResult(updateItem(db, input)))
  server.registerTool('delete_item', { description: '删除知识点条目，级联删除其复习状态与历史', inputSchema: deleteItemInputSchema.shape }, async ({ itemId }) => { deleteItem(db, itemId); return asToolResult({ ok: true }) })

  server.registerTool('get_due_reviews', { description: '取出当前到期需要复习的条目，按到期时间升序', inputSchema: getDueReviewsInputSchema.shape }, async (input) => asToolResult(getDueReviews(db, input)))
  server.registerTool('record_review', { description: '记录一次练习结果，驱动 FSRS 更新复习计划', inputSchema: recordReviewInputSchema.shape }, async (input) => asToolResult(recordReview(db, input)))

  server.registerTool('record_error', { description: '记录一次错误分类', inputSchema: recordErrorInputSchema.shape }, async (input) => asToolResult(recordError(db, input)))
  server.registerTool('get_error_patterns', { description: '按类别汇总某主题/条目下反复出现的错误类型', inputSchema: getErrorPatternsInputSchema.shape }, async (input) => asToolResult(getErrorPatterns(db, input)))

  server.registerTool('get_progress_summary', { description: '生成复习次数、正确率趋势、mastery_stage 分布的统计报告', inputSchema: getProgressSummaryInputSchema.shape }, async (input) => asToolResult(getProgressSummary(db, input)))

  server.registerTool('list_personas', { description: '查看学徒人设列表（内置 3 个 + 全部自定义人设）', inputSchema: listPersonasInputSchema.shape }, async (input) => asToolResult(listPersonas(db, input)))
  server.registerTool('upsert_persona', { description: '新增或更新一个自定义学徒人设（内置人设禁止修改）', inputSchema: upsertPersonaInputSchema.shape }, async (input) => asToolResult(upsertPersona(db, input)))
  server.registerTool('delete_persona', { description: '删除一个自定义学徒人设（内置人设禁止删除）', inputSchema: deletePersonaInputSchema.shape }, async ({ personaId }) => { deletePersona(db, personaId); return asToolResult({ ok: true }) })

  const transport = new StdioServerTransport()
  await server.connect(transport)
}
```

**Step 2：重写 `src/index.ts`** 为纯 CLI 分发入口：

```ts
#!/usr/bin/env node
const subcommand = process.argv[2]

if (subcommand === 'dashboard') {
  const { startDashboard } = await import('./dashboard/server.js')
  await startDashboard()
} else {
  const { startMcpServer } = await import('./mcp-server.js')
  await startMcpServer()
}
```

**Step 3：新建 `scripts/copy-assets.mjs`**（`tsc` 不会拷贝非 `.ts` 静态资源，需要手动拷贝一步）：

```js
import { cpSync } from 'node:fs'

cpSync('src/dashboard/public', 'dist/dashboard/public', { recursive: true })
```

**Step 4：修改 `package.json`**：

```json
{
  "scripts": {
    "build": "tsc && node scripts/copy-assets.mjs"
  },
  "dependencies": {
    "chart.js": "^<npm install 解析到的版本>",
    "open": "^<npm install 解析到的版本>"
  }
}
```

（不要手写猜测的版本号，以 Task 0 实际 `npm install` 后 `package.json` 里被自动写入的版本为准。）

**Step 5：验证**

```bash
npm run build
node dist/index.js dashboard   # 应该打印 "apprentice-mcp dashboard running at http://localhost:xxxxx" 并自动开浏览器
# Ctrl+C 停止后：
node dist/index.js             # 应该照常起 MCP stdio server（可用 Task 8 那套 smoke test 脚本验证 13 个工具还在）
```

**Step 6：提交**

```bash
git add src/index.ts src/mcp-server.ts scripts/copy-assets.mjs package.json package-lock.json
git commit -m "feat: add dashboard subcommand, extract mcp server startup into its own module"
```

---

## Task 5：README 更新 + 手动冒烟

**Files:**
- Modify: `README.md`

**Step 1**：在"本地开发"之前加一节"可视化面板"，说明：

```markdown
## 可视化面板

查看当前所有知识点的掌握度分布（整体 / 按主题 / 按人设）：

\`\`\`bash
npx apprentice-mcp dashboard
\`\`\`

会在本地起一个只读的小型 web server 并自动打开浏览器，数据来自同一个 SQLite 文件，随时刷新页面看最新进度。
```

**Step 2：手动冒烟**：真实跑一遍 `npx apprentice-mcp dashboard`（或 `node dist/index.js dashboard`），用已有测试数据（或先用 MCP client 冒烟脚本 `add_item` 几条不同 subject/persona/masteryStage 的条目）确认三张图都能正常渲染、数字对得上。

**Step 3：提交**

```bash
git add README.md
git commit -m "docs: document the dashboard subcommand"
```

---

## 自检清单（Self-Review）

- **设计覆盖**：第 12 节的 5 个小节（交付形式/技术栈/v1 范围/端口并发/后续方向）分别对应 Task 4（CLI 分发）/ Task 0+2（依赖与 server 技术选型）/ Task 1+3（查询与图表范围）/ Task 2（`listen(0)`）/ 本计划不做处理（明确留到下一版）。
- **向后兼容**：Task 4 明确验证不带子命令时行为不变，不会破坏现有 Claude/Cursor 里已经配置好的 `apprentice-mcp` MCP server 调用方式。
- **类型一致性**：`MasteryDistributionReport`/`MasteryDistribution` 只在 `src/dashboard/queries.ts` 定义一次，`server.ts` 和前端 `app.js` 都按这个形状消费，`app.js` 是纯前端 JS 不做类型检查，字段名需要在 Task 3 实现时对照 Task 1 的 JSON 输出手动核对一次（`observe`/`imitate`/`independent`/`mastered`、`subject`/`distribution`、`personaId`/`personaName`）。

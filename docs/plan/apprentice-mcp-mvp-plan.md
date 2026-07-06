# apprentice-mcp MVP 研发计划

> 依据 `docs/design/apprentice-mcp-design.md`（已确认版本，含第 3 节学徒人格设计 + personas 数据模型）拆解出的可执行任务列表。范围覆盖设计文档第 4–11 节（MCP server 本体），**不包含**第 11 节里程碑 2 的配套 Skill（那是独立交付物）。

**目标**：交付一个可通过 `npx apprentice-mcp` 启动、能在 Claude Desktop / Cursor 里注册使用的 stdio MCP server，实现 personas / items / reviews / errors / progress 五组共 13 个工具。

**架构**：单进程 TypeScript 程序，`better-sqlite3` 同步读写本地 SQLite 文件，`ts-fsrs` 负责间隔重复调度，`@modelcontextprotocol/sdk` 负责 stdio 协议与工具注册，`zod` 校验所有工具入参。

**技术栈**：TypeScript 5.x（strict 模式）、`@modelcontextprotocol/sdk`、`ts-fsrs`（FSRS v6）、`better-sqlite3`、`zod`、`vitest`（单元测试）。

## 全局约束

- 不内置 LLM 调用，不管理任何模型 API Key（设计文档第 1 节）。
- 存储：SQLite 单文件，默认路径 `~/.apprentice-mcp/data.db`，可用环境变量 `APPRENTICE_MCP_DB_PATH` 覆盖。
- 传输方式：stdio。
- License：MIT。npm 包名：`apprentice-mcp`。
- 所有工具输入输出用 Zod schema 校验；数据库操作失败返回明确业务错误，不抛裸异常/裸 SQL 报错。
- 内置人设（`米娅`/`贝蒂`/`文森`，`is_builtin=1`）禁止通过工具修改或删除。
- 测试用内存 SQLite（`:memory:`），不依赖真实文件系统；每个工具覆盖正常/边界/异常输入。
- 代码注释一律不写创建/修改日期。
- 依赖版本一律用 `npm install <pkg>` / `npm install -D <pkg>` 让 npm 解析最新版本，不手写猜测的版本号。

## 文件结构总览

```
apprentice-mcp/
├─ src/
│  ├─ index.ts            # MCP server 入口，注册全部 13 个 tools
│  ├─ types.ts             # 全局共享类型（Persona/Item/ReviewSchedule/ReviewRecord/ErrorPattern）
│  ├─ db/
│  │  ├─ schema.ts         # 建表 DDL
│  │  ├─ seed.ts           # 内置人设种子数据（米娅/贝蒂/文森）
│  │  └─ client.ts         # better-sqlite3 连接封装 + 路径解析
│  ├─ fsrs/
│  │  └─ scheduler.ts      # ts-fsrs 封装：row ↔ Card 互转、rating 映射
│  └─ tools/
│     ├─ personas.ts       # list_personas / upsert_persona / delete_persona
│     ├─ items.ts          # add_item / list_items / update_item / delete_item
│     ├─ reviews.ts        # get_due_reviews / record_review
│     ├─ errors.ts         # record_error / get_error_patterns
│     └─ progress.ts       # get_progress_summary
├─ tests/
│  ├─ db.test.ts
│  ├─ fsrs.test.ts
│  ├─ personas.test.ts
│  ├─ items.test.ts
│  ├─ reviews.test.ts
│  ├─ errors.test.ts
│  └─ progress.test.ts
├─ package.json / tsconfig.json / vitest.config.ts / .gitignore
├─ README.md / LICENSE
```

依赖顺序：Task 0 → 1 →（2 与 4 可并行，但 2 依赖 1）→ 3（依赖 1、2）→ 5（依赖 3、4）→ 6/7（依赖 3、5）→ 8（依赖 2、3、5、6、7）→ 9。

---

## Task 0：项目脚手架

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, `LICENSE`
- Create: `src/index.ts`（占位，仅打印版本号，后续 Task 8 补全）

**Interfaces:**
- 产出：可运行 `npm run build` / `npm run dev` / `npm test` 的项目骨架，供后续所有任务使用。

**Steps:**

1. 初始化项目并安装依赖：

```bash
npm init -y
npm install @modelcontextprotocol/sdk ts-fsrs better-sqlite3 zod
npm install -D typescript tsx vitest @types/node @types/better-sqlite3
npx tsc --init
```

2. 编辑 `tsconfig.json`，确保：

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "outDir": "dist",
    "rootDir": "src",
    "esModuleInterop": true,
    "skipLibCheck": true,
    "declaration": true
  },
  "include": ["src"]
}
```

3. 编辑 `package.json`，补充：

```json
{
  "name": "apprentice-mcp",
  "version": "0.1.0",
  "description": "MCP server for long-term learning tracking via spaced repetition and the apprenticeship effect",
  "license": "MIT",
  "type": "module",
  "bin": { "apprentice-mcp": "./dist/index.js" },
  "main": "./dist/index.js",
  "files": ["dist"],
  "scripts": {
    "build": "tsc",
    "dev": "tsx src/index.ts",
    "test": "vitest run",
    "test:watch": "vitest"
  }
}
```

4. 创建 `.gitignore`：

```
node_modules/
dist/
*.db
.DS_Store
```

5. 创建 `vitest.config.ts`：

```ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
  },
})
```

6. 创建 `src/index.ts` 占位内容：

```ts
console.log('apprentice-mcp scaffold ready')
```

7. 创建 `LICENSE`（MIT，署名留空或用仓库 owner）。

8. **验证**：运行 `npm run dev`，应打印 `apprentice-mcp scaffold ready`；运行 `npm test`，应提示 "no test files found"（正常，还没写测试）。

9. **提交**：

```bash
git add package.json tsconfig.json vitest.config.ts .gitignore LICENSE src/index.ts package-lock.json
git commit -m "chore: scaffold apprentice-mcp project"
```

---

## Task 1：共享类型 + 数据库 Schema + 连接封装

**Files:**
- Create: `src/types.ts`
- Create: `src/db/schema.ts`
- Create: `src/db/client.ts`
- Test: `tests/db.test.ts`

**Interfaces:**
- 产出：`initSchema(db: Database.Database): void`、`getDb(dbPath?: string): Database.Database`，后续所有 tools 任务都通过 `getDb()` 拿到已建表的连接。
- 产出类型：`MasteryStage`、`ReviewRating`、`ReviewState`、`Persona`、`PersonaTraits`、`Item`、`ReviewSchedule`、`ReviewRecord`、`ErrorPattern`。

**Step 1：编写 `src/types.ts`**

```ts
export type MasteryStage = 'observe' | 'imitate' | 'independent' | 'mastered'
export type ReviewRating = 'again' | 'hard' | 'good' | 'easy'
export type ReviewState = 'new' | 'learning' | 'review' | 'relearning'

export interface PersonaTraits {
  comprehends: string[]
  misconceptions: string[]
  tone: string
  questionStyle: string
}

export interface Persona {
  id: string
  name: string
  ageLabel: string | null
  cognitiveStage: string | null
  traits: PersonaTraits
  isBuiltin: boolean
  createdAt: string
  updatedAt: string
}

export interface Item {
  id: string
  subject: string
  topic: string | null
  title: string
  content: string
  tags: string[]
  masteryStage: MasteryStage
  personaId: string | null
  metadata: Record<string, unknown> | null
  createdAt: string
  updatedAt: string
}

export interface ReviewSchedule {
  itemId: string
  dueAt: string
  stability: number
  difficulty: number
  reps: number
  lapses: number
  state: ReviewState
}

export interface ReviewRecord {
  id: string
  itemId: string
  reviewedAt: string
  rating: ReviewRating
  correct: boolean | null
  timeSpentSec: number | null
  notes: string | null
}

export interface ErrorPattern {
  id: string
  itemId: string | null
  category: string
  description: string | null
  occurredAt: string
}
```

**Step 2：编写 `src/db/schema.ts`**

```ts
import type Database from 'better-sqlite3'

export function initSchema(db: Database.Database): void {
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  db.exec(`
    CREATE TABLE IF NOT EXISTS personas (
      id              TEXT PRIMARY KEY,
      name            TEXT NOT NULL UNIQUE,
      age_label       TEXT,
      cognitive_stage TEXT,
      traits          TEXT NOT NULL,
      is_builtin      INTEGER NOT NULL DEFAULT 0,
      created_at      TEXT NOT NULL,
      updated_at      TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS items (
      id            TEXT PRIMARY KEY,
      subject       TEXT NOT NULL,
      topic         TEXT,
      title         TEXT NOT NULL,
      content       TEXT NOT NULL,
      tags          TEXT,
      mastery_stage TEXT NOT NULL DEFAULT 'observe',
      persona_id    TEXT REFERENCES personas(id) ON DELETE SET NULL,
      metadata      TEXT,
      created_at    TEXT NOT NULL,
      updated_at    TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_items_subject ON items(subject);
    CREATE INDEX IF NOT EXISTS idx_items_persona ON items(persona_id);

    CREATE TABLE IF NOT EXISTS review_schedule (
      item_id       TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
      due_at        TEXT NOT NULL,
      stability     REAL NOT NULL,
      difficulty    REAL NOT NULL,
      reps          INTEGER NOT NULL DEFAULT 0,
      lapses        INTEGER NOT NULL DEFAULT 0,
      state         TEXT NOT NULL DEFAULT 'new'
    );
    CREATE INDEX IF NOT EXISTS idx_review_schedule_due ON review_schedule(due_at);

    CREATE TABLE IF NOT EXISTS reviews (
      id             TEXT PRIMARY KEY,
      item_id        TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
      reviewed_at    TEXT NOT NULL,
      rating         TEXT NOT NULL,
      correct        INTEGER,
      time_spent_sec INTEGER,
      notes          TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_reviews_item ON reviews(item_id);

    CREATE TABLE IF NOT EXISTS error_patterns (
      id            TEXT PRIMARY KEY,
      item_id       TEXT REFERENCES items(id) ON DELETE SET NULL,
      category      TEXT NOT NULL,
      description   TEXT,
      occurred_at   TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_error_patterns_category ON error_patterns(category);
  `)
}
```

**Step 3：编写 `src/db/client.ts`**

```ts
import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { homedir } from 'node:os'
import { initSchema } from './schema.js'
import { seedBuiltinPersonas } from './seed.js'

let dbInstance: Database.Database | null = null

export function resolveDbPath(): string {
  const override = process.env.APPRENTICE_MCP_DB_PATH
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
```

（`seed.ts` 在 Task 2 里创建；先在此按接口引用，Task 2 完成后 `getDb` 才能真正跑通——建议按顺序执行 Task 1 和 Task 2，或在 Task 1 先写一个空的 `seedBuiltinPersonas` 占位导出，Task 2 再补实现。）

**Step 4：写 `tests/db.test.ts`**

```ts
import { describe, it, expect, afterEach } from 'vitest'
import { getDb, resetDbForTests } from '../src/db/client.js'

describe('db schema', () => {
  afterEach(() => resetDbForTests())

  it('creates all tables on a fresh in-memory db', () => {
    const db = getDb(':memory:')
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all()
      .map((r: any) => r.name)
    expect(tables).toEqual(
      expect.arrayContaining(['personas', 'items', 'review_schedule', 'reviews', 'error_patterns'])
    )
  })

  it('enforces foreign keys (deleting an item cascades to review_schedule)', () => {
    const db = getDb(':memory:')
    db.prepare(
      `INSERT INTO items (id, subject, title, content, mastery_stage, created_at, updated_at)
       VALUES ('i1', 'test', 't', 'c', 'observe', '2026-01-01', '2026-01-01')`
    ).run()
    db.prepare(
      `INSERT INTO review_schedule (item_id, due_at, stability, difficulty, state)
       VALUES ('i1', '2026-01-02', 1, 1, 'new')`
    ).run()
    db.prepare('DELETE FROM items WHERE id = ?').run('i1')
    const remaining = db.prepare('SELECT * FROM review_schedule WHERE item_id = ?').all('i1')
    expect(remaining).toHaveLength(0)
  })
})
```

**Step 5**：运行 `npm test`，预期先失败（`seedBuiltinPersonas` 未定义），完成 Task 2 后再回来确认通过。

**Step 6：提交**

```bash
git add src/types.ts src/db/schema.ts src/db/client.ts tests/db.test.ts
git commit -m "feat: add shared types and sqlite schema"
```

---

## Task 2：内置人设种子数据 + personas 工具

**Files:**
- Create: `src/db/seed.ts`
- Create: `src/tools/personas.ts`
- Test: `tests/personas.test.ts`

**Interfaces:**
- 消费：`Database.Database`（来自 Task 1 `getDb`）、`Persona`/`PersonaTraits` 类型。
- 产出：`seedBuiltinPersonas(db)`；`listPersonas(db, { isBuiltin? })`、`upsertPersona(db, input)`、`deletePersona(db, personaId)` —— 这三个函数签名是 Task 8 注册 MCP 工具时要用到的名字，必须保持一致。

**Step 1：编写 `src/db/seed.ts`**

```ts
import type Database from 'better-sqlite3'
import type { PersonaTraits } from '../types.js'

interface BuiltinPersonaSeed {
  id: string
  name: string
  ageLabel: string
  cognitiveStage: string
  traits: PersonaTraits
}

const BUILTIN_PERSONAS: BuiltinPersonaSeed[] = [
  {
    id: 'mia',
    name: '米娅',
    ageLabel: '8 岁',
    cognitiveStage: '具体运算阶段早期',
    traits: {
      comprehends: ['具体、可触摸、可举例的东西', '一步步的因果关系', '故事/角色/画面类比'],
      misconceptions: ['纯抽象符号和公式', '多个变量同时变化', '复杂的假设性推理链条'],
      tone: '短句、常用词，注意力约 10-15 分钟，容易被具体细节带偏',
      questionStyle: '"这个是不是跟 xx 一样呀？" 一句话疑问，要求打比方',
    },
  },
  {
    id: 'betty',
    name: '贝蒂',
    ageLabel: '12 岁',
    cognitiveStage: '具体运算→形式运算过渡阶段',
    traits: {
      comprehends: ['简单的假设性推理（如果…那么…）', '多步骤但线性的逻辑链', '脱离具体实例做一点归纳'],
      misconceptions: ['多个抽象概念相互作用的系统', '无具体锚点的纯符号推导'],
      tone: '能接受稍长的解释但仍需具体例子落地，注意力约 20-30 分钟',
      questionStyle: '追问"为什么"、"那如果反过来呢"，有一点挑战权威的倾向',
    },
  },
  {
    id: 'vincent',
    name: '文森',
    ageLabel: '刚上大学的大一新生',
    cognitiveStage: '形式运算成熟阶段',
    traits: {
      comprehends: ['抽象符号系统', '形式逻辑', '假设性/反事实推理', '多变量系统的初步直觉'],
      misconceptions: ['默认自己没有该领域的背景知识和术语积累', '专业黑话和跨学科连接处容易卡壳'],
      tone: '能处理长解释和多步推导，缺少应用场景时会觉得"学了但不知道有什么用"',
      questionStyle: '"这个和我知道的 xx 有什么关系/区别？" "能不能举一个我能上手算一遍的例子？"',
    },
  },
]

export function seedBuiltinPersonas(db: Database.Database): void {
  const now = new Date().toISOString()
  const insert = db.prepare(`
    INSERT OR IGNORE INTO personas (id, name, age_label, cognitive_stage, traits, is_builtin, created_at, updated_at)
    VALUES (@id, @name, @ageLabel, @cognitiveStage, @traits, 1, @createdAt, @updatedAt)
  `)
  for (const p of BUILTIN_PERSONAS) {
    insert.run({
      id: p.id,
      name: p.name,
      ageLabel: p.ageLabel,
      cognitiveStage: p.cognitiveStage,
      traits: JSON.stringify(p.traits),
      createdAt: now,
      updatedAt: now,
    })
  }
}
```

**Step 2：编写 `src/tools/personas.ts`**

```ts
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

export function listPersonas(db: Database.Database, filter?: { isBuiltin?: boolean }): Persona[] {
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
    ).run(input.name, input.ageLabel ?? null, input.cognitiveStage ?? null, JSON.stringify(input.traits), now, input.id)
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
```

**Step 3：写 `tests/personas.test.ts`**

```ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import type Database from 'better-sqlite3'
import { getDb, resetDbForTests } from '../src/db/client.js'
import { listPersonas, upsertPersona, deletePersona, PersonaError } from '../src/tools/personas.js'

describe('personas tool', () => {
  let db: Database.Database
  beforeEach(() => {
    db = getDb(':memory:')
  })
  afterEach(() => resetDbForTests())

  it('seeds exactly 3 builtin personas', () => {
    const personas = listPersonas(db, { isBuiltin: true })
    expect(personas.map((p) => p.name).sort()).toEqual(['文森', '米娅', '贝蒂'])
  })

  it('creates a custom persona', () => {
    const created = upsertPersona(db, {
      name: '小宇',
      ageLabel: '6 岁',
      traits: { comprehends: ['颜色形状'], misconceptions: ['数字守恒'], tone: '很短', questionStyle: '为什么呀' },
    })
    expect(created.isBuiltin).toBe(false)
    expect(listPersonas(db)).toHaveLength(4)
  })

  it('rejects modifying a builtin persona', () => {
    expect(() =>
      upsertPersona(db, {
        id: 'mia',
        name: '米娅改名',
        traits: { comprehends: [], misconceptions: [], tone: '', questionStyle: '' },
      })
    ).toThrow(PersonaError)
  })

  it('rejects deleting a builtin persona', () => {
    expect(() => deletePersona(db, 'vincent')).toThrow(PersonaError)
  })

  it('deletes a custom persona', () => {
    const created = upsertPersona(db, {
      name: '临时人设',
      traits: { comprehends: [], misconceptions: [], tone: '', questionStyle: '' },
    })
    deletePersona(db, created.id)
    expect(listPersonas(db).find((p) => p.id === created.id)).toBeUndefined()
  })
})
```

**Step 4**：运行 `npm test`，确认 `db.test.ts` 和 `personas.test.ts` 全部通过。

**Step 5：提交**

```bash
git add src/db/seed.ts src/tools/personas.ts tests/personas.test.ts
git commit -m "feat: add builtin persona seed data and personas tool"
```

---

## Task 3：items 工具

**Files:**
- Create: `src/tools/items.ts`
- Test: `tests/items.test.ts`

**Interfaces:**
- 消费：`getDb`（Task 1）、`listPersonas`/persona 校验逻辑（Task 2，用于校验 `personaId` 是否存在）。
- 产出：`addItem`、`listItems`、`updateItem`、`deleteItem`——函数名和参数形状需要与 Task 5（reviews 依赖 item 是否存在）、Task 8（工具注册）保持一致。

**Step 1：编写 `src/tools/items.ts`**

```ts
import type Database from 'better-sqlite3'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { Item, MasteryStage } from '../types.js'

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

export class ItemError extends Error {}

function assertPersonaExists(db: Database.Database, personaId: string | null | undefined): void {
  if (!personaId) return
  const found = db.prepare('SELECT id FROM personas WHERE id = ?').get(personaId)
  if (!found) throw new ItemError(`persona not found: ${personaId}`)
}

function rowToItem(row: any): Item {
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
    INSERT INTO review_schedule (item_id, due_at, stability, difficulty, reps, lapses, state)
    VALUES (?, ?, 0, 0, 0, 0, 'new')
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
    insertSchedule.run(id, now)
  })
  tx()

  return rowToItem(db.prepare('SELECT * FROM items WHERE id = ?').get(id))
}

export function listItems(db: Database.Database, input: ListItemsInput): Item[] {
  const clauses: string[] = []
  const params: Record<string, unknown> = { limit: input.limit, offset: input.offset }

  if (input.subject) {
    clauses.push('subject = @subject')
    params.subject = input.subject
  }
  if (input.masteryStage) {
    clauses.push('mastery_stage = @masteryStage')
    params.masteryStage = input.masteryStage
  }
  if (input.personaId) {
    clauses.push('persona_id = @personaId')
    params.personaId = input.personaId
  }
  if (input.tag) {
    clauses.push("tags LIKE @tag")
    params.tag = `%"${input.tag}"%`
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

  if (input.subject !== undefined) { fields.push('subject = @subject'); params.subject = input.subject }
  if (input.topic !== undefined) { fields.push('topic = @topic'); params.topic = input.topic }
  if (input.title !== undefined) { fields.push('title = @title'); params.title = input.title }
  if (input.content !== undefined) { fields.push('content = @content'); params.content = input.content }
  if (input.tags !== undefined) { fields.push('tags = @tags'); params.tags = JSON.stringify(input.tags) }
  if (input.masteryStage !== undefined) { fields.push('mastery_stage = @masteryStage'); params.masteryStage = input.masteryStage }
  if (input.personaId !== undefined) { fields.push('persona_id = @personaId'); params.personaId = input.personaId }
  fields.push('updated_at = @updatedAt')

  db.prepare(`UPDATE items SET ${fields.join(', ')} WHERE id = @itemId`).run(params)
  return rowToItem(db.prepare('SELECT * FROM items WHERE id = ?').get(input.itemId))
}

export function deleteItem(db: Database.Database, itemId: string): void {
  const existing = db.prepare('SELECT id FROM items WHERE id = ?').get(itemId)
  if (!existing) throw new ItemError(`item not found: ${itemId}`)
  db.prepare('DELETE FROM items WHERE id = ?').run(itemId)
}
```

**Step 2：写 `tests/items.test.ts`**（覆盖：新增自动建 review_schedule、按 subject/personaId/tag/masteryStage 筛选、更新非法 personaId 报错、删除级联 review_schedule、更新/删除不存在的 item 报错）

```ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import type Database from 'better-sqlite3'
import { getDb, resetDbForTests } from '../src/db/client.js'
import { addItem, listItems, updateItem, deleteItem, ItemError } from '../src/tools/items.js'

describe('items tool', () => {
  let db: Database.Database
  beforeEach(() => { db = getDb(':memory:') })
  afterEach(() => resetDbForTests())

  it('adds an item and initializes review_schedule with state=new', () => {
    const item = addItem(db, { subject: '强化学习', title: 'Q-learning', content: '...', personaId: 'vincent' })
    const schedule = db.prepare('SELECT * FROM review_schedule WHERE item_id = ?').get(item.id) as any
    expect(schedule.state).toBe('new')
    expect(item.masteryStage).toBe('observe')
  })

  it('rejects a non-existent personaId', () => {
    expect(() => addItem(db, { subject: 's', title: 't', content: 'c', personaId: 'no-such-id' })).toThrow(ItemError)
  })

  it('filters items by personaId and tag', () => {
    addItem(db, { subject: 's', title: 'a', content: 'c', personaId: 'mia', tags: ['fraction'] })
    addItem(db, { subject: 's', title: 'b', content: 'c', personaId: 'vincent', tags: ['rl'] })
    expect(listItems(db, { personaId: 'mia', limit: 50, offset: 0 })).toHaveLength(1)
    expect(listItems(db, { tag: 'rl', limit: 50, offset: 0 })).toHaveLength(1)
  })

  it('updates masteryStage and persona association', () => {
    const item = addItem(db, { subject: 's', title: 't', content: 'c' })
    const updated = updateItem(db, { itemId: item.id, masteryStage: 'independent', personaId: 'betty' })
    expect(updated.masteryStage).toBe('independent')
    expect(updated.personaId).toBe('betty')
  })

  it('throws when updating a non-existent item', () => {
    expect(() => updateItem(db, { itemId: 'missing', title: 'x' })).toThrow(ItemError)
  })

  it('cascades delete to review_schedule', () => {
    const item = addItem(db, { subject: 's', title: 't', content: 'c' })
    deleteItem(db, item.id)
    expect(db.prepare('SELECT * FROM review_schedule WHERE item_id = ?').get(item.id)).toBeUndefined()
  })
})
```

**Step 3**：`npm test` 全绿。

**Step 4：提交**

```bash
git add src/tools/items.ts tests/items.test.ts
git commit -m "feat: add items tool with persona association"
```

---

## Task 4：FSRS 调度引擎

**Files:**
- Create: `src/fsrs/scheduler.ts`
- Test: `tests/fsrs.test.ts`

**Interfaces:**
- 产出：`ratingToFsrs(rating: ReviewRating): Rating`、`scheduleReview(current: ReviewSchedule, rating: ReviewRating, now?: Date): ReviewSchedule` —— Task 5 的 `record_review` 直接调用 `scheduleReview`。

**Step 1：编写 `src/fsrs/scheduler.ts`**

```ts
import { createEmptyCard, fsrs, Rating, State, type Card } from 'ts-fsrs'
import type { ReviewRating, ReviewSchedule, ReviewState } from '../types.js'

const scheduler = fsrs()

const RATING_MAP: Record<ReviewRating, Rating> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
}

const STATE_MAP: Record<number, ReviewState> = {
  [State.New]: 'new',
  [State.Learning]: 'learning',
  [State.Review]: 'review',
  [State.Relearning]: 'relearning',
}

function toCard(schedule: ReviewSchedule): Card {
  const base = createEmptyCard(new Date(schedule.dueAt))
  return {
    ...base,
    due: new Date(schedule.dueAt),
    stability: schedule.stability,
    difficulty: schedule.difficulty,
    reps: schedule.reps,
    lapses: schedule.lapses,
    state: Object.entries(STATE_MAP).find(([, v]) => v === schedule.state)
      ? Number(Object.entries(STATE_MAP).find(([, v]) => v === schedule.state)![0])
      : State.New,
  }
}

export function ratingToFsrs(rating: ReviewRating): Rating {
  return RATING_MAP[rating]
}

export function scheduleReview(
  current: ReviewSchedule,
  rating: ReviewRating,
  now: Date = new Date()
): ReviewSchedule {
  const card = toCard(current)
  const { card: nextCard } = scheduler.next(card, now, ratingToFsrs(rating))

  return {
    itemId: current.itemId,
    dueAt: nextCard.due.toISOString(),
    stability: nextCard.stability,
    difficulty: nextCard.difficulty,
    reps: nextCard.reps,
    lapses: nextCard.lapses,
    state: STATE_MAP[nextCard.state] ?? 'new',
  }
}
```

> 实现前先跑 `npm ls ts-fsrs` 确认安装的版本，并对照 `node_modules/ts-fsrs/dist/types.d.ts` 核对 `Card`/`State`/`Rating` 的确切字段名——FSRS 库偶有字段命名微调，以本地类型定义为准。

**Step 2：写 `tests/fsrs.test.ts`**（覆盖 new→learning、连续 again 进入 relearning 且 lapses+1、良好评分下 stability 递增、due_at 单调递增于当前时间之后）

```ts
import { describe, it, expect } from 'vitest'
import { scheduleReview } from '../src/fsrs/scheduler.js'
import type { ReviewSchedule } from '../src/types.js'

const freshSchedule: ReviewSchedule = {
  itemId: 'i1',
  dueAt: new Date().toISOString(),
  stability: 0,
  difficulty: 0,
  reps: 0,
  lapses: 0,
  state: 'new',
}

describe('fsrs scheduler', () => {
  it('moves state away from "new" after first review', () => {
    const result = scheduleReview(freshSchedule, 'good')
    expect(result.state).not.toBe('new')
    expect(result.reps).toBe(1)
  })

  it('schedules due_at strictly after now', () => {
    const now = new Date()
    const result = scheduleReview(freshSchedule, 'good', now)
    expect(new Date(result.dueAt).getTime()).toBeGreaterThan(now.getTime())
  })

  it('increments lapses on "again" once card has left the new state', () => {
    const now = new Date()
    const afterGood = scheduleReview(freshSchedule, 'good', now)
    const stabilized = scheduleReview(afterGood, 'good', new Date(now.getTime() + 1000 * 60 * 60 * 24 * 5))
    const afterAgain = scheduleReview(stabilized, 'again', new Date(now.getTime() + 1000 * 60 * 60 * 24 * 10))
    expect(afterAgain.lapses).toBeGreaterThanOrEqual(stabilized.lapses + 1)
    expect(afterAgain.state).toBe('relearning')
  })

  it('increases stability more for "easy" than for "hard" given the same history', () => {
    const now = new Date()
    const easyPath = scheduleReview(freshSchedule, 'easy', now)
    const hardPath = scheduleReview(freshSchedule, 'hard', now)
    expect(easyPath.stability).toBeGreaterThan(hardPath.stability)
  })
})
```

**Step 3**：`npm test` 全绿；若 `Card` 类型字段与本文不完全一致，按 Step 1 提示的类型核对方式调整 `toCard`/字段映射，不要绕过类型检查用 `any` 强转掩盖问题。

**Step 4：提交**

```bash
git add src/fsrs/scheduler.ts tests/fsrs.test.ts
git commit -m "feat: wrap ts-fsrs scheduler with rating/state mapping"
```

---

## Task 5：reviews 工具

**Files:**
- Create: `src/tools/reviews.ts`
- Test: `tests/reviews.test.ts`

**Interfaces:**
- 消费：`scheduleReview`（Task 4）、items 表已有的 `review_schedule` 行（Task 3 建立）。
- 产出：`getDueReviews(db, input)`、`recordReview(db, input)`。

**Step 1：编写 `src/tools/reviews.ts`**

```ts
import type Database from 'better-sqlite3'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { scheduleReview } from '../fsrs/scheduler.js'
import type { Item, MasteryStage, ReviewSchedule } from '../types.js'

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

function rowToItem(row: any): Item {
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

export function getDueReviews(db: Database.Database, input: GetDueReviewsInput): Array<Item & { dueAt: string }> {
  const clauses = ['rs.due_at <= @now']
  const params: Record<string, unknown> = { now: new Date().toISOString(), limit: input.limit }
  if (input.personaId) {
    clauses.push('i.persona_id = @personaId')
    params.personaId = input.personaId
  }
  const rows = db
    .prepare(`
      SELECT i.*, rs.due_at as due_at
      FROM items i JOIN review_schedule rs ON rs.item_id = i.id
      WHERE ${clauses.join(' AND ')}
      ORDER BY rs.due_at ASC
      LIMIT @limit
    `)
    .all(params)
  return rows.map((row: any) => ({ ...rowToItem(row), dueAt: row.due_at }))
}

export function recordReview(db: Database.Database, input: RecordReviewInput): ReviewSchedule {
  const scheduleRow = db.prepare('SELECT * FROM review_schedule WHERE item_id = ?').get(input.itemId) as any
  if (!scheduleRow) throw new ReviewError(`item not found or has no schedule: ${input.itemId}`)

  const current: ReviewSchedule = {
    itemId: scheduleRow.item_id,
    dueAt: scheduleRow.due_at,
    stability: scheduleRow.stability,
    difficulty: scheduleRow.difficulty,
    reps: scheduleRow.reps,
    lapses: scheduleRow.lapses,
    state: scheduleRow.state,
  }
  const next = scheduleReview(current, input.rating)
  const reviewedAt = new Date().toISOString()

  const tx = db.transaction(() => {
    db.prepare(`
      UPDATE review_schedule SET due_at = ?, stability = ?, difficulty = ?, reps = ?, lapses = ?, state = ?
      WHERE item_id = ?
    `).run(next.dueAt, next.stability, next.difficulty, next.reps, next.lapses, next.state, input.itemId)

    db.prepare(`
      INSERT INTO reviews (id, item_id, reviewed_at, rating, correct, time_spent_sec, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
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
```

**Step 2：写 `tests/reviews.test.ts`**（覆盖：到期条目按 due_at 升序返回、按 personaId 过滤、record_review 写入历史并更新 schedule、对不存在的 item 报错）

```ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import type Database from 'better-sqlite3'
import { getDb, resetDbForTests } from '../src/db/client.js'
import { addItem } from '../src/tools/items.js'
import { getDueReviews, recordReview, ReviewError } from '../src/tools/reviews.js'

describe('reviews tool', () => {
  let db: Database.Database
  beforeEach(() => { db = getDb(':memory:') })
  afterEach(() => resetDbForTests())

  it('returns newly created items as due immediately (state=new has due_at=now)', () => {
    const item = addItem(db, { subject: 's', title: 't', content: 'c', personaId: 'vincent' })
    const due = getDueReviews(db, { limit: 20 })
    expect(due.map((d) => d.id)).toContain(item.id)
  })

  it('filters due reviews by personaId', () => {
    addItem(db, { subject: 's', title: 'a', content: 'c', personaId: 'mia' })
    addItem(db, { subject: 's', title: 'b', content: 'c', personaId: 'vincent' })
    const due = getDueReviews(db, { limit: 20, personaId: 'mia' })
    expect(due).toHaveLength(1)
  })

  it('records a review and pushes due_at into the future', () => {
    const item = addItem(db, { subject: 's', title: 't', content: 'c' })
    const updated = recordReview(db, { itemId: item.id, rating: 'good' })
    expect(new Date(updated.dueAt).getTime()).toBeGreaterThan(Date.now())
    const history = db.prepare('SELECT * FROM reviews WHERE item_id = ?').all(item.id)
    expect(history).toHaveLength(1)
  })

  it('throws for a non-existent item', () => {
    expect(() => recordReview(db, { itemId: 'missing', rating: 'good' })).toThrow(ReviewError)
  })
})
```

**Step 3**：`npm test` 全绿。

**Step 4：提交**

```bash
git add src/tools/reviews.ts tests/reviews.test.ts
git commit -m "feat: add reviews tool wired to fsrs scheduler"
```

---

## Task 6：errors 工具

**Files:**
- Create: `src/tools/errors.ts`
- Test: `tests/errors.test.ts`

**Interfaces:**
- 产出：`recordError(db, input)`、`getErrorPatterns(db, input)`。

**Step 1：编写 `src/tools/errors.ts`**

```ts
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

export function recordError(db: Database.Database, input: RecordErrorInput): ErrorPattern {
  if (input.itemId) {
    const found = db.prepare('SELECT id FROM items WHERE id = ?').get(input.itemId)
    if (!found) throw new ErrorPatternError(`item not found: ${input.itemId}`)
  }
  const id = randomUUID()
  const occurredAt = input.occurredAt ?? new Date().toISOString()
  db.prepare(`
    INSERT INTO error_patterns (id, item_id, category, description, occurred_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, input.itemId ?? null, input.category, input.description ?? null, occurredAt)

  return { id, itemId: input.itemId ?? null, category: input.category, description: input.description ?? null, occurredAt }
}

export function getErrorPatterns(db: Database.Database, input: GetErrorPatternsInput): ErrorPatternSummary[] {
  const clauses: string[] = []
  const params: Record<string, unknown> = {}
  if (input.itemId) { clauses.push('ep.item_id = @itemId'); params.itemId = input.itemId }
  if (input.subject) { clauses.push('i.subject = @subject'); params.subject = input.subject }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''

  const rows = db
    .prepare(`
      SELECT ep.* FROM error_patterns ep
      LEFT JOIN items i ON i.id = ep.item_id
      ${where}
      ORDER BY ep.occurred_at DESC
    `)
    .all(params) as any[]

  const byCategory = new Map<string, ErrorPattern[]>()
  for (const row of rows) {
    const pattern: ErrorPattern = {
      id: row.id,
      itemId: row.item_id,
      category: row.category,
      description: row.description,
      occurredAt: row.occurred_at,
    }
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
```

**Step 2：写 `tests/errors.test.ts`**（覆盖：记录错误关联到不存在的 item 报错、按 category 汇总计数、按 subject 过滤）

```ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import type Database from 'better-sqlite3'
import { getDb, resetDbForTests } from '../src/db/client.js'
import { addItem } from '../src/tools/items.js'
import { recordError, getErrorPatterns, ErrorPatternError } from '../src/tools/errors.js'

describe('errors tool', () => {
  let db: Database.Database
  beforeEach(() => { db = getDb(':memory:') })
  afterEach(() => resetDbForTests())

  it('throws when itemId does not exist', () => {
    expect(() => recordError(db, { itemId: 'missing', category: 'x' })).toThrow(ErrorPatternError)
  })

  it('aggregates counts by category, most frequent first', () => {
    const item = addItem(db, { subject: '数学', title: 't', content: 'c' })
    recordError(db, { itemId: item.id, category: '符号混淆' })
    recordError(db, { itemId: item.id, category: '符号混淆' })
    recordError(db, { itemId: item.id, category: '边界条件遗漏' })
    const summary = getErrorPatterns(db, { limit: 10 })
    expect(summary[0].category).toBe('符号混淆')
    expect(summary[0].count).toBe(2)
  })

  it('filters by subject via joined item', () => {
    const itemA = addItem(db, { subject: '数学', title: 'a', content: 'c' })
    const itemB = addItem(db, { subject: '英语', title: 'b', content: 'c' })
    recordError(db, { itemId: itemA.id, category: 'x' })
    recordError(db, { itemId: itemB.id, category: 'y' })
    const summary = getErrorPatterns(db, { subject: '数学', limit: 10 })
    expect(summary.map((s) => s.category)).toEqual(['x'])
  })
})
```

**Step 3**：`npm test` 全绿。

**Step 4：提交**

```bash
git add src/tools/errors.ts tests/errors.test.ts
git commit -m "feat: add errors tool with category aggregation"
```

---

## Task 7：progress 工具

**Files:**
- Create: `src/tools/progress.ts`
- Test: `tests/progress.test.ts`

**Interfaces:**
- 产出：`getProgressSummary(db, input)`。

**Step 1：编写 `src/tools/progress.ts`**

```ts
import type Database from 'better-sqlite3'
import { z } from 'zod'

export const getProgressSummaryInputSchema = z.object({
  itemId: z.string().optional(),
  subject: z.string().optional(),
  personaId: z.string().optional(),
})
export type GetProgressSummaryInput = z.infer<typeof getProgressSummaryInputSchema>

export interface ProgressSummary {
  totalReviews: number
  correctRate: number | null
  ratingBreakdown: Record<'again' | 'hard' | 'good' | 'easy', number>
  masteryStageDistribution: Record<'observe' | 'imitate' | 'independent' | 'mastered', number>
}

export function getProgressSummary(db: Database.Database, input: GetProgressSummaryInput): ProgressSummary {
  const itemClauses: string[] = []
  const itemParams: Record<string, unknown> = {}
  if (input.itemId) { itemClauses.push('id = @itemId'); itemParams.itemId = input.itemId }
  if (input.subject) { itemClauses.push('subject = @subject'); itemParams.subject = input.subject }
  if (input.personaId) { itemClauses.push('persona_id = @personaId'); itemParams.personaId = input.personaId }
  const itemWhere = itemClauses.length ? `WHERE ${itemClauses.join(' AND ')}` : ''

  const itemIds = (db.prepare(`SELECT id, mastery_stage FROM items ${itemWhere}`).all(itemParams) as any[])

  const masteryStageDistribution: ProgressSummary['masteryStageDistribution'] = {
    observe: 0, imitate: 0, independent: 0, mastered: 0,
  }
  for (const row of itemIds) {
    masteryStageDistribution[row.mastery_stage as keyof typeof masteryStageDistribution]++
  }

  const ratingBreakdown: ProgressSummary['ratingBreakdown'] = { again: 0, hard: 0, good: 0, easy: 0 }
  let totalReviews = 0
  let correctCount = 0
  let correctKnown = 0

  if (itemIds.length > 0) {
    const placeholders = itemIds.map(() => '?').join(',')
    const reviewRows = db
      .prepare(`SELECT rating, correct FROM reviews WHERE item_id IN (${placeholders})`)
      .all(...itemIds.map((r) => r.id)) as any[]
    for (const row of reviewRows) {
      totalReviews++
      ratingBreakdown[row.rating as keyof typeof ratingBreakdown]++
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
```

**Step 2：写 `tests/progress.test.ts`**（覆盖：无复习记录时 correctRate 为 null、按 subject 过滤统计、mastery_stage 分布正确）

```ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import type Database from 'better-sqlite3'
import { getDb, resetDbForTests } from '../src/db/client.js'
import { addItem } from '../src/tools/items.js'
import { recordReview } from '../src/tools/reviews.js'
import { getProgressSummary } from '../src/tools/progress.js'

describe('progress tool', () => {
  let db: Database.Database
  beforeEach(() => { db = getDb(':memory:') })
  afterEach(() => resetDbForTests())

  it('returns null correctRate when no reviews have a correct flag', () => {
    const item = addItem(db, { subject: 's', title: 't', content: 'c' })
    recordReview(db, { itemId: item.id, rating: 'good' })
    const summary = getProgressSummary(db, { itemId: item.id })
    expect(summary.correctRate).toBeNull()
    expect(summary.totalReviews).toBe(1)
  })

  it('computes correctRate from reviews with an explicit correct flag', () => {
    const item = addItem(db, { subject: 's', title: 't', content: 'c' })
    recordReview(db, { itemId: item.id, rating: 'good', correct: true })
    recordReview(db, { itemId: item.id, rating: 'again', correct: false })
    const summary = getProgressSummary(db, { itemId: item.id })
    expect(summary.correctRate).toBe(0.5)
  })

  it('aggregates masteryStageDistribution across a subject', () => {
    addItem(db, { subject: '数学', title: 'a', content: 'c', masteryStage: 'observe' })
    addItem(db, { subject: '数学', title: 'b', content: 'c', masteryStage: 'mastered' })
    const summary = getProgressSummary(db, { subject: '数学' })
    expect(summary.masteryStageDistribution.observe).toBe(1)
    expect(summary.masteryStageDistribution.mastered).toBe(1)
  })
})
```

**Step 3**：`npm test` 全绿。

**Step 4：提交**

```bash
git add src/tools/progress.ts tests/progress.test.ts
git commit -m "feat: add progress summary tool"
```

---

## Task 8：MCP Server 入口，注册全部工具

**Files:**
- Modify: `src/index.ts`

**Interfaces:**
- 消费：Task 2/3/5/6/7 导出的全部函数与 Zod input schema。
- 产出：可执行的 stdio MCP server。

**Step 1：编写 `src/index.ts`**

```ts
#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { getDb } from './db/client.js'
import { listPersonas, upsertPersona, deletePersona, upsertPersonaInputSchema } from './tools/personas.js'
import { addItem, listItems, updateItem, deleteItem, addItemInputSchema, listItemsInputSchema, updateItemInputSchema } from './tools/items.js'
import { getDueReviews, recordReview, getDueReviewsInputSchema, recordReviewInputSchema } from './tools/reviews.js'
import { recordError, getErrorPatterns, recordErrorInputSchema, getErrorPatternsInputSchema } from './tools/errors.js'
import { getProgressSummary, getProgressSummaryInputSchema } from './tools/progress.js'

const db = getDb()
const server = new McpServer({ name: 'apprentice-mcp', version: '0.1.0' })

function asToolResult(data: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] }
}

server.tool('add_item', addItemInputSchema.shape, async (input) => asToolResult(addItem(db, input)))
server.tool('list_items', listItemsInputSchema.shape, async (input) => asToolResult(listItems(db, input)))
server.tool('update_item', updateItemInputSchema.shape, async (input) => asToolResult(updateItem(db, input)))
server.tool('delete_item', { itemId: z.string() }, async ({ itemId }) => asToolResult(deleteItem(db, itemId) ?? { ok: true }))

server.tool('get_due_reviews', getDueReviewsInputSchema.shape, async (input) => asToolResult(getDueReviews(db, input)))
server.tool('record_review', recordReviewInputSchema.shape, async (input) => asToolResult(recordReview(db, input)))

server.tool('record_error', recordErrorInputSchema.shape, async (input) => asToolResult(recordError(db, input)))
server.tool('get_error_patterns', getErrorPatternsInputSchema.shape, async (input) => asToolResult(getErrorPatterns(db, input)))

server.tool('get_progress_summary', getProgressSummaryInputSchema.shape, async (input) => asToolResult(getProgressSummary(db, input)))

server.tool('list_personas', { isBuiltin: z.boolean().optional() }, async (input) => asToolResult(listPersonas(db, input)))
server.tool('upsert_persona', upsertPersonaInputSchema.shape, async (input) => asToolResult(upsertPersona(db, input)))
server.tool('delete_persona', { personaId: z.string() }, async ({ personaId }) => asToolResult(deletePersona(db, personaId) ?? { ok: true }))

const transport = new StdioServerTransport()
await server.connect(transport)
```

> `@modelcontextprotocol/sdk` 的 `McpServer.tool()` 具体签名随版本可能略有差异（比如是否需要额外传 `description`/`outputSchema`），实现前先看一眼 `node_modules/@modelcontextprotocol/sdk` 里的类型定义或官方最新 README 例子，对齐参数顺序。核心逻辑（把 13 个函数逐一注册为工具、用 Zod schema 做入参校验）不变。

**Step 2：手动冒烟测试**

```bash
npm run build
node dist/index.js
```

用 `@modelcontextprotocol/inspector`（`npx @modelcontextprotocol/inspector node dist/index.js`）连接，依次调用 `list_personas` → `add_item`（带 `personaId: "vincent"`）→ `get_due_reviews` → `record_review`，确认返回结构与设计文档第 6 节一致。

**Step 3：提交**

```bash
git add src/index.ts
git commit -m "feat: wire all 13 tools into the MCP stdio server"
```

---

## Task 9：README + 发布准备

**Files:**
- Create: `README.md`
- Modify: `package.json`（补充 `keywords`、`repository`、`author`）

**Step 1**：README 至少包含：
- 一句话简介 + 第 3.1 节"角色反转"的产品定位说明
- 安装/配置示例（Claude Desktop `claude_desktop_config.json` 和 Cursor `mcp.json` 的 JSON 片段，`command: "npx", args: ["apprentice-mcp"]`）
- 13 个工具的速查表（复用设计文档第 6 节表格）
- 环境变量说明（`APPRENTICE_MCP_DB_PATH`）
- 三个内置人设简介（复用设计文档 3.5 节表格）

**Step 2**：确认 `npm pack --dry-run` 只包含 `dist/`、`README.md`、`LICENSE`、`package.json`。

**Step 3：提交**

```bash
git add README.md package.json
git commit -m "docs: add README with setup instructions and tool reference"
```

---

## Task 10（可选/后置，已完成）：MCP client 集成测试

设计文档第 9 节标注为"后续可加"，不阻塞 MVP 发布。已实现于 `tests/integration.test.ts`：用 `@modelcontextprotocol/sdk` 提供的 `Client` + `StdioClientTransport`，通过 `tsx` 直接跑 `src/index.ts`（无需先 `npm run build`）拉起真实子进程，覆盖：
- `tools/list` 返回全部 13 个工具名；
- `list_personas` 内置三人设校验；
- `add_item`→`get_due_reviews`→`record_review`→`get_progress_summary`→`update_item`→`delete_item` 全流程；
- `record_error`/`get_error_patterns` 聚合；
- 通过真实工具调用验证内置人设保护逻辑会返回 `isError: true`（而不是让 RPC 调用直接抛错）。

数据库用 `APPRENTICE_MCP_DB_PATH=:memory:` 隔离，不产生磁盘文件。

---

## 自检清单（Self-Review）

- **设计覆盖**：第 5 节 5 张表 → Task 1（schema）；第 6 节 13 个工具 → Task 2/3/5/6/7 一一对应；第 7 节目录结构 → 与本计划文件列表一致；第 8 节错误处理（item/persona 不存在、内置人设保护）→ 各 Task 的 `*Error` 类和对应测试用例覆盖；第 9 节测试策略 → 每个 Task 都有 `tests/*.test.ts`。
- **类型一致性**：`Item`/`Persona`/`ReviewSchedule` 等类型只在 `src/types.ts` 定义一次，所有 tools 文件从此处 import，避免 Task 3 和 Task 5 出现两套 `rowToItem` 定义漂移（**已知重复点**：`items.ts` 和 `reviews.ts` 目前各自有一份 `rowToItem`，实现时应提取到 `src/tools/shared.ts` 共享，避免后续修改遗漏一处）。
- **无占位符**：所有 Task 的核心函数均给出完整实现，仅 Task 4（ts-fsrs 具体字段名）和 Task 8（MCP SDK `tool()` 签名）两处因第三方库版本可能漂移，明确标注"实现前核对本地类型定义"，而非笼统的"处理好边界情况"。

## 已知需要在实现时补充的一处重构

Task 3 (`items.ts`) 与 Task 5 (`reviews.ts`) 都各写了一份 `rowToItem`。建议在 Task 5 开始前，把 `rowToItem` 提取到新文件 `src/tools/shared.ts` 并导出，两处改为 import，避免重复实现漂移（这是"函数复杂/重复时拆成独立函数"的具体应用点）。这个小重构可以作为 Task 5 的 Step 0 顺手做掉。

---

## 执行方式选择

计划已保存到 `docs/plan/apprentice-mcp-mvp-plan.md`。

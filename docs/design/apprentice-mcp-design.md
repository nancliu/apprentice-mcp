# apprentice-mcp 设计文档

## 1. 项目定位

`apprentice-mcp` 是一个开源的 **MCP（Model Context Protocol）Server**，为任意支持 MCP 的 AI 客户端（Claude Desktop、Cursor、Windsurf 等）提供"长期学习跟踪"能力，让用户可以基于**学徒效应**（观察 → 模仿 → 独立 → 精通）以及**间隔重复（Spaced Repetition）**等学习科学方法，系统性地学习和巩固任意领域的知识/技能。

**不做什么**：

- 不内置 LLM 调用，不管理任何模型 API Key。出题、判断答案对错/掌握程度等"模糊判断"由调用它的 Agent（用户已有的 AI 客户端模型）完成；`apprentice-mcp` 只负责**确定性的存储、调度算法与统计**。
- 不绑定某个具体学科。知识点/技能条目的 `subject`/`topic`/`tags` 均为自由文本，可用于编程、语言、考试、专业领域等任意场景。
- 本阶段不做教学方法论的 Skill（如何组织一堂"学徒式"辅导课）——先把 MCP 工具层做稳，Skill 作为下一阶段的独立交付物。

## 2. 方法论如何映射为系统能力

| 学习方法 | 系统实现 |
|---|---|
| **间隔重复**（何时该复习） | 集成 `ts-fsrs`（FSRS 算法），每条知识点维护独立的记忆稳定度/难度/到期时间，`get_due_reviews` 返回当前到期条目 |
| **主动回忆 / 刻意练习**（练习即复习） | `record_review` 记录每次练习结果（Again/Hard/Good/Easy），驱动 FSRS 状态更新 |
| **错误驱动学习**（从错误中反思） | `record_error` 记录错误并打分类标签，`get_error_patterns` 汇总某主题下反复出现的错误类型，供 Agent 做"举一反三"式教学 |
| **学徒效应**（观察-模仿-独立-精通的渐进过程） | `mastery_stage` 字段（`observe` / `imitate` / `independent` / `mastered`），Agent 可据此调整教学策略（比如 observe 阶段多示范，independent 阶段少提示） |

## 3. 架构总览

```
┌─────────────────────────┐
│   AI 客户端（Cursor /   │
│   Claude Desktop 等）    │  ← 负责：出题、判断答案、组织教学话术（用自己的模型）
└───────────┬─────────────┘
            │ MCP (stdio)
┌───────────▼─────────────┐
│   apprentice-mcp Server  │  ← 负责：确定性存储 + FSRS 调度 + 统计
│   (TypeScript, MCP SDK)  │
├───────────────────────────┤
│  Tools: add_item / list_items / get_due_reviews /  │
│  record_review / record_error / get_error_patterns /│
│  get_progress_summary / update_item / delete_item   │
├───────────────────────────┤
│  FSRS 引擎（ts-fsrs）     │
├───────────────────────────┤
│  SQLite（本地文件，零配置） │
└───────────────────────────┘
```

- **传输方式**：stdio（本地进程，标准 MCP 客户端配置方式，无需网络/端口）。
- **存储**：SQLite，单文件数据库，默认放在用户配置目录（如 `~/.apprentice-mcp/data.db`，路径可通过环境变量覆盖），随装随用、无需额外起服务。
- **技术栈**：TypeScript + `@modelcontextprotocol/sdk` + `ts-fsrs` + `better-sqlite3`（同步、简单、性能好，适合单机场景）。

## 4. 数据模型（SQLite）

```sql
CREATE TABLE items (
  id            TEXT PRIMARY KEY,        -- uuid
  subject       TEXT NOT NULL,           -- 自由文本，如 "编程"/"日语"/"CFA"
  topic         TEXT,                    -- 子主题
  title         TEXT NOT NULL,
  content       TEXT NOT NULL,           -- 知识点/技能描述，可含 markdown
  tags          TEXT,                    -- JSON array 字符串
  mastery_stage TEXT NOT NULL DEFAULT 'observe',  -- observe|imitate|independent|mastered
  metadata      TEXT,                    -- JSON，预留扩展字段
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE review_schedule (           -- 每个 item 对应一条 FSRS 状态
  item_id       TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
  due_at        TEXT NOT NULL,
  stability     REAL NOT NULL,
  difficulty    REAL NOT NULL,
  reps          INTEGER NOT NULL DEFAULT 0,
  lapses        INTEGER NOT NULL DEFAULT 0,
  state         TEXT NOT NULL DEFAULT 'new'  -- new|learning|review|relearning
);

CREATE TABLE reviews (                   -- 历史复习/练习记录
  id            TEXT PRIMARY KEY,
  item_id       TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  reviewed_at   TEXT NOT NULL,
  rating        TEXT NOT NULL,           -- again|hard|good|easy
  correct       INTEGER,                 -- 0/1，可空（有些练习不是简单对错）
  time_spent_sec INTEGER,
  notes         TEXT
);

CREATE TABLE error_patterns (
  id            TEXT PRIMARY KEY,
  item_id       TEXT REFERENCES items(id) ON DELETE SET NULL,  -- 可空，支持跨条目通用错误类型
  category      TEXT NOT NULL,           -- 如 "语法混淆"/"边界条件遗漏"
  description   TEXT,
  occurred_at   TEXT NOT NULL
);
```

## 5. MCP 工具清单

| 工具 | 参数 | 返回 | 说明 |
|---|---|---|---|
| `add_item` | subject, topic?, title, content, tags?, mastery_stage? | item | 新增知识点/技能条目，自动初始化 FSRS 状态（state=new） |
| `list_items` | subject?, tag?, mastery_stage?, limit?, offset? | item[] | 按条件筛选查看条目 |
| `get_due_reviews` | limit? | item[]（含 due_at） | 取出当前到期需要复习的条目，按 due_at 升序 |
| `record_review` | item_id, rating(again/hard/good/easy), correct?, time_spent_sec?, notes? | 更新后的 review_schedule | 调用 ts-fsrs 计算新的 stability/difficulty/due_at，写入 reviews 历史 |
| `record_error` | item_id?, category, description?, occurred_at? | error_pattern | 记录一次错误分类 |
| `get_error_patterns` | subject?, item_id?, limit? | 分类汇总（category, count, 最近示例） | 用于"举一反三" |
| `get_progress_summary` | item_id? / subject? | 统计报告（复习次数、正确率趋势、mastery_stage 分布） | 供 Agent 生成学习报告 |
| `update_item` | item_id, 可更新字段 | item | 修改条目内容/标签/mastery_stage |
| `delete_item` | item_id | ok | 级联删除相关 review_schedule/reviews |

所有工具的输入输出均用 Zod schema 定义并通过 MCP SDK 校验，保证类型安全。

## 6. 项目目录结构

```
apprentice-mcp/
├─ src/
│  ├─ index.ts            # MCP server 入口，注册 tools
│  ├─ db/
│  │  ├─ schema.ts         # 建表 DDL / 迁移
│  │  └─ client.ts         # better-sqlite3 连接封装
│  ├─ fsrs/
│  │  └─ scheduler.ts      # ts-fsrs 封装（rating 映射、状态更新）
│  ├─ tools/
│  │  ├─ items.ts          # add_item/list_items/update_item/delete_item
│  │  ├─ reviews.ts        # get_due_reviews/record_review
│  │  ├─ errors.ts         # record_error/get_error_patterns
│  │  └─ progress.ts       # get_progress_summary
│  └─ types.ts
├─ tests/
│  └─ *.test.ts            # 用内存 SQLite 跑单元测试
├─ docs/
│  └─ design/apprentice-mcp-design.md
├─ package.json
├─ tsconfig.json
├─ README.md
└─ LICENSE                 # MIT
```

## 7. 错误处理原则

- 所有工具入参用 Zod 校验，非法输入直接返回 MCP 标准错误（不抛裸异常）。
- 数据库操作失败（如 item_id 不存在）返回明确的业务错误信息，而不是底层 SQL 报错。
- FSRS 计算异常（如 rating 值不在枚举内）在进入调度器前拦截。

## 8. 测试策略

- 单元测试覆盖：FSRS 调度封装的状态转换（new→learning→review→relearning）、各工具的正常/边界/异常输入。
- 用内存 SQLite（`:memory:`）跑测试，不依赖真实文件系统。
- 后续可加一个简单的 MCP client 集成测试，验证 stdio 协议握手和工具调用。

## 9. 开源相关

- **License**：MIT。
- **README**：说明安装方式（`npx apprentice-mcp` 或发布到 npm 后 `npm install -g`）、如何在 Claude Desktop / Cursor 的 MCP 配置中添加、工具清单速查。
- **命名**：npm 包名 `apprentice-mcp`（若已被占用，退而用 `@<你的用户名>/apprentice-mcp` scope 包）。

## 10. 后续里程碑（本设计文档范围之外，仅作记录）

1. MCP server 完成并可用（本设计文档覆盖范围）
2. 配套 Skill：教 Agent 如何组织"学徒式"教学会话（示范→模仿→独立→复盘的话术与流程），调用上述工具
3. 视反馈决定是否需要简单的可视化面板（如复习日历、掌握度趋势图）

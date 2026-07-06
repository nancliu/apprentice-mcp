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

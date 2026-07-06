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
  lastReview: string | null
  scheduledDays: number
  learningSteps: number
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

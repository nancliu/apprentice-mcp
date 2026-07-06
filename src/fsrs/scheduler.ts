import { createEmptyCard, fsrs, Rating, State, type Card, type CardInput, type Grade, type StateType } from 'ts-fsrs'
import type { ReviewRating, ReviewSchedule, ReviewState } from '../types.js'

// enable_short_term: false — this app reviews at day granularity (due_at is a
// date, not a timestamp a few minutes out), so we skip FSRS's intraday
// (re)learning micro-steps and let every rating go straight through the main
// day-level algorithm. Side effect: cards only ever end up in the "new" or
// "review" state — "learning"/"relearning" stay valid schema values but are
// unreachable with this config (a failed "review" card just racks up lapses
// and stays "review" instead of dropping into a separate relearning phase).
const scheduler = fsrs({ enable_short_term: false })

const RATING_TO_FSRS: Record<ReviewRating, Grade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
}

const STATE_TO_LABEL: Record<State, ReviewState> = {
  [State.New]: 'new',
  [State.Learning]: 'learning',
  [State.Review]: 'review',
  [State.Relearning]: 'relearning',
}

const LABEL_TO_STATE: Record<ReviewState, StateType> = {
  new: 'New',
  learning: 'Learning',
  review: 'Review',
  relearning: 'Relearning',
}

export function ratingToFsrs(rating: ReviewRating): Grade {
  return RATING_TO_FSRS[rating]
}

function toCardInput(schedule: ReviewSchedule): CardInput {
  return {
    due: schedule.dueAt,
    stability: schedule.stability,
    difficulty: schedule.difficulty,
    elapsed_days: 0, // recomputed internally from last_review before use; value here is ignored
    scheduled_days: schedule.scheduledDays,
    learning_steps: schedule.learningSteps,
    reps: schedule.reps,
    lapses: schedule.lapses,
    state: LABEL_TO_STATE[schedule.state],
    last_review: schedule.lastReview,
  }
}

export function scheduleReview(
  current: ReviewSchedule,
  rating: ReviewRating,
  now: Date = new Date()
): ReviewSchedule {
  const cardInput = toCardInput(current)
  const { card: nextCard } = scheduler.next(cardInput, now, ratingToFsrs(rating))

  return {
    itemId: current.itemId,
    dueAt: nextCard.due.toISOString(),
    stability: nextCard.stability,
    difficulty: nextCard.difficulty,
    reps: nextCard.reps,
    lapses: nextCard.lapses,
    state: STATE_TO_LABEL[nextCard.state],
    lastReview: nextCard.last_review ? nextCard.last_review.toISOString() : null,
    scheduledDays: nextCard.scheduled_days,
    learningSteps: nextCard.learning_steps,
  }
}

export function emptyReviewSchedule(itemId: string, now: Date = new Date()): ReviewSchedule {
  const card: Card = createEmptyCard(now)
  return {
    itemId,
    dueAt: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    reps: card.reps,
    lapses: card.lapses,
    state: STATE_TO_LABEL[card.state],
    lastReview: null,
    scheduledDays: card.scheduled_days,
    learningSteps: card.learning_steps,
  }
}

import { describe, it, expect } from 'vitest'
import { scheduleReview, emptyReviewSchedule } from '../src/fsrs/scheduler.js'

describe('fsrs scheduler', () => {
  it('moves state away from "new" after first review', () => {
    const fresh = emptyReviewSchedule('i1', new Date())
    const result = scheduleReview(fresh, 'good')
    expect(result.state).not.toBe('new')
    expect(result.reps).toBe(1)
    expect(result.lastReview).not.toBeNull()
  })

  it('schedules due_at strictly after now', () => {
    const now = new Date()
    const fresh = emptyReviewSchedule('i1', now)
    const result = scheduleReview(fresh, 'good', now)
    expect(new Date(result.dueAt).getTime()).toBeGreaterThan(now.getTime())
  })

  it('increments lapses on "again" once the card has left the new state', () => {
    const now = new Date()
    const fresh = emptyReviewSchedule('i1', now)
    const afterGood = scheduleReview(fresh, 'good', now)
    const fiveDaysLater = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 5)
    const stabilized = scheduleReview(afterGood, 'good', fiveDaysLater)
    const tenDaysLater = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 10)
    const afterAgain = scheduleReview(stabilized, 'again', tenDaysLater)
    // With enable_short_term: false, FSRS skips the intraday Learning/Relearning
    // micro-steps entirely — cards move straight between "new" and "review",
    // and a failed review just increments lapses within the "review" state.
    expect(afterAgain.lapses).toBeGreaterThanOrEqual(stabilized.lapses + 1)
    expect(afterAgain.state).toBe('review')
  })

  it('increases stability more for "easy" than for "hard" given the same history', () => {
    const now = new Date()
    const fresh = emptyReviewSchedule('i1', now)
    const easyPath = scheduleReview(fresh, 'easy', now)
    const hardPath = scheduleReview(fresh, 'hard', now)
    expect(easyPath.stability).toBeGreaterThan(hardPath.stability)
  })

  it('uses last_review to compute a correctly growing interval across repeated "good" ratings', () => {
    const now = new Date()
    let schedule = emptyReviewSchedule('i1', now)
    let reviewTime = now
    let previousStability = schedule.stability
    for (let i = 0; i < 3; i++) {
      schedule = scheduleReview(schedule, 'good', reviewTime)
      expect(schedule.stability).toBeGreaterThan(previousStability)
      previousStability = schedule.stability
      reviewTime = new Date(schedule.dueAt)
    }
  })
})

import assert from 'node:assert/strict'
import test from 'node:test'
import {
  recordCommandDay,
  reviewTargetForBuild,
  shouldPromptReview,
  STORE_REVIEW_URI,
  WEB_FEEDBACK_URI,
} from '../src/main/reviewPromptLogic.ts'

test('in-app review prompts after 3 distinct active days, stays dismissed once handled, and picks Store vs EXE target', () => {
  let days: string[] = []
  days = recordCommandDay(days, '2026-12-14')
  days = recordCommandDay(days, '2026-12-14')
  days = recordCommandDay(days, '2026-12-15')
  assert.equal(days.length, 2)
  assert.equal(shouldPromptReview({ activeCommandDays: days, reviewPromptStatus: 'pending', onboarded: true }), false)

  days = recordCommandDay(days, '2026-12-16')
  assert.equal(days.length, 3)
  assert.equal(shouldPromptReview({ activeCommandDays: days, reviewPromptStatus: 'pending', onboarded: true }), true)
  assert.equal(shouldPromptReview({ activeCommandDays: days, reviewPromptStatus: 'dismissed', onboarded: true }), false)
  assert.equal(shouldPromptReview({ activeCommandDays: days, reviewPromptStatus: 'submitted', onboarded: true }), false)
  assert.equal(shouldPromptReview({ activeCommandDays: days, reviewPromptStatus: 'pending', onboarded: false }), false)

  assert.equal(reviewTargetForBuild(true).url, STORE_REVIEW_URI)
  assert.equal(reviewTargetForBuild(false).url, WEB_FEEDBACK_URI)
})

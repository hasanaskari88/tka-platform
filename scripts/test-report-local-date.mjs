import assert from 'node:assert/strict'
import test from 'node:test'
import { formatLocalDateInputValue } from '../lib/reports/local-date.ts'

test('uses the local calendar date around midnight in Indonesia', () => {
  const justAfterMidnight = new Date('2026-12-27T00:15:00+07:00')
  assert.equal(formatLocalDateInputValue(justAfterMidnight), '2026-12-27')
})

test('keeps the same local date late in the evening', () => {
  const lateEvening = new Date('2026-12-27T23:55:00+07:00')
  assert.equal(formatLocalDateInputValue(lateEvening), '2026-12-27')
})

test('rejects an invalid date rather than generating an invalid input value', () => {
  assert.throws(() => formatLocalDateInputValue(new Date('invalid')), RangeError)
})

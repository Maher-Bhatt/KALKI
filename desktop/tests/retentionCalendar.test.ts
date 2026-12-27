import assert from 'node:assert/strict'
import test from 'node:test'
import { retentionEvent, utcDay, weekStart } from '../src/main/retentionCalendar.ts'

test('uses the UTC calendar for retention and weekly desktop counts', () => {
  const mondayUtc = new Date('2026-12-14T00:00:00Z')
  assert.equal(weekStart(new Date(mondayUtc.getTime() - 1)), '2026-12-07')
  assert.equal(weekStart(mondayUtc), '2026-12-14')
  assert.equal(utcDay(new Date('2026-12-14T01:00:00+05:30')), '2026-12-13')
  assert.equal(retentionEvent('2026-12-13', '2026-12-14'), 'retention_d1')
  assert.equal(retentionEvent('2026-12-07', '2026-12-14'), 'retention_d7')
  assert.equal(retentionEvent('2026-11-14', '2026-12-14'), 'retention_d30')
  assert.equal(retentionEvent('2026-12-06', '2026-12-14'), undefined)
  assert.equal(retentionEvent(undefined, '2026-12-14'), undefined)
})

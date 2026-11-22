import { expect, test } from 'vitest'
import { readAttentionScope, writeAttentionScope } from '../../../../../apps/console/src/features/schedule/attention-scope'

test('only attention is a distinct scope; anything else reads as All', () => {
  expect(readAttentionScope('attention')).toBe('attention')
  expect(readAttentionScope('all')).toBe('all')
  expect(readAttentionScope(null)).toBe('all')
  expect(readAttentionScope('overdue')).toBe('all')
})

test('All is the default and leaves the URL clean', () => {
  expect(writeAttentionScope('attention')).toBe('attention')
  expect(writeAttentionScope('all')).toBeNull()
  expect(writeAttentionScope('unknown')).toBeNull()
})

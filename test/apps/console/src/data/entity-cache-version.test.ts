import { expect, test } from 'vitest'
import { compareEntityVersions } from '../../../../../apps/console/src/data/entity-cache-version'

test.each(['+02', '+0200', '+02:00', '-04', '-0400', '-04:00', 'Z'])('orders full PostgreSQL/ISO fractions with %s offsets', offset => {
  const old = { updatedAt: `2026-11-18 12:00:00.123456${offset}` }
  const newer = { updatedAt: `2026-11-18T12:00:00.123999${offset}` }
  expect(compareEntityVersions(newer, old)).toBe(1)
  expect(compareEntityVersions(old, newer)).toBe(-1)
})

test('equivalent timezone representations compare equal without losing fractional precision', () => {
  expect(compareEntityVersions({ updatedAt: '2026-11-18 12:00:00.123456+02' }, { updatedAt: '2026-11-18T10:00:00.123456Z' })).toBe(0)
  expect(compareEntityVersions({ updatedAt: '2026-11-18T10:00:00.1234567Z' }, { updatedAt: '2026-11-18 12:00:00.123456+02' })).toBe(1)
})

test('missing and invalid versions do not invent an ordering', () => {
  expect(compareEntityVersions({ updatedAt: 'invalid' }, { updatedAt: '2026-01-01T00:00:00Z' })).toBe(0)
  expect(compareEntityVersions({}, {})).toBe(0)
})

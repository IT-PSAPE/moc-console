import { expect, test } from 'vitest'
import type { ProviderCreateAttempt } from '@moc/types/streams/provider-create-attempt'
import { matchUnconfirmedCreation } from '../../../../../apps/console/src/data/match-unconfirmed-creation'

const minutes = (count: number) => count * 60_000
const at = (time: number) => new Date(time).toISOString()
const lastRequest = Date.parse('2026-12-15T10:00:00Z')

function attemptSavedAt(createdAt: number): ProviderCreateAttempt {
  return { id: 'a', localId: 'l', provider: 'youtube', workspaceId: 'w', generation: 'g', fingerprint: 'f', notifyDestinations: [], stage: 'unconfirmed', operation: null, remoteIds: {}, message: null, revision: 3, draft: null, createdBy: 'me', createdByName: null, createdAt: at(createdAt), updatedAt: at(lastRequest) }
}

test('a creation retried days after it was saved only matches items added around its last request', () => {
  const savedDaysAgo = attemptSavedAt(lastRequest - minutes(3 * 24 * 60))
  const yesterday = { id: 'yesterday', title: 'Sunday service', createdAt: at(lastRequest - minutes(24 * 60)) }
  expect(matchUnconfirmedCreation([yesterday], savedDaysAgo, 'Sunday service')).toBeNull()
  const justNow = { id: 'just-now', title: 'Sunday service', createdAt: at(lastRequest - minutes(1)) }
  expect(matchUnconfirmedCreation([yesterday, justNow], savedDaysAgo, 'Sunday service')).toBe('just-now')
})

test('a request that hung for several minutes still finds what it made', () => {
  const hung = { id: 'hung', title: 'Sunday service', createdAt: at(lastRequest - minutes(10)) }
  expect(matchUnconfirmedCreation([hung], attemptSavedAt(lastRequest - minutes(12)), 'Sunday service')).toBe('hung')
})

import { beforeEach, describe, expect, test, vi } from 'vitest'
const mocks = vi.hoisted(() => ({ query: vi.fn(), dispatch: vi.fn() }))
vi.mock('@moc/backend/database', () => ({ queryRows: mocks.query, withActor: vi.fn() }))
vi.mock('../../../../../apps/api/server/notifications/delivery-store', () => ({ processDeliveriesForEvent: mocks.dispatch }))
import { completeDestinationReview } from '../../../../../apps/api/server/notifications/destination-review'

describe('review dispatch after commit', () => {
  beforeEach(() => { vi.clearAllMocks() })
  test('a transient dispatch exception returns the actual committed pending receipt', async () => {
    mocks.dispatch.mockRejectedValueOnce(new Error('worker unavailable'))
    mocks.query.mockResolvedValueOnce([{ status: 'pending' }])
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    try {
      expect(await completeDestinationReview({ userId: 'actor', workspaceId: 'workspace' }, { id: 'same-row', eventKey: 'event', status: 'pending', shouldDispatch: true })).toEqual({ id: 'same-row', status: 'pending' })
      expect(mocks.dispatch).toHaveBeenCalledExactlyOnceWith('event')
      expect(mocks.query.mock.calls[0][1]).toEqual(['same-row', 'workspace'])
    } finally { warning.mockRestore() }
  })
  test('a resolved sent receipt never starts a second dispatch', async () => {
    mocks.query.mockResolvedValueOnce([{ status: 'sent' }])
    expect(await completeDestinationReview({ userId: 'actor', workspaceId: 'workspace' }, { id: 'same-row', status: 'sent', shouldDispatch: false })).toEqual({ id: 'same-row', status: 'sent' })
    expect(mocks.dispatch).not.toHaveBeenCalled()
  })
})

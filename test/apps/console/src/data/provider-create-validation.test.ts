import { beforeEach, expect, test, vi } from 'vitest'
import { assertNoProviderCreateIssues, ProviderCreateValidationError, youtubeCreateIssues, zoomCreateIssues } from '../../../../../apps/console/src/utils/provider-create-validation'
import { fixture, fixtureMoc, resetProviderFixture, savedAttempt, scopedCalls, WORKSPACE_A } from './provider-workspace-fixture'

vi.doMock('../../../../../apps/console/src/lib/moc-client', () => ({ moc: fixtureMoc }))
vi.doMock('../../../../../apps/console/src/data/current-workspace', () => ({ getCurrentWorkspaceId: async () => fixture.selectedWorkspace }))
const { createStream } = await import('../../../../../apps/console/src/data/mutate-streams')
const { createZoomMeeting } = await import('../../../../../apps/console/src/data/mutate-zoom')
const { createProviderCreateAttempt } = await import('../../../../../apps/console/src/data/provider-create-attempt')
const { retryProviderCreation } = await import('../../../../../apps/console/src/data/retry-provider-creation')

const now = Date.parse('2030-01-01T10:00:00.000Z')
const later = (minutes: number) => new Date(now + minutes * 60_000).toISOString()
const valid = { title: 'Sunday service', description: 'Live', scheduledStartTime: null, tags: ['church'] }
const streamParams: Parameters<typeof createStream>[0] = {
  ...valid, privacyStatus: 'unlisted', isForKids: false, categoryId: '22', latencyPreference: 'normal', enableDvr: true, enableEmbed: true,
  enableAutoStart: false, enableAutoStop: true, playlistId: null, thumbnail: null,
}
const meetingParams: Parameters<typeof createZoomMeeting>[0] = {
  topic: 'Leaders sync', description: '', startTime: '2099-01-01T12:00:00.000Z', duration: 60, timezone: 'UTC',
  recurrenceType: 'none', recurrenceInterval: null, recurrenceDays: null, waitingRoom: true, muteOnEntry: true, continuousChat: false,
}
const messages = (issues: { message: string }[]) => issues.map(issue => issue.message)

beforeEach(resetProviderFixture)

test('accepts valid YouTube details, including a start-now broadcast', () => {
  expect(youtubeCreateIssues(valid, now)).toEqual([])
  expect(youtubeCreateIssues({ ...valid, scheduledStartTime: later(5) }, now)).toEqual([])
})

test.each([
  [{ title: '  ' }, 'title', 'Enter a title.'],
  [{ title: 'a'.repeat(101) }, 'title', 'Use 100 characters or fewer.'],
  [{ title: 'Fish <b>' }, 'title', 'Remove < and > from the title.'],
  [{ description: 'é'.repeat(2501) }, 'description', 'Use a shorter description.'],
  [{ description: 'a > b' }, 'description', 'Remove < and > from the description.'],
  [{ scheduledStartTime: later(0.5) }, 'scheduledStartTime', 'Choose a future start time.'],
  [{ scheduledStartTime: later(-30) }, 'scheduledStartTime', 'Choose a future start time.'],
  [{ scheduledStartTime: 'not a date' }, 'scheduledStartTime', 'Choose a valid date and time.'],
  [{ tags: ['a'.repeat(300), 'b'.repeat(250)] }, 'tags', 'Use fewer tags.'],
] as const)('rejects YouTube details %j', (change, field, message) => {
  expect(youtubeCreateIssues({ ...valid, ...change }, now)).toEqual([{ field, message }])
})

test('accepts the YouTube limits exactly', () => {
  expect(youtubeCreateIssues({ ...valid, title: 'a'.repeat(100), description: 'a'.repeat(5000), scheduledStartTime: later(1) }, now)).toEqual([])
})

test('validates Zoom topic, agenda and start time', () => {
  expect(zoomCreateIssues({ topic: 'Sync', description: '', startTime: later(10) }, now)).toEqual([])
  expect(messages(zoomCreateIssues({ topic: '', description: 'a'.repeat(2001), startTime: null }, now))).toEqual(['Enter a topic.', 'Use a shorter description.', 'Choose a start date and time.'])
  expect(messages(zoomCreateIssues({ topic: 'a'.repeat(201), description: '', startTime: later(0) }, now))).toEqual(['Use 200 characters or fewer.', 'Choose a future start time.'])
  expect(messages(zoomCreateIssues({ topic: 'Sync', description: '', startTime: 'soon' }, now))).toEqual(['Choose a valid date and time.'])
})

test('the validation error leads with its first issue and ignored fields are skipped', () => {
  const issues = youtubeCreateIssues({ ...valid, title: '', scheduledStartTime: later(-5) }, now)
  const error = new ProviderCreateValidationError(issues)
  expect(error.message).toBe('Enter a title.')
  expect(error.issues).toHaveLength(2)
  expect(() => assertNoProviderCreateIssues(issues, ['title', 'scheduledStartTime'])).not.toThrow()
  expect(() => assertNoProviderCreateIssues(issues, ['scheduledStartTime'])).toThrow('Enter a title.')
})

test('a past YouTube start time makes no save and no provider call', async () => {
  await expect(createStream({ ...streamParams, scheduledStartTime: '2020-01-01T00:00:00.000Z' }, WORKSPACE_A)).rejects.toMatchObject({ name: 'ProviderCreateValidationError', message: 'Choose a future start time.' })
  expect(scopedCalls()).toEqual([])
  expect(fixture.attempts.size).toBe(0)
})

test('a past Zoom start time makes no save and no provider call', async () => {
  await expect(createZoomMeeting({ ...meetingParams, startTime: '2020-01-01T00:00:00.000Z' }, WORKSPACE_A)).rejects.toMatchObject({ name: 'ProviderCreateValidationError' })
  expect(scopedCalls()).toEqual([])
  expect(fixture.attempts.size).toBe(0)
})

test('Retry of a saved draft whose time has passed fails fast', async () => {
  fixture.youtubeRejection = { path: '/liveBroadcasts', status: 502, code: 'upstream_failed', error: 'YouTube is temporarily unavailable' }
  const soon = new Date(Date.now() + 61_000).toISOString()
  await expect(createStream({ ...streamParams, scheduledStartTime: soon, createAttempt: createProviderCreateAttempt() }, WORKSPACE_A)).rejects.toMatchObject({ name: 'ProviderCreateOutcomeError' })
  const saved = savedAttempt('youtube')!
  const calls = scopedCalls().length
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(Date.now() + 5 * 60_000)
  try { await expect(retryProviderCreation(saved)).rejects.toThrow('Choose a future start time.') } finally { vi.useRealTimers() }
  expect(scopedCalls()).toHaveLength(calls)
})

test('a half-created broadcast stays finishable after its start time passes', async () => {
  fixture.youtubeRejection = { path: '/liveStreams', status: 502, code: 'upstream_failed', error: 'YouTube is temporarily unavailable' }
  const soon = new Date(Date.now() + 61_000).toISOString()
  const attempt = createProviderCreateAttempt()
  await expect(createStream({ ...streamParams, scheduledStartTime: soon, createAttempt: attempt }, WORKSPACE_A)).rejects.toMatchObject({ name: 'ProviderCreateOutcomeError' })
  fixture.youtubeRejection = null
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(Date.now() + 5 * 60_000)
  try { await expect(createStream({ ...streamParams, scheduledStartTime: soon, createAttempt: attempt }, WORKSPACE_A)).resolves.toBeTruthy() } finally { vi.useRealTimers() }
})

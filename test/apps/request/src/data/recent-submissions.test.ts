import { beforeEach, describe, expect, test, vi } from 'vitest'
import { loadRecentSubmissions, recordRecentSubmission, removeRecentSubmission, renameRecentSubmission } from '../../../../../apps/request/src/data/recent-submissions'

function installStorage(storage: Partial<Storage>): void {
  vi.stubGlobal('window', { localStorage: storage })
}

describe('recent submissions', () => {
  let values: Map<string, string>

  beforeEach(() => {
    values = new Map()
    installStorage({ getItem: (key) => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value) } })
  })

  test('remembers newest first, keeps the first submitted date and caps the list', () => {
    recordRecentSubmission({ code: 'REQ-1', type: 'request', title: 'First', submittedAt: '2026-11-01T10:00:00.000Z' })
    recordRecentSubmission({ code: 'BKG-1', type: 'booking', title: 'Kit', submittedAt: '2026-11-02T10:00:00.000Z' })
    recordRecentSubmission({ code: 'REQ-1', type: 'request', title: 'First renamed', submittedAt: '2026-11-09T10:00:00.000Z' })
    expect(loadRecentSubmissions()).toEqual([
      { code: 'REQ-1', type: 'request', title: 'First renamed', submittedAt: '2026-11-01T10:00:00.000Z' },
      { code: 'BKG-1', type: 'booking', title: 'Kit', submittedAt: '2026-11-02T10:00:00.000Z' },
    ])
    for (let index = 0; index < 12; index += 1) recordRecentSubmission({ code: `VEN-${index}`, type: 'venue', title: `Venue ${index}` })
    expect(loadRecentSubmissions()).toHaveLength(10)
    expect(loadRecentSubmissions()[0].code).toBe('VEN-11')
  })

  test('removes and renames only remembered codes', () => {
    recordRecentSubmission({ code: 'REQ-1', type: 'request', title: 'First' })
    renameRecentSubmission('REQ-9', 'Stranger')
    renameRecentSubmission('REQ-1', 'Renamed')
    expect(loadRecentSubmissions().map((item) => item.title)).toEqual(['Renamed'])
    expect(removeRecentSubmission('REQ-1')).toEqual([])
  })

  test('ignores malformed stored values and unavailable storage', () => {
    values.set('moc-request-recent-submissions-v1', JSON.stringify([{ code: 'REQ-1' }, { code: 'REQ-2', type: 'request', title: 'Ok', submittedAt: 'x' }, 'junk']))
    expect(loadRecentSubmissions().map((item) => item.code)).toEqual(['REQ-2'])
    values.set('moc-request-recent-submissions-v1', '{not json')
    expect(loadRecentSubmissions()).toEqual([])
    installStorage({ getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } })
    expect(loadRecentSubmissions()).toEqual([])
    expect(() => recordRecentSubmission({ code: 'REQ-3', type: 'request', title: 'Never stored' })).not.toThrow()
  })
})

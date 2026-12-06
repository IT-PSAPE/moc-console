import { afterAll, beforeEach, describe, expect, test } from 'vitest'
import {
  getEmptyBookingDraft,
  clearAcceptedSubmissionDraft,
  clearSubmissionDraft,
  getEmptyRequestDraft,
  getEmptyVenueBookingDraft,
  hasMeaningfulBookingDraft,
  hasMeaningfulRequestDraft,
  hasMeaningfulVenueBookingDraft,
  loadSubmissionDraft,
  recordSubmissionRecovery,
  saveSubmissionDraft,
  startAnotherSubmissionDraft,
} from '../../../../../apps/request/src/data/submission-draft-storage'

class MemoryStorage implements Storage {
  private values = new Map<string, string>()

  get length(): number {
    return this.values.size
  }

  clear(): void {
    this.values.clear()
  }

  getItem(key: string): string | null {
    return this.values.get(key) ?? null
  }

  key(index: number): string | null {
    return Array.from(this.values.keys())[index] ?? null
  }

  removeItem(key: string): void {
    this.values.delete(key)
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value)
  }
}

const originalWindowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window')
const storage = new MemoryStorage()
const sessionStorage = new MemoryStorage()

Object.defineProperty(globalThis, 'window', {
  configurable: true,
  value: { localStorage: storage, sessionStorage },
})

beforeEach(async () => {
  storage.clear()
  sessionStorage.clear()
  for (const kind of ['request', 'booking', 'venue'] as const) await clearSubmissionDraft(kind)
})

afterAll(() => {
  if (originalWindowDescriptor) {
    Object.defineProperty(globalThis, 'window', originalWindowDescriptor)
  } else {
    Reflect.deleteProperty(globalThis, 'window')
  }
})

describe('meaningful submission drafts', () => {
  test('does not treat request defaults, automatic category selection, or whitespace as progress', () => {
    const data = { ...getEmptyRequestDraft(), category: 'production', title: '   ' }

    expect(hasMeaningfulRequestDraft(data, 'production')).toBe(false)
    expect(hasMeaningfulRequestDraft({ ...data, title: 'Sunday service' }, 'production')).toBe(true)
  })

  test('removes equipment booking progress when selections and text return to defaults', () => {
    const empty = getEmptyBookingDraft()

    expect(hasMeaningfulBookingDraft(empty)).toBe(false)
    expect(hasMeaningfulBookingDraft({ ...empty, requestedEquipment: ['Camera'] })).toBe(true)
    expect(hasMeaningfulBookingDraft({ ...empty, otherEquipment: '   ' })).toBe(false)
  })

  test('compares venue booking progress with the date initially shown to the user', () => {
    const empty = getEmptyVenueBookingDraft('2026-09-26')

    expect(hasMeaningfulVenueBookingDraft(empty, empty)).toBe(false)
    expect(hasMeaningfulVenueBookingDraft({ ...empty, venueId: 'main-hall' }, empty)).toBe(true)
    expect(hasMeaningfulVenueBookingDraft({ ...empty, bookingDate: '2026-09-27' }, empty)).toBe(true)
    expect(hasMeaningfulVenueBookingDraft({ ...empty, recurrence: { custom: false, frequency: 'day', interval: 1, weekdays: [], end: { type: 'count', count: 2 } } }, empty)).toBe(true)
  })
})

describe('submission draft storage', () => {
  test('restores request submission identity and clamps older out-of-range steps', async () => {
    const data = { ...getEmptyRequestDraft(), title: 'Sunday service' }
    const submissionId = '11111111-1111-4111-8111-111111111111'
    await saveSubmissionDraft('request', { step: 9, data, submissionId }, true)
    expect(loadSubmissionDraft('request')).toEqual({ step: 4, data, submissionId })
  })

  test.each([
    { kind: 'request' as const, step: 4, data: { ...getEmptyRequestDraft(), title: 'Sunday service' } },
    { kind: 'booking' as const, step: 3, data: { ...getEmptyBookingDraft(), title: 'Sunday kit' } },
    { kind: 'venue' as const, step: 2, data: { ...getEmptyVenueBookingDraft(), requestedBy: 'Requester' } },
  ])('$kind retains its identity in session storage and reports when both durable stores fail', async ({ kind, step, data }) => {
    const draft = { step, data, submissionId: '11111111-1111-4111-8111-111111111111' }
    const originalSet = storage.setItem
    const originalSessionSet = sessionStorage.setItem
    try {
      storage.setItem = () => { throw new DOMException('Storage blocked', 'SecurityError') }
      expect((await saveSubmissionDraft(kind, draft, true)).saved).toBe(true)
      const stored = sessionStorage.getItem(`moc-request-public-draft-${kind}-v2`)
      expect(stored).toBe(JSON.stringify(draft))
      expect(loadSubmissionDraft(kind)).toEqual(draft)
      sessionStorage.setItem = () => { throw new DOMException('Storage blocked', 'SecurityError') }
      expect((await saveSubmissionDraft(kind, draft, true)).saved).toBe(false)
    } finally {
      storage.setItem = originalSet
      sessionStorage.setItem = originalSessionSet
    }
  })

  test('stores each flow independently and clears only the flow returned to defaults', async () => {
    const requestData = { ...getEmptyRequestDraft(), title: 'Sunday service' }
    const bookingData = { ...getEmptyBookingDraft(), requestedEquipment: ['Camera'] }

    await saveSubmissionDraft('request', { step: 2, data: requestData }, true)
    await saveSubmissionDraft('booking', { step: 2, data: bookingData }, true)
    await saveSubmissionDraft('request', { step: 1, data: getEmptyRequestDraft() }, false)

    expect(loadSubmissionDraft('request')).toBeNull()
    expect(loadSubmissionDraft('booking')).toMatchObject({ step: 2, data: bookingData, canReplay: false, submissionId: expect.any(String) })
    expect(loadSubmissionDraft('venue')).toBeNull()
  })

  test('restores current request fields while discarding fields from older drafts', () => {
    const currentData = { ...getEmptyRequestDraft(), title: 'Sunday service', category: 'production' }
    storage.setItem('moc-request-public-draft-request-v2', JSON.stringify({
      step: 3,
      data: { ...currentData, priority: 'urgent' },
    }))

    const restored = loadSubmissionDraft('request')

    expect(restored).toEqual({ step: 3, data: currentData })
    expect(restored?.data).not.toHaveProperty('priority')
  })

  test('preserves unsent legacy request notes as context without restoring a notes field', async () => {
    const currentData = { ...getEmptyRequestDraft(), title: 'Sunday service', what: 'Record the service' }
    storage.setItem('moc-request-public-draft-request-v2', JSON.stringify({
      step: 2,
      data: { ...currentData, notes: 'Use the side entrance\nAsk for Craig' },
    }))

    const restored = loadSubmissionDraft('request')

    expect(restored?.data.what).toBe('Record the service\n\nUse the side entrance\nAsk for Craig')
    expect(restored?.data).not.toHaveProperty('notes')
    expect(restored).not.toBeNull()
    if (!restored) throw new Error('Expected request draft')
    await saveSubmissionDraft('request', restored, true)
    expect(loadSubmissionDraft('request')).toMatchObject(restored)
  })

  test('retains the original booking draft before removing legacy notes from the form', async () => {
    const currentData = { ...getEmptyBookingDraft(), title: 'Sunday setup', requestedEquipment: ['Camera'], requestedEquipmentQuantities: { Camera: 1 } }
    const original = JSON.stringify({ step: 2, data: { ...currentData, notes: 'Collect at the side entrance\nAsk for Craig' } })
    storage.setItem('moc-request-public-draft-booking-v2', original)

    const restored = loadSubmissionDraft('booking')

    expect(restored).toEqual({ step: 2, data: currentData })
    expect(restored?.data).not.toHaveProperty('notes')
    expect(storage.getItem('moc-request-public-draft-booking-v2-legacy')).toBe(original)
    if (!restored) throw new Error('Expected booking draft')
    await saveSubmissionDraft('booking', restored, true)
    expect(loadSubmissionDraft('booking')).toMatchObject(restored)
    expect(storage.getItem('moc-request-public-draft-booking-v2-legacy')).toBe(original)
  })

  test('retains partial date and time fields independently of the combined value', async () => {
    const request = { ...getEmptyRequestDraft(), dueDateParts: { date: '2030-10-12', time: '' } }
    const booking = { ...getEmptyBookingDraft(), checkedOutAtParts: { date: '', time: '14:30' }, expectedReturnAtParts: { date: '2030-10-12', time: '' } }
    expect(hasMeaningfulRequestDraft(request, '')).toBe(true)
    expect(hasMeaningfulBookingDraft(booking)).toBe(true)
    await saveSubmissionDraft('request', { step: 1, data: request }, true)
    await saveSubmissionDraft('booking', { step: 1, data: booking }, true)
    expect(loadSubmissionDraft('request')?.data).toEqual(request)
    expect(loadSubmissionDraft('booking')?.data).toEqual(booking)
  })

  test('a fresh draft can reuse identical contents after an explicit discard', async () => {
    const data = { ...getEmptyRequestDraft(), title: 'Same title in two distinct drafts' }
    const first = await saveSubmissionDraft('request', { step: 4, data }, true)
    await clearSubmissionDraft('request')
    const next = await saveSubmissionDraft('request', { step: 4, data }, true)

    expect(first.submissionId).toBeTruthy()
    expect(next.submissionId).toBeTruthy()
    expect(next.submissionId).not.toBe(first.submissionId)
  })

  test('clears accepted copies regardless of field order, including nested date parts', async () => {
    const key = 'moc-request-public-draft-request-v2'
    const data = { ...getEmptyRequestDraft(), title: 'Accepted draft', dueDateParts: { date: '2030-10-12', time: '14:30' } }
    const { submissionId } = await saveSubmissionDraft('request', { step: 4, data }, true)
    const reordered = { dueDateParts: { time: '14:30', date: '2030-10-12' }, ...getEmptyRequestDraft(), title: data.title }
    storage.setItem(key, JSON.stringify({ step: 4, submissionId, data: reordered }))

    await clearAcceptedSubmissionDraft('request', { step: 4, submissionId, data })

    expect(storage.getItem(key)).toBeNull()
    expect(sessionStorage.getItem(key)).toBeNull()
    expect(loadSubmissionDraft('request')).toBeNull()
  })

  test.each([true, false])('preserves a newer cross-tab draft after acceptance (same identity: %s)', async (sameIdentity) => {
    const key = 'moc-request-public-draft-request-v2'
    const data = { ...getEmptyRequestDraft(), title: 'Accepted draft' }
    const { submissionId } = await saveSubmissionDraft('request', { step: 4, data }, true)
    const newer = {
      step: 4,
      submissionId: sameIdentity ? submissionId : '22222222-2222-4222-8222-222222222222',
      data: sameIdentity ? { ...data, title: 'Newer edit' } : data,
    }
    storage.setItem(key, JSON.stringify(newer))

    await clearAcceptedSubmissionDraft('request', { step: 4, submissionId, data })

    expect(sessionStorage.getItem(key)).toBeNull()
    expect(loadSubmissionDraft('request')).toEqual(newer)
  })

  test('keeps divergent tab snapshots and never removes a foreign local draft', async () => {
    const own = { step: 1, data: { ...getEmptyRequestDraft(), title: 'Tab A title' } }
    const foreign = { step: 1, data: { ...getEmptyRequestDraft(), requestedBy: 'Tab B requester' } }
    await saveSubmissionDraft('request', own, true)
    storage.setItem('moc-request-public-draft-request-v2', JSON.stringify(foreign))
    const edited = { ...own, data: { ...own.data, who: 'Team A' } }
    expect((await saveSubmissionDraft('request', edited, true)).saved).toBe(true)
    expect(loadSubmissionDraft('request')).toMatchObject(edited)
    expect(JSON.parse(storage.getItem('moc-request-public-draft-request-v2')!)).toEqual(foreign)
    await clearSubmissionDraft('request')
    expect(loadSubmissionDraft('request')).toEqual(foreign)
  })

  test('restarts a confirmed mismatch once without changing a divergent tab draft', async () => {
    const key = 'moc-request-public-draft-request-v2'
    const data = { ...getEmptyRequestDraft(), title: 'My revised title' }
    const submissionId = '11111111-1111-4111-8111-111111111111'
    await saveSubmissionDraft('request', { step: 4, data, submissionId, canReplay: true }, true)
    expect(await startAnotherSubmissionDraft('request', submissionId)).toBe(false)

    const foreign = JSON.stringify({ step: 3, data: { ...data, title: 'Other tab’s revision' }, submissionId, canReplay: true })
    storage.setItem(key, foreign)
    const receipt = { trackingCode: 'REQ-000000000001', title: 'Earlier title' }
    await recordSubmissionRecovery('request', submissionId, receipt)
    expect(loadSubmissionDraft('request')).toEqual({ step: 4, data, submissionId, canReplay: false, recoveryReceipt: receipt })

    expect(await startAnotherSubmissionDraft('request', submissionId)).toBe(true)
    const restarted = loadSubmissionDraft('request')
    expect(restarted).toEqual({ step: 4, data, submissionId: expect.any(String), canReplay: false })
    expect(restarted?.submissionId).not.toBe(submissionId)
    expect(await startAnotherSubmissionDraft('request', submissionId)).toBe(false)
    expect(storage.getItem(key)).toBe(foreign)
  })

  test('an empty tab cannot claim a foreign draft after clearing its own defaults', async () => {
    expect(loadSubmissionDraft('request')).toBeNull()
    const foreign = { step: 1, data: { ...getEmptyRequestDraft(), title: 'Another tab' } }
    storage.setItem('moc-request-public-draft-request-v2', JSON.stringify(foreign))
    await saveSubmissionDraft('request', { step: 1, data: getEmptyRequestDraft() }, false)
    const own = { step: 1, data: { ...getEmptyRequestDraft(), requestedBy: 'This tab' } }
    await saveSubmissionDraft('request', own, true)
    expect(loadSubmissionDraft('request')).toMatchObject(own)
    expect(JSON.parse(storage.getItem('moc-request-public-draft-request-v2')!)).toEqual(foreign)
  })

  test('refuses a conflicted durable save when session storage is unavailable', async () => {
    const own = { step: 1, data: { ...getEmptyRequestDraft(), title: 'Tab A' } }
    await saveSubmissionDraft('request', own, true)
    const foreign = { ...own, data: { ...own.data, title: 'Tab B' } }
    storage.setItem('moc-request-public-draft-request-v2', JSON.stringify(foreign))
    const originalSet = sessionStorage.setItem
    sessionStorage.setItem = () => { throw new DOMException('Storage blocked', 'SecurityError') }
    try {
      expect((await saveSubmissionDraft('request', own, true)).saved).toBe(false)
      expect(JSON.parse(storage.getItem('moc-request-public-draft-request-v2')!)).toEqual(foreign)
    } finally { sessionStorage.setItem = originalSet }
  })

  test.each([
    { custom: true, frequency: 'week', interval: 1, weekdays: [], end: null },
    { custom: false, frequency: 'day', interval: 1, weekdays: [], end: null },
    { custom: true, frequency: 'day', interval: 1, weekdays: [], end: { type: 'date', date: '' } },
    { custom: true, frequency: 'week', interval: 366, weekdays: [], end: { type: 'count', count: 1 } },
  ])('restores an incomplete recurrence selection as an unfinished draft', (recurrence) => {
    const data = { ...getEmptyVenueBookingDraft('2026-09-26'), recurrence }
    storage.setItem('moc-request-public-draft-venue-v2', JSON.stringify({ step: 1, data }))
    expect(loadSubmissionDraft('venue')).toEqual({ step: 1, data })
  })

  test('rejects malformed recurrence rules instead of restoring an unusable draft', () => {
    const data = {
      ...getEmptyVenueBookingDraft('2026-09-26'),
      recurrence: { custom: true, frequency: 'week', interval: 1, weekdays: [1, 1], end: { type: 'count', count: 1 } },
    }
    storage.setItem('moc-request-public-draft-venue-v2', JSON.stringify({ step: 1, data }))

    expect(loadSubmissionDraft('venue')).toBeNull()
  })
})

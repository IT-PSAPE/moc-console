import { randomId } from '@moc/utils/random-id'
import { canonicalJson } from '@moc/utils/json-value'
import { withDraftLock } from './submission-draft-lock'
import { isRecord } from './submission-draft-validation'
import { parseSubmissionDraft, readSubmissionEnvelope } from './submission-draft-envelope'
import type { StoredSubmissionDraft, SubmissionDraftKind, SubmissionReceipt } from './submission-draft-envelope'

export type { StoredSubmissionDraft, SubmissionDraftKind } from './submission-draft-envelope'
export {
  getEmptyBookingDraft,
  getEmptyRequestDraft,
  getEmptyVenueBookingDraft,
  hasMeaningfulBookingDraft,
  hasMeaningfulRequestDraft,
  hasMeaningfulVenueBookingDraft,
} from './submission-draft-values'

type DraftStore = 'sessionStorage' | 'localStorage'
type DraftPersistence = { saved: boolean; submissionId?: string }

const STORAGE_KEYS: Record<SubmissionDraftKind, string> = {
  request: 'moc-request-public-draft-request-v2',
  booking: 'moc-request-public-draft-booking-v2',
  venue: 'moc-request-public-draft-venue-v2',
}

const memoryDrafts = new Map<SubmissionDraftKind, string>()
const localBaselines = new Map<SubmissionDraftKind, string | null>()
const legacyDrafts = new Map<SubmissionDraftKind, StoredSubmissionDraft<SubmissionDraftKind>>()

function read(store: DraftStore, key: string): string | null {
  try { return window[store].getItem(key) } catch { return null }
}

function write(store: DraftStore, key: string, raw: string): boolean {
  try { window[store].setItem(key, raw); return true } catch { return false }
}

function remove(store: DraftStore, key: string): boolean {
  try { window[store].removeItem(key); return true } catch { return false }
}

function readOwnDraft(kind: SubmissionDraftKind): string | null {
  return memoryDrafts.get(kind) ?? read('sessionStorage', STORAGE_KEYS[kind])
}

export function loadSubmissionDraft<K extends SubmissionDraftKind>(kind: K): StoredSubmissionDraft<K> | null {
  const key = STORAGE_KEYS[kind]
  const session = readOwnDraft(kind)
  const local = read('localStorage', key)
  if (!localBaselines.has(kind) || session === null) localBaselines.set(kind, local)

  const raw = session ?? local
  const draft = parseSubmissionDraft(kind, raw)
  if (draft && !draft.submissionId) legacyDrafts.set(kind, draft)

  if (kind === 'booking' && raw) {
    const storedData = readSubmissionEnvelope(raw)?.data
    if (isRecord(storedData) && typeof storedData.notes === 'string' && storedData.notes.trim()) {
      write('localStorage', `${key}-legacy`, raw)
    }
  }
  return draft
}

function resolveLegacyIdentity(kind: SubmissionDraftKind, legacy: StoredSubmissionDraft<SubmissionDraftKind>): string {
  // An open tab can still hold the same old envelope after another tab has
  // edited or cleared its shared copy. Only legacy envelopes use this mapping.
  const source = new TextEncoder().encode(canonicalJson([legacy.step, legacy.data]))
  // FNV-1a 128 keeps the former draft contents out of the migration key.
  let hash = 0x6c62272e07bb014262b821756295c58dn
  for (const byte of source) hash = BigInt.asUintN(128, (hash ^ BigInt(byte)) * 0x1000000000000000000013bn)
  const key = `${STORAGE_KEYS[kind]}-identity-${hash.toString(16)}`
  const stored = read('localStorage', key)
  if (stored) return stored
  const id = randomId()
  write('localStorage', key, id)
  return id
}

function writeDraft(kind: SubmissionDraftKind, raw: string, local: string | null): boolean {
  const key = STORAGE_KEYS[kind]
  const sessionSaved = write('sessionStorage', key, raw)
  if (localBaselines.has(kind) && local !== localBaselines.get(kind) && local !== raw) return sessionSaved
  const localSaved = write('localStorage', key, raw)
  if (localSaved) localBaselines.set(kind, raw)
  return sessionSaved || localSaved
}

export function saveSubmissionDraft<K extends SubmissionDraftKind>(kind: K, draft: StoredSubmissionDraft<K>, hasMeaningfulChanges: boolean): Promise<DraftPersistence> {
  return withDraftLock(STORAGE_KEYS[kind], () => {
    if (!hasMeaningfulChanges) {
      discardDraft(kind)
      return { saved: true }
    }

    const local = read('localStorage', STORAGE_KEYS[kind])
    const own = parseSubmissionDraft(kind, readOwnDraft(kind))
    const legacy = legacyDrafts.get(kind)
    const existingId = draft.submissionId ?? own?.submissionId
    let submissionId = existingId
    if (!submissionId && typeof globalThis.crypto?.getRandomValues === 'function') {
      submissionId = legacy ? resolveLegacyIdentity(kind, legacy) : randomId()
    }
    const recoveryReceipt = own?.submissionId === submissionId ? own?.recoveryReceipt : undefined
    const canReplay = recoveryReceipt ? false : draft.canReplay ?? (existingId ? own?.canReplay : false)
    const raw = JSON.stringify({ ...draft, submissionId, canReplay, recoveryReceipt })
    memoryDrafts.set(kind, raw)
    legacyDrafts.delete(kind)
    return { saved: writeDraft(kind, raw, local), submissionId }
  })
}

export function recordSubmissionRecovery(kind: SubmissionDraftKind, submissionId: string, recoveryReceipt: SubmissionReceipt): Promise<void> {
  return withDraftLock(STORAGE_KEYS[kind], () => {
    const own = parseSubmissionDraft(kind, readOwnDraft(kind))
    if (own?.submissionId !== submissionId) return
    const raw = JSON.stringify({ ...own, canReplay: false, recoveryReceipt })
    memoryDrafts.set(kind, raw)
    writeDraft(kind, raw, read('localStorage', STORAGE_KEYS[kind]))
  })
}

export function startAnotherSubmissionDraft(kind: SubmissionDraftKind, submissionId: string): Promise<boolean> {
  return withDraftLock(STORAGE_KEYS[kind], () => {
    const local = read('localStorage', STORAGE_KEYS[kind])
    const draft = parseSubmissionDraft(kind, readOwnDraft(kind) ?? local)
    if (draft?.submissionId !== submissionId || !draft.recoveryReceipt || !globalThis.crypto?.getRandomValues) return false

    const raw = JSON.stringify({ step: draft.step, data: draft.data, submissionId: randomId(), canReplay: false })
    if (!writeDraft(kind, raw, local)) return false
    memoryDrafts.set(kind, raw)
    return true
  })
}

function discardDraft(kind: SubmissionDraftKind): void {
  const key = STORAGE_KEYS[kind]
  memoryDrafts.delete(kind)
  legacyDrafts.delete(kind)
  remove('sessionStorage', key)
  const local = read('localStorage', key)
  if (local === null || !localBaselines.has(kind) || local === localBaselines.get(kind)) {
    remove('localStorage', key)
    localBaselines.set(kind, null)
    if (kind === 'request') remove('localStorage', 'moc-request-public-draft-v1')
  }
}

export function clearSubmissionDraft(kind: SubmissionDraftKind): Promise<void> {
  return withDraftLock(STORAGE_KEYS[kind], () => discardDraft(kind))
}

export function clearAcceptedSubmissionDraft<K extends SubmissionDraftKind>(kind: K, accepted: StoredSubmissionDraft<K>): Promise<void> {
  if (!accepted.submissionId) return Promise.resolve()
  const expected = canonicalJson(accepted.data)
  function matches(raw: string | null): boolean {
    const stored = parseSubmissionDraft(kind, raw)
    return !!stored && stored.submissionId === accepted.submissionId && canonicalJson(stored.data) === expected
  }

  return withDraftLock(STORAGE_KEYS[kind], () => {
    const key = STORAGE_KEYS[kind]
    if (matches(memoryDrafts.get(kind) ?? null)) memoryDrafts.delete(kind)
    if (matches(read('sessionStorage', key))) remove('sessionStorage', key)
    if (matches(read('localStorage', key)) && remove('localStorage', key)) {
      localBaselines.set(kind, null)
      if (kind === 'request') remove('localStorage', 'moc-request-public-draft-v1')
    }
  })
}

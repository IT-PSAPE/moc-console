import { afterEach, expect, it, vi } from 'vitest'
import { createScheduledMessageDraft } from '@/features/scheduled-messages/scheduled-message-drafts'
import { clearScheduledMessageAttempt, readScheduledMessageAttempt, saveScheduledMessageAttempt } from '@/features/scheduled-messages/scheduled-message-draft-storage'

afterEach(() => vi.unstubAllGlobals())

it('restores the same reviewed identity after a reload, isolates owners and clears only confirmed attempts', () => {
    const entries = new Map<string,string>()
    vi.stubGlobal('window', { sessionStorage: { getItem: (key:string) => entries.get(key) ?? null, setItem: (key:string,value:string) => entries.set(key,value), removeItem: (key:string) => entries.delete(key) } })
    const draft = { ...createScheduledMessageDraft('UTC'), body: 'Reviewed message' }
    saveScheduledMessageAttempt('editor:workspace',draft)
    expect(readScheduledMessageAttempt('editor:workspace')).toEqual(draft)
    expect(readScheduledMessageAttempt('other:workspace')).toBeNull()
    clearScheduledMessageAttempt('editor:workspace')
    expect(readScheduledMessageAttempt('editor:workspace')).toBeNull()
    expect(createScheduledMessageDraft('UTC').idempotencyKey).not.toBe(draft.idempotencyKey)
})

it('blocks sending before a reviewed identity can be stored', () => {
    vi.stubGlobal('window', { sessionStorage: { setItem: () => { throw new Error('Blocked') } } })
    expect(() => saveScheduledMessageAttempt('editor:workspace',createScheduledMessageDraft('UTC'))).toThrow('Allow session storage')
})

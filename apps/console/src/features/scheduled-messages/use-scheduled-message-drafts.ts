import { useCallback, useState } from 'react'
import { useAuth } from '@/lib/auth-context'
import { clearScheduledMessageAttempt, readScheduledMessageAttempt, saveScheduledMessageAttempt } from './scheduled-message-draft-storage'
import { DEFAULT_TIMEZONE } from '@moc/notifications'
import { createScheduledMessageDraft, initializeScheduledMessageDraft, resetScheduledMessageDraft, selectScheduledMessageDraft, updateScheduledMessageDraft, type ScheduledMessageDraft, type ScheduledMessageDraftCache } from './scheduled-message-drafts'

export function useScheduledMessageDrafts(workspaceId: string | null) {
    const { user } = useAuth()
    const owner = user?.id && workspaceId ? `${user.id}:${workspaceId}` : null
    const [cache, setCache] = useState<ScheduledMessageDraftCache>(() => new Map())
    const [fallbackDraft] = useState(() => createScheduledMessageDraft(DEFAULT_TIMEZONE))
    const draft = selectScheduledMessageDraft(cache, owner, fallbackDraft)

    const initialize = useCallback((timezone: string): void => {
        if (!owner) return
        setCache(current => {
            if (current.has(owner)) return current
            const saved = readScheduledMessageAttempt(owner)
            return saved ? new Map(current).set(owner, saved) : initializeScheduledMessageDraft(current, owner, timezone)
        })
    }, [owner])

    const updateDraft = useCallback((update: (draft: ScheduledMessageDraft) => ScheduledMessageDraft): void => {
        if (!owner) return
        setCache(current => updateScheduledMessageDraft(current, owner, fallbackDraft, update))
    }, [fallbackDraft, owner])

    const resetDraft = useCallback((timezone: string): void => {
        if (!owner) return
        clearScheduledMessageAttempt(owner)
        setCache(current => resetScheduledMessageDraft(current, owner, fallbackDraft, timezone))
    }, [fallbackDraft, owner])

    function persist(): void {
        if (!owner) throw new Error('Select a workspace before sending')
        saveScheduledMessageAttempt(owner, draft)
    }

    return {
        draft,
        isInitialized: Boolean(owner && cache.has(owner)),
        actions: { initialize, update: updateDraft, reset: resetDraft, persist },
    }
}

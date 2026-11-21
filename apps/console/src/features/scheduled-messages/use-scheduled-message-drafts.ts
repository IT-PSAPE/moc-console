import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/lib/auth-context'
import { clearScheduledMessageAttempt, persistScheduledMessageDraft, readScheduledMessageAttempt, saveScheduledMessageAttempt } from './scheduled-message-draft-storage'
import { DEFAULT_TIMEZONE } from '@moc/notifications'
import { createScheduledMessageDraft, initializeScheduledMessageDraft, resetScheduledMessageDraft, scheduledMessageDraftHasContent, selectScheduledMessageDraft, updateScheduledMessageDraft, type ScheduledMessageDraft, type ScheduledMessageDraftCache } from './scheduled-message-drafts'

export function useScheduledMessageDrafts(workspaceId: string | null) {
    const { user } = useAuth()
    const owner = user?.id && workspaceId ? `${user.id}:${workspaceId}` : null
    const [cache, setCache] = useState<ScheduledMessageDraftCache>(() => new Map())
    const [fallbackDraft] = useState(() => createScheduledMessageDraft(DEFAULT_TIMEZONE))
    const draft = selectScheduledMessageDraft(cache, owner, fallbackDraft)
    const isInitialized = Boolean(owner && cache.has(owner))
    const hasContent = scheduledMessageDraftHasContent(draft)

    useEffect(() => {
        if (!owner || !isInitialized) return
        if (hasContent) persistScheduledMessageDraft(owner, draft)
        else clearScheduledMessageAttempt(owner)
    }, [draft, hasContent, isInitialized, owner])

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

    const replace = useCallback((next: ScheduledMessageDraft): void => {
        if (!owner) return
        setCache(current => new Map(current).set(owner, next))
    }, [owner])

    function persist(): void {
        if (!owner) throw new Error('Select a workspace before sending')
        saveScheduledMessageAttempt(owner, draft)
    }

    return {
        draft,
        hasContent,
        isInitialized,
        actions: { initialize, update: updateDraft, replace, reset: resetDraft, persist },
    }
}

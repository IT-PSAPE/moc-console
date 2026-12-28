import { useCallback, useEffect, useRef, useState } from 'react'
import type { ScheduledSnapshot } from '@moc/notifications'
import { useFeedback } from '@moc/ui/components/feedback/feedback-provider'
import { getCurrentWorkspaceGeneration } from '@/data/current-workspace'
import { mutateScheduledMessage } from './services/scheduled-message-service'
import { scheduledMutationSuccessTitle } from './scheduled-message-toast'
import { getErrorMessage } from '@moc/utils/get-error-message'

type MutationOptions = { workspaceId: string | null; timezone: string; apply: (snapshot: ScheduledSnapshot) => void }

/** Runs one scheduled-message mutation at a time and reports its outcome with a toast. */
export function useScheduledMessageMutation({ workspaceId, timezone, apply }: MutationOptions) {
    const { toast } = useFeedback()
    const [busy, setBusy] = useState(false)
    const mutating = useRef<object | null>(null)

    useEffect(() => () => { mutating.current = null; setBusy(false) }, [workspaceId])

    const mutate = useCallback(async (op: string, data: unknown): Promise<boolean> => {
        if (!workspaceId || mutating.current) return false
        const mutation = {}
        const generation = getCurrentWorkspaceGeneration()
        function isCurrent(): boolean { return mutating.current === mutation && generation === getCurrentWorkspaceGeneration() }
        mutating.current = mutation
        setBusy(true)
        try {
            const next = await mutateScheduledMessage(workspaceId, op, data)
            if (!isCurrent()) return false
            apply(next)
            toast({ title: scheduledMutationSuccessTitle(op, data, timezone), variant: 'success' })
            return true
        } catch (reason) {
            if (isCurrent()) toast({ title: "Couldn't complete action", description: getErrorMessage(reason, 'Operation failed'), variant: 'error' })
            return false
        } finally {
            if (mutating.current === mutation) {
                mutating.current = null
                setBusy(false)
            }
        }
    }, [apply, timezone, toast, workspaceId])

    return { busy, mutate }
}

import type { Request } from '@moc/types/requests'
import { ActionRow } from '@moc/ui/components/display/action-row'
import { Badge } from '@moc/ui/components/display/badge'
import { AssigneePreview } from '@/features/assignees/assignee-preview'
import { useRequestAssigneeSummaries } from './request-assignee-index-context'
import { useRequestAttention } from './use-request-attention'

export function RequestRowActions({ request }: { request: Request }) {
    const attention = useRequestAttention(request)
    const assignees = useRequestAssigneeSummaries(request.id)
    if (!attention && assignees.length === 0) return null

    return (
        <ActionRow.Action className="gap-2 @max-[25rem]/action-row:flex-col @max-[25rem]/action-row:items-end">
            <AssigneePreview assignees={assignees} max={3} size="xs" />
            {attention && <Badge color="red" label={attention.label} className="@max-[25rem]/action-row:order-first" />}
        </ActionRow.Action>
    )
}

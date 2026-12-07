import type { Request } from '@moc/types/requests'
import { ActionRow } from '@moc/ui/components/display/action-row'
import { AssigneePreview } from '@/features/assignees/assignee-preview'
import { useRequestAssigneeSummaries } from './request-assignee-index-context'

export function RequestRowActions({ request }: { request: Request }) {
    const assignees = useRequestAssigneeSummaries(request.id)
    if (assignees.length === 0) return null

    return (
        <ActionRow.Action>
            <AssigneePreview assignees={assignees} max={3} size="xs" />
        </ActionRow.Action>
    )
}

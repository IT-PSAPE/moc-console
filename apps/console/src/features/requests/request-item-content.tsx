import { Calendar, Tag as Label } from '@moc/ui/icons'
import { Badge } from '@moc/ui/components/display/badge'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import type { Request } from '@moc/types/requests'
import { getCategoryLabel } from '@moc/types/requests'
import { formatDateTime } from '@moc/utils/date-format'
import { AssigneeAvatars } from '@/features/assignees/assignee-avatars'
import { useRequestAssigneeSummaries } from './request-assignee-index-context'
import { useRequestAttention } from './use-request-attention'

export function RequestItemContent({ request }: { request: Request }) {
    const attention = useRequestAttention(request)
    const assignees = useRequestAssigneeSummaries(request.id)

    return (
        <ListItemCard.Root>
            <ListItemCard.Content>
                <ListItemCard.Title>{request.title}</ListItemCard.Title>
                <ListItemCard.Subtitle>{request.what}</ListItemCard.Subtitle>
            </ListItemCard.Content>
            <ListItemCard.Trailing>
                {attention && <Badge color="red" label={attention.label} />}
                <ListItemCard.Meta>
                    <ListItemCard.MetaItem icon={<Label />}>{getCategoryLabel(request.category, request.categoryName)}</ListItemCard.MetaItem>
                    {request.dueDate && (
                        <ListItemCard.MetaItem icon={<Calendar />}>
                            {formatDateTime(request.dueDate)}
                        </ListItemCard.MetaItem>
                    )}
                </ListItemCard.Meta>
                {assignees.length > 0 && <AssigneeAvatars assignees={assignees} max={3} size="xs" />}
            </ListItemCard.Trailing>
        </ListItemCard.Root>
    )
}

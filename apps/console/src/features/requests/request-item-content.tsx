import { Calendar, Tag as Label } from '@moc/ui/icons'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import type { Request } from '@moc/types/requests'
import { getCategoryLabel } from '@moc/types/requests'
import { formatDateOrDateTime } from '@moc/utils/date-format'
import { useRequestIssue } from './use-request-issue'

// The status is the group or column around the row, so the row carries the
// category and due date, plus an issue marker when the request is overdue.
export function RequestItemContent({ request }: { request: Request }) {
    const issue = useRequestIssue(request)

    return (
        <ListItemCard.Root>
            <ListItemCard.Content>
                <ListItemCard.TitleRow>
                    <ListItemCard.Title>{request.title}</ListItemCard.Title>
                    {issue && <ListItemCard.Issue label={issue} />}
                </ListItemCard.TitleRow>
                <ListItemCard.Meta>
                    <ListItemCard.MetaItem icon={<Label />}>{getCategoryLabel(request.category, request.categoryName)}</ListItemCard.MetaItem>
                    {request.dueDate && <ListItemCard.MetaItem icon={<Calendar />}>{formatDateOrDateTime(request.dueDate)}</ListItemCard.MetaItem>}
                </ListItemCard.Meta>
            </ListItemCard.Content>
        </ListItemCard.Root>
    )
}

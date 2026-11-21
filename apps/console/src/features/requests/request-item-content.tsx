import { Calendar, Tag as Label } from '@moc/ui/icons'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import type { Request } from '@moc/types/requests'
import { getCategoryLabel } from '@moc/types/requests'
import { formatDateTime } from '@moc/utils/date-format'

export function RequestItemContent({ request }: { request: Request }) {
    return (
        <ListItemCard.Root>
            <ListItemCard.Content>
                <ListItemCard.Title>{request.title}</ListItemCard.Title>
                <ListItemCard.Subtitle>{request.what}</ListItemCard.Subtitle>
            </ListItemCard.Content>
            <ListItemCard.Trailing>
                <ListItemCard.Meta>
                    <ListItemCard.MetaItem icon={<Label />}>{getCategoryLabel(request.category, request.categoryName)}</ListItemCard.MetaItem>
                    {request.dueDate && (
                        <ListItemCard.MetaItem icon={<Calendar />}>
                            {formatDateTime(request.dueDate)}
                        </ListItemCard.MetaItem>
                    )}
                </ListItemCard.Meta>
            </ListItemCard.Trailing>
        </ListItemCard.Root>
    )
}

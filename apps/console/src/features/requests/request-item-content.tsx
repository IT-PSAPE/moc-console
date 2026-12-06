import { Calendar, Tag as Label } from '@moc/ui/icons'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import type { Request } from '@moc/types/requests'
import { getCategoryLabel } from '@moc/types/requests'
import { formatDateOrDateTime } from '@moc/utils/date-format'

export function RequestItemContent({ request }: { request: Request }) {
    return (
        <ListItemCard.Root>
            <ListItemCard.Content>
                <ListItemCard.Title wrap>{request.title}</ListItemCard.Title>
                <ListItemCard.Meta className="@min-[30rem]/row:grid @min-[30rem]/row:grid-cols-[9rem_minmax(0,1fr)] @min-[30rem]/row:items-start">
                    <ListItemCard.MetaItem wrap icon={<Label />}>{getCategoryLabel(request.category, request.categoryName)}</ListItemCard.MetaItem>
                    {request.dueDate && (
                        <ListItemCard.MetaItem wrap icon={<Calendar />}>
                            {formatDateOrDateTime(request.dueDate)}
                        </ListItemCard.MetaItem>
                    )}
                </ListItemCard.Meta>
            </ListItemCard.Content>
        </ListItemCard.Root>
    )
}

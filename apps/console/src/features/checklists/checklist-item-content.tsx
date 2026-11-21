import { Calendar } from '@moc/ui/icons'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import type { Checklist } from '@moc/types/checklists'
import { formatDate } from '@moc/utils/date-format'

export function ChecklistItemContent({ checklist }: { checklist: Checklist }) {
    return (
        <ListItemCard.Root>
            <ListItemCard.Content>
                <ListItemCard.Title>{checklist.name}</ListItemCard.Title>
                {checklist.description && <ListItemCard.Subtitle>{checklist.description}</ListItemCard.Subtitle>}
            </ListItemCard.Content>
            {checklist.scheduledAt ? (
                <ListItemCard.Trailing>
                    <ListItemCard.Meta>
                        <ListItemCard.MetaItem icon={<Calendar />}>{formatDate(checklist.scheduledAt)}</ListItemCard.MetaItem>
                    </ListItemCard.Meta>
                </ListItemCard.Trailing>
            ) : null}
        </ListItemCard.Root>
    )
}

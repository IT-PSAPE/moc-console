import { Calendar, ListChecks } from '@moc/ui/icons'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import type { Checklist } from '@moc/types/checklists'
import { formatDate } from '@moc/utils/date-format'
import { getChecklistCounts } from './checklist-helpers'

export function ChecklistItemContent({ checklist }: { checklist: Checklist }) {
    const counts = getChecklistCounts(checklist)
    const showProgress = checklist.kind === 'instance' && counts.total > 0
    return (
        <ListItemCard.Root>
            <ListItemCard.Content>
                <ListItemCard.Title>{checklist.name}</ListItemCard.Title>
                {checklist.description && <ListItemCard.Subtitle>{checklist.description}</ListItemCard.Subtitle>}
            </ListItemCard.Content>
            {showProgress || checklist.scheduledAt ? (
                <ListItemCard.Trailing>
                    <ListItemCard.Meta>
                        {showProgress ? <ListItemCard.MetaItem icon={<ListChecks />}>{counts.checked}/{counts.total}</ListItemCard.MetaItem> : null}
                        {checklist.scheduledAt ? <ListItemCard.MetaItem icon={<Calendar />}>{formatDate(checklist.scheduledAt)}</ListItemCard.MetaItem> : null}
                    </ListItemCard.Meta>
                </ListItemCard.Trailing>
            ) : null}
        </ListItemCard.Root>
    )
}

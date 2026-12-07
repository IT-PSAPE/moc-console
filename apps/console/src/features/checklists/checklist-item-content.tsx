import { Calendar, ListChecks } from '@moc/ui/icons'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import type { Checklist } from '@moc/types/checklists'
import { formatDate } from '@moc/utils/date-format'
import { getChecklistCounts } from './checklist-helpers'

// Name, then when it is scheduled and how far along it is. The description
// lives in the detail view.
export function ChecklistItemContent({ checklist }: { checklist: Checklist }) {
    const counts = getChecklistCounts(checklist)
    const showProgress = checklist.kind === 'instance' && counts.total > 0
    return (
        <ListItemCard.Root>
            <ListItemCard.Content>
                <ListItemCard.Title>{checklist.name}</ListItemCard.Title>
                {showProgress || checklist.scheduledAt ? (
                    <ListItemCard.Meta>
                        {checklist.scheduledAt ? <ListItemCard.MetaItem icon={<Calendar />}>{formatDate(checklist.scheduledAt)}</ListItemCard.MetaItem> : null}
                        {showProgress ? <ListItemCard.MetaItem icon={<ListChecks />}>{counts.checked}/{counts.total}</ListItemCard.MetaItem> : null}
                    </ListItemCard.Meta>
                ) : null}
            </ListItemCard.Content>
        </ListItemCard.Root>
    )
}

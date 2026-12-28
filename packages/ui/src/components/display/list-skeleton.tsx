import { Skeleton } from '../feedback/skeleton'
import { GroupedList } from './grouped-list'
import { ListItemCard } from './list-item-card'

type ListSkeletonProps = { label: string; rowCount?: number }

function renderRow(_: unknown, index: number) {
    return (
        <ListItemCard.Root key={index}>
            <ListItemCard.Content className="gap-1.5">
                <Skeleton className="h-3.5 w-2/3 max-w-80" />
                <ListItemCard.Meta>
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="h-3 w-32" />
                </ListItemCard.Meta>
            </ListItemCard.Content>
        </ListItemCard.Root>
    )
}

/** Placeholder for one group of a grouped list. `label` is the single loading announcement for the region. */
export function ListSkeleton({ label, rowCount = 6 }: ListSkeletonProps) {
    return (
        <div role="status" aria-label={label} aria-busy="true">
            <GroupedList.Group>
                <GroupedList.Header><Skeleton className="h-3 w-28" /></GroupedList.Header>
                <GroupedList.Content>{Array.from({ length: rowCount }, renderRow)}</GroupedList.Content>
            </GroupedList.Group>
        </div>
    )
}

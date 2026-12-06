import { GroupedList } from '@moc/ui/components/display/grouped-list'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import { Skeleton } from '@moc/ui/components/feedback/skeleton'
import type { ReactElement } from 'react'

type ScheduleAgendaSkeletonProps = { label: string; rowCount: number }

function renderSkeletonRow(index: number): ReactElement {
  return <ListItemCard.Root key={index} className="flex-nowrap items-start py-2.5">
    <ListItemCard.Leading><Skeleton className="size-4" /></ListItemCard.Leading>
    <ListItemCard.Content className="basis-0">
      <ListItemCard.Title className="flex items-baseline gap-2"><Skeleton className="h-3.5 w-2/3" /><Skeleton className="h-3 w-12" /></ListItemCard.Title>
      <ListItemCard.Subtitle><Skeleton className="h-3 w-5/6" /></ListItemCard.Subtitle>
    </ListItemCard.Content>
  </ListItemCard.Root>
}

function getSkeletonRows(rowCount: number): ReactElement[] {
  const rows = [];
  for (let index = 0; index < rowCount; index += 1) rows.push(renderSkeletonRow(index));
  return rows;
}

export function ScheduleAgendaSkeleton({ label, rowCount }: ScheduleAgendaSkeletonProps) {
  const rows = getSkeletonRows(rowCount);
  return <div role="status" aria-label={label} aria-busy="true" className="py-3">
    <GroupedList>
      <GroupedList.Group aria-label="Loading agenda group">
        <GroupedList.Header><Skeleton className="h-3 w-28" /></GroupedList.Header>
        <GroupedList.Content>{rows}</GroupedList.Content>
      </GroupedList.Group>
    </GroupedList>
  </div>;
}

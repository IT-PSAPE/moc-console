import { Label } from '@moc/ui/components/display/text'
import { RetryNotification } from '@moc/ui/components/feedback/retry-notification'
import { Skeleton } from '@moc/ui/components/feedback/skeleton'
import { GroupedList } from '@moc/ui/components/display/grouped-list'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import { Section } from '@moc/ui/components/display/section'
import { useDetailLinkState } from '@/hooks/use-detail-return'
import { ScheduleAgendaList } from '../schedule/schedule-agenda-list'
import { useOverviewContext } from './overview-context'

function renderAgendaSkeletonRow(index: number) {
  return <ListItemCard.Root key={index} className="flex-nowrap items-start py-2.5">
    <ListItemCard.Leading><Skeleton className="size-4" /></ListItemCard.Leading>
    <ListItemCard.Content className="basis-0">
      <ListItemCard.Title className="flex items-baseline gap-2"><Skeleton className="h-3.5 w-2/3" /><Skeleton className="h-3 w-12" /></ListItemCard.Title>
      <ListItemCard.Subtitle><Skeleton className="h-3 w-5/6" /></ListItemCard.Subtitle>
    </ListItemCard.Content>
  </ListItemCard.Root>
}

export function OverviewAgendaView() {
  const { state, actions } = useOverviewContext()
  const { returnTo } = useDetailLinkState()
  const agendaSkeletonRows = [0, 1, 2].map(renderAgendaSkeletonRow)
  return <Section.Body className="gap-4">
    {state.error ? <RetryNotification title="Couldn't load some upcoming items" description={state.error.message} onRetry={actions.retryAgenda} isRetrying={state.agendaRetrying} /> : null}
    {state.loading && state.groups.length === 0 ? <div role="status" aria-label="Loading upcoming items" aria-busy="true" className="py-3">
      <GroupedList>
        <GroupedList.Group aria-label="Loading agenda group">
          <GroupedList.Header><Skeleton className="h-3 w-28" /></GroupedList.Header>
          <GroupedList.Content>{agendaSkeletonRows}</GroupedList.Content>
        </GroupedList.Group>
      </GroupedList>
    </div> : <ScheduleAgendaList groups={state.groups} returnTo={returnTo} emptyTitle={state.emptyTitle} className="overflow-visible p-0" />}
    {state.loading && state.groups.length > 0 ? <Label.xs role="status" className="px-1 text-tertiary">Loading more upcoming items…</Label.xs> : null}
  </Section.Body>
}

import { Calendar } from '@moc/ui/icons'
import { cn } from '@moc/utils/cn'
import { GroupedList } from '@moc/ui/components/display/grouped-list'
import { Label } from '@moc/ui/components/display/text'
import { EmptyState } from '@moc/ui/components/feedback/empty-state'
import { ListSkeleton } from '@moc/ui/components/display/list-skeleton'
import type { ScheduleAgendaGroup, ScheduleAgendaItem } from './schedule-agenda'
import { ScheduleEventRow } from './schedule-event-row'

type ScheduleAgendaListProps = { groups: ScheduleAgendaGroup[]; returnTo: string; emptyTitle?: string; className?: string; isLoading?: boolean }

export function ScheduleAgendaList({ groups, returnTo, emptyTitle = 'No work items', className, isLoading = false }: ScheduleAgendaListProps) {
  function renderItem(item: ScheduleAgendaItem) {
    return <ScheduleEventRow key={item.id} item={item} returnTo={returnTo} />
  }
  function renderGroup(group: ScheduleAgendaGroup) {
    return <GroupedList.Group key={group.key} aria-label={group.label}>
      <GroupedList.Header>
        {group.relativeLabel && <Label.xs className="text-brand">{group.relativeLabel}</Label.xs>}
        <h2><Label.xs className={group.tone === 'error' ? 'text-error' : undefined}>{group.label}</Label.xs></h2>
      </GroupedList.Header>
      <GroupedList.Content>{group.items.map(renderItem)}</GroupedList.Content>
    </GroupedList.Group>
  }
  function renderLoadingStatus() {
    return <Label.xs role="status" aria-busy="true" className="block px-1 py-3 text-tertiary">Loading more work items…</Label.xs>;
  }

  return <section data-page-scroller="" aria-label="Agenda" aria-description="Scrollable work list" tabIndex={0} className={cn('min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-page-gutter py-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-border-brand', className)}>
    {groups.length ? <><GroupedList>{groups.map(renderGroup)}</GroupedList>{isLoading ? renderLoadingStatus() : null}</> : isLoading ? <ListSkeleton label="Loading work items" rowCount={2} /> : <EmptyState icon={<Calendar />} title={emptyTitle} />}
  </section>
}

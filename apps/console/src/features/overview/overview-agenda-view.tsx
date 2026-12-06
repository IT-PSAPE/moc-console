import { Label } from '@moc/ui/components/display/text'
import { RetryNotification } from '@moc/ui/components/feedback/retry-notification'
import { Section } from '@moc/ui/components/display/section'
import { useDetailLinkState } from '@/hooks/use-detail-return'
import { ScheduleAgendaSkeleton } from '../schedule/schedule-agenda-skeleton'
import { ScheduleAgendaList } from '../schedule/schedule-agenda-list'
import { useOverviewContext } from './overview-context'

export function OverviewAgendaView() {
  const { state, actions } = useOverviewContext()
  const { returnTo } = useDetailLinkState()
  return <Section.Body className="gap-4">
    {state.error ? <RetryNotification title="Couldn't load some upcoming items" description={state.error.message} onRetry={actions.retryAgenda} isRetrying={state.agendaRetrying} /> : null}
    {state.loading && state.groups.length === 0 ? <ScheduleAgendaSkeleton label="Loading upcoming items" rowCount={3} /> : <ScheduleAgendaList groups={state.groups} returnTo={returnTo} emptyTitle={state.emptyTitle} className="overflow-visible p-0" />}
    {state.loading && state.groups.length > 0 ? <Label.xs role="status" className="px-1 text-tertiary">Loading more upcoming items…</Label.xs> : null}
  </Section.Body>
}

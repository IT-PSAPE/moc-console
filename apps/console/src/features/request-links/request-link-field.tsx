import { cn } from "@moc/utils/cn"
import { useDetailLinkState } from "@/hooks/use-detail-return"
import type { RequestLinkedKind } from "@/data/request-links"
import { routes } from "@/screens/console-routes"
import { File as Page } from '@moc/ui/icons'
import { LinkedRecordRow } from "@moc/ui/components/display/linked-record-row"
import { MetaRow } from "@moc/ui/components/display/meta-row"
import { Paragraph } from "@moc/ui/components/display/text"
import { Skeleton } from "@moc/ui/components/feedback/skeleton"
import { RecordPicker } from "@moc/ui/components/form/record-picker"
import { Link } from "react-router-dom"
import { useRequestLink } from "./use-request-link"
import { RequestLinkFeedback } from "./request-link-feedback"

type RequestLinkFieldProps = { kind: RequestLinkedKind; id: string; className?: string }

export function RequestLinkField({ kind, id, className }: RequestLinkFieldProps) {
  const linkState = useDetailLinkState()
  const { state, actions, meta } = useRequestLink(kind, id)

  function renderValue() {
    if (state.requestId) return <LinkedRecordRow label={state.label} render={<Link state={linkState} to={`/${routes.requests}/${state.requestId}`} />} onRemove={meta.canUpdate ? actions.unlink : undefined} disabled={state.isDisabled} />
    if (meta.canUpdate || state.isLoading || state.loadError) return <RecordPicker label="Origin request" placeholder="Link a request…" options={state.options} value={state.requestId} onSelect={actions.select} disabled={!meta.canUpdate || state.isDisabled || !state.options.length} style="ghost" size="sm" />
    return state.hasData ? <Paragraph.sm className="text-tertiary">Not linked</Paragraph.sm> : null
  }

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <MetaRow icon={<Page />} label="Request" aria-busy={state.isLoading || undefined}>
        {state.isLoading && !state.hasData ? <>
          <span className="sr-only" role="status">Loading linked request</span>
          <Skeleton className="h-4 w-36" />
        </> : renderValue()}
      </MetaRow>
      <RequestLinkFeedback loadError={state.loadError} notice={state.notice} isFetching={state.isFetching} onRetry={actions.retry} />
    </div>
  )
}

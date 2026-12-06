import { useDetailLinkState } from "@/hooks/use-detail-return"
import type { Request } from "@moc/types/requests"
import { Button } from "@moc/ui/components/controls/button"
import { CreateStreamModal } from "@/features/streams/create-stream-modal"
import { CreateChecklistRunModal } from "@/features/checklists/create-checklist-run-modal"
import { useRequestWorkActions } from "./use-request-work-actions"
import type { RequestLinkedRecord } from "@/data/request-links"
import { LinkedRecordRow } from "@moc/ui/components/display/linked-record-row"
import { MetaRow } from "@moc/ui/components/display/meta-row"
import { Paragraph } from "@moc/ui/components/display/text"
import { Skeleton } from "@moc/ui/components/feedback/skeleton"
import { RecordPicker } from "@moc/ui/components/form/record-picker"
import { Dropdown } from "@moc/ui/components/overlays/dropdown"
import { Link as LinkIcon, Plus } from '@moc/ui/icons'
import { Link } from "react-router-dom"
import { useRequestLinkedRecords } from "./use-request-linked-records"
import { RequestLinkFeedback } from "./request-link-feedback"

type RequestLinkedRecordsProps = { request: Request; enabled?: boolean }

export function RequestLinkedRecords({ request, enabled = true }: RequestLinkedRecordsProps) {
  const linkState = useDetailLinkState()
  const { state, actions, meta } = useRequestLinkedRecords(request.id, enabled)
  const creation = useRequestWorkActions({ request, enabled, refreshRecords: actions.retry })
  const showPicker = state.isLoading || meta.canUpdate || (!state.hasData && Boolean(state.loadError))
  const canCreate = creation.meta.canCreate || creation.meta.canCreateStream
  const isInitialLoading = state.isLoading && !state.hasData
  function renderRecord(record: RequestLinkedRecord) {
    function handleUnlink() {
      actions.unlink(record)
    }
    return (
      <LinkedRecordRow key={record.key} label={record.label} detail={record.kind === "checklist" ? record.detail : undefined} render={<Link state={linkState} to={record.href} />} onRemove={meta.canUpdate ? handleUnlink : undefined} disabled={state.isDisabled} />
    )
  }

  return (
    <>
      <MetaRow icon={<LinkIcon />} label="Linked work" aria-busy={state.isLoading || undefined}>
        <div className="flex min-w-0 flex-col gap-1">
          {isInitialLoading ? <>
            <span className="sr-only" role="status">Loading linked work</span>
            <Skeleton className="h-4 w-32" />
          </> : <>
            {state.records.map(renderRecord)}
            {state.hasData && !state.records.length && !meta.canUpdate && <Paragraph.sm className="text-tertiary">Not linked</Paragraph.sm>}
            {(showPicker || state.hasData && canCreate) && (
              <div className="flex min-w-0 items-center gap-1">
                {showPicker && <div className="min-w-0 flex-1"><RecordPicker label="Link existing work" placeholder={!state.hasData || state.options.length ? "Link work" : "None to link"} options={state.options} value={null} onSelect={actions.link} disabled={!meta.canUpdate || state.isDisabled || !state.options.length} style="ghost" size="sm" /></div>}
                {canCreate && (
                  <Dropdown placement="bottom">
                    <Dropdown.Trigger><Button.Icon aria-label="Create linked work" size="sm" variant="ghost" icon={<Plus />} disabled={!state.hasData} /></Dropdown.Trigger>
                    <Dropdown.Panel>
                      {creation.meta.canCreate && <Dropdown.Item onSelect={creation.actions.openChecklist}>Create checklist</Dropdown.Item>}
                      {creation.meta.canCreateStream && <Dropdown.Item onSelect={creation.actions.openStream}>Create stream or meeting</Dropdown.Item>}
                    </Dropdown.Panel>
                  </Dropdown>
                )}
              </div>
            )}
          </>}
        </div>
      </MetaRow>
      <RequestLinkFeedback loadError={state.loadError} notice={state.notice} isFetching={state.isFetching} onRetry={actions.retry} />
      <CreateChecklistRunModal key={request.id} open={enabled && creation.state.checklistOpen} onOpenChange={creation.actions.setChecklistOpen} template={null} templateSelection={creation.templateSelection} onSubmit={creation.actions.createChecklist} initialName={request.title} />
      {creation.state.streamOpen && <CreateStreamModal open={creation.state.streamOpen} onOpenChange={creation.actions.setStreamOpen} youtubeAvailable={creation.meta.youtubeAvailable} zoomAvailable={creation.meta.zoomAvailable} youtubePreset={creation.meta.youtubePreset} onCreateYouTube={creation.actions.createYouTube} onCreateZoom={creation.actions.createZoom} initialTitle={request.title} initialScheduledAt={request.dueDate} />}
    </>
  )
}

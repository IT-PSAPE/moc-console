import { useUnsavedNavigationGuard } from "@/hooks/use-unsaved-navigation-guard"
import { useDetailReturn } from "@/hooks/use-detail-return"
import { RequestLinkedRecords } from "@/features/request-links/request-linked-records"
import { useRef } from "react"
import { Link } from "react-router-dom"
import { Archive, UploadSimple as UploadSquare, DotsThreeVertical as MoreVert, FloppyDisk, Trash, ArrowCounterClockwise as UndoAction } from '@moc/ui/icons'
import { ConfirmationDialog } from "@moc/ui/components/overlays/confirmation-dialog"
import { RequestAssigneeList } from "@/features/requests/request-assignee-list"
import { RequestFiveW } from "@/features/requests/request-five-w"
import { RequestFlow } from "@/features/requests/request-flow"
import { RequestMetaFields } from "@/features/requests/request-meta-fields"
import { RequestShareActions } from "@/features/requests/request-share-actions"
import { ItemDiscussionPanel } from "@/features/item-discussion/item-discussion-panel"
import { RequestTitle } from "@/features/requests/request-title"
import { UnsavedChangesDialog as UnsavedChangesModal } from "@moc/ui/components/overlays/unsaved-changes-dialog"
import { useRequestDetail } from "@/features/requests/use-request-detail"
import { TopBarActions } from "@/features/topbar"
import { routes } from "@/screens/console-routes"
import { Alert } from "@moc/ui/components/feedback/alert"
import { EditConflictFeedback } from "@moc/ui/components/feedback/edit-conflict-feedback"
import { Button } from "@moc/ui/components/controls/button"
import { Header } from "@moc/ui/components/display/header"
import { DetailPage } from "@moc/ui/components/layout/detail-page"
import { Page } from "@moc/ui/components/layout/page"
import { Dropdown } from "@moc/ui/components/overlays/dropdown"
import { useIsLandscape } from "@moc/ui/hooks/use-is-landscape"
import type { Request } from "@moc/types/requests"

type RequestDetailContentProps = {
  request: Request
  syncRequest: (request: Request) => void
}

export function RequestDetailContent({ request, syncRequest }: RequestDetailContentProps) {
  const back = useDetailReturn(`/${routes.requests}`, "Back to requests")
  const isPhone = useIsLandscape()
  const shareTargetRef = useRef<HTMLDivElement | null>(null)
  const detail = useRequestDetail({ request, syncRequest })
  const { store } = detail
  const saveRef = useRef<HTMLButtonElement>(null)
  const backRef = useRef<HTMLAnchorElement>(null)
  const guard = useUnsavedNavigationGuard({ isDirty: store.state.isDirty, save: detail.actions.handleSave, discard: detail.actions.discard })
  const actions = detail.actions
  const canManageRequest = detail.meta.canEdit || detail.meta.canDelete
  const menuLabel = canManageRequest ? "More request actions" : "Share request"
  const editActions = store.state.isDirty && (
    <>
      <Button variant="ghost" icon={<UndoAction />} onClick={actions.discard} disabled={store.state.isSaving}>Discard</Button>
      {detail.meta.canUpdate && <Button icon={<FloppyDisk />} ref={saveRef} onClick={actions.handleSave} disabled={store.state.isSaving || store.state.hasConflicts || !detail.meta.canEdit}>{store.state.isSaving ? "Saving…" : "Save"}</Button>}
    </>
  )

  function handleTitleChange(value: string) {
    store.actions.updateField("title", value)
  }

  return (
    <DetailPage>
        <DetailPage.Back render={<Link ref={backRef} to={back.href} />}>{back.label}</DetailPage.Back>
        {isPhone && editActions && (
          <Page.Actions role="group" aria-label="Request changes" className="sticky top-0 z-10 justify-end border-b border-secondary bg-primary px-page-gutter py-2">
            {editActions}
          </Page.Actions>
        )}
        <RequestShareActions.Root request={store.state.draft} targetRef={shareTargetRef}>
          <TopBarActions>
            {!isPhone && editActions}
            {!isPhone && (
              <>
                <RequestShareActions.LinkButton />
                <RequestShareActions.ScreenshotButton />
                <RequestShareActions.CopyButton />
              </>
            )}
            {(isPhone || canManageRequest) && <Dropdown placement="bottom-end">
              <Dropdown.Trigger><Button.Icon aria-label={menuLabel} variant="secondary" icon={<MoreVert />} /></Dropdown.Trigger>
              <Dropdown.Panel aria-label={canManageRequest ? "Request actions" : "Share request"}>
                {isPhone && <RequestShareActions.MenuItems />}
                {isPhone && canManageRequest && <Dropdown.Separator />}
                {canManageRequest && (
                  <>
                    <Dropdown.Item disabled={!detail.meta.canEdit || store.state.isDirty} onSelect={actions.handleArchiveToggle}>
                      {request.status === "archived" ? <><UploadSquare className="size-4" />Unarchive</> : <><Archive className="size-4" />Archive</>}
                    </Dropdown.Item>
                    <Dropdown.Item disabled={!detail.meta.canDelete} onSelect={actions.openDeleteModal}><Trash className="size-4 text-error" /><span className="text-error">Delete</span></Dropdown.Item>
                  </>
                )}
              </Dropdown.Panel>
            </Dropdown>}
          </TopBarActions>

          <div ref={shareTargetRef}>
            <DetailPage.Header><Header.Lead className="gap-2"><Page.Title aria-label={store.state.draft.title || 'Untitled'} className="w-full min-w-0"><RequestTitle value={store.state.draft.title} onChange={handleTitleChange} disabled={!detail.meta.canEdit} className="w-full whitespace-normal break-words [overflow-wrap:anywhere]" /></Page.Title></Header.Lead></DetailPage.Header>
            <EditConflictFeedback {...detail.conflictFeedback} className="mx-page-gutter" focusOnResolved={store.state.isDirty ? saveRef : backRef} />
        {detail.saveError && <Alert {...detail.saveError} variant="error" className="mx-page-gutter" />}

            <DetailPage.Section>
              <RequestMetaFields request={store.state.draft} editable={detail.meta.canEdit} dueDate={detail.dueDate} onFieldChange={store.actions.updateField}>
                <RequestAssigneeList {...detail.assigneeList} />
                <RequestLinkedRecords request={request} />
              </RequestMetaFields>
            </DetailPage.Section>
            <DetailPage.Divider />
            <DetailPage.Section><RequestFiveW request={store.state.draft} /></DetailPage.Section>
            {store.state.draft.flow && <><DetailPage.Divider /><DetailPage.Section><RequestFlow request={store.state.draft} /></DetailPage.Section></>}
            <DetailPage.Divider />
            <DetailPage.Section><ItemDiscussionPanel kind="request" itemId={request.id} /></DetailPage.Section>
          </div>
        </RequestShareActions.Root>

        <UnsavedChangesModal open={guard.state.isBlocked} onSave={detail.meta.canUpdate && !store.state.hasConflicts ? guard.actions.saveAndContinue : undefined} message={store.state.hasConflicts ? "Return to the editor to resolve conflicting edits before saving." : undefined} onDiscard={guard.actions.discardAndContinue} onCancel={guard.actions.cancel} isSaving={store.state.isSaving} error={detail.saveError} />
        <ConfirmationDialog {...detail.deleteDialog} />
    </DetailPage>
  )
}

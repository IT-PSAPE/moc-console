import { ReturnLink } from "@/components/routing/return-link"
import { ChecklistAssignees } from "@/features/checklists/checklist-assignees"
import { ChecklistAddMenu } from "@/features/checklists/checklist-add-menu"
import { ItemDiscussionPanel } from "@/features/item-discussion/item-discussion-panel"
import { useDetailReturn } from "@/hooks/use-detail-return"
import { routes } from "@/screens/console-routes"
import { TopBarActions } from "@/features/topbar"
import { Button } from "@moc/ui/components/controls/button"
import { Badge } from "@moc/ui/components/display/badge"
import { Header } from "@moc/ui/components/display/header"
import { Paragraph } from "@moc/ui/components/display/text"
import { EmptyState } from "@moc/ui/components/feedback/empty-state"
import { InlineEditableText } from "@moc/ui/components/form/inline-editable-text"
import { Page } from "@moc/ui/components/layout/page"
import { DetailPage } from "@moc/ui/components/layout/detail-page"
import { ConfirmationDialog } from "@moc/ui/components/overlays/confirmation-dialog"
import { Files as MultiplePagesPlus, ListChecks as TaskList, Plus, Trash } from '@moc/ui/icons'
import { useChecklistDetail } from "./use-checklist-detail"
import { ChecklistEditorContent } from "@/features/checklists/checklist-editor-content"
import { ResourceLoadError } from "@/components/feedback/resource-load-error"
import { DetailLoading } from "@/components/feedback/detail-loading"

export function ChecklistDetailScreen() {
  const back = useDetailReturn(`/${routes.checklists}`, "Back to checklists")
  const { state, actions, meta, deleteDialog } = useChecklistDetail()
  const { checklist, counts } = meta

  if (meta.isLoading && !checklist) return <DetailLoading fallbackHref={`/${routes.checklists}`} fallbackLabel="Back to checklists" />;

  if (meta.error) {
    return <Page><Page.Content width="readable"><ResourceLoadError title="Couldn't load checklist" error={meta.error} onRetry={meta.retry} /></Page.Content></Page>
  }

  if (!checklist) {
    return (
      <Page>
        <Page.Content width="readable">
          <EmptyState
            headingLevel="h1"
            icon={<TaskList />}
            title="Checklist not found"
            action={<Button.Link render={<ReturnLink to={back.href} />} variant="secondary">{back.label}</Button.Link>}
          />
        </Page.Content>
      </Page>
    )
  }

  return (
    <ChecklistAssignees.Root key={meta.activitySessionId} checklistId={checklist.kind === "instance" ? checklist.id : ""} activitySessionId={meta.activitySessionId}>
      <DetailPage>
        <DetailPage.Back render={<ReturnLink to={back.href} />}>{back.label}</DetailPage.Back>
        <TopBarActions>
          {meta.canDelete && <Button.Icon aria-label="Delete checklist" variant="danger-secondary" icon={<Trash />} onClick={actions.openDelete} />}
          {meta.canCreate && checklist.kind === "instance" && <Button.Icon aria-label="Save as checklist template" variant="secondary" icon={<MultiplePagesPlus />} onClick={actions.createTemplate} disabled={state.isCreatingTemplate} />}
          {meta.canEdit && meta.canCreate && (
            <ChecklistAddMenu onAddItem={actions.addItem} onAddSection={actions.addSection}>
              <Button.Icon aria-label="Add checklist content" variant="secondary" icon={<Plus />} />
            </ChecklistAddMenu>
          )}
        </TopBarActions>

        <DetailPage.Header>
          <Header.Lead className="w-full min-w-0 gap-2">
            <Page.Title aria-label={checklist.name || 'Untitled'} className="min-w-0 w-full whitespace-normal break-words [overflow-wrap:anywhere]">{meta.canEdit ? <InlineEditableText value={checklist.name} onSave={actions.updateName} ariaLabel="Checklist name" wrap className="title-h6 w-full" /> : checklist.name}</Page.Title>
          </Header.Lead>
        </DetailPage.Header>

        <DetailPage.Section className="flex items-center gap-3 pb-0 pt-2">
          <Badge label={`${counts.checked}/${counts.total}`} icon={<TaskList />} color={counts.checked === counts.total && counts.total > 0 ? "green" : "gray"} />
          <Paragraph.sm className="min-w-0 flex-1 text-tertiary whitespace-normal break-words [overflow-wrap:anywhere]">
            {meta.canEdit ? <InlineEditableText value={checklist.description} onSave={actions.updateDescription} ariaLabel="Checklist description" allowEmpty wrap className="paragraph-sm text-tertiary w-full" placeholder="Add description" /> : checklist.description}
          </Paragraph.sm>
          {checklist.kind === "instance" && <ChecklistAssignees.Reset checked={counts.checked} onUpdate={actions.update} />}
        </DetailPage.Section>

        <DetailPage.Section className="pb-6 pt-4">
          <ChecklistEditorContent checklist={checklist} onUpdate={actions.update} addRequest={state.addRequest} onAddRequestDismiss={actions.dismissAdd} />
        </DetailPage.Section>

        <DetailPage.Divider />
        <DetailPage.Section><ItemDiscussionPanel kind="checklist" itemId={checklist.id} /></DetailPage.Section>

        <ConfirmationDialog {...deleteDialog} />
      </DetailPage>
    </ChecklistAssignees.Root>
  )
}

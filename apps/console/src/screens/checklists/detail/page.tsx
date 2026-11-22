import { ItemDiscussionPanel } from "@/features/item-discussion/item-discussion-panel"
import { useDetailReturn } from "@/hooks/use-detail-return"
import { Link } from "react-router-dom"
import { routes } from "@/screens/console-routes"
import { TopBarActions } from "@/features/topbar"
import { Button } from "@moc/ui/components/controls/button"
import { Badge } from "@moc/ui/components/display/badge"
import { Card } from "@moc/ui/components/display/card"
import { Header } from "@moc/ui/components/display/header"
import { Label, Paragraph } from "@moc/ui/components/display/text"
import { EmptyState } from "@moc/ui/components/feedback/empty-state"
import { InlineEditableText } from "@moc/ui/components/form/inline-editable-text"
import { Page } from "@moc/ui/components/layout/page"
import { DetailPage } from "@moc/ui/components/layout/detail-page"
import { ConfirmationDialog } from "@moc/ui/components/overlays/confirmation-dialog"
import { Dropdown } from "@moc/ui/components/overlays/dropdown"
import { Files as MultiplePagesPlus, FolderPlus, ListChecks as TaskList, Plus, PlusSquare, Trash } from '@moc/ui/icons'
import { useChecklistDetail } from "./use-checklist-detail"
import { ChecklistEditorContent } from "@/features/checklists/checklist-editor-content"
import { RequestLinkField } from "@/features/request-links/request-link-field"
import { ResourceLoadError } from "@/components/feedback/resource-load-error"
import { DetailLoading } from "@/components/feedback/detail-loading"
import { ChecklistSaveError } from "@/features/checklists/checklist-save-error"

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
            action={<Button.Link render={<Link to={back.href} />} variant="secondary">{back.label}</Button.Link>}
          />
        </Page.Content>
      </Page>
    )
  }

  return (
    <DetailPage>
        <DetailPage.Back render={<Link to={back.href} />}>{back.label}</DetailPage.Back>
        <TopBarActions>
          {meta.canDelete && <Button.Icon aria-label="Delete checklist" variant="danger-secondary" icon={<Trash />} onClick={actions.openDelete} />}
          {meta.canCreate && checklist.kind === "instance" && <Button.Icon aria-label="Save as checklist template" variant="secondary" icon={<MultiplePagesPlus />} onClick={actions.createTemplate} disabled={state.isCreatingTemplate} />}
          {meta.canEdit && meta.canCreate && <Dropdown placement="bottom">
            <Dropdown.Trigger>
              <Button.Icon aria-label="Add checklist content" variant="secondary" icon={<Plus />} />
            </Dropdown.Trigger>
            <Dropdown.Panel>
              <Dropdown.Item onSelect={actions.addItem}><PlusSquare className="size-4" />Item</Dropdown.Item>
              <Dropdown.Item onSelect={actions.addSection}><FolderPlus className="size-4" />Section</Dropdown.Item>
            </Dropdown.Panel>
          </Dropdown>}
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
        </DetailPage.Section>

        {checklist.kind === "instance" && (
          <DetailPage.Section className="pb-0 pt-4">
            <RequestLinkField kind="checklist" id={checklist.id} />
          </DetailPage.Section>
        )}

        <DetailPage.Divider className="my-6" />

        <DetailPage.Section className="pb-8">
          <ChecklistSaveError checklistId={checklist.id} />
          <Label.sm className="block pb-3 text-primary">Items</Label.sm>
          <Card className="px-5 landscape:px-2">
            <ChecklistEditorContent checklist={checklist} onUpdate={actions.update} addRequest={state.addRequest} onAddRequestDismiss={actions.dismissAdd} />
          </Card>
        </DetailPage.Section>

        <DetailPage.Divider />
        <DetailPage.Section><ItemDiscussionPanel kind="checklist" itemId={checklist.id} /></DetailPage.Section>

        <ConfirmationDialog {...deleteDialog} />
    </DetailPage>
  )
}

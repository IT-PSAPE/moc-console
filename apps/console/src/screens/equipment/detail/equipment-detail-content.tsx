import { DetailEditActions } from "@/features/detail-edit-actions"
import { ReturnLink } from "@/components/routing/return-link"
import { ItemDiscussionPanel } from "@/features/item-discussion/item-discussion-panel"
import { useDetailReturn } from "@/hooks/use-detail-return"
import { useCallback, useRef } from "react"
import { useNavigate } from "react-router-dom"
import { ConfirmationDialog } from "@moc/ui/components/overlays/confirmation-dialog"
import { EquipmentBookingsSection } from "@/features/equipment/equipment-bookings-section"
import { EquipmentPropertiesSection } from "@/features/equipment/equipment-properties-section"
import { EquipmentQrSection } from "@/features/equipment/equipment-qr-section"
import { EquipmentThumbnail } from "@/features/equipment/equipment-thumbnail"
import { useEquipmentEditor } from "@/features/equipment/use-equipment-editor"
import { UnsavedChangesDialog as UnsavedChangesModal } from "@moc/ui/components/overlays/unsaved-changes-dialog"
import { TopBarActions } from "@/features/topbar"
import { useUnsavedNavigationGuard } from "@/hooks/use-unsaved-navigation-guard"
import { routes } from "@/screens/console-routes"
import { Alert } from "@moc/ui/components/feedback/alert"
import { EditConflictFeedback } from "@moc/ui/components/feedback/edit-conflict-feedback"
import { Button } from "@moc/ui/components/controls/button"
import { Header } from "@moc/ui/components/display/header"
import { Paragraph } from "@moc/ui/components/display/text"
import { DetailPage } from "@moc/ui/components/layout/detail-page"
import { Page } from "@moc/ui/components/layout/page"
import type { Equipment } from "@moc/types/equipment"
import { Trash } from '@moc/ui/icons'

export function EquipmentDetailContent({ equipment }: { equipment: Equipment }) {
  const back = useDetailReturn(`/${routes.equipment}`, "Back to equipment")
  const navigate = useNavigate()
  const handleDeleted = useCallback(() => navigate("/equipment"), [navigate])
  const editor = useEquipmentEditor(equipment, handleDeleted)
  const { store } = editor
  const saveRef = useRef<HTMLButtonElement>(null)
  const backRef = useRef<HTMLAnchorElement>(null)
  const guard = useUnsavedNavigationGuard({ isDirty: store.state.isDirty, save: editor.actions.save, discard: editor.actions.discard })
  const draft = store.state.draft

  return (
    <DetailPage>
        <DetailPage.Back render={<ReturnLink ref={backRef} to={back.href} />}>{back.label}</DetailPage.Back>
        <TopBarActions>
          {editor.meta.canDelete && <Button.Icon aria-label="Delete equipment" variant="danger-secondary" icon={<Trash />} onClick={editor.actions.openDelete} />}
        </TopBarActions>

        <DetailPage.Header>
          <Header.Lead className="flex-row items-center gap-3">
            <EquipmentThumbnail equipment={draft} size="lg" />
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <Page.Title className="min-w-0 whitespace-normal">{draft.name}</Page.Title>
              <Paragraph.sm className="text-tertiary">{draft.serialNumber}</Paragraph.sm>
            </div>
          </Header.Lead>
        </DetailPage.Header>

        <EditConflictFeedback {...editor.state.conflictFeedback} className="mx-page-gutter" focusOnResolved={store.state.isDirty ? saveRef : backRef} />
        {editor.state.saveError && <Alert {...editor.state.saveError} variant="error" className="mx-page-gutter" />}

        <DetailPage.Section><EquipmentPropertiesSection draft={draft} onUpdateField={store.actions.updateField} disabled={!editor.meta.canEdit} /></DetailPage.Section>
        <DetailPage.Divider />
        <DetailPage.Section><EquipmentBookingsSection equipmentId={equipment.id} /></DetailPage.Section>
        <DetailPage.Divider />
        <DetailPage.Section><EquipmentQrSection equipment={draft} /></DetailPage.Section>
        <DetailPage.Divider />
        <DetailPage.Section><ItemDiscussionPanel kind="equipment" itemId={equipment.id} /></DetailPage.Section>

        {store.state.isDirty && <DetailEditActions label="Unsaved equipment changes" canSave={!store.state.hasConflicts && editor.meta.canEdit} isSaving={store.state.isSaving} onDiscard={editor.actions.discard} onSave={editor.actions.save} saveRef={saveRef} />}
        <UnsavedChangesModal open={guard.state.isBlocked} onSave={editor.meta.canUpdate && !store.state.hasConflicts ? guard.actions.saveAndContinue : undefined} message={store.state.hasConflicts ? "Return to the editor to resolve conflicting edits before saving." : undefined} onDiscard={guard.actions.discardAndContinue} onCancel={guard.actions.cancel} isSaving={store.state.isSaving} error={editor.state.saveError} />
        <ConfirmationDialog {...editor.deleteDialog} />
    </DetailPage>
  )
}

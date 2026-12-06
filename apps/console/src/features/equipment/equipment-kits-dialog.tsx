import { BOOKABLE_EQUIPMENT } from '@moc/types/equipment'
import { Button } from '@moc/ui/components/controls/button'
import { Label, Paragraph } from '@moc/ui/components/display/text'
import { FormField } from '@moc/ui/components/form/form-field'
import { FormLabel } from '@moc/ui/components/form/form-label'
import { Input } from '@moc/ui/components/form/input'
import { Select } from '@moc/ui/components/form/select'
import { ConfirmationDialog } from '@moc/ui/components/overlays/confirmation-dialog'
import { Modal } from '@moc/ui/components/overlays/modal'
import { Notification } from '@moc/ui/components/feedback/notification'
import { ResourceLoadError } from '@/components/feedback/resource-load-error'
import { useEquipmentKits } from './use-equipment-kits'

export function EquipmentKitsDialog({ workspaceId }: { workspaceId: string }) {
  const { state, actions, meta } = useEquipmentKits(workspaceId)

  function renderKit(kit: { label: string; value: string }) {
    return <Select.Item key={kit.value} value={kit.value}>{kit.label}</Select.Item>
  }

  function renderQuantity(label: string) {
    return (
      <label key={label} className="grid grid-cols-[minmax(0,1fr)_4.5rem] items-center gap-3">
        <Label.sm>{label}</Label.sm>
        <Input aria-label={`${label} quantity`} name={label} type="number" inputMode="numeric" min={0} max={99} step={1} placeholder="0"
          value={state.editor?.values[label] ?? ''} disabled={!state.canSave || state.submitting} onChange={actions.changeQuantity} />
      </label>
    )
  }

  return (
    <Modal open={state.open} onOpenChange={actions.changeOpen}>
      <Modal.Trigger><Button variant="secondary">Kits</Button></Modal.Trigger>
      <Modal.Portal>
        <Modal.Backdrop />
        <Modal.Positioner>
          <Modal.FullScreenPanel>
            <Modal.Header><Label.md>{state.editor ? state.editor.updatedAt ? 'Edit equipment kit' : 'New equipment kit' : 'Equipment kits'}</Label.md></Modal.Header>
            {state.editor ? (
              <Modal.Form onSubmit={actions.save}>
                {state.error ? <Notification title="Couldn't save kit" description={state.error} variant="error" /> : null}
                <Modal.Content>
                  <FormField label="Kit name" required>
                    <Input id={meta.kitNameId} aria-label="Kit name" name="kit-name" maxLength={120} value={state.editor.name}
                      disabled={!state.canSave || state.submitting} onChange={actions.changeName} />
                  </FormField>
                  <fieldset className="flex flex-col gap-2">
                    <legend className="sr-only">Kit quantities</legend>
                    <FormLabel label="Kit quantities" />
                    {BOOKABLE_EQUIPMENT.map(renderQuantity)}
                    {state.quantityError && <Paragraph.xs className="text-error" role="alert">{state.quantityError}</Paragraph.xs>}
                  </fieldset>
                </Modal.Content>
                <Modal.Footer>
                  {state.canDelete && state.editor.updatedAt && <Button id={meta.deleteTriggerId} variant="ghost" className="mr-auto" onClick={actions.confirmDelete} disabled={state.submitting}>Delete kit</Button>}
                  <Button id={meta.cancelEditorId} variant="secondary" onClick={actions.cancelEditor} disabled={state.submitting}>{state.canSave ? 'Cancel' : 'Back'}</Button>
                  {state.canSave && <Button type="submit" disabled={state.saveDisabled}>{state.submitting ? 'Saving…' : 'Save kit'}</Button>}
                </Modal.Footer>
              </Modal.Form>
            ) : (
              <>
                <Modal.Content>
                  {state.listError ? (
                    <ResourceLoadError title="Couldn't load equipment kits" error={state.listError} isRetrying={state.loading} onRetry={actions.retry} />
                  ) : state.loading || state.kitOptions.length > 0 ? (
                    <Select.Root value={null} onValueChange={actions.pickKit} items={state.kitOptions} disabled={state.kitOptions.length === 0}>
                      <Select.Trigger id={meta.kitTriggerId} aria-label="Open equipment kit" placeholder={state.kitOptions.length ? 'Open an equipment kit' : 'Loading equipment kits…'} />
                      <Select.Content>{state.kitOptions.map(renderKit)}</Select.Content>
                    </Select.Root>
                  ) : <Paragraph.sm className="text-tertiary">No equipment kits yet.</Paragraph.sm>}
                </Modal.Content>
                <Modal.Footer>
                  <Modal.Close><Button id={meta.closeId} variant="secondary">Close</Button></Modal.Close>
                  {state.canCreate && <Button id={meta.newKitId} onClick={actions.startKit}>New kit</Button>}
                </Modal.Footer>
              </>
            )}
          </Modal.FullScreenPanel>
        </Modal.Positioner>
      </Modal.Portal>
      <ConfirmationDialog open={Boolean(state.deleteKit)} onOpenChange={actions.changeDeleteOpen} onConfirm={actions.remove} finalFocus={actions.restoreDeleteFocus}
        title="Delete equipment kit?" description="This removes the kit from new equipment requests. Existing bookings keep their requested quantities."
        confirmLabel="Delete kit" errorText={state.deleteError} isConfirming={state.submitting} />
    </Modal>
  )
}

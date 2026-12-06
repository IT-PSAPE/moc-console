import { Modal } from "@moc/ui/components/overlays/modal"
import { Button } from "@moc/ui/components/controls/button"
import { Input } from "@moc/ui/components/form/input"
import { FormField } from "@moc/ui/components/form/form-field"
import { Select } from "@moc/ui/components/form/select"
import { Label } from "@moc/ui/components/display/text"
import { Alert } from "@moc/ui/components/feedback/alert"
import { Notification } from "@moc/ui/components/feedback/notification"
import type { EquipmentCategory } from "@moc/types/equipment"
import { equipmentCategoryLabel } from "@moc/types/equipment"
import { useCreateEquipmentForm } from "./use-create-equipment-form"

type CreateEquipmentModalProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreate: (equipment: { name: string; serialNumber: string; category: EquipmentCategory; location: string }, attemptId?: string) => Promise<void>
}

const allCategories: EquipmentCategory[] = ["camera", "lens", "lighting", "audio", "support", "monitor", "cable", "accessory"]
const categoryItems = allCategories.map((category) => ({ label: equipmentCategoryLabel[category], value: category }))

export function CreateEquipmentModal({ open, onOpenChange, onCreate }: CreateEquipmentModalProps) {
  const { state, actions } = useCreateEquipmentForm(open, onCreate, onOpenChange)
  const { form } = state

  return (
    <Modal open={open} onOpenChange={actions.changeOpen}>
      <Modal.Portal>
        <Modal.Backdrop />
        <Modal.Positioner>
          <Modal.FullScreenPanel className="w-full max-w-md landscape:max-w-none">
            <Modal.Header>
              <Label.md>New equipment</Label.md>
            </Modal.Header>
            <Modal.Form onSubmit={actions.submit}>
            {open && state.error && !state.error.reviewHref && !state.error.blocking ? <Notification title={state.error.title} description={state.error.description} variant="error" /> : null}
            <Modal.Content>
              <FormField label="Name" required>
                <Input
                  aria-label="Equipment name"
                  name="equipment-name"
                  autoComplete="off"
                  value={form.name}
                  disabled={state.isSubmitting}
                  onChange={actions.changeName}
                />
                {state.nameError ? <FormField.Error>{state.nameError}</FormField.Error> : null}
              </FormField>
              <FormField label="Serial number" required>
                <Input
                  aria-label="Serial number"
                  name="serial-number"
                  autoComplete="off"
                  value={form.serialNumber}
                  disabled={state.isSubmitting}
                  onChange={actions.changeSerialNumber}
                />
                {state.serialNumberError ? <FormField.Error>{state.serialNumberError}</FormField.Error> : null}
              </FormField>
              <FormField label="Category" required>
                <Select.Root name="equipment-category" items={categoryItems} value={form.category} onValueChange={actions.changeCategory} disabled={state.isSubmitting}>
                  <Select.Trigger aria-label="Equipment category" />
                  <Select.Content>{allCategories.map((category) => <Select.Item key={category} value={category}>{equipmentCategoryLabel[category]}</Select.Item>)}</Select.Content>
                </Select.Root>
              </FormField>
              <FormField label="Location" optional>
                <Input
                  aria-label="Equipment location"
                  name="equipment-location"
                  autoComplete="off"
                  value={form.location}
                  disabled={state.isSubmitting}
                  onChange={actions.changeLocation}
                />
              </FormField>
            </Modal.Content>
            <Modal.Footer feedback={state.error && (state.error.reviewHref || state.error.blocking) ? <Alert title={state.error.title} description={state.error.description} variant="error" action={state.error.reviewHref ? <Button.Link variant="secondary" size="sm" render={<a href={state.error.reviewHref} target="_blank" rel="noopener noreferrer" />}>Review saved item</Button.Link> : undefined} /> : undefined}>
              <Modal.Close>
                <Button variant="secondary">Cancel</Button>
              </Modal.Close>
              <Button type="submit" disabled={!state.canSubmit}>{state.isSubmitting ? 'Creating…' : 'Create'}</Button>
            </Modal.Footer>
            </Modal.Form>
          </Modal.FullScreenPanel>
        </Modal.Positioner>
      </Modal.Portal>
    </Modal>
  )
}

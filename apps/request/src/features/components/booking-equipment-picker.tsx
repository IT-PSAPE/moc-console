import { Button } from '@moc/ui/components/controls/button'
import { Select } from '@moc/ui/components/form/select'
import { Alert } from '@moc/ui/components/feedback/alert'
import { Label, Paragraph } from '@moc/ui/components/display/text'
import { TextArea } from '@moc/ui/components/form/text-area'
import { FormLabel } from '@moc/ui/components/form/form-label'
import { FieldError } from '@/features/components/field-error'
import { Checkbox } from '@moc/ui/components/form/checkbox'
import { BOOKABLE_EQUIPMENT, MAX_REQUESTED_EQUIPMENT_QUANTITY, type PublicEquipmentKit, type RequestedEquipmentQuantities } from '@moc/types/equipment'
import { QuantityStepper } from '@/features/components/quantity-stepper'
import { getEquipmentQuantity } from '@/features/requested-equipment'
import { useBookingEquipmentPicker } from '../hooks/use-booking-equipment-picker'
import type { StepValidationErrors } from '@/features/hooks/use-step-validation'

const OTHER_LABEL = 'Other'

type BookingEquipmentPickerProps = {
  selected: string[]
  quantities: RequestedEquipmentQuantities
  onQuantityChange: (label: string, quantity: number) => void
  otherEquipment: string
  onOtherChange: (text: string) => void
  errors: StepValidationErrors
  required?: boolean
  kits?: PublicEquipmentKit[]
  kitsError?: string | null
  retryKits?: () => void
  onApplyKit?: (kit: PublicEquipmentKit) => void
}

export function BookingEquipmentPicker({ selected, quantities, onQuantityChange, otherEquipment, onOtherChange, errors, required = true, kits, kitsError, retryKits, onApplyKit }: BookingEquipmentPickerProps) {
  const picker = useBookingEquipmentPicker({ options: BOOKABLE_EQUIPMENT, selected, otherEquipment, onOtherChange, onQuantityChange, kits, onApplyKit })

  function renderKit(kit: { label: string; value: string }) {
    return <Select.Item key={kit.value} value={kit.value}>{kit.label}</Select.Item>
  }

  function renderEquipment(label: string, index: number) {
    return (
      <QuantityStepper
        key={label}
        label={label}
        value={getEquipmentQuantity({ requestedEquipment: selected, requestedEquipmentQuantities: quantities }, label)}
        max={MAX_REQUESTED_EQUIPMENT_QUANTITY}
        onChange={picker.actions.changeQuantity}
        focusId={index === 0 ? 'booking-equipment' : undefined}
      />
    )
  }

  return (
    <fieldset aria-invalid={Boolean(errors['booking-equipment']) || undefined} aria-describedby={errors['booking-equipment'] ? 'booking-equipment-error' : undefined} className="flex flex-col gap-4">
      <legend className="sr-only">Requested equipment</legend>
      <FormLabel label="Requested equipment" required={required} />
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">{picker.state.announcement}</div>

      {picker.state.kitOptions.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <FormLabel label="Equipment kit" />
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <Select.Root value={picker.state.selectedKit} onValueChange={picker.actions.selectKit} items={picker.state.kitOptions}>
                <Select.Trigger aria-label="Equipment kit" placeholder="Choose an equipment kit" />
                <Select.Content>{picker.state.kitOptions.map(renderKit)}</Select.Content>
              </Select.Root>
            </div>
            <Button type="button" variant="secondary" disabled={!picker.state.selectedKit} onClick={picker.actions.applyKit}>Apply kit</Button>
          </div>
          <Paragraph.xs className="text-tertiary">Applying a kit updates its item quantities below. You can edit them before submitting.</Paragraph.xs>
        </div>
      )}
      {kitsError && <Alert title="Equipment kits unavailable" variant="error" description={kitsError} action={<Button type="button" variant="secondary" size="sm" onClick={retryKits}>Retry</Button>} />}
      <div className="grid grid-cols-2 gap-2 landscape:grid-cols-1">
        {picker.state.equipmentOptions.map(renderEquipment)}
        <Checkbox checked={picker.state.isOtherOpen} onChange={picker.actions.toggleOther} className="w-full rounded-lg border border-secondary px-3 py-2.5">
          <Label.sm>{OTHER_LABEL}</Label.sm>
        </Checkbox>
      </div>

      {picker.state.isOtherOpen && (
        <div className="flex flex-col gap-1.5">
          <FormLabel label="Other equipment" />
          <TextArea
            aria-label="Other equipment"
            name="other-equipment"
            aria-invalid={Boolean(errors['booking-equipment']) || undefined}
            aria-describedby={errors['booking-equipment'] ? 'booking-equipment-error' : undefined}
            placeholder="List anything else you need that isn't shown above…"
            value={otherEquipment}
            onChange={picker.actions.changeOther}
            rows={3}
          />
        </div>
      )}
      <FieldError id="booking-equipment-error" message={errors['booking-equipment']} />
    </fieldset>
  )
}

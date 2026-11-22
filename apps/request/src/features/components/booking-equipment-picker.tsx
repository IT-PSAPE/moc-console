import { Label } from '@moc/ui/components/display/text'
import { TextArea } from '@moc/ui/components/form/text-area'
import { FormLabel } from '@moc/ui/components/form/form-label'
import { FieldError } from '@/features/components/field-error'
import { Checkbox } from '@moc/ui/components/form/checkbox'
import { MAX_REQUESTED_EQUIPMENT_QUANTITY, type RequestedEquipmentQuantities } from '@moc/types/equipment'
import { QuantityStepper } from '@/features/components/quantity-stepper'
import { getEquipmentQuantity } from '@/features/requested-equipment'
import { useBookingEquipmentPicker } from '../hooks/use-booking-equipment-picker'
import type { StepValidationErrors } from '@/features/hooks/use-step-validation'

// These choices are submitted as requested equipment labels with a quantity
// rather than inventory row IDs. Inventory allocation happens after the booking request.
export const BOOKABLE_EQUIPMENT = [
  'Wireless Microphone',
  'Speaker',
  'Mixer',
  'Extension cable wheel',
  'HDMI cable (5m)',
  'Camera',
  'Wired Microphone',
  'Multi-plug',
  'Projector',
] as const

const OTHER_LABEL = 'Other'

type BookingEquipmentPickerProps = {
  selected: string[]
  quantities: RequestedEquipmentQuantities
  onQuantityChange: (label: string, quantity: number) => void
  otherEquipment: string
  onOtherChange: (text: string) => void
  errors: StepValidationErrors
  required?: boolean
}

export function BookingEquipmentPicker({ selected, quantities, onQuantityChange, otherEquipment, onOtherChange, errors, required = true }: BookingEquipmentPickerProps) {
  const picker = useBookingEquipmentPicker({ options: BOOKABLE_EQUIPMENT, selected, otherEquipment, onOtherChange, onQuantityChange })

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

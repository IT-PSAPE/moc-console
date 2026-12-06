import { Input } from '@moc/ui/components/form/input'
import { DateTimeFields } from '@moc/ui/components/form/date-time-fields'
import type { DateTimeFieldsDraftValue } from '@moc/ui/components/form/date-time-fields'
import { FormLabel } from '@moc/ui/components/form/form-label'
import { FieldError } from '@/features/components/field-error'
import type { StepValidationErrors } from '@/features/hooks/use-step-validation'
import type { BookingFormData } from '@/types/booking'
import type { ChangeEvent } from 'react'

type BookingDetailsProps = {
  data: BookingFormData
  onChange: (field: keyof BookingFormData, value: string) => void
  onCheckedOutAtPartsChange?: (parts: DateTimeFieldsDraftValue) => void
  onExpectedReturnAtPartsChange?: (parts: DateTimeFieldsDraftValue) => void
  errors: StepValidationErrors
  orderError?: string
}

export function BookingDetails({ data, onChange, onCheckedOutAtPartsChange, onExpectedReturnAtPartsChange, errors, orderError }: BookingDetailsProps) {
  function handleCheckedOutAtChange(value: string) {
    onChange('checkedOutAt', value)
  }

  function handleExpectedReturnAtChange(value: string) {
    onChange('expectedReturnAt', value)
  }

  function handleTitleChange(event: ChangeEvent<HTMLInputElement>) {
    onChange('title', event.target.value)
  }

  function handleBookedByChange(event: ChangeEvent<HTMLInputElement>) {
    onChange('bookedBy', event.target.value)
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <FormLabel label="Title" htmlFor="title" required />
        <Input id="title" aria-label="Title" aria-invalid={Boolean(errors.title) || undefined} aria-describedby={errors.title ? 'title-error' : undefined} name="title" autoComplete="off" placeholder="e.g. Sunday service setup" value={data.title} onChange={handleTitleChange} required />
        <FieldError id="title-error" message={errors.title} />
      </div>

      <div className="flex flex-col gap-1.5">
        <FormLabel label="Requested by" htmlFor="booked-by" required />
        <Input id="booked-by" aria-label="Requested by" aria-invalid={Boolean(errors['booked-by']) || undefined} aria-describedby={errors['booked-by'] ? 'booked-by-error' : undefined} name="booked-by" autoComplete="name" placeholder="Who is requesting this equipment?" value={data.bookedBy} onChange={handleBookedByChange} required />
        <FieldError id="booked-by-error" message={errors['booked-by']} />
      </div>

      <DateTimeFields
        label="Checkout"
        name="checkout"
        required
        value={data.checkedOutAt}
        draftValue={data.checkedOutAtParts}
        onDraftChange={onCheckedOutAtPartsChange}
        onChange={handleCheckedOutAtChange}
        errorText={errors['checkout-date'] ?? errors['checkout-time']}
      />

      <DateTimeFields
        label="Expected return"
        name="expected-return"
        required
        value={data.expectedReturnAt}
        draftValue={data.expectedReturnAtParts}
        onDraftChange={onExpectedReturnAtPartsChange}
        onChange={handleExpectedReturnAtChange}
        errorText={errors['expected-return-date'] ?? errors['expected-return-time'] ?? orderError}
      />
    </div>
  )
}

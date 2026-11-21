import { Calendar, Clock } from "@phosphor-icons/react"
import { MetaRow } from "@moc/ui/components/display/meta-row"
import { Paragraph } from "@moc/ui/components/display/text"
import { DateTimeFields } from "@moc/ui/components/form/date-time-fields"
import type { useBookingEditor } from "./use-booking-editor"

type BookingScheduleFieldsProps = {
  schedule: ReturnType<typeof useBookingEditor>["state"]["schedule"]
  disabled: boolean
}

export function BookingScheduleFields({ schedule, disabled }: BookingScheduleFieldsProps) {
  return (
    <>
      <MetaRow icon={<Calendar />} label="Planned checkout">
        <DateTimeFields disabled={disabled} ariaLabel="Planned checkout" name="checked-out" {...schedule.plannedCheckout} style="ghost" fieldLabels="hidden" required />
      </MetaRow>
      <MetaRow icon={<Clock />} label="Expected return">
        <DateTimeFields disabled={disabled} ariaLabel="Expected return" name="expected-return" {...schedule.expectedReturn} style="ghost" fieldLabels="hidden" required />
      </MetaRow>
      {schedule.actualCheckout && (
        <MetaRow icon={<Calendar />} label="Checked out">
          <Paragraph.sm>{schedule.actualCheckout}</Paragraph.sm>
        </MetaRow>
      )}
      <MetaRow icon={<Calendar />} label="Returned">
        <DateTimeFields disabled={disabled} ariaLabel="Returned" name="returned" {...schedule.returned} style="ghost" fieldLabels="hidden" />
      </MetaRow>
    </>
  )
}

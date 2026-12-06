import { Select } from "@moc/ui/components/form/select"
import { bookingStatusLabel } from "@moc/types/equipment"
import type { BookingStatus } from "@moc/types/equipment"

const statuses: BookingStatus[] = ["booked", "checked_out", "returned"]
const statusItems = [...statuses, "archived" as const].map((status) => ({ label: bookingStatusLabel[status], value: status }))

type BookingStatusSelectProps = {
  status: BookingStatus
  onSelectStatus: (status: BookingStatus) => void
  disabled?: boolean
  disableCheckout?: boolean
}

export function BookingStatusSelect({ status, onSelectStatus, disabled, disableCheckout }: BookingStatusSelectProps) {
  function handleChange(value: BookingStatus | null) {
    if (value) onSelectStatus(value)
  }

  function renderStatus(option: BookingStatus) {
    return <Select.Item key={option} value={option} disabled={option === "checked_out" && disableCheckout}>{bookingStatusLabel[option]}</Select.Item>
  }

  return (
    <Select.Root name="booking-status" items={statusItems} value={status} onValueChange={handleChange} disabled={disabled}>
      <Select.Trigger aria-label="Booking status" style="ghost" disabled={disabled} />
      <Select.Content>{statuses.map(renderStatus)}</Select.Content>
    </Select.Root>
  )
}

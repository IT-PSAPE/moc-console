import { Badge } from "@moc/ui/components/display/badge"
import { Button } from "@moc/ui/components/controls/button"
import { DividedList } from "@moc/ui/components/display/divided-list"
import { Section } from "@moc/ui/components/display/section"
import { Paragraph } from "@moc/ui/components/display/text"
import { Alert } from "@moc/ui/components/feedback/alert"
import { RecordPicker } from "@moc/ui/components/form/record-picker"
import { formatRequestedEquipment, listRequestedEquipment, type Booking, type BookingItem, type RequestedEquipmentItem } from "@moc/types/equipment"
import { BookingItemRow } from "./booking-item-row"
import type { BookingAllocation } from "./use-booking-allocation"

type BookingItemsSectionProps = {
  booking: Booking
  allocation: BookingAllocation
  scannedItemIds?: ReadonlySet<string>
}

export function BookingItemsSection({ booking, allocation, scannedItemIds }: BookingItemsSectionProps) {
  function requestedItem(item: RequestedEquipmentItem) {
    return <Badge key={item.label} label={formatRequestedEquipment(item)} color="gray" className="max-w-full" />
  }

  function allocatedItem(item: BookingItem) {
    return <BookingItemRow key={item.id} item={item} isScanned={scannedItemIds?.has(item.id) ?? false} canRemove={allocation.meta.canAllocate} disabled={allocation.meta.isDisabled} onRemove={allocation.actions.remove} />
  }

  return (
    <section className="space-y-3">
      {Boolean(booking.requestedEquipment?.length || booking.otherEquipment) && (
        <div className="space-y-2">
          <Section.Header size="sm" headingLevel="h2" title="Requested equipment" className="pb-0" />
          {Boolean(booking.requestedEquipment?.length) && <div className="flex flex-wrap gap-2">{listRequestedEquipment(booking.requestedEquipment, booking.requestedEquipmentQuantities).map(requestedItem)}</div>}
          {booking.otherEquipment && <Paragraph.sm className="whitespace-pre-wrap text-secondary [overflow-wrap:anywhere]">{booking.otherEquipment}</Paragraph.sm>}
        </div>
      )}
      <Section.Header size="sm" headingLevel="h2" title={`Allocated equipment (${booking.items.length})`} className="pb-0" />
      {booking.items.length > 0 ? <DividedList>{booking.items.map(allocatedItem)}</DividedList> : <Paragraph.sm className="text-tertiary">No inventory has been allocated yet.</Paragraph.sm>}
      {allocation.meta.canAllocate && (
        <RecordPicker label="Allocate equipment" placeholder={allocation.state.isLoading ? "Loading equipment…" : allocation.state.options.length ? "Choose available equipment…" : "No available equipment"} options={allocation.state.options} value={null} onSelect={allocation.actions.add} disabled={allocation.meta.isDisabled || allocation.state.isLoading || !allocation.state.options.length} />
      )}
      {allocation.state.error && <Alert title="Allocation needs attention" description={allocation.state.error} variant="error" action={<Button variant="secondary" size="sm" onClick={allocation.actions.refresh} disabled={allocation.meta.isDisabled}>Refresh</Button>} />}
      {allocation.meta.canAllocate && allocation.state.equipmentError && <Alert title="Equipment couldn't be loaded" description="Retry to load available inventory." variant="error" action={<Button variant="secondary" size="sm" onClick={allocation.actions.retry}>Retry</Button>} />}
    </section>
  )
}

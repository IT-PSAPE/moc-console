import { Badge } from "@moc/ui/components/display/badge"
import { Button } from "@moc/ui/components/controls/button"
import { DividedList } from "@moc/ui/components/display/divided-list"
import { Section } from "@moc/ui/components/display/section"
import { Label, Paragraph } from "@moc/ui/components/display/text"
import { Alert } from "@moc/ui/components/feedback/alert"
import { RecordPicker } from "@moc/ui/components/form/record-picker"
import { formatBookingShortages, getFulfillmentLabel, type Booking, type BookingFulfillmentLine, type BookingItem } from "@moc/types/equipment"
import { BookingItemRow } from "./booking-item-row"
import type { BookingAllocation } from "./use-booking-allocation"
import type { ReactNode } from "react"

type BookingItemsSectionProps = {
  booking: Booking
  allocation: BookingAllocation
  scannedItemIds?: ReadonlySet<string>
  actions?: ReactNode
}

export function BookingItemsSection({ booking, allocation, scannedItemIds, actions }: BookingItemsSectionProps) {
  const { lines, shortageCount, unavailableCount } = allocation.state.fulfillment
  const isAwaitingCheckout = booking.status === "booked"
  const missingAtHandover = formatBookingShortages(booking.handoverShortages ?? [])

  function requestedItem({ target, requested, allocated }: BookingFulfillmentLine) {
    const label = getFulfillmentLabel(target)
    const isShort = allocated < requested
    const canSubstitute = isShort && allocation.meta.canAllocate && allocation.state.substitutes.length > 0

    function substitute(itemId: string | null): void {
      if (itemId) allocation.actions.substitute(itemId, target)
    }

    return (
      <div key={target} className="flex flex-col gap-1.5 px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <Label.sm className="min-w-0 [overflow-wrap:anywhere]">{label}</Label.sm>
          {isAwaitingCheckout ? <Badge label={`${Math.min(allocated, requested)} of ${requested} allocated`} color={isShort ? "orange" : "green"} /> : <Badge label={`${requested} requested`} />}
        </div>
        {target === "" && <Paragraph.sm className="whitespace-pre-wrap text-secondary [overflow-wrap:anywhere]">{booking.otherEquipment}</Paragraph.sm>}
        {canSubstitute && <RecordPicker label={`Substitute for ${label}`} placeholder="Choose a substitute…" options={allocation.state.substitutes} value={null} onSelect={substitute} disabled={allocation.meta.isDisabled} />}
      </div>
    )
  }

  function allocatedItem(item: BookingItem) {
    return <BookingItemRow key={item.id} item={item} isScanned={scannedItemIds?.has(item.id) ?? false} canRemove={allocation.meta.canAllocate} disabled={allocation.meta.isDisabled} onRemove={allocation.actions.remove} onClearSubstitution={allocation.actions.clearSubstitution} />
  }

  return (
    <section className="space-y-3">
      {isAwaitingCheckout && (shortageCount > 0 || unavailableCount > 0 || booking.items.length === 0) && (
        <Alert variant="warning" title={shortageCount > 0 ? `${shortageCount} ${shortageCount === 1 ? "item" : "items"} still needed` : "Checkout needs equipment"}
          description={unavailableCount > 0 ? "Remove equipment under maintenance before checkout." : booking.items.length > 0
            ? "Allocate the remaining equipment, record substitutes, or confirm a partial checkout."
            : "Allocate available equipment before checkout."} />
      )}
      {missingAtHandover && <Alert variant="warning" title="Partial checkout recorded" description={`Missing at handover: ${missingAtHandover}.`} />}
      {lines.length > 0 && (
        <div className="space-y-2">
          <Section.Header size="sm" headingLevel="h2" title="Requested equipment" className="pb-0" />
          <DividedList>{lines.map(requestedItem)}</DividedList>
        </div>
      )}
      <Section.Header size="sm" headingLevel="h2" title={`Allocated equipment (${booking.items.length})`} className="pb-0" actions={actions} />
      {booking.items.length > 0 ? <DividedList>{booking.items.map(allocatedItem)}</DividedList> : <Paragraph.sm className="text-tertiary">No inventory has been allocated yet.</Paragraph.sm>}
      {allocation.meta.canAllocate && (
        <RecordPicker label="Allocate equipment" placeholder={allocation.state.isLoading ? "Loading equipment…" : allocation.state.options.length ? "Choose available equipment…" : "No available equipment"} options={allocation.state.options} value={null} onSelect={allocation.actions.add} disabled={allocation.meta.isDisabled || allocation.state.isLoading || !allocation.state.options.length} />
      )}
      {allocation.state.error && <Alert title="Allocation needs attention" description={allocation.state.error} variant="error" action={<Button variant="secondary" size="sm" onClick={allocation.actions.refresh} disabled={allocation.meta.isDisabled}>Refresh</Button>} />}
      {allocation.meta.canAllocate && allocation.state.equipmentError && <Alert title="Couldn't load equipment" description="Retry to load available inventory." variant="error" action={<Button variant="secondary" size="sm" onClick={allocation.actions.retry}>Retry</Button>} />}
    </section>
  )
}

import { Badge } from '@moc/ui/components/display/badge'
import { Label, Paragraph } from '@moc/ui/components/display/text'
import { formatRequestedEquipment, listRequestedEquipment, type RequestedEquipmentItem, type RequestedEquipmentQuantities } from '@moc/types/equipment'

type RequestedEquipmentSummaryProps = {
  requestedEquipment?: readonly string[]
  requestedEquipmentQuantities?: RequestedEquipmentQuantities
  otherEquipment?: string
}

export function RequestedEquipmentSummary({ requestedEquipment, requestedEquipmentQuantities, otherEquipment }: RequestedEquipmentSummaryProps) {
  const items = listRequestedEquipment(requestedEquipment, requestedEquipmentQuantities)

  function renderItem(item: RequestedEquipmentItem) {
    return <Badge key={item.label} label={formatRequestedEquipment(item)} color="blue" variant="outline" className="h-auto min-h-[22px] max-w-full whitespace-normal py-0.5 [&>span]:whitespace-normal" />
  }

  if (items.length === 0 && !otherEquipment) return null

  return (
    <section className="min-w-0 space-y-3 [overflow-wrap:anywhere]">
      <Label.xs className="text-tertiary uppercase tracking-wider">Requested equipment</Label.xs>
      {items.length > 0 && <div className="flex min-w-0 flex-wrap gap-1.5">{items.map(renderItem)}</div>}
      {otherEquipment && <Paragraph.sm className="min-w-0 whitespace-pre-wrap text-secondary">{otherEquipment}</Paragraph.sm>}
    </section>
  )
}

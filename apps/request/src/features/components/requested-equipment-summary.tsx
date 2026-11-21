import { Badge } from '@moc/ui/components/display/badge'
import { Label, Paragraph } from '@moc/ui/components/display/text'

type RequestedEquipmentSummaryProps = {
  requestedEquipment?: readonly string[]
  otherEquipment?: string
}

export function RequestedEquipmentSummary({ requestedEquipment, otherEquipment }: RequestedEquipmentSummaryProps) {
  function renderItem(label: string) {
    return <Badge key={label} label={label} color="blue" variant="outline" className="h-auto min-h-[22px] max-w-full whitespace-normal py-0.5 [&>span]:whitespace-normal" />
  }

  if (!requestedEquipment?.length && !otherEquipment) return null

  return (
    <section className="min-w-0 space-y-3 [overflow-wrap:anywhere]">
      <Label.xs className="text-tertiary uppercase tracking-wider">Requested equipment</Label.xs>
      {Boolean(requestedEquipment?.length) && <div className="flex min-w-0 flex-wrap gap-1.5">{requestedEquipment?.map(renderItem)}</div>}
      {otherEquipment && <Paragraph.sm className="min-w-0 whitespace-pre-wrap text-secondary">{otherEquipment}</Paragraph.sm>}
    </section>
  )
}

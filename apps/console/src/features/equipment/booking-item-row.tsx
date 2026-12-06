import { useDetailLinkState } from "@/hooks/use-detail-return"
import { Link } from "react-router-dom"
import { Badge } from "@moc/ui/components/display/badge"
import { Button } from "@moc/ui/components/controls/button"
import { InteractiveSurface } from "@moc/ui/components/controls/interactive-surface"
import { ListItemCard } from "@moc/ui/components/display/list-item-card"
import { equipmentCategoryLabel, getFulfillmentLabel, type BookingItem } from "@moc/types/equipment"
import { CaretRight, Cube, X } from "@moc/ui/icons"

type BookingItemRowProps = {
  item: BookingItem
  isScanned: boolean
  canRemove: boolean
  disabled: boolean
  onRemove: (equipmentId: string) => void
  onClearSubstitution: (itemId: string) => void
}

export function BookingItemRow({ item, isScanned, canRemove, disabled, onRemove, onClearSubstitution }: BookingItemRowProps) {
  const linkState = useDetailLinkState()

  function remove(): void {
    onRemove(item.equipmentId)
  }

  function clearSubstitution(): void { onClearSubstitution(item.id) }

  return (
    <div>
      <ListItemCard.Root className="flex-nowrap gap-0 p-0 landscape:p-0">
        <InteractiveSurface.CardLink className="min-w-0 flex-1" render={<Link to={`/equipment/${item.equipmentId}`} state={linkState} />} aria-label={item.equipmentName}>
          <ListItemCard.Root>
            <ListItemCard.Leading>{item.equipmentThumbnail ? <img src={item.equipmentThumbnail} alt="" className="size-full object-cover" /> : <Cube />}</ListItemCard.Leading>
            <ListItemCard.Content>
              <ListItemCard.Title>{item.equipmentName}</ListItemCard.Title>
              <ListItemCard.Subtitle className={item.serialNumber ? "font-mono" : undefined}>{item.serialNumber ?? equipmentCategoryLabel[item.equipmentCategory]}</ListItemCard.Subtitle>
            </ListItemCard.Content>
            <ListItemCard.Trailing className="@max-[36rem]/row:basis-auto">
              {isScanned && <Badge color="green" label="Scanned" />}
              <CaretRight className="size-4 shrink-0 text-quaternary" aria-hidden="true" />
            </ListItemCard.Trailing>
          </ListItemCard.Root>
        </InteractiveSurface.CardLink>
        {canRemove && <Button.Icon className="mr-3" aria-label={`Remove ${item.equipmentName} from booking`} icon={<X />} variant="ghost" onClick={remove} disabled={disabled} />}
      </ListItemCard.Root>
      {(item.substitution != null || item.unavailableForCheckout) && (
        <div className="flex flex-wrap items-center gap-1 px-3 pb-2">
          {item.unavailableForCheckout && <Badge color="orange" label="Maintenance" />}
          {item.substitution != null && <Badge className="max-w-full" color="blue" label={`Substitute for ${getFulfillmentLabel(item.substitution)}`} />}
          {item.substitution != null && canRemove && <Button variant="ghost" size="sm" onClick={clearSubstitution} disabled={disabled}>Clear substitution</Button>}
        </div>
      )}
    </div>
  )
}

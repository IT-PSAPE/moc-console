import { useDetailLinkState } from "@/hooks/use-detail-return"
import { Link } from "react-router-dom"
import { Button } from "@moc/ui/components/controls/button"
import { InteractiveSurface } from "@moc/ui/components/controls/interactive-surface"
import { ListItemCard } from "@moc/ui/components/display/list-item-card"
import { equipmentCategoryLabel, getFulfillmentLabel, type BookingItem } from "@moc/types/equipment"
import { ArrowsClockwise, CaretRight, CheckCircle, Tag, X } from "@moc/ui/icons"

type BookingItemRowProps = {
  item: BookingItem
  isScanned: boolean
  canRemove: boolean
  disabled: boolean
  onRemove: (equipmentId: string) => void
  onClearSubstitution: (itemId: string) => void
}

const maintenanceIssue = "In maintenance · can't be checked out"

export function BookingItemRow({ item, isScanned, canRemove, disabled, onRemove, onClearSubstitution }: BookingItemRowProps) {
  const linkState = useDetailLinkState()
  const linkLabel = item.unavailableForCheckout ? `${item.equipmentName}, ${maintenanceIssue}` : item.equipmentName

  function remove(): void {
    onRemove(item.equipmentId)
  }

  function clearSubstitution(): void { onClearSubstitution(item.id) }

  return (
    <div>
      <ListItemCard.Root className="flex-nowrap gap-0 p-0 landscape:p-0">
        <InteractiveSurface.CardLink className="min-w-0 flex-1" render={<Link to={`/equipment/${item.equipmentId}`} state={linkState} />} aria-label={linkLabel}>
          <ListItemCard.Root>
            <ListItemCard.Content>
              <ListItemCard.TitleRow>
                <ListItemCard.Title>{item.equipmentName}</ListItemCard.Title>
                {item.unavailableForCheckout && <ListItemCard.Issue label={maintenanceIssue} tone="warning" />}
              </ListItemCard.TitleRow>
              <ListItemCard.Meta>
                <ListItemCard.MetaItem icon={<Tag />}>{equipmentCategoryLabel[item.equipmentCategory]}</ListItemCard.MetaItem>
                {item.substitution != null && <ListItemCard.MetaItem icon={<ArrowsClockwise />}>{`Substitute for ${getFulfillmentLabel(item.substitution)}`}</ListItemCard.MetaItem>}
                {isScanned && <ListItemCard.MetaItem icon={<CheckCircle />} className="text-success">Scanned</ListItemCard.MetaItem>}
              </ListItemCard.Meta>
            </ListItemCard.Content>
            <ListItemCard.Trailing className="@max-[36rem]/row:basis-auto">
              <CaretRight className="size-4 shrink-0 text-quaternary" aria-hidden="true" />
            </ListItemCard.Trailing>
          </ListItemCard.Root>
        </InteractiveSurface.CardLink>
        {canRemove && <Button.Icon className="mr-3" aria-label={`Remove ${item.equipmentName} from booking`} icon={<X />} variant="ghost" onClick={remove} disabled={disabled} />}
      </ListItemCard.Root>
      {item.substitution != null && canRemove && (
        <div className="px-3 pb-2">
          <Button variant="ghost" size="sm" onClick={clearSubstitution} disabled={disabled}>Clear substitution</Button>
        </div>
      )}
    </div>
  )
}

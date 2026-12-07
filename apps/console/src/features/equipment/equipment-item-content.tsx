import { MapPin, Tag as Label } from '@moc/ui/icons'
import { ListItemCard } from '@moc/ui/components/display/list-item-card'
import { equipmentCategoryLabel, type Equipment } from '@moc/types/equipment'

// The status lives in the group or column around the row; the row only says
// what the item is and where it is kept.
export function EquipmentItemContent({ equipment }: { equipment: Equipment }) {
    return (
        <ListItemCard.Root>
            <ListItemCard.Content>
                <ListItemCard.Title>{equipment.name}</ListItemCard.Title>
                <ListItemCard.Meta>
                    <ListItemCard.MetaItem icon={<Label />}>{equipmentCategoryLabel[equipment.category]}</ListItemCard.MetaItem>
                    <ListItemCard.MetaItem icon={<MapPin />}>{equipment.location}</ListItemCard.MetaItem>
                </ListItemCard.Meta>
            </ListItemCard.Content>
        </ListItemCard.Root>
    )
}

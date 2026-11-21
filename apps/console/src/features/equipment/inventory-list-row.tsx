import { memo } from 'react'
import type { Equipment } from '@moc/types/equipment'
import { ResponsiveDetailAction } from '@/features/responsive-detail-action'
import { routes } from '@/screens/console-routes'
import { EquipmentItemContent } from './equipment-item-content'

type InventoryListRowProps = { equipment: Equipment; onSelect: (value: Equipment) => void }

/** A list row that only re-renders when its own record changes, not when another record is selected. */
export const InventoryListRow = memo(function InventoryListRow({ equipment, onSelect }: InventoryListRowProps) {
    function handleSelect() {
        onSelect(equipment)
    }

    return (
        <ResponsiveDetailAction.Card mobileHref={`/${routes.equipment}/${equipment.id}`} onActivate={handleSelect}>
            <EquipmentItemContent equipment={equipment} />
        </ResponsiveDetailAction.Card>
    )
})

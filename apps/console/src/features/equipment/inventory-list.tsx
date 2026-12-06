import { GroupedList } from "@moc/ui/components/display/grouped-list";
import { Indicator } from "@moc/ui/components/display/indicator";
import { Label } from "@moc/ui/components/display/text";
import { equipmentStatusGroup } from "@moc/types/equipment/constants";
import type { Equipment } from "@moc/types/equipment";
import { InventoryListRow } from "./inventory-list-row";

export function InventoryListView({ equipment, onSelect }: { equipment: Equipment[]; onSelect: (equipment: Equipment) => void }) {
    function renderEquipment(item: Equipment) {
        return <InventoryListRow key={item.id} equipment={item} onSelect={onSelect} />
    }

    return (
        <GroupedList>
            {equipmentStatusGroup.map((group) => {
                const items = equipment.filter((e) => e.status === group.key);
                if (items.length === 0) return null;
                return (
                    <GroupedList.Group key={group.key}>
                        <GroupedList.Header>
                            <Indicator.Dot color={group.color} className="size-2" />
                            <Label.xs className="text-quaternary">{group.label}</Label.xs>
                        </GroupedList.Header>
                        <GroupedList.Content>
                            {items.map(renderEquipment)}
                        </GroupedList.Content>
                    </GroupedList.Group>
                );
            })}
        </GroupedList>
    );
}

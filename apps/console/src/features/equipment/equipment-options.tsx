import type { ChangeEvent } from "react";
import { ListBoardControl } from "@moc/ui/components/controls/list-board-control";
import { Checkbox } from "@moc/ui/components/form/checkbox";
import { CollectionOptions } from "@moc/ui/components/overlays/collection-options";
import { equipmentCategoryLabel, equipmentStatusLabel } from "@moc/types/equipment";
import type { EquipmentCategory } from "@moc/types/equipment/category";
import type { EquipmentStatus } from "@moc/types/equipment/status";
import { CollectionSortGroup, type SortItem } from "@/features/collection-sort-group";
import type { SortField, useEquipmentFilters } from "./use-equipment-filters";

type EquipmentOptionsProps = {
  filters: ReturnType<typeof useEquipmentFilters>;
  view: string;
  onViewChange: (value: string) => void;
};

const categoryEntries = Object.entries(equipmentCategoryLabel) as [EquipmentCategory, string][];
const statusEntries = Object.entries(equipmentStatusLabel) as [EquipmentStatus, string][];
const sortItems: SortItem<SortField>[] = [
  { value: "name-asc", label: "Name, A to Z" },
  { value: "name-desc", label: "Name, Z to A" },
  { value: "lastActiveDate-desc", label: "Last active, newest first" },
  { value: "lastActiveDate-asc", label: "Last active, oldest first" },
  { value: "category-asc", label: "Category, A to Z" },
  { value: "category-desc", label: "Category, Z to A" },
];

export function EquipmentOptions({ filters, view, onViewChange }: EquipmentOptionsProps) {
  const { filters: state, applied, hasActiveFilters, toggleCategory, toggleStatus, setSort, reset } = filters;

  function handleCategoryChange(event: ChangeEvent<HTMLInputElement>) {
    toggleCategory(event.target.value as EquipmentCategory);
  }

  function handleStatusChange(event: ChangeEvent<HTMLInputElement>) {
    toggleStatus(event.target.value as EquipmentStatus);
  }

  function renderCategory([category, label]: (typeof categoryEntries)[number]) {
    return <Checkbox key={category} checked={state.categories.has(category)} value={category} onChange={handleCategoryChange}>{label}</Checkbox>;
  }

  function renderStatus([status, label]: (typeof statusEntries)[number]) {
    return <Checkbox key={status} checked={state.statuses.has(status)} value={status} onChange={handleStatusChange}>{label}</Checkbox>;
  }

  return (
    <CollectionOptions.Root hasChanges={hasActiveFilters} onReset={reset}>
      <CollectionOptions.Button aria-label="Equipment options" count={applied.length} />
      <CollectionOptions.Panel>
        <CollectionOptions.Group label="View"><ListBoardControl value={view} onValueChange={onViewChange} /></CollectionOptions.Group>
        <CollectionOptions.Group label="Status">
          <CollectionOptions.Grid>{statusEntries.map(renderStatus)}</CollectionOptions.Grid>
        </CollectionOptions.Group>
        <CollectionOptions.Group label="Category">
          <CollectionOptions.Grid>{categoryEntries.map(renderCategory)}</CollectionOptions.Grid>
        </CollectionOptions.Group>
        <CollectionSortGroup name="equipment-sort" items={sortItems} field={state.sortField} direction={state.sortDirection} onSortChange={setSort} />
      </CollectionOptions.Panel>
    </CollectionOptions.Root>
  );
}

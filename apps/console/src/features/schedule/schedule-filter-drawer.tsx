import { FilterButton } from "@moc/ui/components/controls/filter-button";
import { Paragraph } from "@moc/ui/components/display/text";
import { Checkbox } from "@moc/ui/components/form/checkbox";
import { Drawer } from "@moc/ui/components/overlays/drawer";
import { FilterDrawer } from "@moc/ui/components/overlays/filter-drawer";
import type { ChangeEvent } from "react";
import type { ScheduleFilterGroup } from "./schedule-types";

type ScheduleFilterDrawerProps = {
  groups: ScheduleFilterGroup[];
  hasActiveFilters: boolean;
  onReset: () => void;
  onValueChange: (name: string, value: string) => void;
};

export function ScheduleFilterDrawer({ groups, hasActiveFilters, onReset, onValueChange }: ScheduleFilterDrawerProps) {
  function changeOption(event: ChangeEvent<HTMLInputElement>): void {
    onValueChange(event.target.name, event.target.value);
  }

  function renderGroup(group: ScheduleFilterGroup) {
    function renderOption(option: ScheduleFilterGroup["options"][number]) {
      return <Checkbox key={option.value} className="w-full min-w-0 [overflow-wrap:anywhere]" name={group.name} value={option.value} checked={group.selected.includes(option.value)} onChange={changeOption}>{option.label}</Checkbox>;
    }

    return <FilterDrawer.Group key={group.name} role="group" aria-label={group.label} label={group.label}>
      {group.options.length
        ? <FilterDrawer.Options className="grid-cols-1">{group.options.map(renderOption)}</FilterDrawer.Options>
        : <Paragraph.sm className="text-tertiary">No options available.</Paragraph.sm>}
    </FilterDrawer.Group>;
  }

  return (
    <Drawer mobileSide="bottom" defaultSnapPoint={1}>
      <Drawer.Trigger><FilterButton aria-label="Filter work" hasActiveFilters={hasActiveFilters} /></Drawer.Trigger>
      <FilterDrawer title="Filter work" hasActiveFilters={hasActiveFilters} onReset={onReset}>
        {groups.map(renderGroup)}
      </FilterDrawer>
    </Drawer>
  );
}

import { Button } from "@moc/ui/components/controls/button";
import { Indicator } from "@moc/ui/components/display/indicator";
import { Paragraph } from "@moc/ui/components/display/text";
import { Checkbox } from "@moc/ui/components/form/checkbox";
import { Radio, RadioGroup } from "@moc/ui/components/form/radio";
import { Drawer } from "@moc/ui/components/overlays/drawer";
import { FilterDrawer } from "@moc/ui/components/overlays/filter-drawer";
import { SlidersHorizontal as DisplayOptionsIcon } from "@moc/ui/icons";
import type { ChangeEvent } from "react";
import { calendarViewOptions } from "@/features/preferences/calendar-view-options";
import { scheduleItemTypeOptions, type ScheduleFilterGroup, type ScheduleItemType, type ScheduleView } from "./schedule-types";

type ScheduleDisplayOptionsDrawerProps = {
  groups: ScheduleFilterGroup[];
  hasActiveFilters: boolean;
  itemType: ScheduleItemType;
  summary: string;
  view: ScheduleView;
  onItemTypeChange: (value: string) => void;
  onReset: () => void;
  onValueChange: (name: string, value: string) => void;
  onViewChange: (value: string) => void;
};

export function ScheduleDisplayOptionsDrawer({ groups, hasActiveFilters, itemType, summary, view, onItemTypeChange, onReset, onValueChange, onViewChange }: ScheduleDisplayOptionsDrawerProps) {
  function changeOption(event: ChangeEvent<HTMLInputElement>): void {
    onValueChange(event.target.name, event.target.value);
  }

  function renderItemType(option: (typeof scheduleItemTypeOptions)[number]) {
    return <Radio key={option.value} value={option.value}>{option.label}</Radio>;
  }

  function renderView(option: (typeof calendarViewOptions)[number]) {
    return <Radio key={option.value} value={option.value}>{option.label}</Radio>;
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
      <Drawer.Trigger>
        <Button variant="secondary" icon={<DisplayOptionsIcon />} aria-label={`View and filters: ${summary}`} className="min-w-0 landscape:flex-1">
          <span className="min-w-0 flex-1 truncate text-left">{summary}</span>
          <Indicator.Dot color="brand" aria-hidden="true" className={hasActiveFilters ? undefined : "opacity-0"} />
        </Button>
      </Drawer.Trigger>
      <FilterDrawer title="View & filters" hasActiveFilters={hasActiveFilters} onReset={onReset}>
        <FilterDrawer.Group label="Work type">
          <RadioGroup name="work-item-type" value={itemType} onValueChange={onItemTypeChange}>
            <FilterDrawer.Options className="grid-cols-2">{scheduleItemTypeOptions.map(renderItemType)}</FilterDrawer.Options>
          </RadioGroup>
        </FilterDrawer.Group>
        <FilterDrawer.Group label="Calendar view">
          <RadioGroup name="calendar-view" value={view} onValueChange={onViewChange}>
            <FilterDrawer.Options className="grid-cols-2">{calendarViewOptions.map(renderView)}</FilterDrawer.Options>
          </RadioGroup>
        </FilterDrawer.Group>
        {groups.map(renderGroup)}
      </FilterDrawer>
    </Drawer>
  );
}

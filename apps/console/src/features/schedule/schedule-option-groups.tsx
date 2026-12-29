import type { ChangeEvent } from "react";
import { SegmentedControl } from "@moc/ui/components/controls/segmented-control";
import { Paragraph } from "@moc/ui/components/display/text";
import { Checkbox } from "@moc/ui/components/form/checkbox";
import { CollectionOptions } from "@moc/ui/components/overlays/collection-options";
import { calendarViewOptions } from "@/features/preferences/calendar-view-options";
import type { ScheduleFilterGroup, ScheduleView } from "./schedule-types";

type ScheduleOptionGroupsProps = {
  groups: ScheduleFilterGroup[];
  view: ScheduleView;
  onFilterChange: (name: string, value: string) => void;
  onViewChange: (value: string) => void;
};

function renderView(option: (typeof calendarViewOptions)[number]) {
  return <SegmentedControl.Item key={option.value} value={option.value} className="px-2">{option.label}</SegmentedControl.Item>;
}

export function ScheduleOptionGroups({ groups, view, onFilterChange, onViewChange }: ScheduleOptionGroupsProps) {
  function handleFilterChange(event: ChangeEvent<HTMLInputElement>): void {
    onFilterChange(event.target.name, event.target.value);
  }

  function renderGroup(group: ScheduleFilterGroup) {
    function renderOption(option: ScheduleFilterGroup["options"][number]) {
      return <Checkbox key={option.value} name={group.name} value={option.value} checked={group.selected.includes(option.value)} onChange={handleFilterChange}>{option.label}</Checkbox>;
    }

    return <CollectionOptions.Group key={group.name} label={group.label}>
      {group.options.length
        ? <CollectionOptions.Grid>{group.options.map(renderOption)}</CollectionOptions.Grid>
        : <Paragraph.sm className="text-tertiary">No options available.</Paragraph.sm>}
    </CollectionOptions.Group>;
  }

  return (
    <>
      <CollectionOptions.Group label="View">
        <SegmentedControl aria-label="Calendar view" value={view} onValueChange={onViewChange} fill>{calendarViewOptions.map(renderView)}</SegmentedControl>
      </CollectionOptions.Group>
      {groups.map(renderGroup)}
    </>
  );
}

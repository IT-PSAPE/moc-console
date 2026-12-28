import type { ComponentProps } from "react";
import { Button } from "@moc/ui/components/controls/button";
import { Indicator } from "@moc/ui/components/display/indicator";
import { CollectionOptions } from "@moc/ui/components/overlays/collection-options";
import { SlidersHorizontal } from "@moc/ui/icons";
import { ScheduleOptionGroups } from "./schedule-option-groups";
import { ScheduleTypeControl } from "./schedule-type-control";
import type { ScheduleItemType } from "./schedule-types";

type ScheduleSummaryOptionsProps = ComponentProps<typeof ScheduleOptionGroups> & {
  hasActiveFilters: boolean;
  itemType: ScheduleItemType;
  /** What the calendar shows now, such as "Requests · Agenda". */
  summary: string;
  onItemTypeChange: (value: string) => void;
  onReset: () => void;
};

/** The phone form: one wide button that says what is shown and holds every control. */
export function ScheduleSummaryOptions({ hasActiveFilters, itemType, summary, onItemTypeChange, onReset, ...groups }: ScheduleSummaryOptionsProps) {
  return (
    <CollectionOptions.Root hasChanges={hasActiveFilters} onReset={onReset}>
      <CollectionOptions.Trigger>
        <Button variant="secondary" icon={<SlidersHorizontal />} aria-label={`Work options: ${summary}`} className="min-w-0 landscape:flex-1">
          <span className="min-w-0 flex-1 truncate text-left">{summary}</span>
          <Indicator.Dot color="brand" aria-hidden="true" className={hasActiveFilters ? undefined : "opacity-0"} />
        </Button>
      </CollectionOptions.Trigger>
      <CollectionOptions.Panel>
        <CollectionOptions.Group label="Show"><ScheduleTypeControl value={itemType} onValueChange={onItemTypeChange} fill /></CollectionOptions.Group>
        <ScheduleOptionGroups {...groups} />
      </CollectionOptions.Panel>
    </CollectionOptions.Root>
  );
}

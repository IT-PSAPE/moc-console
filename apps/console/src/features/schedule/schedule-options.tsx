import type { ComponentProps } from "react";
import { CollectionOptions } from "@moc/ui/components/overlays/collection-options";
import { ScheduleOptionGroups } from "./schedule-option-groups";

type ScheduleOptionsProps = ComponentProps<typeof ScheduleOptionGroups> & { count: number; onReset: () => void };

/** The calendar's view and filters behind one button; its work types stay in the toolbar. */
export function ScheduleOptions({ count, onReset, ...groups }: ScheduleOptionsProps) {
  return (
    <CollectionOptions.Root hasChanges={count > 0} onReset={onReset}>
      <CollectionOptions.Button aria-label="Work options" count={count} />
      <CollectionOptions.Panel><ScheduleOptionGroups {...groups} /></CollectionOptions.Panel>
    </CollectionOptions.Root>
  );
}

import { SegmentedControl } from "@moc/ui/components/controls/segmented-control";
import { scheduleItemTypeOptions, type ScheduleItemType } from "./schedule-types";

type ScheduleTypeControlProps = { value: ScheduleItemType; onValueChange: (value: string) => void; fill?: boolean };

function renderType(option: (typeof scheduleItemTypeOptions)[number]) {
  return <SegmentedControl.Item key={option.value} value={option.value} className="landscape:px-2">{option.label}</SegmentedControl.Item>;
}

export function ScheduleTypeControl({ value, onValueChange, fill }: ScheduleTypeControlProps) {
  return <SegmentedControl aria-label="Work item types" value={value} onValueChange={onValueChange} fill={fill}>{scheduleItemTypeOptions.map(renderType)}</SegmentedControl>;
}

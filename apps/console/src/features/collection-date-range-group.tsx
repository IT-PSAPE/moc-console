import type { ChangeEvent } from "react";
import { FormField } from "@moc/ui/components/form/form-field";
import { Input } from "@moc/ui/components/form/input";
import { CollectionOptions } from "@moc/ui/components/overlays/collection-options";

type CollectionDateRangeGroupProps = {
  label: string;
  /** Prefix for the two field names, such as "request-due". */
  name: string;
  value: { start: string; end: string };
  onStartChange: (value: string) => void;
  onEndChange: (value: string) => void;
};

export function CollectionDateRangeGroup({ label, name, value, onStartChange, onEndChange }: CollectionDateRangeGroupProps) {
  function handleStartChange(event: ChangeEvent<HTMLInputElement>) {
    onStartChange(event.target.value);
  }

  function handleEndChange(event: ChangeEvent<HTMLInputElement>) {
    onEndChange(event.target.value);
  }

  return (
    <CollectionOptions.Group label={label}>
      <div className="grid grid-cols-2 gap-2">
        <FormField label="From"><Input name={`${name}-start`} type="date" value={value.start} onChange={handleStartChange} /></FormField>
        <FormField label="To"><Input name={`${name}-end`} type="date" value={value.end} onChange={handleEndChange} /></FormField>
      </div>
    </CollectionOptions.Group>
  );
}

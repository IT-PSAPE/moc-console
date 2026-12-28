import { SelectField, type SelectFieldItem } from "@moc/ui/components/form/select-field";
import { CollectionOptions } from "@moc/ui/components/overlays/collection-options";
import { parseSortValue } from "@/utils/parse-sort-value";

type SortDirection = "asc" | "desc";
export type SortItem<Field extends string> = SelectFieldItem<`${Field}-${SortDirection}`>;

type CollectionSortGroupProps<Field extends string> = {
  items: SortItem<Field>[];
  name: string;
  field: Field;
  direction: SortDirection;
  onSortChange: (field: Field, direction: SortDirection) => void;
};

/** A collection's order as one choice, such as "Due date, soonest first". */
export function CollectionSortGroup<Field extends string>({ items, name, field, direction, onSortChange }: CollectionSortGroupProps<Field>) {
  function handleChange(value: `${Field}-${SortDirection}`) {
    const [nextField, nextDirection] = parseSortValue(value);
    onSortChange(nextField as Field, nextDirection as SortDirection);
  }

  return (
    <CollectionOptions.Group label="Sort">
      <SelectField items={items} label="Sort" name={name} value={`${field}-${direction}`} onValueChange={handleChange} />
    </CollectionOptions.Group>
  );
}

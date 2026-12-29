import type { ChangeEvent } from "react";
import { ListBoardControl } from "@moc/ui/components/controls/list-board-control";
import { SegmentedControl } from "@moc/ui/components/controls/segmented-control";
import { Checkbox } from "@moc/ui/components/form/checkbox";
import { ManagedOptionPicker } from "@moc/ui/components/form/managed-option-picker";
import { CollectionOptions } from "@moc/ui/components/overlays/collection-options";
import { statusLabel, type RequestCategoryDefinition } from "@moc/types/requests";
import type { Status } from "@moc/types/requests/status";
import { CollectionDateRangeGroup } from "@/features/collection-date-range-group";
import { CollectionSortGroup, type SortItem } from "@/features/collection-sort-group";
import { useWorkspace } from "@/lib/workspace-context";
import { useRequests } from "./request-provider";
import type { RequestWorkView, RequestWorkViewOption } from "./request-work-view";
import { hasRequestResettableState, type SortField, type useRequestFilters } from "./use-request-filters";

type RequestOptionsProps = {
  filters: ReturnType<typeof useRequestFilters>;
  /** How many filters narrow the list, the scope included. */
  count: number;
  scope: RequestWorkView;
  scopeOptions: RequestWorkViewOption[];
  view: string;
  onReset: () => void;
  onScopeChange: (value: string) => void;
  onViewChange: (value: string) => void;
};

const statusEntries = Object.entries(statusLabel) as [Status, string][];
const sortItems: SortItem<SortField>[] = [
  { value: "dueDate-asc", label: "Due date, soonest first" },
  { value: "dueDate-desc", label: "Due date, latest first" },
  { value: "createdAt-desc", label: "Created, newest first" },
  { value: "createdAt-asc", label: "Created, oldest first" },
  { value: "title-asc", label: "Title, A to Z" },
  { value: "title-desc", label: "Title, Z to A" },
  { value: "category-asc", label: "Type, A to Z" },
  { value: "category-desc", label: "Type, Z to A" },
];

function getRequestTypeKey(category: RequestCategoryDefinition): string { return category.key; }
function getRequestTypeLabel(category: RequestCategoryDefinition): string { return category.name; }
function getRequestTypeActive(category: RequestCategoryDefinition): boolean { return category.active; }

export function RequestOptions({ filters, count, scope, scopeOptions, view, onReset, onScopeChange, onViewChange }: RequestOptionsProps) {
  const { filters: state, toggleStatus, setCategory, setDateStart, setDateEnd, setSort, hasActiveFilters } = filters;
  const { role, currentWorkspaceId } = useWorkspace();
  const { state: requestState, actions: requestActions } = useRequests();
  const canManageTypes = role?.can_manage_roles === true;
  const onCreateType = canManageTypes ? requestActions.createRequestType : undefined;
  const onRenameType = canManageTypes ? requestActions.renameRequestType : undefined;
  const onTypeActiveChange = canManageTypes ? requestActions.setRequestTypeActive : undefined;

  function handleTypeChange(category: RequestCategoryDefinition | null) {
    setCategory(category?.key ?? null);
  }

  function handleStatusChange(event: ChangeEvent<HTMLInputElement>) {
    toggleStatus(event.target.value as Status);
  }

  function renderScope(option: RequestWorkViewOption) {
    return <SegmentedControl.Item key={option.value} value={option.value} className="px-2">{option.label}</SegmentedControl.Item>;
  }

  function renderStatus([status, label]: (typeof statusEntries)[number]) {
    return <Checkbox key={status} checked={state.statuses.has(status)} value={status} onChange={handleStatusChange}>{label}</Checkbox>;
  }

  return (
    <CollectionOptions.Root hasChanges={hasRequestResettableState(state, hasActiveFilters, scope)} onReset={onReset}>
      <CollectionOptions.Button aria-label="Request options" count={count} />
      <CollectionOptions.Panel>
        <CollectionOptions.Group label="View"><ListBoardControl value={view} onValueChange={onViewChange} /></CollectionOptions.Group>
        <CollectionOptions.Group label="Show">
          <SegmentedControl aria-label="Request scope" value={scope} onValueChange={onScopeChange} fill>{scopeOptions.map(renderScope)}</SegmentedControl>
        </CollectionOptions.Group>
        <CollectionOptions.Group label="Status">
          <CollectionOptions.Grid>{statusEntries.map(renderStatus)}</CollectionOptions.Grid>
        </CollectionOptions.Group>
        <CollectionOptions.Group label="Type">
          <ManagedOptionPicker.Root key={currentWorkspaceId ?? "none"} options={requestState.requestCategories} value={state.category} onValueChange={handleTypeChange} getOptionKey={getRequestTypeKey} getOptionLabel={getRequestTypeLabel} getOptionActive={getRequestTypeActive} onCreate={onCreateType} onRename={onRenameType} onActiveChange={onTypeActiveChange} label="Type" placeholder="All types">
            <ManagedOptionPicker.Field className="w-full" />
            <ManagedOptionPicker.Content />
          </ManagedOptionPicker.Root>
        </CollectionOptions.Group>
        <CollectionDateRangeGroup label="Due date" name="request-due" value={state.dateRange} onStartChange={setDateStart} onEndChange={setDateEnd} />
        <CollectionSortGroup name="request-sort" items={sortItems} field={state.sortField} direction={state.sortDirection} onSortChange={setSort} />
      </CollectionOptions.Panel>
    </CollectionOptions.Root>
  );
}

import type { ReactNode } from "react";
import { Archive, Calendar, Check, Circle, Clock, ClockCounterClockwise as ClockRotateRight, ArrowsClockwise as Refresh, Tag as Label, User } from '@moc/ui/icons';
import { Badge } from "@moc/ui/components/display/badge";
import { MetaRow } from "@moc/ui/components/display/meta-row";
import { Paragraph } from "@moc/ui/components/display/text";
import { Input } from "@moc/ui/components/form/input";
import { DateTimeFields } from "@moc/ui/components/form/date-time-fields";
import { Select } from "@moc/ui/components/form/select";
import { ManagedOptionPicker } from "@moc/ui/components/form/managed-option-picker";
import { RetryNotification } from "@moc/ui/components/feedback/retry-notification";
import type { CivilDateTimeField } from "@/hooks/use-civil-date-time-draft";
import type { RequestCategoryDefinition, Status } from "@moc/types/requests";
import { statusColor, statusLabel } from "@moc/types/requests";
import { useRequestMetaFields, type RequestMetaFieldsOptions } from "./use-request-meta-fields";

const statusIcon: Record<Status, ReactNode> = { not_started: <Circle />, in_progress: <Refresh />, completed: <Check />, archived: <Archive /> };
const statuses: Status[] = ["not_started", "in_progress", "completed", "archived"];
const statusItems = statuses.map((value) => ({ label: statusLabel[value], value }));

type RequestMetaFieldsProps = RequestMetaFieldsOptions & { dueDate: CivilDateTimeField; isBusy?: boolean; children?: ReactNode };

export function RequestMetaFields({ request, editable = false, isBusy = false, dueDate, onFieldChange, children }: RequestMetaFieldsProps) {
  const { state, actions, meta } = useRequestMetaFields({ request, editable, onFieldChange });
  function renderStatus(value: Status) { return <Select.Item key={value} value={value}>{statusLabel[value]}</Select.Item>; }
  function getCategoryKey(category: RequestCategoryDefinition) { return category.key; }
  function getCategoryName(category: RequestCategoryDefinition) { return category.name; }
  function getCategoryActive(category: RequestCategoryDefinition) { return category.active; }

  return (
    // Busy blocks input without changing the layout, so saving does not make the form jump.
    <div className="space-y-3" inert={isBusy}>
      <MetaRow icon={<Refresh />} label="Status">{state.isEditable ? <Select.Root name="request-status" items={statusItems} value={request.status} onValueChange={actions.changeStatus}><Select.Trigger aria-label="Request status" style="ghost" /><Select.Content>{statuses.map(renderStatus)}</Select.Content></Select.Root> : <Badge label={statusLabel[request.status]} icon={statusIcon[request.status]} color={statusColor[request.status]} />}</MetaRow>
      <MetaRow icon={<Label />} label="Type" aria-busy={(state.isEditable && state.isLoadingTypes) || undefined}>
        {state.isEditable ? (
          <ManagedOptionPicker.Root
            key={meta.currentWorkspaceId ?? "none"}
            options={state.availableCategories}
            value={request.category}
            onValueChange={actions.changeCategory}
            getOptionKey={getCategoryKey}
            getOptionLabel={getCategoryName}
            getOptionActive={getCategoryActive}
            onCreate={actions.createType}
            onRename={actions.renameType}
            onActiveChange={actions.setTypeActive}
            disabled={state.isTypeDisabled}
            label="Type"
            placeholder={state.categoryLabel}
          >
            <ManagedOptionPicker.Field style="ghost" className="disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent" />
            <ManagedOptionPicker.Content />
          </ManagedOptionPicker.Root>
        ) : <Badge label={state.categoryLabel} icon={<Label />} color="purple" />}
      </MetaRow>
      {state.isEditable && state.typeError && <RetryNotification title="Couldn't load request types" description={state.typeError.message} onRetry={actions.retryTypes} />}
      <MetaRow icon={<Calendar />} label="Due date">
        {state.isEditable
          ? <DateTimeFields ariaLabel="Due date and time" dateLabel="Due date" timeLabel="Due time" name="due" {...dueDate} required style="ghost" fieldLabels="hidden" />
          : <Paragraph.sm>{state.dueDateLabel}</Paragraph.sm>}
      </MetaRow>
      <MetaRow icon={<User />} label="Requested by">{state.isEditable ? <Input aria-label="Requested by" name="requested-by" autoComplete="name" value={request.requestedBy} onChange={actions.changeRequestedBy} placeholder="Requester name" className="max-w-48" style="ghost" /> : <Paragraph.sm className={request.requestedBy ? undefined : "text-quaternary"}>{request.requestedBy || "No requester"}</Paragraph.sm>}</MetaRow>
      {children}
      <MetaRow icon={<Clock />} label="Created time"><Paragraph.sm>{state.createdAtLabel}</Paragraph.sm></MetaRow>
      <MetaRow icon={<ClockRotateRight />} label="Last updated"><Paragraph.sm>{state.updatedAtLabel}</Paragraph.sm></MetaRow>
    </div>
  );
}

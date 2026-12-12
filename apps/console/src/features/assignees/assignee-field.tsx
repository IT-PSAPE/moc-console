import type { ResolvedAssignee } from "@/data/fetch-assignees";
import { AssigneeAvatars } from "@/features/assignees/assignee-avatars";
import { AssigneePreview } from "@/features/assignees/assignee-preview";
import { MemberPicker } from "@/features/assignees/member-picker";
import { Button } from "@moc/ui/components/controls/button";
import { Skeleton } from "@moc/ui/components/feedback/skeleton";
import { MetaRow } from "@moc/ui/components/display/meta-row";
import { TextBlock } from "@moc/ui/components/display/text";
import { UsersThree as Group } from "@moc/ui/icons";

type AssigneeFieldProps = {
  assignees: ResolvedAssignee[];
  label: string;
  fieldLabel: string;
  triggerLabel: string;
  assignedLabel?: string;
  pendingIds?: ReadonlySet<string>;
  error?: Error | null;
  isFetching?: boolean;
  isLoading: boolean;
  isPending: boolean;
  onAddMember?: (member: ResolvedAssignee) => void;
  onRemoveMember?: (userId: string) => void;
  onRetry?: () => void;
};

const propertyControlClassName = "w-full min-w-0 justify-start [--ui-property-control-inset:10px] [&>span]:justify-start";

export function AssigneeField({ assignees, label, fieldLabel, triggerLabel, assignedLabel, pendingIds, error, isFetching, isLoading, isPending, onAddMember, onRemoveMember, onRetry }: AssigneeFieldProps) {
  return (
    <MetaRow icon={<Group />} label={fieldLabel} aria-busy={isLoading || undefined}>
      {error ? (
        <Button variant="ghost" size="sm" data-ui-property-control="" className={propertyControlClassName} title={error.message} onClick={onRetry} disabled={isFetching}>
          {isFetching ? "Loading assignees…" : "Retry loading assignees"}
        </Button>
      ) : isLoading ? (
        <span role="status" data-ui-property-control="" className={`${propertyControlClassName} flex items-center gap-2`}>
          <span className="sr-only">Loading assignees</span>
          <Skeleton className="size-5 rounded-full" />
          <Skeleton className="h-4 w-28" />
        </span>
      ) : onAddMember || onRemoveMember ? (
        <MemberPicker assignees={assignees} onAdd={onAddMember} onRemove={onRemoveMember} isPending={isPending} assignedLabel={assignedLabel} pendingIds={pendingIds} placement="bottom-start">
          <Button variant="ghost" size="sm" data-ui-property-control="" className={propertyControlClassName} aria-label={triggerLabel} aria-description={assignees.length ? label : undefined} aria-busy={isPending || undefined}>
            <AssigneeAvatars assignees={assignees} max={3} />
            <TextBlock className="min-w-0 truncate">{label}</TextBlock>
          </Button>
        </MemberPicker>
      ) : assignees.length > 0 ? (
        <AssigneePreview assignees={assignees} max={3} />
      ) : <TextBlock>{label}</TextBlock>}
    </MetaRow>
  );
}

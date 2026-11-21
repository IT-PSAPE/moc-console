import type { ResolvedAssignee } from "@/data/fetch-assignees";
import { AssigneeAvatars } from "@/features/assignees/assignee-avatars";
import { MemberPicker } from "@/features/assignees/member-picker";
import { Button } from "@moc/ui/components/controls/button";
import { MetaRow } from "@moc/ui/components/display/meta-row";
import { TextBlock } from "@moc/ui/components/display/text";
import { LoadingSpinner } from "@moc/ui/components/feedback/spinner";
import { UsersThree as Group } from '@phosphor-icons/react';

type RequestAssigneeListProps = { assignees: ResolvedAssignee[]; label: string; isLoading: boolean; onAddMember?: (userId: string) => void; onRemoveMember?: (userId: string) => void };

export function RequestAssigneeList({ assignees, label, isLoading, onAddMember, onRemoveMember }: RequestAssigneeListProps) {
  const value = (
    <>
      {assignees.length > 0 && <AssigneeAvatars assignees={assignees} max={3} className="shrink-0" />}
      <TextBlock className="min-w-0 break-words [overflow-wrap:anywhere]">{label}</TextBlock>
    </>
  );

  return (
    <MetaRow icon={<Group />} label="Assignees">
      {isLoading ? <LoadingSpinner size="sm" className="h-control-sm justify-start px-3" /> : onAddMember || onRemoveMember ? (
        <MemberPicker assignees={assignees} onAdd={onAddMember} onRemove={onRemoveMember} placement="bottom-start">
          <Button variant="ghost" size="sm" data-ui-property-control="" className="h-auto min-h-control-sm w-full min-w-0 justify-start whitespace-normal py-2 landscape:h-auto landscape:min-h-control-lg landscape:py-3 [--ui-property-control-inset:10px] [&>span]:justify-start [&>span]:text-left" aria-label={onAddMember ? "Assign request members" : "Manage request assignees"}>
            {value}
          </Button>
        </MemberPicker>
      ) : <div className="flex min-w-0 items-center gap-2">{value}</div>}
    </MetaRow>
  );
}

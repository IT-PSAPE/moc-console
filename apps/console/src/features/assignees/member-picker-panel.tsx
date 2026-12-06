import { MagnifyingGlass as Search } from '@moc/ui/icons';
import type { ResolvedAssignee } from "@/data/fetch-assignees";
import { Paragraph } from "@moc/ui/components/display/text";
import { Spinner } from "@moc/ui/components/feedback/spinner";
import { Input } from "@moc/ui/components/form/input";
import { Alert } from "@moc/ui/components/feedback/alert";
import { Button } from "@moc/ui/components/controls/button";
import { AssignedMemberList } from "./assigned-member-list";
import { AvailableMemberRow } from "./available-member-row";
import { useMemberPicker } from "./use-member-picker";

type MemberPickerPanelProps = {
  assignees: ResolvedAssignee[];
  isPending?: boolean;
  onAdd?: (userId: string) => void;
  onRemove?: (userId: string) => void;
};

export function MemberPickerPanel({ assignees, isPending, onAdd, onRemove }: MemberPickerPanelProps) {
  const { state, actions } = useMemberPicker({ assignees, onAdd });

  function renderAvailableMember(member: typeof state.available[number]) {
    return <AvailableMemberRow key={member.id} user={member} disabled={isPending} onSelect={actions.selectMember} />;
  }

  return (
    <>
      {onAdd && <div className="border-b border-secondary p-2">
        <Input aria-label="Search members" autoComplete="off" name="member-search" icon={<Search />} placeholder="Search members…" value={state.search} onChange={actions.changeSearch} />
      </div>}
      <div className="min-h-0 max-h-72 overflow-y-auto overscroll-contain" aria-busy={isPending || undefined}>
        {onAdd && state.error && <Alert className="m-2" title="Couldn't load members" variant="error" action={<Button variant="secondary" size="sm" onClick={actions.retry} disabled={state.isFetching} aria-busy={state.isFetching || undefined}>{state.isFetching ? 'Retrying…' : 'Retry'}</Button>} />}
        {onAdd && state.isLoading && <div className="flex justify-center py-4"><Spinner size="sm" /></div>}
        {state.assignedFiltered.length > 0 && (
          <section>
            <Paragraph.xs className="px-3 pb-1 pt-2 text-quaternary">Assigned</Paragraph.xs>
            <div className="px-3 pb-1"><AssignedMemberList assignees={state.assignedFiltered} isPending={isPending} onRemove={onRemove} /></div>
          </section>
        )}
        {onAdd && !state.isLoading && state.available.length > 0 && (
          <section className={state.assignedFiltered.length > 0 ? "border-t border-secondary" : undefined}>
            <Paragraph.xs className="px-3 pb-1 pt-2 text-quaternary">{state.assignedFiltered.length > 0 ? "Available" : "Members"}</Paragraph.xs>
            <div className="flex flex-col gap-0.5 px-1 pb-1">{state.available.map(renderAvailableMember)}</div>
          </section>
        )}
        {state.isEmpty && (
          <div className="px-3 py-4 text-center"><Paragraph.sm className="text-quaternary">{onAdd ? "No members found" : "No assignees"}</Paragraph.sm></div>
        )}
      </div>
    </>
  );
}

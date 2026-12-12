import { MagnifyingGlass as Search } from '@moc/ui/icons';
import type { ResolvedAssignee } from "@/data/fetch-assignees";
import { ListItemCard } from "@moc/ui/components/display/list-item-card";
import { Paragraph } from "@moc/ui/components/display/text";
import { Skeleton } from "@moc/ui/components/feedback/skeleton";
import { Input } from "@moc/ui/components/form/input";
import { Alert } from "@moc/ui/components/feedback/alert";
import { Button } from "@moc/ui/components/controls/button";
import { AssignedMemberList } from "./assigned-member-list";
import { AvailableMemberRow } from "./available-member-row";
import { useMemberPicker } from "./use-member-picker";

type MemberPickerPanelProps = {
  assignees: ResolvedAssignee[];
  isPending?: boolean;
  pendingIds?: ReadonlySet<string>;
  onAdd?: (member: ResolvedAssignee) => void;
  onRemove?: (userId: string) => void;
};

export function MemberPickerPanel({ assignees, isPending, pendingIds, onAdd, onRemove }: MemberPickerPanelProps) {
  const { state, actions } = useMemberPicker({ assignees, onAdd });

  function renderAvailableMember(member: typeof state.available[number]) {
    return <AvailableMemberRow key={member.id} user={member} disabled={isPending || pendingIds?.has(member.id)} onSelect={actions.selectMember} />;
  }

  function renderLoadingMember(index: number) {
    return (
      <ListItemCard.Root key={index} aria-hidden="true" className="min-h-control flex-nowrap gap-2 px-3 py-2">
        <ListItemCard.Leading className="rounded-full"><Skeleton className="size-full rounded-full" /></ListItemCard.Leading>
        <ListItemCard.Content className="basis-0"><Skeleton className="h-3 w-36 max-w-[70%]" /></ListItemCard.Content>
      </ListItemCard.Root>
    );
  }

  const loadingMembers = [0, 1, 2].map(renderLoadingMember);

  return (
    <>
      {onAdd && <div className="border-b border-secondary p-2">
        <Input aria-label="Search members" autoComplete="off" name="member-search" icon={<Search />} placeholder="Search members…" value={state.search} onChange={actions.changeSearch} />
      </div>}
      <div className="min-h-0 max-h-72 overflow-y-auto overscroll-contain" aria-busy={isPending || Boolean(pendingIds?.size) || state.isLoading || undefined}>
        {onAdd && state.isLoading && <span role="status" className="sr-only">Loading members</span>}
        {onAdd && state.error && <Alert className="m-2" title="Couldn't load members" variant="error" action={<Button variant="secondary" size="sm" onClick={actions.retry} disabled={state.isFetching} aria-busy={state.isFetching || undefined}>{state.isFetching ? 'Retrying…' : 'Retry'}</Button>} />}
        {onAdd && state.isLoading && <div aria-hidden="true" className="flex flex-col gap-0.5 px-1 pb-1">{loadingMembers}</div>}
        {state.assignedFiltered.length > 0 && (
          <section>
            <Paragraph.xs className="px-3 pb-1 pt-2 text-quaternary">Assigned</Paragraph.xs>
            <div className="px-3 pb-1"><AssignedMemberList assignees={state.assignedFiltered} isPending={isPending} pendingIds={pendingIds} onRemove={onRemove} /></div>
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

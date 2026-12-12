import type { RequestAssigneeSummary } from "@moc/types/requests/assignee";
import { Button } from "@moc/ui/components/controls/button";
import { ListItemCard } from "@moc/ui/components/display/list-item-card";
import { UserAvatar } from "@moc/ui/components/display/user-avatar";
import { Paragraph } from "@moc/ui/components/display/text";
import { X as Xmark } from '@moc/ui/icons';
import type { MouseEvent } from "react";

type AssignedMemberListProps = {
  assignees: (RequestAssigneeSummary & { duty?: string })[];
  isPending?: boolean;
  pendingIds?: ReadonlySet<string>;
  onRemove?: (userId: string) => void;
  emptyLabel?: string;
};

export function AssignedMemberList({ assignees, onRemove, emptyLabel, isPending, pendingIds }: AssignedMemberListProps) {
  function handleRemove(event: MouseEvent<HTMLButtonElement>) {
    const userId = event.currentTarget.dataset.userId;
    if (userId) onRemove?.(userId);
  }

  if (assignees.length === 0) {
    return emptyLabel ? <Paragraph.sm className="text-quaternary">{emptyLabel}</Paragraph.sm> : null;
  }

  function renderAssignee(assignee: AssignedMemberListProps["assignees"][number]) {
    return (
        <ListItemCard.Root key={assignee.id} className="flex-nowrap px-0" role="listitem">
          <ListItemCard.Leading><UserAvatar size="sm" user={assignee} /></ListItemCard.Leading>
          <ListItemCard.Content className="basis-0">
            <ListItemCard.Title>{assignee.name} {assignee.surname}</ListItemCard.Title>
            {assignee.duty ? <ListItemCard.Meta><ListItemCard.MetaItem>{assignee.duty}</ListItemCard.MetaItem></ListItemCard.Meta> : null}
          </ListItemCard.Content>
          {onRemove && <ListItemCard.Trailing className="@max-[36rem]/row:basis-auto @max-[36rem]/row:justify-end">
            <Button.Icon
              aria-label={`Remove ${assignee.name} ${assignee.surname}`}
              icon={<Xmark />}
              variant="ghost"
              size="sm"
              disabled={isPending || pendingIds?.has(assignee.id)}
              data-user-id={assignee.id}
              onClick={handleRemove}
            />
          </ListItemCard.Trailing>}
        </ListItemCard.Root>
    );
  }

  return (
    <div className="flex flex-col" role="list">
      {assignees.map(renderAssignee)}
    </div>
  );
}

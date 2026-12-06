import { Button } from "@moc/ui/components/controls/button";
import { Label } from "@moc/ui/components/display/text";
import { Popover } from "@moc/ui/components/overlays/popover";
import { AssigneeAvatars, type AssigneeAvatarsProps } from "./assignee-avatars";
import { AssignedMemberList } from "./assigned-member-list";
import { useAssigneePreview } from "./use-assignee-preview";

export function AssigneePreview({ assignees, max, size, className }: AssigneeAvatarsProps) {
  const { state, actions, meta } = useAssigneePreview(assignees.length);
  if (!assignees.length) return null;

  return (
    <Popover open={state.open} onOpenChange={actions.changeOpen} placement="bottom-end">
      <Popover.Trigger id={meta.triggerId} openOnHover delay={150} closeDelay={180} onFocus={actions.openOnFocus}>
        <Button.Unstyled aria-label={`View ${meta.label}`} className="flex h-control-sm items-center justify-center rounded-lg px-1.5 hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-brand landscape:h-control-lg landscape:min-w-control-lg">
          <AssigneeAvatars assignees={assignees} max={max} size={size} className={className} />
        </Button.Unstyled>
      </Popover.Trigger>
      <Popover.Panel id={meta.panelId} aria-label="Assigned members" initialFocus={false} finalFocus={actions.restoreTriggerFocus} className="max-h-[min(18rem,var(--available-height))] w-64 overflow-hidden">
        <Popover.Header className="shrink-0 px-3 py-2"><Label.sm>{meta.label}</Label.sm></Popover.Header>
        <Popover.Content tabIndex={0} role="region" aria-label="Assignee list" className="overscroll-contain px-3 py-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-border-brand">
          <AssignedMemberList assignees={assignees} />
        </Popover.Content>
      </Popover.Panel>
    </Popover>
  );
}

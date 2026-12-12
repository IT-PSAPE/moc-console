import type { ComponentProps } from "react";
import { AssigneeField } from "@/features/assignees/assignee-field";

type RequestAssigneeListProps = Omit<ComponentProps<typeof AssigneeField>, "fieldLabel" | "triggerLabel" | "assignedLabel" | "pendingIds">;

export function RequestAssigneeList({ ...props }: RequestAssigneeListProps) {
  return <AssigneeField {...props} fieldLabel="Assignees" triggerLabel={props.onAddMember ? "Assign request members" : "Manage request assignees"} />;
}

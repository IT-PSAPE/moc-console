import { useWorkspace } from "@/lib/workspace-context";

export function useChecklistPermissions() {
  const { role } = useWorkspace();
  return {
    canCreate: role?.can_create === true,
    canEdit: role?.can_update === true,
    canDelete: role?.can_delete === true,
  };
}

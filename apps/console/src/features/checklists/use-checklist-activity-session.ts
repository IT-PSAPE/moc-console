import { useMemo } from "react";
import { randomId } from "@moc/utils/random-id";
import { useWorkspaceCacheLifecycle } from "@/hooks/use-workspace-cache-lifecycle";

/** One activity group per open editor, even when many saves finish independently. */
export function useChecklistActivitySession(checklistId: string | undefined): string {
  const { generation, session } = useWorkspaceCacheLifecycle();
  const scope = `${session}:${generation}:${checklistId ?? ""}`;
  return useMemo(() => ({ scope, id: randomId() }), [scope]).id;
}

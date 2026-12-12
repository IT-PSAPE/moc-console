import { useMemo } from "react";
import type { Request } from "@moc/types/requests";
import { useCurrentTime } from "@moc/ui/hooks/use-current-time";
import { getAttentionReason, getRequestAttention } from "@/features/schedule/work-attention";

/** The reason a request needs attention (e.g. `Overdue · due Fri 20 Nov`), or undefined when it does not. */
export function useRequestIssue({ status, dueDate }: Pick<Request, "status" | "dueDate">): string | undefined {
  const now = useCurrentTime();
  return useMemo(() => {
    const attention = getRequestAttention({ status, dueDate }, now);
    return attention ? getAttentionReason(attention, now) : undefined;
  }, [status, dueDate, now]);
}

import { useMemo } from "react";
import type { Request } from "@moc/types/requests";
import { useCurrentTime } from "@moc/ui/hooks/use-current-time";
import { getRequestAttention, type WorkAttention } from "@/features/schedule/work-attention";

export function useRequestAttention({ status, dueDate }: Pick<Request, "status" | "dueDate">): WorkAttention | null {
  const now = useCurrentTime();
  return useMemo(() => getRequestAttention({ status, dueDate }, now), [status, dueDate, now]);
}

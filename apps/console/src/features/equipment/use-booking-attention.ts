import { useMemo } from "react";
import type { Booking } from "@moc/types/equipment";
import { useCurrentTime } from "@moc/ui/hooks/use-current-time";
import { getBookingAttention, type WorkAttention } from "@/features/schedule/work-attention";

export function useBookingAttention({ status, checkedOutDate, expectedReturnAt, returnedDate }: Pick<Booking, "status" | "checkedOutDate" | "expectedReturnAt" | "returnedDate">): WorkAttention | null {
  const now = useCurrentTime();
  return useMemo(() => getBookingAttention({ status, checkedOutDate, expectedReturnAt, returnedDate }, now), [status, checkedOutDate, expectedReturnAt, returnedDate, now]);
}

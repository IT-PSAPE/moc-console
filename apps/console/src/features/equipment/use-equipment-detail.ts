import { fetchEquipmentById } from "@/data/fetch-equipment";
import { useSharedWorkspaceDetail } from "@/hooks/use-workspace-detail";

export function useEquipmentDetail(id: string | undefined) {
  const detail = useSharedWorkspaceDetail("equipment", { resource: "equipment", fetcher: fetchEquipmentById, id });

  return {
    state: { equipment: detail.data, error: detail.error, isLoading: detail.isLoading },
    actions: { retry: detail.retry },
  };
}

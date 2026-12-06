import { fetchRequestById } from "@/data/fetch-requests"
import { useSharedWorkspaceDetail } from "@/hooks/use-workspace-detail"
import { useRequests } from "./request-provider"

export function useRequestDetailLoader(id: string | undefined) {
  const { state: { requestsById }, actions: { syncRequest } } = useRequests()
  const collectionResource = id && requestsById[id]?.status === "archived" ? "requests:archived" : "requests:active"
  const detail = useSharedWorkspaceDetail("request", { fetcher: fetchRequestById, resource: "requests", id, collectionResource })
  return {
    state: { request: detail.data, error: detail.error, isLoading: detail.isLoading },
    actions: { retry: detail.retry, syncRequest },
  }
}

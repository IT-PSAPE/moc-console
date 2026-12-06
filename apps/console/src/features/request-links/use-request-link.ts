import { fetchRecordRequest, fetchRequestLinkOptions, requestLinkResource, type RequestLinkedKind, type RequestLinkOption } from "@/data/request-links"
import { useWorkspaceResource } from "@/hooks/use-workspace-resource"
import { useWorkspace } from "@/lib/workspace-context"
import { useCallback } from "react"
import { useRequestLinkChange } from "./use-request-link-change"

type LinkData = { requestId: string | null; options: RequestLinkOption[] }
const emptyData: LinkData = { requestId: null, options: [] }

export function useRequestLink(kind: RequestLinkedKind, id: string) {
  const { currentWorkspaceId, role } = useWorkspace()
  const source = requestLinkResource(kind, id)
  const fetcher = useCallback(async (workspaceId: string): Promise<LinkData> => {
    const [requestId, options] = await Promise.all([fetchRecordRequest(kind, id, workspaceId), fetchRequestLinkOptions(workspaceId)])
    return { requestId, options }
  }, [id, kind])
  const resource = useWorkspaceResource({ emptyValue: emptyData, resource: source, fetcher, workspaceId: currentWorkspaceId })
  const { data, load } = resource
  const canUpdate = role?.can_update === true && resource.hasData
  const loadError = resource.error ?? resource.refreshError
  const mutation = useRequestLinkChange(resource.cacheScope, source, canUpdate && !loadError, load)

  function unlink(): void { void mutation.change(kind, id, null, data.requestId) }
  function select(value: string | null): void { if (value) void mutation.change(kind, id, value, data.requestId) }
  function retry(): void { void load(true) }

  return {
    state: {
      requestId: data.requestId, label: data.options.find((option) => option.id === data.requestId)?.label ?? "Linked request",
      options: data.options.map((option) => ({ value: option.id, label: option.label })),
      hasData: resource.hasData, isLoading: resource.isLoading, isFetching: resource.isFetching, loadError,
      isDisabled: mutation.isSaving || Boolean(loadError), notice: mutation.notice,
    },
    actions: { select, unlink, retry },
    meta: { canUpdate },
  }
}

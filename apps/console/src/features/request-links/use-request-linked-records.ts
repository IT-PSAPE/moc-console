import { fetchRequestLinkedRecords, type RequestLinkedRecord } from "@/data/request-links"
import { useWorkspaceResource } from "@/hooks/use-workspace-resource"
import { useWorkspace } from "@/lib/workspace-context"
import { useRequestLinkChange } from "./use-request-link-change"

const emptyRecords: RequestLinkedRecord[] = []

export function useRequestLinkedRecords(requestId: string, enabled = true) {
  const { currentWorkspaceId, role } = useWorkspace()
  const resource = useWorkspaceResource({ emptyValue: emptyRecords, resource: "request-linked-records", fetcher: fetchRequestLinkedRecords, workspaceId: currentWorkspaceId, enabled })
  const { data, load } = resource
  const canUpdate = role?.can_update === true && resource.hasData
  const loadError = resource.error ?? resource.refreshError
  const mutation = useRequestLinkChange(resource.cacheScope, requestId, enabled && canUpdate && !loadError, load)

  function link(key: string | null): void {
    const record = data.find((item) => item.key === key && item.requestId === null)
    if (record) void mutation.change(record.kind, record.id, requestId, record.requestId)
  }

  function unlink(record: RequestLinkedRecord): void {
    void mutation.change(record.kind, record.id, null, record.requestId)
  }

  function retry(): void {
    resource.invalidate()
    void load(true)
  }

  return {
    state: {
      records: data.filter((record) => record.requestId === requestId),
      options: data.filter((record) => record.requestId === null).map((record) => ({ value: record.key, label: `${record.label} · ${record.detail}` })),
      hasData: resource.hasData, isLoading: resource.isLoading, isFetching: resource.isFetching, loadError,
      isDisabled: mutation.isSaving || Boolean(loadError), notice: mutation.notice,
    },
    actions: { link, unlink, retry },
    meta: { canUpdate },
  }
}

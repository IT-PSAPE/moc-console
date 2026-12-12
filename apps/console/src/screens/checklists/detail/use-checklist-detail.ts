import { useChecklistEditor } from "@/features/checklists/use-checklist-editor"
import { useWorkspaceCacheLifecycle } from '@/hooks/use-workspace-cache-lifecycle'
import { useEffect, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"
import { useBreadcrumbOverride } from "@moc/ui/components/navigation/breadcrumb"
import { useChecklists } from "@/features/checklists/checklists-provider"
import { routes } from "@/screens/console-routes"
import { useWorkspace } from "@/lib/workspace-context";
import type { Checklist } from "@moc/types/checklists"
import { useRecordWorkspaceLink } from "@/hooks/use-record-workspace-link"

export function useChecklistDetail() {
  const { id } = useParams<{ id: string }>()
  const { currentWorkspaceId, role } = useWorkspace()
  const workspaceId = role?.can_read === false ? null : currentWorkspaceId
  const { generation } = useWorkspaceCacheLifecycle()
  const {
    state: { checklists, checklistsError, isLoadingChecklists },
    actions: { loadChecklists, retryChecklists },
  } = useChecklists()
  const navigate = useNavigate()
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const currentKey = `${workspaceId ?? "none"}:${generation}:${id ?? "none"}`
  const checklist = checklists.find((item) => item.id === id) ?? null
  const isLoading = Boolean(!checklist && id && workspaceId && (isLoadingChecklists || loadedKey !== currentKey))
  const error = loadedKey === currentKey ? checklistsError : null
  const link = useRecordWorkspaceLink("checklist", id, !checklist && !isLoading && !error)
  const editor = useChecklistEditor(checklist, closeDeletedChecklist)

  useBreadcrumbOverride(id ?? "", checklist?.name)

  useEffect(() => {
    if (!id || !workspaceId) return

    let cancelled = false
    const requestedKey = `${workspaceId}:${generation}:${id}`

    void loadChecklists().then(() => {
      if (!cancelled) setLoadedKey(requestedKey)
    })

    return () => {
      cancelled = true
    }
  }, [workspaceId, generation, id, loadChecklists])

  function closeDeletedChecklist(target: Checklist) {
    navigate(`/${target.kind === "template" ? routes.checklistTemplates : routes.checklists}`)
  }

  return {
    ...editor,
    meta: {
      ...editor.meta,
      checklist,
      error: error ?? link.error,
      isLoading: isLoading || link.isLoading,
      retry: link.error ? link.retry : retryChecklists,
    },
  }
}

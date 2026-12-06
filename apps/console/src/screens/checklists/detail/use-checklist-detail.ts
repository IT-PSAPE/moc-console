import { useWorkspaceCacheLifecycle } from '@/hooks/use-workspace-cache-lifecycle'
import { useCallback, useEffect, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"
import { useBreadcrumbOverride } from "@moc/ui/components/navigation/breadcrumb"
import { useChecklists } from "@/features/checklists/checklists-provider"
import { getChecklistCounts } from "@/features/checklists/checklist-content"
import type { ChecklistAddRequest, ChecklistUpdate } from "@/features/checklists/checklist-types"
import { routes } from "@/screens/console-routes"
import { useWorkspace } from "@/lib/workspace-context";
import { useChecklistDelete } from "@/features/checklists/use-checklist-delete"
import type { Checklist } from "@moc/types/checklists"
import { useChecklistPermissions } from "@/features/checklists/use-checklist-permissions";
import { useCreateChecklistTemplate } from "@/features/checklists/use-create-checklist-template";
import { useRecordWorkspaceLink } from "@/hooks/use-record-workspace-link"

export function useChecklistDetail() {
  const { id } = useParams<{ id: string }>()
  const { currentWorkspaceId, role } = useWorkspace()
  const workspaceId = role?.can_read === false ? null : currentWorkspaceId
  const { generation } = useWorkspaceCacheLifecycle()
  const {
    state: { checklists, checklistsError, isLoadingChecklists },
    actions: { loadChecklists, retryChecklists, updateChecklist },
  } = useChecklists()
  const navigate = useNavigate()
  const [addRequest, setAddRequest] = useState<ChecklistAddRequest>(null)
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const currentKey = `${workspaceId ?? "none"}:${generation}:${id ?? "none"}`
  const checklist = checklists.find((item) => item.id === id) ?? null
  const isLoading = Boolean(!checklist && id && workspaceId && (isLoadingChecklists || loadedKey !== currentKey))
  const error = loadedKey === currentKey ? checklistsError : null
  const link = useRecordWorkspaceLink("checklist", id, !checklist && !isLoading && !error)
  const counts = checklist ? getChecklistCounts(checklist) : { total: 0, checked: 0 }
  const permissions = useChecklistPermissions()
  const templateCreation = useCreateChecklistTemplate(checklist)
  const deletion = useChecklistDelete(checklist, closeDeletedChecklist)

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

  const update = useCallback((change: ChecklistUpdate) => id && permissions.canEdit ? updateChecklist(id, change) : Promise.resolve(), [id, permissions.canEdit, updateChecklist])

  function updateName(name: string) {
    if (checklist) void update(current => ({ ...current, name }))
  }

  function updateDescription(description: string) {
    if (checklist) void update(current => ({ ...current, description }))
  }


  function closeDeletedChecklist(target: Checklist) {
    navigate(`/${target.kind === "template" ? routes.checklistTemplates : routes.checklists}`)
  }

  function addItem() {
    if (permissions.canEdit) setAddRequest({ type: "item", target: "top" })
  }

  function addSection() {
    if (permissions.canEdit) setAddRequest({ type: "section" })
  }

  function dismissAdd() {
    setAddRequest(null)
  }

  return {
    deleteDialog: deletion.dialog,
    state: { addRequest, ...templateCreation.state },
    actions: { openDelete: deletion.openDelete, ...templateCreation.actions, addItem, addSection, dismissAdd, update, updateName, updateDescription },
    meta: {
      checklist,
      counts,
      error: error ?? link.error,
      isLoading: isLoading || link.isLoading,
      retry: link.error ? link.retry : retryChecklists,
      ...permissions,
    },
  }
}

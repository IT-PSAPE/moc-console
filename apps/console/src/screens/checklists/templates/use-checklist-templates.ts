import { useCallback, useEffect, useMemo, useState } from "react"
import { useChecklists } from "@/features/checklists/checklists-provider"
import { randomId } from "@moc/utils/random-id"
import type { Checklist } from "@moc/types/checklists"
import { useChecklistPermissions } from "@/features/checklists/use-checklist-permissions"
import { useCreateIntent } from "@/hooks/use-create-intent"
import { CreatedRecordReviewError } from "@/utils/created-record-review-error"

export function useChecklistTemplates() {
  const {
    state: { checklists, isLoadingChecklists, isInitialLoadingChecklists, checklistsError },
    actions: { loadChecklists, retryChecklists, createChecklist },
  } = useChecklists()
  const [search, setSearch] = useState("")
  const [modalOpen, setModalOpen] = useState(false)
  const permissions = useChecklistPermissions()

  useEffect(() => {
    void loadChecklists()
  }, [loadChecklists])

  const templates = useMemo(() => checklists.filter((checklist) => checklist.kind === "template"), [checklists])
  const filteredTemplates = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return templates
    return templates.filter((checklist) => checklist.name.toLowerCase().includes(query) || checklist.description.toLowerCase().includes(query))
  }, [search, templates])

  const create = useCallback(async ({ name, description }: { name: string; description: string }, id?: string): Promise<void> => {
    if (!permissions.canCreate) throw new Error("Creating checklist templates requires create permission.")
    const now = new Date().toISOString()
    const checklist: Checklist = {
      id: id ?? randomId(),
      kind: "template",
      name,
      description,
      items: [],
      sections: [],
      createdAt: now,
      updatedAt: now,
    }
    const saved = await createChecklist(checklist)
    if (saved.name !== name || saved.description !== description) {
      throw new CreatedRecordReviewError("The earlier checklist template was created with different details. Review it before starting a new form.", `/checklists/${saved.id}`)
    }
  }, [createChecklist, permissions.canCreate])

  function openCreate() {
    setModalOpen(true)
  }

  useCreateIntent({ template: permissions.canCreate ? openCreate : undefined })

  return {
    state: { search, modalOpen },
    actions: { setSearch, setModalOpen, openCreate, create, retry: retryChecklists },
    meta: { templates: filteredTemplates, isLoading: isLoadingChecklists, isInitialLoading: isInitialLoadingChecklists, error: checklistsError, ...permissions },
  }
}

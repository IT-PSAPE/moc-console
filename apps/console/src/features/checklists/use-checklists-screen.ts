import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Checklist } from '@moc/types/checklists'
import { routes } from '@/screens/console-routes'
import type { ChecklistRunSubmit } from './use-create-checklist-run'
import { useChecklists } from './checklists-provider'
import { partitionChecklistRuns } from './run-status'
import { useListDetailSelection } from '@/hooks/use-list-detail-selection'
import { useCreateIntent } from '@/hooks/use-create-intent'
import { useQueryText } from '@/hooks/use-query-text'
import { useViewQuery } from '@/hooks/use-view-query'
import { matchesChecklistSearch } from './checklist-helpers'
import { useChecklistPermissions } from './use-checklist-permissions'
import { CreatedRecordReviewError } from '@/utils/created-record-review-error'
import { useIsLandscape } from '@moc/ui/hooks/use-is-landscape'

const checklistViews = ["runs", "mine"] as const

export function useChecklistsScreen() {
    const { state: checklistState, actions: checklistActions } = useChecklists()
    const { loadChecklists, retryChecklists, createChecklistInstance, createBlankChecklist } = checklistActions
    const permissions = useChecklistPermissions()
    const navigate = useNavigate()
    const isPhone = useIsLandscape()
    const [modalOpen, setModalOpen] = useState(false)
    const [modalTemplate, setModalTemplate] = useState<Checklist | null>(null)
    const [search, setSearch] = useQueryText()
    const [view, changeView] = useViewQuery(checklistViews, "runs")
    const templates = useMemo(() => checklistState.checklists.filter((checklist) => checklist.kind === 'template'), [checklistState.checklists])
    const runs = useMemo(() => checklistState.checklists.filter((checklist) => checklist.kind === 'instance'), [checklistState.checklists])
    const filtered = useMemo(() => {
        const query = search.trim().toLowerCase()
        return runs.filter((checklist) => matchesChecklistSearch(checklist, query))
    }, [runs, search])
    const groups = useMemo(() => partitionChecklistRuns(filtered), [filtered])
    const detail = useListDetailSelection<Checklist>(runs, { isLoading: checklistState.isInitialLoadingChecklists })
    const { close: closeDetail, select: selectChecklist } = detail.actions

    useEffect(() => { void loadChecklists() }, [loadChecklists])

    const pickBlank = useCallback(() => {
        setModalTemplate(null)
        setModalOpen(true)
    }, [])

    const pickTemplate = useCallback((template: Checklist) => {
        setModalTemplate(template)
        setModalOpen(true)
    }, [])

    const submit = useCallback(async (input: ChecklistRunSubmit, isCurrent: () => boolean) => {
        if (!permissions.canCreate) throw new Error("Creating checklist runs requires create permission.")
        const saved = input.kind === 'template'
            ? await createChecklistInstance(input.template, { id: input.id, name: input.name, description: input.description })
            : await createBlankChecklist({ id: input.id, name: input.name, description: input.description })
        if (saved.name !== input.name || saved.description !== input.description) {
            throw new CreatedRecordReviewError("The earlier checklist run was created with different details. Review it before starting a new form.", `/checklists/${saved.id}`)
        }
        if (!isCurrent()) return
        if (isPhone) navigate(`/${routes.checklists}/${saved.id}`)
        else selectChecklist(saved)
    }, [createBlankChecklist, createChecklistInstance, isPhone, navigate, permissions.canCreate, selectChecklist])

    const openTemplates = useCallback(() => navigate(`/${routes.checklistTemplates}`), [navigate])

    useCreateIntent({ checklist: permissions.canCreate ? pickBlank : undefined })

    return {
        state: { modalOpen, modalTemplate, templates, active: groups.active, completed: groups.completed, detailOpen: detail.state.isOpen, selectedChecklist: detail.state.selectedItem, isLoading: checklistState.isLoadingChecklists, isInitialLoading: checklistState.isInitialLoadingChecklists, error: checklistState.checklistsError, search, view },
        actions: { closeDetail, selectChecklist, setModalOpen, pickBlank, pickTemplate, submit, openTemplates, retry: retryChecklists, setSearch, changeView },
        meta: { filtered, ...permissions },
    }
}

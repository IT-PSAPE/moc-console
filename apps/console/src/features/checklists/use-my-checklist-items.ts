import { useChecklistActivitySession } from "./use-checklist-activity-session"
import type { Checklist, ChecklistItem } from "@moc/types/checklists"
import { useEffect, useId, useLayoutEffect, useRef } from "react"
import { fetchAssignedChecklistItemIds } from "@/data/fetch-checklists"
import { assignedChecklistItemsResource } from "@/data/mutate-checklist-assignees"
import { useWorkspaceResource } from "@/hooks/use-workspace-resource"
import { useAuth } from "@/lib/auth-context"
import { useWorkspace } from "@/lib/workspace-context"
import { getAllItems, matchesChecklistSearch, updateChecklistItem } from "./checklist-helpers"
import { useChecklists } from "./checklists-provider"
import { useChecklistPermissions } from "./use-checklist-permissions"

const emptyIds: string[] = []

type ChecklistItemFocus = { item: HTMLElement; candidates: HTMLElement[] }

function captureItemFocus(scope: HTMLElement, item: HTMLElement): ChecklistItemFocus | null {
    const controls = Array.from(scope.querySelectorAll<HTMLElement>('[role="checkbox"]'))
    const index = controls.indexOf(item)
    if (index < 0) return null
    return { item, candidates: [...controls.slice(index + 1), ...controls.slice(0, index).reverse()] }
}

export type AssignedChecklistRun = {
    id: string
    name: string
    items: ChecklistItem[]
}

function groupAssignedItems(checklists: Checklist[], assignedIds: string[], search: string, failedRuns: ReadonlySet<string>): AssignedChecklistRun[] {
    const assigned = new Set(assignedIds)
    const query = search.trim().toLowerCase()
    return checklists.flatMap(checklist => {
        if (checklist.kind !== "instance") return []
        const matchesRun = matchesChecklistSearch(checklist, query)
        const assignedItems = getAllItems(checklist).filter(item => assigned.has(item.id))
        const items = assignedItems.filter(item => !item.checked && (matchesRun || item.label.toLowerCase().includes(query)))
        const hasSaveError = assignedItems.length > 0 && failedRuns.has(checklist.id)
        return items.length || hasSaveError ? [{ id: checklist.id, name: checklist.name, items }] : []
    })
}

export function useMyChecklistItems(search: string) {
    const activitySessionId = useChecklistActivitySession("mine")
    const { user } = useAuth()
    const { currentWorkspaceId } = useWorkspace()
    const { canEdit } = useChecklistPermissions()
    const { state: { checklists, checklistSaveErrors }, actions: { updateChecklist } } = useChecklists()
    const assignments = useWorkspaceResource({
        emptyValue: emptyIds,
        fetcher: fetchAssignedChecklistItemIds,
        resource: assignedChecklistItemsResource(user?.id ?? ""),
        workspaceId: currentWorkspaceId,
        enabled: Boolean(user?.id),
        refreshWhileVisible: true,
    })
    const groups = groupAssignedItems(checklists, assignments.data, search, new Set(Object.keys(checklistSaveErrors)))
    const loadError = assignments.error ?? assignments.refreshError
    const itemFocus = useRef<ChecklistItemFocus | null>(null)
    const scopeId = useId()

    useEffect(() => {
        function clearFocus(): void { itemFocus.current = null }

        function clearOnFocusChange(event: FocusEvent): void {
            const tracked = itemFocus.current
            if (!tracked || event.target === tracked.item) return
            if (event.target === document.body && !tracked.item.isConnected) return
            clearFocus()
        }

        document.addEventListener("pointerdown", clearFocus, true)
        document.addEventListener("focusin", clearOnFocusChange)
        return () => {
            document.removeEventListener("pointerdown", clearFocus, true)
            document.removeEventListener("focusin", clearOnFocusChange)
        }
    }, [])

    useLayoutEffect(() => {
        const scope = document.getElementById(scopeId)
        const tracked = itemFocus.current
        if (!scope || !tracked) return
        const { activeElement, body } = scope.ownerDocument
        if (activeElement === tracked.item) {
            itemFocus.current = captureItemFocus(scope, tracked.item)
            return
        }

        itemFocus.current = null
        if (tracked.item.isConnected || (activeElement && activeElement !== body)) return
        const nextItem = tracked.candidates.find(item => scope.contains(item) && item.tabIndex >= 0 && item.getAttribute("aria-disabled") !== "true")
        // Keep tracking the replacement if a refresh also removes it.
        if (nextItem) itemFocus.current = captureItemFocus(scope, nextItem)
        const target = nextItem ?? scope
        target.focus()
    }, [groups, scopeId])

    function itemRowId(itemId: string): string { return `${scopeId}-${itemId}` }

    function completeItem(runId: string, itemId: string): void {
        if (!canEdit || loadError || !assignments.data.includes(itemId)) return
        const scope = document.getElementById(scopeId)
        const row = document.getElementById(itemRowId(itemId))
        const active = scope?.ownerDocument.activeElement
        if (scope && active instanceof HTMLElement && row?.contains(active) && active.matches(":focus-visible")) {
            itemFocus.current = captureItemFocus(scope, active)
        }
        void updateChecklist(runId, checklist => updateChecklistItem(checklist, itemId, item => ({ ...item, checked: true })), activitySessionId)
    }

    function retry(): void { void assignments.load(true) }

    return {
        state: { groups, loadError, hasData: assignments.hasData, loading: assignments.isInitialLoading, fetching: assignments.isFetching },
        actions: { completeItem, retry },
        meta: { canEdit, itemRowId, scopeId },
    }
}

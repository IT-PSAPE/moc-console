import type { Checklist, ChecklistItem } from '@moc/types/checklists'

// ─── Helpers ────────────────────────────────────────────────────────

export function getAllItems(checklist: Checklist): ChecklistItem[] {
    return [
        ...checklist.items,
        ...checklist.sections.flatMap((s) => s.items),
    ]
}

export function updateChecklistItem(checklist: Checklist, itemId: string, update: (item: ChecklistItem) => ChecklistItem): Checklist {
    function updateItem(item: ChecklistItem): ChecklistItem {
        return item.id === itemId ? update(item) : item
    }

    return {
        ...checklist,
        items: checklist.items.map(updateItem),
        sections: checklist.sections.map(section => ({ ...section, items: section.items.map(updateItem) })),
    }
}

export function matchesChecklistSearch(checklist: Checklist, query: string): boolean {
    return checklist.name.toLowerCase().includes(query) || checklist.description.toLowerCase().includes(query)
}

export function getChecklistCounts(checklist: Checklist) {
    const all = getAllItems(checklist)
    return { total: all.length, checked: all.filter((i) => i.checked).length }
}

export function reorder<T>(list: T[], fromIndex: number, toIndex: number): T[] {
    const result = [...list]
    const [moved] = result.splice(fromIndex, 1)
    result.splice(toIndex, 0, moved)
    return result
}

export function findItemContainer(checklist: Checklist, itemId: string): string | null {
    if (checklist.items.some((i) => i.id === itemId)) return 'top'
    for (const s of checklist.sections) {
        if (s.items.some((i) => i.id === itemId)) return s.id
    }
    return null
}

export function findItem(checklist: Checklist, itemId: string): ChecklistItem | null {
    const top = checklist.items.find((i) => i.id === itemId)
    if (top) return top
    for (const s of checklist.sections) {
        const found = s.items.find((i) => i.id === itemId)
        if (found) return found
    }
    return null
}

export function removeItemFrom(checklist: Checklist, itemId: string): Checklist {
    return {
        ...checklist,
        items: checklist.items.filter((i) => i.id !== itemId),
        sections: checklist.sections.map((s) => ({
            ...s,
            items: s.items.filter((i) => i.id !== itemId),
        })),
    }
}

export function insertItemAt(checklist: Checklist, containerId: string, item: ChecklistItem, index: number): Checklist {
    if (containerId === 'top') {
        const items = [...checklist.items]
        items.splice(index, 0, item)
        return { ...checklist, items }
    }
    return {
        ...checklist,
        sections: checklist.sections.map((s) => {
            if (s.id !== containerId) return s
            const items = [...s.items]
            items.splice(index, 0, item)
            return { ...s, items }
        }),
    }
}

export function findItemPosition(checklist: Checklist, itemId: string): { containerId: string; index: number } | null {
    const topIndex = checklist.items.findIndex((i) => i.id === itemId)
    if (topIndex >= 0) return { containerId: 'top', index: topIndex }
    for (const s of checklist.sections) {
        const index = s.items.findIndex((i) => i.id === itemId)
        if (index >= 0) return { containerId: s.id, index }
    }
    return null
}

/** Puts a deleted item back where it was; falls back to the top when its section is gone and never duplicates it. */
export function restoreItemAt(checklist: Checklist, containerId: string, item: ChecklistItem, index: number): Checklist {
    if (findItem(checklist, item.id)) return checklist
    const section = checklist.sections.find((s) => s.id === containerId)
    const target = section ? containerId : 'top'
    const size = section ? section.items.length : checklist.items.length
    return insertItemAt(checklist, target, item, Math.min(Math.max(index, 0), size))
}

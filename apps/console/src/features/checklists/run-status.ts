import type { Checklist } from '@moc/types/checklists'
import { getChecklistCounts } from './checklist-helpers'

export function isChecklistRunComplete(checklist: Checklist) {
    const { total, checked } = getChecklistCounts(checklist)
    return total > 0 && total === checked
}

export function partitionChecklistRuns(checklists: Checklist[]) {
    const active = checklists.filter((checklist) => !isChecklistRunComplete(checklist))
    const completed = checklists.filter((checklist) => isChecklistRunComplete(checklist))

    return {
        active,
        completed,
    }
}

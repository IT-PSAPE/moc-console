import type { ActivityChange, ItemActivity } from '@moc/types/discussion'
import { formatChangeValue, formatDiscussionActor, formatDiscussionTime, humanizeDiscussionValue } from './discussion-formatters'
import type { ActivityChangeView, ActivityView } from './discussion-types'

type SessionEvent = { type: string; details: Record<string, unknown>; changes: ActivityChange[] }

const changeFields: Record<string, string> = { label: 'Name', sort_order: 'Position', section_id: 'Section' }

function eventRecords(activity: ItemActivity): SessionEvent[] {
    if (!Array.isArray(activity.details.events)) return []
    return activity.details.events.flatMap((event) => {
        if (!event || typeof event !== 'object') return []
        const record = event as Record<string, unknown>
        const details = record.details && typeof record.details === 'object' ? record.details as Record<string, unknown> : {}
        const changes = Array.isArray(record.changes) ? record.changes as ActivityChange[] : []
        return [{ type: typeof record.type === 'string' ? record.type : 'updated', details, changes }]
    })
}

function countSummary(type: string, count: number): string {
    const summaries: Record<string, string> = {
        item_completed: `completed ${count} ${count === 1 ? 'item' : 'items'}`,
        item_reopened: `reopened ${count} ${count === 1 ? 'item' : 'items'}`,
        item_added: `added ${count} ${count === 1 ? 'item' : 'items'}`,
        item_removed: `removed ${count} ${count === 1 ? 'item' : 'items'}`,
        assignee_added: `assigned ${count} ${count === 1 ? 'duty' : 'duties'}`,
        assignee_removed: `unassigned ${count} ${count === 1 ? 'duty' : 'duties'}`,
        member_added: `added ${count} ${count === 1 ? 'member' : 'members'}`,
        member_removed: `removed ${count} ${count === 1 ? 'member' : 'members'}`,
        item_updated: `updated ${count} ${count === 1 ? 'task' : 'tasks'}`,
        section_added: `added ${count} ${count === 1 ? 'section' : 'sections'}`,
        section_removed: `removed ${count} ${count === 1 ? 'section' : 'sections'}`,
        section_updated: `updated ${count} ${count === 1 ? 'section' : 'sections'}`,
        updated: 'edited checklist details',
    }
    return summaries[type] ?? `${count} ${humanizeDiscussionValue(type).toLowerCase()}`
}

function eventDescription(event: SessionEvent): string {
    const label = typeof event.details.label === 'string' ? event.details.label.trim() : ''
    const itemLabel = typeof event.details.item_label === 'string' ? event.details.item_label.trim() : ''
    switch (event.type) {
        case 'item_completed': return `Completed ${label || 'a task'}`
        case 'item_reopened': return `Reopened ${label || 'a task'}`
        case 'item_added': return `Added task ${label || ''}`.trim()
        case 'item_removed': return `Removed task ${label || ''}`.trim()
        case 'assignee_added': return `Assigned ${label || 'a member'} to ${itemLabel || 'a task'}`
        case 'assignee_removed': return `Unassigned ${label || 'a member'} from ${itemLabel || 'a task'}`
        case 'member_added': return `Added ${label || 'a member'} to the checklist roster`
        case 'member_removed': return `Removed ${label || 'a member'} from the checklist roster`
        case 'section_added': return `Added section ${label}`
        case 'section_removed': return `Removed section ${label}`
        case 'section_updated': return `Updated section ${label}`
        case 'item_updated': return event.changes.some(change => change.field === 'section_id') ? `Moved ${label} between sections` : `Updated task ${label}`
        case 'updated': return 'Saved checklist details'
        case 'created': return 'Created checklist'
        case 'deleted': return 'Deleted checklist'
        default: return `${humanizeDiscussionValue(event.type)}${label ? ` · ${label}` : ''}`
    }
}

function eventChanges(event: SessionEvent): ActivityChangeView[] {
    // The event line already names the person, task and action. Keep the
    // before/after display for edits, without repeating every check or assignment.
    if (event.type.endsWith('_added') || event.type.endsWith('_removed')) return []
    const label = typeof event.details.label === 'string' ? event.details.label : ''
    const context = event.type.startsWith('section_') ? 'Section' : 'Task'
    return event.changes.filter(change => change.field !== 'checked' && change.field !== 'section_id').map((change) => {
        const field = changeFields[change.field] ?? humanizeDiscussionValue(change.field)
        return {
            field: label ? `${context} · ${label} · ${field}` : field,
            before: formatChangeValue(change.before, change.field),
            after: formatChangeValue(change.after, change.field),
        }
    })
}

export function formatChecklistSession(activity: ItemActivity, now: number): ActivityView {
    const counts = activity.details.counts && typeof activity.details.counts === 'object' ? activity.details.counts as Record<string, unknown> : {}
    const summaries = Object.entries(counts).flatMap(([type, count]) => typeof count === 'number' && count > 0 ? [countSummary(type, count)] : [])
    const events = eventRecords(activity)
    const descriptions = events.map(eventDescription)
    const changes = events.flatMap(eventChanges)
    return {
        id: activity.id, actor: formatDiscussionActor(activity.actor), time: formatDiscussionTime(activity.createdAt, now),
        action: summaries.length ? summaries.join(' · ') : 'updated this checklist', description: descriptions.join('\n'), changes,
        expandable: descriptions.length > 0 || changes.length > 0,
        changesLabel: `View ${events.length} ${events.length === 1 ? 'change' : 'changes'}`, links: [],
    }
}

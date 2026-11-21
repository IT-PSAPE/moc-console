import type { Request, RequestCategoryDefinition } from '@moc/types/requests'
import { statusLabel } from '@moc/types/requests'
import { formatUtcIsoInBrowserTimeZone } from '@moc/utils/browser-date-time'
import type { EditConflictFields } from '@moc/utils/edit-conflict-details'

export function getRequestConflictFields(categories: readonly RequestCategoryDefinition[]): EditConflictFields<Request> {
  function formatCategory(request: Request): string {
    return categories.find(category => category.key === request.category)?.name ?? request.categoryName ?? request.category
  }

  return {
    title: { label: 'Title' },
    requestedBy: { label: 'Requested by' },
    category: { label: 'Type', format: formatCategory },
    status: { label: 'Status', format: request => statusLabel[request.status] },
    dueDate: { label: 'Due date', format: request => formatUtcIsoInBrowserTimeZone(request.dueDate, { dateStyle: 'medium', timeStyle: 'long' }) },
  }
}

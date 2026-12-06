import { moc } from '@/lib/moc-client'
import { requireBrowserDateTimeInput } from '@moc/utils/browser-date-time'
import { workspaceId } from '@/lib/workspace'
import type { RequestFormData, SubmitRequestResult } from '@/types/request'

export async function submitPublicRequest(data: RequestFormData, submissionId: string): Promise<SubmitRequestResult> {
  const result = await moc.publicSubmissions.submitRequest(workspaceId, {
    category: data.category,
    who: data.who, what: data.what, whenText: data.whenText, whereText: data.whereText,
    why: data.why, how: data.how,
    title: data.title.trim(),
    requestedBy: data.requestedBy.trim(),
    dueDate: requireBrowserDateTimeInput(data.dueDate),
    flow: data.flow || null,
  }, submissionId)
  if (typeof result?.id !== 'string' || typeof result.trackingCode !== 'string' || !result.trackingCode) {
    throw new Error('We couldn’t confirm your request. Retry to check whether it was received.')
  }
  moc.publicSubmissions.notifyCreated('request', result.id, result.trackingCode)
  return { ...result, title: result.title ?? data.title.trim(), detailsChanged: result.detailsChanged === true }
}

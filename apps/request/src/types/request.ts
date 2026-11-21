import type { DateTimeFieldsDraftValue } from '@moc/ui/components/form/date-time-fields'

export type RequestStatus = 'not_started' | 'in_progress' | 'completed' | 'archived'
export type RequestCategory = string

export type RequestFormData = {
  title: string
  requestedBy: string
  dueDate: string
  dueDateParts?: DateTimeFieldsDraftValue
  category: RequestCategory
  who: string
  what: string
  whenText: string
  whereText: string
  why: string
  how: string
  flow: string
}

export type SubmitRequestResult = {
  id: string
  trackingCode: string
  title: string
  detailsChanged: boolean
}

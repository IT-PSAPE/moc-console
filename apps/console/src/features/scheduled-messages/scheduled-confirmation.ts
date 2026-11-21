import type { ScheduledMessageDraft } from './scheduled-message-drafts'

export type ScheduledConfirmation = { op: string; data: unknown; title: string; label: string; description: string; draft?: ScheduledMessageDraft }

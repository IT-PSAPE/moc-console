import { createContext, useContext, useEffect } from 'react'
import { useModalCloseGuard } from '@moc/ui/components/overlays/use-modal-close-guard'

export type CreateStreamTab = 'youtube' | 'zoom'
export type CreateDraftEntry = { isDirty: boolean; requestClose: () => void }
type CreateStreamDraftsValue = {
  actions: { report: (id: CreateStreamTab, entry: CreateDraftEntry | null) => void; requestClose: () => void }
}

/** Lets both create forms stay mounted under one modal while a single close guard watches every draft. */
export const CreateStreamDraftsContext = createContext<CreateStreamDraftsValue | null>(null)

/** Close guard for a stream or meeting form: its own when standalone, the shared one inside the create modal. */
export function useStreamFormCloseGuard(id: CreateStreamTab, isDirty: boolean, requestClose: () => void): void {
  const drafts = useContext(CreateStreamDraftsContext)
  const report = drafts?.actions.report
  useModalCloseGuard(drafts ? drafts.actions.requestClose : requestClose)

  useEffect(() => {
    if (!report) return
    report(id, { isDirty, requestClose })
    return () => report(id, null)
  }, [id, isDirty, report, requestClose])
}

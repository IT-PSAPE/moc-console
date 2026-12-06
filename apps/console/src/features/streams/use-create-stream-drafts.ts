import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CreateDraftEntry, CreateStreamTab } from './create-stream-drafts-context'

type CreateStreamDraftsOptions = { open: boolean; initialTab?: CreateStreamTab; youtubeAvailable: boolean; zoomAvailable: boolean; onOpenChange: (open: boolean) => void }

function isCreateStreamTab(value: string): value is CreateStreamTab {
  return value === 'youtube' || value === 'zoom'
}

/** Owns the active create tab and routes every close request to the draft that has unsaved changes. */
export function useCreateStreamDrafts({ open, initialTab: preferredTab, youtubeAvailable, zoomAvailable, onOpenChange }: CreateStreamDraftsOptions) {
  const canUsePreferred = preferredTab === 'youtube' ? youtubeAvailable : preferredTab === 'zoom' ? zoomAvailable : false
  const initialTab: CreateStreamTab = preferredTab && canUsePreferred ? preferredTab : youtubeAvailable ? 'youtube' : 'zoom'
  const [tab, setTab] = useState<CreateStreamTab>(initialTab)
  const [wasOpen, setWasOpen] = useState(open)
  const entries = useRef(new Map<CreateStreamTab, CreateDraftEntry>())
  const tabRef = useRef(tab)

  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setTab(initialTab)
  }

  useEffect(() => { tabRef.current = tab }, [tab])

  const report = useCallback((id: CreateStreamTab, entry: CreateDraftEntry | null): void => {
    if (entry) entries.current.set(id, entry)
    else entries.current.delete(id)
  }, [])

  const requestClose = useCallback((): void => {
    const active = tabRef.current
    const other: CreateStreamTab = active === 'youtube' ? 'zoom' : 'youtube'
    const dirty = [active, other].find(id => entries.current.get(id)?.isDirty)
    const target = dirty ?? active
    if (dirty && dirty !== active) setTab(dirty)
    const entry = entries.current.get(target)
    if (entry) entry.requestClose()
    else onOpenChange(false)
  }, [onOpenChange])

  function changeTab(value: string): void {
    if (isCreateStreamTab(value)) setTab(value)
  }

  const context = useMemo(() => ({ actions: { report, requestClose } }), [report, requestClose])

  const title = tab === 'zoom' ? 'New meeting' : 'New stream'

  return { state: { tab, title }, actions: { changeTab }, context }
}

import { useState } from 'react'
import { loadRecentSubmissions, removeRecentSubmission } from '@/data/recent-submissions'

// The list is re-read each time it becomes visible so deletions and renames made
// while a submission was open are reflected.
export function useRecentSubmissions(visible: boolean) {
  const [items, setItems] = useState(loadRecentSubmissions)
  const [wasVisible, setWasVisible] = useState(visible)

  if (visible !== wasVisible) {
    setWasVisible(visible)
    if (visible) setItems(loadRecentSubmissions())
  }

  function remove(code: string): void {
    setItems(removeRecentSubmission(code))
  }

  return { state: { items }, actions: { remove } }
}

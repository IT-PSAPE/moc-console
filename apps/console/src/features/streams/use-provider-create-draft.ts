import { useEffect, useRef } from 'react'
import { acknowledgeProviderCreateAttempt, createProviderCreateAttempt } from '@/data/provider-create-attempt'

/** Holds the saved creation a form resumes, fresh per scope. */
export function useProviderCreateDraft(scope: string) {
  const attempt = useRef(createProviderCreateAttempt())
  useEffect(() => { attempt.current = createProviderCreateAttempt() }, [scope])

  async function complete(): Promise<void> {
    const submitted = attempt.current
    if (submitted.stage !== 'complete') return
    try {
      await acknowledgeProviderCreateAttempt(submitted)
      if (attempt.current === submitted) attempt.current = createProviderCreateAttempt()
    } catch { /* A durable creation stays successful; its receipt remains available on reopening. */ }
  }

  return { attempt, actions: { complete } }
}

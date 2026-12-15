import { useRef, useState } from "react"
import { ProviderCreateValidationError, type ProviderCreateIssue } from "@/utils/provider-create-validation"

type IssueField = ProviderCreateIssue["field"]

/** Problems found before anything is sent, shown under their fields until the field changes. */
export function useProviderCreateIssues() {
  const [issues, setIssues] = useState<ProviderCreateIssue[]>([])
  const rejected = useRef(false)

  function set(next: ProviderCreateIssue[]): void {
    setIssues(next)
  }

  function clear(field: IssueField): void {
    setIssues((current) => current.some((issue) => issue.field === field) ? current.filter((issue) => issue.field !== field) : current)
  }

  function reset(): void {
    setIssues((current) => current.length ? [] : current)
  }

  /** Takes over a validation error from the save so it shows on its fields, not as a save error. */
  function reject(error: unknown): boolean {
    if (!(error instanceof ProviderCreateValidationError)) return false
    rejected.current = true
    setIssues(error.issues)
    return true
  }

  function takeRejection(): boolean {
    const value = rejected.current
    rejected.current = false
    return value
  }

  function messageFor(field: IssueField): string | undefined {
    return issues.find((issue) => issue.field === field)?.message
  }

  return { state: { issues }, actions: { set, clear, reset, reject, takeRejection }, meta: { messageFor } }
}

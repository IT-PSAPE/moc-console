import type { SubmissionDraftKind } from './submission-draft-envelope'

export type RecentSubmission = { code: string; type: SubmissionDraftKind; title: string; submittedAt: string }

const STORAGE_KEY = 'moc-request-recent-submissions-v1'
const MAX_RECENT_SUBMISSIONS = 10
const KINDS: readonly string[] = ['request', 'booking', 'venue']

function isRecentSubmission(value: unknown): value is RecentSubmission {
  if (typeof value !== 'object' || value === null) return false
  const entry = value as Record<string, unknown>
  return typeof entry.code === 'string' && entry.code.length > 0
    && typeof entry.type === 'string' && KINDS.includes(entry.type)
    && typeof entry.title === 'string' && typeof entry.submittedAt === 'string'
}

function save(entries: readonly RecentSubmission[]): void {
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries)) } catch { /* Remembered codes are a convenience; storage may be unavailable. */ }
}

export function loadRecentSubmissions(): RecentSubmission[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(isRecentSubmission).slice(0, MAX_RECENT_SUBMISSIONS) : []
  } catch {
    return []
  }
}

/** Newest first. Recording a code that is already remembered refreshes its title and keeps its original date. */
export function recordRecentSubmission(entry: Omit<RecentSubmission, 'submittedAt'> & { submittedAt?: string }): RecentSubmission[] {
  const current = loadRecentSubmissions()
  const existing = current.find((item) => item.code === entry.code)
  const next: RecentSubmission = { ...entry, submittedAt: existing?.submittedAt ?? entry.submittedAt ?? new Date().toISOString() }
  const entries = [next, ...current.filter((item) => item.code !== entry.code)].slice(0, MAX_RECENT_SUBMISSIONS)
  save(entries)
  return entries
}

/** Updates the title of a remembered submission; codes that were never remembered stay out of the list. */
export function renameRecentSubmission(code: string, title: string): void {
  const current = loadRecentSubmissions()
  if (current.some((item) => item.code === code)) save(current.map((item) => item.code === code ? { ...item, title } : item))
}

export function removeRecentSubmission(code: string): RecentSubmission[] {
  const entries = loadRecentSubmissions().filter((item) => item.code !== code)
  save(entries)
  return entries
}

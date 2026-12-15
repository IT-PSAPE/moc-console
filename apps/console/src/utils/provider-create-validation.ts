export type ProviderCreateIssue = { field: "title" | "description" | "scheduledStartTime" | "tags" | "topic" | "startTime"; message: string }

// Providers reject a start time that is already due, so leave a little room.
const MIN_LEAD_MS = 60_000
const YOUTUBE_TITLE_LIMIT = 100
const YOUTUBE_DESCRIPTION_BYTES = 5000
const YOUTUBE_TAGS_LIMIT = 500
const ZOOM_TOPIC_LIMIT = 200
const ZOOM_DESCRIPTION_LIMIT = 2000

export class ProviderCreateValidationError extends Error {
  readonly issues: ProviderCreateIssue[]

  constructor(issues: ProviderCreateIssue[]) {
    super(issues[0]?.message ?? "Check the details and try again.")
    this.name = "ProviderCreateValidationError"
    this.issues = issues
  }
}

/** Throws the first problem found, ignoring any field the caller chooses to skip. */
export function assertNoProviderCreateIssues(issues: ProviderCreateIssue[], ignoredFields: ProviderCreateIssue["field"][] = []): void {
  const remaining = issues.filter((issue) => !ignoredFields.includes(issue.field))
  if (remaining.length) throw new ProviderCreateValidationError(remaining)
}

function startTimeIssue(field: "scheduledStartTime" | "startTime", value: string, now: number): ProviderCreateIssue | null {
  const time = Date.parse(value)
  if (Number.isNaN(time)) return { field, message: "Choose a valid date and time." }
  if (time < now + MIN_LEAD_MS) return { field, message: "Choose a future start time." }
  return null
}

function hasAngleBrackets(value: string): boolean {
  return /[<>]/.test(value)
}

export function youtubeCreateIssues(input: { title: string; description: string; scheduledStartTime: string | null; tags: string[] }, now = Date.now()): ProviderCreateIssue[] {
  const issues: ProviderCreateIssue[] = []
  const title = input.title.trim()
  if (!title) issues.push({ field: "title", message: "Enter a title." })
  else if (title.length > YOUTUBE_TITLE_LIMIT) issues.push({ field: "title", message: "Use 100 characters or fewer." })
  else if (hasAngleBrackets(title)) issues.push({ field: "title", message: "Remove < and > from the title." })
  if (new TextEncoder().encode(input.description).length > YOUTUBE_DESCRIPTION_BYTES) issues.push({ field: "description", message: "Use a shorter description." })
  else if (hasAngleBrackets(input.description)) issues.push({ field: "description", message: "Remove < and > from the description." })
  if (input.scheduledStartTime) {
    const issue = startTimeIssue("scheduledStartTime", input.scheduledStartTime, now)
    if (issue) issues.push(issue)
  }
  if (input.tags.join(",").length > YOUTUBE_TAGS_LIMIT) issues.push({ field: "tags", message: "Use fewer tags." })
  return issues
}

export function zoomCreateIssues(input: { topic: string; description: string; startTime: string | null }, now = Date.now()): ProviderCreateIssue[] {
  const issues: ProviderCreateIssue[] = []
  const topic = input.topic.trim()
  if (!topic) issues.push({ field: "topic", message: "Enter a topic." })
  else if (topic.length > ZOOM_TOPIC_LIMIT) issues.push({ field: "topic", message: "Use 200 characters or fewer." })
  if (input.description.length > ZOOM_DESCRIPTION_LIMIT) issues.push({ field: "description", message: "Use a shorter description." })
  if (!input.startTime) issues.push({ field: "startTime", message: "Choose a start date and time." })
  else {
    const issue = startTimeIssue("startTime", input.startTime, now)
    if (issue) issues.push(issue)
  }
  return issues
}

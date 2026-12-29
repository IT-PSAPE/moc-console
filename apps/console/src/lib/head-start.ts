export type HeadStart<T> = {
  /** Sends the request now, before the component that needs it has rendered. */
  start: () => void
  /** Hands over the started request once. Null when there is none, or when it failed: ask again and report that. */
  take: () => Promise<T> | null
}

export function createHeadStart<T>(load: () => Promise<T>): HeadStart<T> {
  let started: Promise<T> | null = null

  function start(): void {
    const request = load()
    started = request
    request.catch(() => { if (started === request) started = null })
  }

  function take(): Promise<T> | null {
    const request = started
    started = null
    return request
  }

  return { start, take }
}

/** A provider delay that must survive the durable outbox retry boundary. */
export class NotificationRetryError extends Error {
  readonly retryAfterSeconds: number | null

  constructor(message: string, retryAfterSeconds: number | null = null) {
    super(message)
    this.name = 'NotificationRetryError'
    this.retryAfterSeconds = retryAfterSeconds
  }
}

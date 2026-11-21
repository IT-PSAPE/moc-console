import { PlatformInputError } from '../platform/input.js'

type ReviewCursor = { workspaceId: string; createdAt: string; id: string }

export function decodeDestinationReviewCursor(value: unknown, workspaceId: string): ReviewCursor | null {
  if (value === undefined || value === null) return null
  try {
    if (typeof value !== 'string' || value.length > 1000 || !/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('Invalid cursor')
    const data: unknown = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'))
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid cursor')
    const row = data as Record<string, unknown>
    if (row.workspaceId !== workspaceId || typeof row.createdAt !== 'string' || typeof row.id !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{1,6}Z$/.test(row.createdAt) ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(row.id) || !Number.isFinite(Date.parse(row.createdAt))) throw new Error('Invalid cursor')
    return { workspaceId, createdAt: row.createdAt, id: row.id.toLowerCase() }
  } catch {
    throw new PlatformInputError('Invalid notification review cursor')
  }
}

export function encodeDestinationReviewCursor(value: ReviewCursor): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url')
}

import { describe, expect, test } from 'vitest'
import type { PoolClient } from 'pg'
import { operations } from '../../../../../apps/api/server/platform/streams'
import type { PlatformContext } from '../../../../../apps/api/server/platform/context'

function context(query: (text: string, values?: unknown[]) => Promise<unknown>): PlatformContext {
  return {
    db: { query: async (text: string, values?: unknown[]) => {
      if (text.includes('integration_connection_generation')) return { rows: [{ generation: '11111111-1111-4111-8111-111111111111' }] }
      const result = await query(text, values)
      if (text.startsWith('INSERT INTO public.streams')) return { rows: [{ id: values?.[0] }] }
      return result
    } } as unknown as PoolClient,
    userId: 'verified-user',
    workspaceId: 'verified-workspace',
  }
}

describe('streams platform operations', () => {
  test('lists only within the verified workspace and requires read permission', async () => {
    let queryText = ''
    let queryValues: unknown[] = []
    const result = await operations.list.run(context(async (text, values = []) => {
      queryText = text
      queryValues = values
      return { rows: [] }
    }), {})

    expect(operations.list.permission).toBe('can_read')
    expect(queryText).toContain('WHERE workspace_id = $1')
    expect(queryText).toContain('HH24:MI:SS.US')
    expect(queryValues).toEqual(['verified-workspace'])
    expect(result).toEqual([])
  })

  test('derives workspace and creator from verified context on stream creation', async () => {
    let queryValues: unknown[] = []
    const result = await operations.insertStream.run(context(async (_text, values = []) => {
      queryValues = values
      return { rows: [] }
    }), {
      record: {
        id: '00000000-0000-4000-8000-000000000001', workspace_id: 'forged-workspace',
        youtube_broadcast_id: 'broadcast-1', youtube_stream_id: 'stream-1', title: 'Title', description: '',
        privacy_status: 'unlisted', is_for_kids: false, stream_status: 'created',
      },
    })

    expect(operations.insertStream.permission).toBe('can_create')
    expect(queryValues[1]).toBe('verified-workspace')
    expect(queryValues.at(-1)).toBe('verified-user')
    expect(result).toBeNull()
  })

  test('rejects a client supplied creator identity', async () => {
    const run = operations.insertStream.run(context(async () => ({ rows: [] })), {
      record: { youtube_broadcast_id: 'broadcast-1', created_by: 'forged-user' },
    })
    await expect(run).rejects.toThrow('Unexpected input field')
  })

  test.each(['updateStream', 'updateZoomMeeting'] as const)('%s patches only intentional fields and checks the current version in SQL', async (operation) => {
    const field = operation === 'updateStream' ? 'title' : 'topic'
    const id = '00000000-0000-4000-8000-000000000001'
    const expectedUpdatedAt = '2026-01-01T00:00:00.000Z'
    let query = ''
    let params: unknown[] = []
    await operations[operation].run(context(async (text, values = []) => {
      query = text
      params = values
      return { rows: [{ id }] }
    }), { id, record: { [field]: 'Edited title' }, expectedUpdatedAt })
    expect(query).toContain(`SET ${field}=$3, updated_at=clock_timestamp()`)
    expect(query).toContain('WHERE workspace_id=$1 AND id=$2')
    expect(query).toContain('updated_at=$4::timestamptz')
    expect(query).not.toContain('privacy_status=')
    expect(query).not.toContain('recurrence_interval=')
    expect(params).toEqual(['verified-workspace', id, 'Edited title', expectedUpdatedAt])
  })

  test('a racing local save returns a conflict instead of silently accepting a lost update', async () => {
    await expect(operations.updateStream.run(context(async () => ({ rows: [] })), {
      id: '00000000-0000-4000-8000-000000000001', record: { title: 'Edited title' }, expectedUpdatedAt: '2026-01-01T00:00:00Z',
    })).rejects.toMatchObject({ status: 409, code: 'conflict' })
  })

  test('edit operations reject identity fields and invalid version strings before reaching SQL', async () => {
    const id = '00000000-0000-4000-8000-000000000001'
    const noQuery = context(async () => { throw new Error('SQL must not run') })
    await expect(operations.updateStream.run(noQuery, { id, record: { youtube_broadcast_id: 'forged' } })).rejects.toThrow('Unexpected input field')
    await expect(operations.updateStream.run(noQuery, { id, record: { title: 'Title' }, expectedUpdatedAt: 'stale' })).rejects.toThrow('Invalid expectedUpdatedAt')
  })
})

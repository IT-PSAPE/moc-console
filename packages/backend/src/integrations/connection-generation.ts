import type { PoolClient } from 'pg'
import { queryRows } from '../database.js'

export type IntegrationProvider = 'youtube' | 'zoom'

export class IntegrationConnectionChangedError extends Error {
  readonly status = 409
  readonly code = 'stale_connection'

  constructor(message = 'The provider connection changed. Refresh and try again.') {
    super(message)
    this.name = 'IntegrationConnectionChangedError'
  }
}

export async function captureIntegrationGeneration(provider: IntegrationProvider, workspaceId: string, client?: PoolClient): Promise<string> {
  const [row] = await queryRows<{ generation: string | null }>(
    'SELECT public.integration_connection_generation($1, $2) AS generation', [provider, workspaceId], client,
  )
  if (!row?.generation) throw new IntegrationConnectionChangedError()
  return row.generation
}

export async function assertIntegrationGeneration(provider: IntegrationProvider, workspaceId: string, generation: string, client: PoolClient): Promise<void> {
  try {
    await client.query('SELECT public.assert_integration_connection_generation($1, $2, $3)', [provider, workspaceId, generation])
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === '40001') throw new IntegrationConnectionChangedError()
    throw error
  }
}

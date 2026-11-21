import { randomUUID } from 'node:crypto'
import { withActor } from '@moc/backend/database'
import { assertIntegrationGeneration, captureIntegrationGeneration, IntegrationConnectionChangedError } from '@moc/backend/integrations/connection-generation'
import { IntegrationStoreError, type IntegrationConnectionMetadata, type IntegrationProvider, type StoredIntegrationTokens } from './integration-oauth-store.js'

export async function saveIntegrationConnection(workspaceId: string, metadata: IntegrationConnectionMetadata, tokens: StoredIntegrationTokens, expectedGeneration?: string): Promise<void> {
  const generation = expectedGeneration ?? await captureIntegrationGeneration(metadata.provider, workspaceId)
  try {
    await withActor({ userId: null, workspaceId: null, role: 'moc_worker' }, async client => {
      const revoke = await client.query<{ busy: boolean }>('SELECT lease_until > clock_timestamp() AS busy FROM moc_private.integration_oauth_revocations WHERE provider=$1 FOR SHARE', [metadata.provider])
      if (revoke.rows[0]?.busy) throw new IntegrationConnectionChangedError()
      await assertIntegrationGeneration(metadata.provider, workspaceId, generation, client)
      const connection = metadata.provider === 'youtube'
        ? { channel_id: metadata.connection.channelId, channel_title: metadata.connection.channelTitle, connected_by: metadata.connection.connectedBy }
        : { zoom_user_id: metadata.connection.zoomUserId, email: metadata.connection.email, display_name: metadata.connection.displayName, connected_by: metadata.connection.connectedBy }
      await client.query('SELECT public.save_integration_oauth_connection($1,$2,$3,$4,$5,$6::jsonb)',
        [metadata.provider, workspaceId, tokens.accessToken, tokens.refreshToken, tokens.tokenExpiresAt, JSON.stringify(connection)])
    })
  } catch (error) {
    if (error instanceof IntegrationConnectionChangedError) throw error
    throw new IntegrationStoreError()
  }
}

export async function deleteIntegrationConnection(provider: IntegrationProvider, workspaceId: string): Promise<void> {
  await withActor({ userId: null, workspaceId: null, role: 'moc_worker' }, async client => {
    await client.query(`INSERT INTO moc_private.integration_oauth_lifecycles(provider,workspace_id) VALUES($1,$2)
      ON CONFLICT(provider,workspace_id) DO UPDATE SET generation=$3,state_hash=NULL`, [provider, workspaceId, randomUUID()])
    await client.query('SELECT public.delete_integration_oauth_connection($1,$2)', [provider, workspaceId])
  })
}

export async function deleteZoomIntegrationsForUser(zoomUserId: string): Promise<void> {
  await withActor({ userId: null, workspaceId: null, role: 'moc_worker' }, async client => {
    const { rows } = await client.query<{ workspace_id: string }>('SELECT workspace_id FROM public.zoom_connections WHERE zoom_user_id=$1 ORDER BY workspace_id', [zoomUserId])
    for (const row of rows) {
      await client.query(`INSERT INTO moc_private.integration_oauth_lifecycles(provider,workspace_id) VALUES('zoom',$1)
        ON CONFLICT(provider,workspace_id) DO UPDATE SET generation=$2,state_hash=NULL`, [row.workspace_id, randomUUID()])
    }
    await client.query('SELECT public.delete_zoom_integrations_for_user($1)', [zoomUserId])
  })
}

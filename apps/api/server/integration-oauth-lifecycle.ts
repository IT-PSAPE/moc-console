import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { withActor } from '@moc/backend/database'
import { IntegrationConnectionChangedError } from '@moc/backend/integrations/connection-generation'
import type { AuthenticatedSession } from './auth-guard.js'
import type { IntegrationProvider, StoredIntegrationTokens } from './integration-oauth-store.js'
import type { PoolClient } from 'pg'

function stateHash(state: string): string { return createHash('sha256').update(state).digest('hex') }

async function assertNotRevoking(client: PoolClient, provider: IntegrationProvider): Promise<void> {
  const { rows } = await client.query<{ busy: boolean }>(
    'SELECT lease_until > clock_timestamp() AS busy FROM moc_private.integration_oauth_revocations WHERE provider=$1 FOR SHARE', [provider])
  if (rows[0]?.busy) throw new IntegrationConnectionChangedError('Disconnect is still finishing. Try connecting again shortly.')
}

export async function startIntegrationOAuth(provider: IntegrationProvider, workspaceId: string, actor: AuthenticatedSession, redirectUri: string): Promise<{ state: string; generation: string }> {
  const state = `${provider}.${randomBytes(32).toString('base64url')}`
  const generation = randomUUID()
  await withActor({ userId: null, workspaceId: null, role: 'moc_worker' }, async client => {
    await assertNotRevoking(client, provider)
    await client.query(`INSERT INTO moc_private.integration_oauth_lifecycles(provider,workspace_id,generation,state_hash,initiating_user_id,initiating_session_id,redirect_uri,attempt_expires_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,clock_timestamp()+interval '15 minutes')
      ON CONFLICT(provider,workspace_id) DO UPDATE SET generation=$3,state_hash=$4,initiating_user_id=$5,initiating_session_id=$6,redirect_uri=$7,attempt_expires_at=clock_timestamp()+interval '15 minutes'`,
    [provider, workspaceId, generation, stateHash(state), actor.userId, actor.sessionId, redirectUri])
  })
  return { state, generation }
}

export async function claimIntegrationOAuth(provider: IntegrationProvider, workspaceId: string, actor: AuthenticatedSession, state: string, redirectUri: string): Promise<string> {
  return withActor({ userId: null, workspaceId: null, role: 'moc_worker' }, async client => {
    await assertNotRevoking(client, provider)
    const { rows } = await client.query<{ generation: string }>(`UPDATE moc_private.integration_oauth_lifecycles SET state_hash=NULL
      WHERE provider=$1 AND workspace_id=$2 AND state_hash=$3 AND initiating_user_id=$4 AND initiating_session_id=$5
        AND redirect_uri=$6 AND attempt_expires_at>clock_timestamp() RETURNING generation`,
    [provider, workspaceId, stateHash(state), actor.userId, actor.sessionId, redirectUri])
    if (!rows[0]) throw new IntegrationConnectionChangedError('This connection request expired or your sign-in changed. Please connect again.')
    return rows[0].generation
  })
}

export async function beginIntegrationDisconnect(provider: IntegrationProvider, workspaceId: string): Promise<{ generation: string; leaseId: string; tokens: StoredIntegrationTokens | null }> {
  const generation = randomUUID()
  const leaseId = randomUUID()
  return withActor({ userId: null, workspaceId: null, role: 'moc_worker' }, async client => {
    const lease = await client.query<{ busy: boolean }>('SELECT lease_until > clock_timestamp() AS busy FROM moc_private.integration_oauth_revocations WHERE provider=$1 FOR UPDATE', [provider])
    if (lease.rows[0]?.busy) throw new IntegrationConnectionChangedError('Disconnect is still finishing. Please try again shortly.')
    await client.query(`UPDATE moc_private.integration_oauth_revocations SET lease_id=$2,lease_until=clock_timestamp()+interval '60 seconds' WHERE provider=$1`, [provider, leaseId])
    // Google revocation can invalidate the project's grant in another workspace.
    // Fence every pre-revocation operation, without disconnecting other accounts.
    if (provider === 'youtube') {
      await client.query('SELECT workspace_id FROM moc_private.integration_oauth_lifecycles WHERE provider=$1 ORDER BY workspace_id FOR UPDATE', [provider])
      await client.query('UPDATE moc_private.integration_oauth_lifecycles SET generation=gen_random_uuid(),state_hash=NULL WHERE provider=$1', [provider])
    }
    await client.query(`INSERT INTO moc_private.integration_oauth_lifecycles(provider,workspace_id,generation) VALUES($1,$2,$3)
      ON CONFLICT(provider,workspace_id) DO UPDATE SET generation=$3,state_hash=NULL`, [provider, workspaceId, generation])
    const { rows } = await client.query<{ access_token: string; refresh_token: string; token_expires_at: Date }>('SELECT access_token,refresh_token,token_expires_at FROM moc_private.integration_oauth_tokens WHERE provider=$1 AND workspace_id=$2', [provider, workspaceId])
    await client.query('SELECT public.delete_integration_oauth_connection($1,$2)', [provider, workspaceId])
    const row = rows[0]
    return { generation, leaseId, tokens: row ? { accessToken: row.access_token, refreshToken: row.refresh_token, tokenExpiresAt: new Date(row.token_expires_at).toISOString() } : null }
  })
}

export async function completeIntegrationDisconnect(provider: IntegrationProvider, leaseId: string): Promise<void> {
  await withActor({ userId: null, workspaceId: null, role: 'moc_worker' }, async client => {
    await client.query('UPDATE moc_private.integration_oauth_revocations SET lease_id=NULL,lease_until=NULL WHERE provider=$1 AND lease_id=$2', [provider, leaseId])
  })
}

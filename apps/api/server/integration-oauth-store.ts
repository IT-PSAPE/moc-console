import type { QueryResultRow, PoolClient } from "pg"
import { queryRows, withActor } from "@moc/backend/database"
import { assertIntegrationGeneration, captureIntegrationGeneration, IntegrationConnectionChangedError } from '@moc/backend/integrations/connection-generation'

export type IntegrationProvider = "youtube" | "zoom"

type TokenRow = QueryResultRow & {
  access_token: string
  refresh_token: string
  token_expires_at: Date | string
  revoking?: boolean
}

export type StoredIntegrationTokens = {
  accessToken: string
  refreshToken: string
  tokenExpiresAt: string
}

type YouTubeConnectionMetadata = { channelId: string; channelTitle: string; connectedBy: string }
type ZoomConnectionMetadata = { zoomUserId: string; email: string; displayName: string; connectedBy: string }
export type IntegrationConnectionMetadata =
  | { provider: "youtube"; connection: YouTubeConnectionMetadata }
  | { provider: "zoom"; connection: ZoomConnectionMetadata }

export class IntegrationStoreError extends Error {
  constructor() {
    super("Integration credentials are temporarily unavailable")
    this.name = "IntegrationStoreError"
  }
}

function worker<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  return withActor({ userId: null, workspaceId: null, role: "moc_worker" }, work)
}

function generationWorker<T>(provider: IntegrationProvider, workspaceId: string, generation: string | undefined, work: (client: PoolClient) => Promise<T>): Promise<T> {
  return worker(async client => {
    if (generation) await assertIntegrationGeneration(provider, workspaceId, generation, client)
    return work(client)
  })
}

function mapTokenRow(row: TokenRow): StoredIntegrationTokens {
  return {
    accessToken: row.access_token,
    refreshToken: row.refresh_token,
    tokenExpiresAt: row.token_expires_at instanceof Date ? row.token_expires_at.toISOString() : row.token_expires_at,
  }
}

export async function getIntegrationTokens(provider: IntegrationProvider, workspaceId: string, expectedGeneration?: string): Promise<StoredIntegrationTokens | null> {
  try {
    const [row] = await queryRows<TokenRow>(
      `SELECT access_token, refresh_token, token_expires_at,
         EXISTS (SELECT 1 FROM moc_private.integration_oauth_revocations revoke
           WHERE revoke.provider=$1 AND revoke.lease_until > clock_timestamp()) AS revoking
       FROM moc_private.integration_oauth_tokens
       WHERE provider = $1 AND workspace_id = $2
         AND ($3::uuid IS NULL OR EXISTS (SELECT 1 FROM moc_private.integration_oauth_lifecycles lifecycle
           WHERE lifecycle.provider=$1 AND lifecycle.workspace_id=$2 AND lifecycle.generation=$3))`, [provider, workspaceId, expectedGeneration ?? null],
    )
    if (!row && expectedGeneration && await captureIntegrationGeneration(provider, workspaceId) !== expectedGeneration) throw new IntegrationConnectionChangedError()
    if (row?.revoking) throw new IntegrationConnectionChangedError('Disconnect is still finishing. Please try again shortly.')
    return row ? mapTokenRow(row) : null
  } catch (error) {
    if (error instanceof IntegrationConnectionChangedError) throw error
    throw new IntegrationStoreError()
  }
}

export async function tryAcquireIntegrationRefreshLock(provider: IntegrationProvider, workspaceId: string, expectedRefreshToken: string, lockId: string, lockExpiresAt: string, expectedGeneration?: string): Promise<boolean> {
  try {
    const result = await generationWorker(provider, workspaceId, expectedGeneration, client => queryRows<QueryResultRow & { refresh_lock_id: string }>(
      `UPDATE moc_private.integration_oauth_tokens SET refresh_lock_id=$4,refresh_lock_expires_at=$5,updated_at=now()
       WHERE provider=$1 AND workspace_id=$2 AND refresh_token=$3
         AND (refresh_lock_expires_at IS NULL OR refresh_lock_expires_at <= now()) RETURNING refresh_lock_id`,
      [provider, workspaceId, expectedRefreshToken, lockId, lockExpiresAt], client,
    ))
    return result[0]?.refresh_lock_id === lockId
  } catch (error) {
    if (error instanceof IntegrationConnectionChangedError) throw error
    throw new IntegrationStoreError()
  }
}

export async function completeIntegrationTokenRefresh(provider: IntegrationProvider, workspaceId: string, expectedRefreshToken: string, lockId: string, tokens: StoredIntegrationTokens, expectedGeneration?: string): Promise<boolean> {
  try {
    const result = await generationWorker(provider, workspaceId, expectedGeneration, client => queryRows<QueryResultRow & { refresh_token: string }>(
      `UPDATE moc_private.integration_oauth_tokens SET access_token=$5,refresh_token=$6,token_expires_at=$7,
       refresh_lock_id=NULL,refresh_lock_expires_at=NULL,updated_at=now()
       WHERE provider=$1 AND workspace_id=$2 AND refresh_token=$3 AND refresh_lock_id=$4
         AND refresh_lock_expires_at > now() RETURNING refresh_token`,
      [provider, workspaceId, expectedRefreshToken, lockId, tokens.accessToken, tokens.refreshToken, tokens.tokenExpiresAt], client,
    ))
    return result.length > 0
  } catch (error) {
    if (error instanceof IntegrationConnectionChangedError) throw error
    throw new IntegrationStoreError()
  }
}

export async function markIntegrationReauthRequiredIfRefreshTokenMatches(provider: IntegrationProvider, workspaceId: string, expectedRefreshToken: string, expectedGeneration?: string): Promise<boolean> {
  try {
    return await generationWorker(provider, workspaceId, expectedGeneration, async (client) => {
      if (provider === "youtube") {
        const token = await client.query("SELECT 1 FROM moc_private.integration_oauth_tokens WHERE provider=$1 AND workspace_id=$2 AND refresh_token=$3 FOR UPDATE", [provider, workspaceId, expectedRefreshToken])
        if (token.rowCount === 0) return false
        const result = await client.query("UPDATE public.youtube_connections SET status='reauth_required' WHERE workspace_id=$1", [workspaceId])
        return (result.rowCount ?? 0) > 0
      }
      const connection = await client.query("SELECT 1 FROM public.zoom_connections WHERE workspace_id=$1 FOR UPDATE", [workspaceId])
      if (connection.rowCount === 0) return false
      const token = await client.query("SELECT 1 FROM moc_private.integration_oauth_tokens WHERE provider=$1 AND workspace_id=$2 AND refresh_token=$3 FOR UPDATE", [provider, workspaceId, expectedRefreshToken])
      if (token.rowCount === 0) return false
      await client.query("UPDATE public.zoom_connections SET status='reauth_required' WHERE workspace_id=$1", [workspaceId])
      return true
    })
  } catch (error) {
    if (error instanceof IntegrationConnectionChangedError) throw error
    throw new IntegrationStoreError()
  }
}

export async function releaseIntegrationRefreshLock(provider: IntegrationProvider, workspaceId: string, lockId: string, expectedGeneration?: string): Promise<void> {
  try {
    await generationWorker(provider, workspaceId, expectedGeneration, client => queryRows(
      `UPDATE moc_private.integration_oauth_tokens SET refresh_lock_id=NULL,refresh_lock_expires_at=NULL,updated_at=now()
       WHERE provider=$1 AND workspace_id=$2 AND refresh_lock_id=$3`, [provider, workspaceId, lockId], client))
  } catch (error) {
    if (error instanceof IntegrationConnectionChangedError) throw error
    throw new IntegrationStoreError()
  }
}

export { saveIntegrationConnection, deleteIntegrationConnection, deleteZoomIntegrationsForUser } from "./integration-oauth-connections.js"

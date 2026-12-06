import { rootCertificates } from 'node:tls';
import { Pool, type PoolClient, type PoolConfig, type QueryResultRow } from 'pg';
import { SUPABASE_DB_CA } from './supabase-db-ca.js';

export type DatabaseActor = {
  userId: string | null;
  workspaceId: string | null;
  role: 'moc_app' | 'moc_public' | 'moc_worker';
  source?: { kind: 'system' | 'integration'; name?: string };
};

const poolConfig = {
  max: 4,
  idleTimeoutMillis: 20_000,
  connectionTimeoutMillis: 5_000,
  maxUses: 7_500,
  allowExitOnIdle: true,
  application_name: 'moc-backend',
} as const;
const allowedRoles = ['moc_app', 'moc_public', 'moc_worker'] as const;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

let database: Pool | undefined;

export function databaseConnectionString(value = process.env.SUPABASE_DATABASE_URL
  ?? (process.env.NODE_ENV === 'production' ? undefined : process.env.DATABASE_URL)): string {
  if (!value) throw new Error('Database connection is not configured');

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('Database connection configuration is invalid');
  }
  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error('Database connection configuration is invalid');
  }
  const sslMode = parsed.searchParams.get('sslmode');
  if (parsed.hostname.endsWith('.neon.tech')) throw new Error('Use the Supabase database connection');
  const managed = parsed.hostname.endsWith('.supabase.co') || parsed.hostname.endsWith('.supabase.com');
  if (managed && !['require', 'verify-ca', 'verify-full'].includes(sslMode ?? '')) {
    throw new Error('Supabase database connections must require TLS');
  }
  if (managed && parsed.searchParams.get('uselibpqcompat') === 'true' && sslMode !== 'verify-full') {
    throw new Error('Supabase database connections must verify the server identity');
  }
  return value;
}

export function databasePoolOptions(connectionString = databaseConnectionString()): Pick<PoolConfig, 'connectionString' | 'ssl'> {
  const target = new URL(connectionString);
  const hosted = target.hostname.endsWith('.supabase.co') || target.hostname.endsWith('.supabase.com');
  if (!hosted || ['sslrootcert', 'sslcert', 'sslkey'].some((key) => target.searchParams.has(key))) return { connectionString };
  // node-postgres replaces the ssl object when sslmode is left in the URI.
  // Set TLS explicitly here to add the provider CA and retain hostname verification.
  target.searchParams.delete('sslmode');
  target.searchParams.delete('ssl');
  target.searchParams.delete('uselibpqcompat');
  return {
    connectionString: target.toString(),
    ssl: { ca: [...rootCertificates, SUPABASE_DB_CA], rejectUnauthorized: true },
  };
}

export function getDatabase(): Pool {
  database ??= new Pool({ ...databasePoolOptions(), ...poolConfig });
  return database;
}

function validateActor(actor: DatabaseActor): void {
  if (!allowedRoles.includes(actor.role)) throw new Error('Database actor role is invalid');
  if (actor.userId && !uuidPattern.test(actor.userId)) throw new Error('Database actor user id is invalid');
  if (actor.workspaceId && !uuidPattern.test(actor.workspaceId)) throw new Error('Database actor workspace id is invalid');
  if (actor.role === 'moc_app' && !actor.userId) {
    throw new Error('Application database actors require a user id');
  }
  if (actor.role === 'moc_public' && actor.userId) {
    throw new Error('Public database actors cannot set a user id');
  }
  if (actor.source && actor.role !== 'moc_worker') throw new Error('Only worker actors can set an activity source');
  if (actor.source && !['system', 'integration'].includes(actor.source.kind)) throw new Error('Activity source kind is invalid');
  if (actor.source?.name && actor.source.name.length > 120) throw new Error('Activity source name is too long');
}

export async function withActor<T>(actor: DatabaseActor, work: (client: PoolClient) => Promise<T>): Promise<T> {
  validateActor(actor);
  const client = await getDatabase().connect().catch((error: unknown) => {
    const code = (error as { code?: unknown } | null)?.code;
    console.error('MoC database connection failed', typeof code === 'string' && /^[A-Z0-9_]{1,50}$/.test(code) ? code : 'unclassified');
    throw error;
  });
  let releaseError: Error | undefined;
  try {
    await client.query('BEGIN');
    await client.query(`SET LOCAL ROLE ${actor.role}`);
    const sourceKind = actor.userId ? 'member' : actor.role === 'moc_public' ? 'requester' : actor.source?.kind ?? 'system';
    await client.query("SELECT set_config('moc.user_id', $1, true), set_config('moc.workspace_id', $2, true), set_config('moc.actor_kind', $3, true), set_config('moc.actor_name', $4, true)", [actor.userId ?? '', actor.workspaceId ?? '', sourceKind, actor.source?.name?.trim() ?? '']);
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      // Preserve the operation error; release below discards a broken connection.
      releaseError = rollbackError instanceof Error ? rollbackError : new Error('Database rollback failed');
    }
    throw error;
  } finally {
    client.release(releaseError);
  }
}

export async function queryRows<Row extends QueryResultRow>(text: string, values: readonly unknown[] = [], client?: PoolClient): Promise<Row[]> {
  if (client) {
    const result = await client.query<Row>(text, [...values]);
    return result.rows;
  }
  return withActor({ userId: null, workspaceId: null, role: 'moc_worker' }, async (workerClient) => {
    const result = await workerClient.query<Row>(text, [...values]);
    return result.rows;
  });
}

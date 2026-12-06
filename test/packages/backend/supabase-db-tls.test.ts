import { Client } from 'pg';
import { describe, expect, test } from 'vitest';
import { databaseConnectionString, databasePoolOptions } from '../../../packages/backend/src/database';
import { SUPABASE_DB_CA } from '../../../packages/backend/src/supabase-db-ca';

describe('Supabase database TLS', () => {
  test.each([5432, 6543])('keeps hostname validation with the Supabase CA on port %s', (port) => {
    const url = databaseConnectionString(`postgresql://runtime:fixture@aws-1-eu-central-1.pooler.supabase.com:${port}/postgres?sslmode=verify-full`);
    const options = databasePoolOptions(url);
    const client = new Client(options);
    expect(options.connectionString).not.toContain('sslmode=');
    expect(client.ssl).toMatchObject({ rejectUnauthorized: true, ca: expect.arrayContaining([SUPABASE_DB_CA]) });
  });
  test('does not change local database settings', () => {
    const url = 'postgresql://postgres:fixture@localhost:5447/postgres';
    expect(databasePoolOptions(url)).toEqual({ connectionString: url });
  });
  test('does not accept disabling TLS for a hosted Supabase database', () => {
    expect(() => databaseConnectionString('postgresql://localhost.supabase.co/postgres?sslmode=disable')).toThrow(/must require TLS/);
  });
});

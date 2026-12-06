import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import type { ApiResponse } from '../../apps/api/server/http';
import { createPlatformHandler } from '../../apps/api/server/platform/handler';
import { operations as requests } from '../../apps/api/server/platform/requests';
import { requireWorkspacePermission } from '../../apps/api/server/workspace-access';
import { getDatabase, withActor } from '../../packages/backend/src/database';

const databaseUrl = process.env.MOC_TEST_DATABASE_URL;
const databaseTarget = databaseUrl ? new URL(databaseUrl) : null;
const databaseHost = databaseTarget?.searchParams.get('host') ?? databaseTarget?.hostname ?? '';
const localDatabase = databaseHost.startsWith('/') || ['localhost', '127.0.0.1', '[::1]'].includes(databaseHost);

describe.skipIf(!databaseUrl || !localDatabase)('Request category authorization', () => {
  const managerId = randomUUID();
  const editorId = randomUUID();
  const viewerId = randomUUID();
  const managerRole = `request-category-manager-${randomUUID()}`;
  const workspaceId = randomUUID();
  const otherWorkspaceId = randomUUID();
  const existingCategoryId = randomUUID();

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    const pool = getDatabase();
    for (const id of [workspaceId, otherWorkspaceId]) {
      await pool.query('INSERT INTO public.workspaces (id, name, slug) VALUES ($1, $2, $3)', [id, `Category authorization ${id}`, `category-auth-${id}`]);
    }
    await pool.query('INSERT INTO public.roles (name, can_read, can_manage_roles) VALUES ($1, true, true)', [managerRole]);
    for (const [userId, role] of [[managerId, managerRole], [editorId, 'editor'], [viewerId, 'viewer']]) {
      await pool.query('INSERT INTO moc_auth."user" (id, name, email) VALUES ($1, $2, $3)', [userId, 'Authorization test', `${userId}@example.test`]);
      await pool.query('INSERT INTO public.users (id, name, surname, email) VALUES ($1, $2, $3, $4)', [userId, 'Authorization', 'Test', `${userId}@example.test`]);
      await pool.query(`INSERT INTO public.workspace_users (workspace_id, user_id, role_id, member_type_id)
        SELECT $1, $2, r.id, t.id FROM public.roles r, public.workspace_member_types t
        WHERE r.name = $3 AND t.workspace_id = $1 AND t.is_default`, [workspaceId, userId, role]);
    }
    await pool.query(`INSERT INTO public.request_categories (id, workspace_id, key, name)
      VALUES ($1, $2, 'preserved-type', 'Preserved type')`, [existingCategoryId, workspaceId]);
  });

  afterAll(async () => {
    const pool = getDatabase();
    try {
      await pool.query('DELETE FROM public.workspaces WHERE id = ANY($1::uuid[])', [[workspaceId, otherWorkspaceId]]);
      await pool.query('DELETE FROM moc_auth."user" WHERE id = ANY($1::uuid[])', [[managerId, editorId, viewerId]]);
      await pool.query('DELETE FROM public.roles WHERE name = $1', [managerRole]);
    } finally {
      await pool.end();
    }
  });

  async function callRequests(userId: string, operation: string, input: unknown = null): Promise<{ status: number; body: unknown }> {
    const handler = createPlatformHandler({ requests }, {
      isAllowedOrigin: () => true,
      authenticate: async () => ({ userId, email: null }),
      authorize: requireWorkspacePermission,
      withActor,
    });
    const result = { status: 0, body: undefined as unknown };
    const response: ApiResponse = {
      status(code) { result.status = code; return response; },
      json(body) { result.body = body; },
      setHeader() {},
    };
    await handler({ method: 'POST', headers: { 'x-moc-workspace': workspaceId }, query: { capability: 'requests' }, body: { operation, input } }, response);
    return result;
  }

  async function publicCategories(): Promise<Array<{ key: string; name: string }>> {
    const result = await withActor({ userId: null, workspaceId, role: 'moc_public' }, client =>
      client.query<{ key: string; name: string }>('SELECT key, name FROM public.public_list_request_categories($1)', [workspaceId]));
    return result.rows;
  }

  test('a custom manager with read access can administer types without request write grants', async () => {
    const created = await callRequests(managerId, 'createCategory', { key: 'production-gear', name: 'Equipment' });
    expect(created).toMatchObject({ status: 200, body: { key: 'production-gear', name: 'Equipment', active: true } });
    const { id } = created.body as { id: string };
    expect(await callRequests(managerId, 'updateCategory', { id, name: 'Production gear' })).toMatchObject({ status: 200, body: { id, key: 'production-gear', name: 'Production gear' } });
    expect(await publicCategories()).toContainEqual({ key: 'production-gear', name: 'Production gear' });

    expect(await callRequests(managerId, 'setCategoryActive', { id, active: false })).toMatchObject({ status: 200 });
    expect(await publicCategories()).not.toContainEqual({ key: 'production-gear', name: 'Production gear' });
    expect(await callRequests(viewerId, 'listCategories')).toMatchObject({
      status: 200, body: expect.arrayContaining([expect.objectContaining({ id, active: false })]),
    });
    expect(await callRequests(managerId, 'deleteCategory', { id })).toMatchObject({ status: 200 });
    expect(await callRequests(managerId, 'listCategories')).toMatchObject({
      status: 200, body: expect.not.arrayContaining([expect.objectContaining({ id })]),
    });
  });

  test('ordinary editors can list categories but cannot administer them through the platform', async () => {
    expect(await callRequests(editorId, 'listCategories')).toMatchObject({
      status: 200, body: expect.arrayContaining([expect.objectContaining({ id: existingCategoryId })]),
    });
    const changes = [
      ['createCategory', { key: 'editor-category', name: 'Editor category' }],
      ['updateCategory', { id: existingCategoryId, name: 'Edited type' }],
      ['setCategoryActive', { id: existingCategoryId, active: false }],
      ['deleteCategory', { id: existingCategoryId }],
    ] as const;
    for (const [operation, input] of changes) {
      expect(await callRequests(editorId, operation, input)).toMatchObject({
        status: 403, body: { error: { code: 'forbidden', details: { deniedWorkspacePermission: 'can_manage_roles' } } },
      });
    }
  });

  test('the app role enforces the manager permission on each category mutation', async () => {
    const editor = { userId: editorId, workspaceId, role: 'moc_app' } as const;
    await expect(withActor(editor, client => client.query(
      'INSERT INTO public.request_categories (workspace_id, key, name) VALUES ($1, $2, $3)', [workspaceId, 'managed-type', 'Managed type'],
    ))).rejects.toMatchObject({ code: '42501' });
    await withActor(editor, async client => {
      const renamed = await client.query('UPDATE public.request_categories SET name = $2 WHERE id = $1', [existingCategoryId, 'Renamed type']);
      const deleted = await client.query('DELETE FROM public.request_categories WHERE id = $1', [existingCategoryId]);
      expect(renamed.rowCount).toBe(0);
      expect(deleted.rowCount).toBe(0);
    });
    expect(await publicCategories()).toContainEqual({ key: 'preserved-type', name: 'Preserved type' });
  });

  test('workspace selection still requires category read membership', async () => {
    const result = await withActor({ userId: managerId, workspaceId: otherWorkspaceId, role: 'moc_app' }, client =>
      client.query('SELECT id FROM public.request_categories WHERE workspace_id = $1', [otherWorkspaceId]));
    expect(result.rows).toEqual([]);
  });
});

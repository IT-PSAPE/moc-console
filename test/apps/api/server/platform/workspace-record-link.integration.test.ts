import { randomUUID } from "node:crypto"
import { Pool, type QueryResultRow } from "pg"
import { afterAll, describe, expect, test } from "vitest"
import { createMocClient } from "@moc/sdk"
import { operations as discussion } from "../../../../../apps/api/server/platform/discussion"
import { createPlatformHandler } from "../../../../../apps/api/server/platform/handler"
import { operations as requests } from "../../../../../apps/api/server/platform/requests"
import { operations } from "../../../../../apps/api/server/platform/workspaces"
import { requireWorkspacePermission } from "../../../../../apps/api/server/workspace-access"
import { createMembershipFixture } from "./membership-integrity-fixture"

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const suite = databaseUrl ? describe : describe.skip
const pool = databaseUrl ? new Pool({ connectionString: databaseUrl }) : null

suite("shared record workspace authorization", () => {
  afterAll(async () => { await pool?.end() })

  test("resolves read-authorized records with another selected workspace, and hides restricted and removed memberships", async () => {
    if (!pool) throw new Error("MOC_TEST_DATABASE_URL is required")
    const db = await pool.connect()
    try {
      await db.query("BEGIN")
      const source = await createMembershipFixture(db, 1)
      const other = await createMembershipFixture(db, 3)
      const [reader, outsider, noReadMember] = other.users
      const noReadRole = randomUUID()
      const request = randomUUID(), equipment = randomUUID(), booking = randomUUID(), checklist = randomUUID(), venue = randomUUID(), venueBooking = randomUUID()

      await db.query("INSERT INTO public.roles (id, name, can_read) VALUES ($1, $2, false)", [noReadRole, `link-no-read-${noReadRole}`])
      await db.query(
        `INSERT INTO public.workspace_users (workspace_id,user_id,role_id)
         VALUES ($1,$2,(SELECT id FROM public.roles WHERE name='viewer')),($1,$3,$4)`,
        [source.workspaceId, reader, noReadMember, noReadRole],
      )
      await db.query("INSERT INTO public.requests (id,workspace_id,title,category,due_date,requested_by,who,what,when_text,where_text,why,how) VALUES ($1,$2,'Shared request','event',now(),'Member','','','','','','')", [request, source.workspaceId])
      await db.query("INSERT INTO public.equipment (id,workspace_id,name,serial_number,category,location) VALUES ($1,$2,'Shared camera',$3,'camera','Studio')", [equipment, source.workspaceId, equipment])
      await db.query("INSERT INTO public.bookings (id,workspace_id,title,booked_by,tracking_code,checked_out_at,expected_return_at) VALUES ($1,$2,'Shared booking','Member',$3,now(),now()+interval '1 hour')", [booking, source.workspaceId, booking])
      await db.query("INSERT INTO public.checklists (id,workspace_id,name) VALUES ($1,$2,'Shared checklist')", [checklist, source.workspaceId])
      await db.query("INSERT INTO public.venues (id,workspace_id,name) VALUES ($1,$2,'Shared venue')", [venue, source.workspaceId])
      await db.query("INSERT INTO public.venue_bookings (id,workspace_id,venue_id,tracking_code,title,requested_by,event_other,starts_at,ends_at) VALUES ($1,$2,$3,$4,'Shared venue booking','Member','Shared event',now(),now()+interval '1 hour')", [venueBooking, source.workspaceId, venue, venueBooking])

      const records = { request, equipment, booking, checklist, "venue-booking": venueBooking }
      async function resolveFor(userId: string): Promise<unknown[]> {
        await db.query("SET LOCAL ROLE moc_app")
        await db.query("SELECT set_config('moc.user_id',$1,true), set_config('moc.workspace_id',$2,true)", [userId, other.workspaceId])
        const results: unknown[] = []
        for (const [kind, id] of Object.entries(records)) {
          results.push(await operations.resolveRecordWorkspace.run({ db, userId, workspaceId: other.workspaceId }, { kind, id }))
        }
        await db.query("RESET ROLE")
        return results
      }

      expect(await resolveFor(reader)).toEqual(Array(5).fill(source.workspaceId))
      expect(await resolveFor(outsider)).toEqual(Array(5).fill(null))
      expect(await resolveFor(noReadMember)).toEqual(Array(5).fill(null))
      await db.query("DELETE FROM public.workspace_users WHERE workspace_id=$1 AND user_id=$2", [source.workspaceId, reader])
      expect(await resolveFor(reader)).toEqual(Array(5).fill(null))
    } finally {
      await db.query("ROLLBACK")
      db.release()
    }
  })

  test("reports update denial separately from read loss while returning the remaining workspace in the directory", async () => {
    if (!pool) throw new Error("MOC_TEST_DATABASE_URL is required")
    const db = await pool.connect()
    try {
      await db.query("BEGIN")
      const source = await createMembershipFixture(db, 1)
      const other = await createMembershipFixture(db, 1)
      const userId = other.users[0]
      const requestId = randomUUID()
      await db.query(`INSERT INTO public.workspace_users (workspace_id, user_id, role_id)
        SELECT $1, $2, id FROM public.roles WHERE name = 'editor'`, [source.workspaceId, userId])
      const inserted = await db.query<{ tracking_code: string }>(`INSERT INTO public.requests (id,workspace_id,title,status,category,due_date,requested_by,who,what,when_text,where_text,why,how)
        VALUES ($1,$2,'Workspace request','archived','event',now(),'Member','','','','','','') RETURNING tracking_code`, [requestId, source.workspaceId])
      const trackingCode = inserted.rows[0].tracking_code

      const handler = createPlatformHandler({ workspaces: operations, requests, discussion }, {
        isAllowedOrigin: () => true,
        authenticate: async () => ({ userId, email: null }),
        authorize: (uid, workspaceId, permission) => requireWorkspacePermission(uid, workspaceId, permission,
          async <Row extends QueryResultRow>(sql: string, values: readonly unknown[]): Promise<Row[]> => (await db.query<Row>(sql, [...values])).rows),
        async withActor(actor, work) {
          await db.query("SET LOCAL ROLE moc_app")
          try {
            await db.query("SELECT set_config('moc.user_id',$1,true), set_config('moc.workspace_id',$2,true)", [actor.userId, actor.workspaceId ?? ''])
            return await work(db)
          } finally {
            await db.query("RESET ROLE")
          }
        },
      })
      const client = createMocClient("http://workspace.test", {
        async fetchImpl(input, init): Promise<Response> {
          const request = new Request(input, init)
          let status = 200
          let result: unknown
          const response = {
            status(code: number) { status = code; return response },
            json(value: unknown) { result = value },
            setHeader() {},
          }
          await handler({
            method: request.method,
            headers: Object.fromEntries(request.headers.entries()),
            query: { capability: new URL(request.url).pathname.split("/").at(-1) },
            body: await request.json(),
          }, response)
          return new Response(JSON.stringify(result), { status })
        },
      })
      function sourceRole(directory: Awaited<ReturnType<typeof client.workspaces.directory>>) {
        return directory.memberships.find((membership) => membership.workspaceId === source.workspaceId)?.role
      }
      expect(sourceRole(await client.workspaces.directory())).toMatchObject({ name: "editor", can_update: true, can_read: true })
      const record = await client.requests.getById(requestId, source.workspaceId)
      if (!record) throw new Error("Expected the readable record")

      await db.query(`UPDATE public.workspace_users SET role_id = (SELECT id FROM public.roles WHERE name = 'viewer')
        WHERE workspace_id = $1 AND user_id = $2`, [source.workspaceId, userId])
      await expect(client.requests.save({ ...record, title: "Denied update" }, source.workspaceId)).rejects.toMatchObject({
        status: 403, code: "forbidden", details: { deniedWorkspacePermission: "can_update" },
      })
      await expect(client.requests.getById(requestId, source.workspaceId)).resolves.toMatchObject({ title: record.title })
      expect(sourceRole(await client.workspaces.directory())).toMatchObject({ name: "viewer", can_update: false, can_read: true })
      await expect(client.requests.findByTrackingCode(trackingCode.toLowerCase(), source.workspaceId)).resolves.toMatchObject({ id: requestId, status: "archived" })
      await expect(client.requests.findByTrackingCode(trackingCode, other.workspaceId)).resolves.toBeNull()

      const noReadRole = randomUUID()
      await db.query("INSERT INTO public.roles (id, name, can_read) VALUES ($1, $2, false)", [noReadRole, `tracking-no-read-${noReadRole}`])
      await db.query("UPDATE public.workspace_users SET role_id = $3 WHERE workspace_id = $1 AND user_id = $2", [source.workspaceId, userId, noReadRole])
      await expect(client.requests.findByTrackingCode(trackingCode, source.workspaceId)).rejects.toMatchObject({
        status: 403, code: "forbidden", details: { deniedWorkspacePermission: "can_read" },
      })

      await db.query("DELETE FROM public.workspace_users WHERE workspace_id = $1 AND user_id = $2", [source.workspaceId, userId])
      await expect(client.requests.getById(requestId, source.workspaceId)).rejects.toMatchObject({
        status: 403, code: "forbidden", details: { deniedWorkspacePermission: "membership" },
      })
      await expect(client.discussion.listActivity("request", requestId, source.workspaceId)).rejects.toMatchObject({
        status: 403, code: "forbidden", details: { deniedWorkspacePermission: "can_read" },
      })
      const remaining = await client.workspaces.directory()
      expect(remaining.workspaces.map((workspace) => workspace.id)).toEqual([other.workspaceId])
      expect(sourceRole(remaining)).toBeUndefined()
    } finally {
      await db.query("ROLLBACK")
      db.release()
    }
  })
})

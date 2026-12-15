import { randomUUID } from "node:crypto"
import { Pool } from "pg"
import { afterAll, beforeAll, describe, expect, test } from "vitest"
import { withActor } from "@moc/backend/database"
import type { ProviderCreateAttempt } from "@moc/types/streams/provider-create-attempt"
import { operations } from "../../../../../apps/api/server/platform/streams"
import { requireWorkspacePermission } from "../../../../../apps/api/server/workspace-access"

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const suite = databaseUrl ? describe : describe.skip
const pool = databaseUrl ? new Pool({ connectionString: databaseUrl }) : null
const workspaceId = randomUUID()
const memberA = randomUUID()
const memberB = randomUUID()
const viewer = randomUUID()
const chatId = `-100${Date.now()}`
let generation = ""

async function run<T>(name: string, input: unknown, userId = memberA): Promise<T> {
  const operation = operations[name]
  return withActor({ userId, workspaceId, role: "moc_app" }, async (db) => {
    if (operation.permission === "authenticated" || operation.permission === "public") throw new Error("Unexpected permission")
    await requireWorkspacePermission(userId, workspaceId, operation.permission, async (sql, values) => (await db.query(sql, [...values])).rows)
    return operation.run({ db, userId, workspaceId }, input) as Promise<T>
  })
}

async function sql<T = Record<string, unknown>>(userId: string, text: string, values: unknown[] = []): Promise<T[]> {
  return withActor({ userId, workspaceId, role: "moc_app" }, async (db) => (await db.query(text, values)).rows as T[])
}

function beginInput(extra: Record<string, unknown> = {}) {
  return { id: randomUUID(), localId: randomUUID(), provider: "youtube", generation, fingerprint: "fp", draft: { title: "Sunday service" }, ...extra }
}

/** Test-only: skip row triggers so a fixture can age a row. */
async function backdate(id: string, seconds: number): Promise<void> {
  const client = await pool!.connect()
  try {
    await client.query("BEGIN")
    await client.query("SET LOCAL session_replication_role = replica")
    await client.query("UPDATE public.provider_create_attempts SET updated_at = clock_timestamp() - make_interval(secs => $2) WHERE id = $1", [id, seconds])
    await client.query("COMMIT")
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  } finally {
    client.release()
  }
}

async function stageOf(id: string): Promise<string> {
  return (await pool!.query<{ stage: string }>("SELECT stage FROM public.provider_create_attempts WHERE id=$1", [id])).rows[0].stage
}

async function advance(attempt: ProviderCreateAttempt, stage: string, remoteIds: Record<string, string>, userId = memberA): Promise<ProviderCreateAttempt> {
  return run<ProviderCreateAttempt>("checkpointProviderCreateAttempt", { id: attempt.id, provider: attempt.provider, generation: attempt.generation, revision: attempt.revision, stage, operation: null, remoteIds, message: null }, userId)
}

suite("team provider creations in PostgreSQL", () => {
  beforeAll(async () => {
    if (!pool) return
    process.env.DATABASE_URL = databaseUrl
    for (const [id, name] of [[memberA, "Alice"], [memberB, "Bob"], [viewer, "Vera"]] as const) {
      const email = `${id}@example.test`
      await pool.query('INSERT INTO moc_auth."user" (id,name,email) VALUES ($1,$2,$3)', [id, name, email])
      await pool.query("INSERT INTO public.users (id,name,surname,email) VALUES ($1,$2,'Tester',$3)", [id, name, email])
    }
    await pool.query("INSERT INTO public.workspaces (id,name,slug) VALUES ($1,$2,$2)", [workspaceId, `team-creations-${workspaceId}`])
    for (const [id, role] of [[memberA, "admin"], [memberB, "admin"], [viewer, "viewer"]] as const) {
      await pool.query("INSERT INTO public.workspace_users (workspace_id,user_id,role_id) SELECT $1,$2,id FROM public.roles WHERE name=$3", [workspaceId, id, role])
    }
    await pool.query("INSERT INTO public.telegram_groups (chat_id,title,type,active,workspace_id) VALUES ($1,'Team group','supergroup',true,$2)", [chatId, workspaceId])
    generation = (await pool.query<{ generation: string }>("SELECT public.integration_connection_generation('youtube',$1) AS generation", [workspaceId])).rows[0].generation
  })

  afterAll(async () => {
    if (!pool) return
    try {
      await pool.query("DELETE FROM public.workspaces WHERE id=$1", [workspaceId])
      await pool.query("DELETE FROM public.users WHERE id=ANY($1::uuid[])", [[memberA, memberB, viewer]])
      await pool.query('DELETE FROM moc_auth."user" WHERE id=ANY($1::uuid[])', [[memberA, memberB, viewer]])
    } finally {
      await pool.end()
    }
  })

  test("a member who can create sees a teammate's open creation with the starter's name; a viewer gets nothing", async () => {
    const started = await run<ProviderCreateAttempt>("beginProviderCreateAttempt", beginInput())
    expect(started).toMatchObject({ stage: "ready", createdBy: memberA, draft: { title: "Sunday service" } })

    const seenByB = await run<ProviderCreateAttempt[]>("listProviderCreateAttempts", {}, memberB)
    expect(seenByB.find((item) => item.id === started.id)).toMatchObject({ createdBy: memberA, createdByName: "Alice Tester", draft: { title: "Sunday service" } })

    await expect(run("listProviderCreateAttempts", {}, viewer)).rejects.toMatchObject({ deniedPermission: "can_create" })
    expect(await sql(viewer, "SELECT id FROM public.provider_create_attempts WHERE workspace_id=$1", [workspaceId])).toEqual([])
    await expect(run("checkpointProviderCreateAttempt", { id: started.id, provider: "youtube", generation, revision: 1, stage: "creating", remoteIds: {} }, viewer)).rejects.toMatchObject({ deniedPermission: "can_create" })
    expect(await sql(viewer, "UPDATE public.provider_create_attempts SET stage='reviewed', revision=revision+1 WHERE id=$1 RETURNING id", [started.id])).toEqual([])
  })

  test("begin by id returns the existing creation to another member without a second row or a new draft", async () => {
    const input = beginInput()
    const started = await run<ProviderCreateAttempt>("beginProviderCreateAttempt", input)
    const resumed = await run<ProviderCreateAttempt>("beginProviderCreateAttempt", { ...input, draft: { title: "Someone else's edit" }, fingerprint: "other" }, memberB)
    expect(resumed).toMatchObject({ id: started.id, createdBy: memberA, fingerprint: "fp", revision: started.revision, draft: { title: "Sunday service" } })
    const [{ count }] = await sql<{ count: number }>(memberB, "SELECT count(*)::int AS count FROM public.provider_create_attempts WHERE id=$1", [started.id])
    expect(count).toBe(1)
    await expect(run("beginProviderCreateAttempt", { ...input, provider: "zoom" }, memberB)).rejects.toMatchObject({ status: 409 })
  })

  test("a second begin for an id still being saved waits and returns the same row", async () => {
    const input = beginInput()
    let release: () => void = () => undefined
    const held = new Promise<void>((resolve) => { release = resolve })
    let saved: () => void = () => undefined
    const inserted = new Promise<void>((resolve) => { saved = resolve })
    const first = withActor({ userId: memberA, workspaceId, role: "moc_app" }, async (db) => {
      const attempt = await operations.beginProviderCreateAttempt.run({ db, userId: memberA, workspaceId }, input)
      saved()
      await held
      return attempt as ProviderCreateAttempt
    })
    await inserted
    const second = run<ProviderCreateAttempt>("beginProviderCreateAttempt", input, memberB)
    await new Promise((resolve) => setTimeout(resolve, 200))
    release()
    const [created, resumed] = await Promise.all([first, second])
    expect(resumed).toMatchObject({ id: created.id, createdBy: memberA })
    const [{ count }] = await sql<{ count: number }>(memberA, "SELECT count(*)::int AS count FROM public.provider_create_attempts WHERE id=$1", [input.id])
    expect(count).toBe(1)
  })

  test("a teammate can move another member's creation through the provider stages", async () => {
    const started = await run<ProviderCreateAttempt>("beginProviderCreateAttempt", beginInput())
    const creating = await advance(started, "creating", {}, memberB)
    expect(creating).toMatchObject({ stage: "creating", createdBy: memberA, revision: started.revision + 1 })
    await expect(advance(started, "remote", { broadcastId: "late" }, memberA)).rejects.toMatchObject({ status: 409 })
    const unconfirmed = await advance(creating, "unconfirmed", {}, memberA)
    expect(unconfirmed.stage).toBe("unconfirmed")
    expect((await advance(unconfirmed, "creating", {}, memberB)).stage).toBe("creating")
  })

  test("begin turns a creating request idle for over two minutes into unconfirmed", async () => {
    const started = await run<ProviderCreateAttempt>("beginProviderCreateAttempt", beginInput())
    await advance(started, "creating", {})
    expect((await run<ProviderCreateAttempt>("beginProviderCreateAttempt", { id: started.id, localId: started.localId, provider: "youtube", generation, fingerprint: "fp" }, memberB)).stage).toBe("creating")
    await backdate(started.id, 180)
    const resumed = await run<ProviderCreateAttempt>("beginProviderCreateAttempt", { id: started.id, localId: started.localId, provider: "youtube", generation, fingerprint: "fp" }, memberB)
    expect(resumed).toMatchObject({ stage: "unconfirmed", message: "The earlier request didn't finish." })
    expect(await stageOf(started.id)).toBe("unconfirmed")
  })

  test("the saved draft cannot change", async () => {
    const started = await run<ProviderCreateAttempt>("beginProviderCreateAttempt", beginInput())
    await expect(sql(memberB, "UPDATE public.provider_create_attempts SET draft='{}'::jsonb, revision=revision+1 WHERE id=$1", [started.id])).rejects.toMatchObject({ code: "23514" })
    await expect(sql(memberA, "UPDATE public.provider_create_attempts SET draft=NULL, revision=revision+1 WHERE id=$1", [started.id])).rejects.toMatchObject({ code: "23514" })
    await expect(run("beginProviderCreateAttempt", beginInput({ draft: ["not", "an", "object"] }))).rejects.toMatchObject({ status: 400 })
    await expect(run("beginProviderCreateAttempt", beginInput({ draft: { text: "x".repeat(61_000) } }))).rejects.toMatchObject({ status: 400 })
  })

  test("a reconnect moves a creation to the new connection only while the provider knows nothing of it", async () => {
    const early = await run<ProviderCreateAttempt>("beginProviderCreateAttempt", beginInput())
    const known = await run<ProviderCreateAttempt>("beginProviderCreateAttempt", beginInput())
    await advance(await advance(await advance(known, "creating", {}), "remote", { broadcastId: "known-broadcast" }), "unconfirmed", { broadcastId: "known-broadcast" })

    const next = randomUUID()
    await pool!.query("UPDATE moc_private.integration_oauth_lifecycles SET generation=$2 WHERE provider='youtube' AND workspace_id=$1", [workspaceId, next])
    try {
      const rebased = await run<ProviderCreateAttempt>("beginProviderCreateAttempt", { id: early.id, localId: early.localId, provider: "youtube", generation: next, fingerprint: "fp" }, memberB)
      expect(rebased).toMatchObject({ generation: next, stage: "ready", revision: early.revision + 1 })

      const kept = await run<ProviderCreateAttempt>("beginProviderCreateAttempt", { id: known.id, localId: known.localId, provider: "youtube", generation: next, fingerprint: "fp" }, memberB)
      expect(kept.generation).toBe(generation)
      await expect(sql(memberA, "UPDATE public.provider_create_attempts SET generation=$2, revision=revision+1 WHERE id=$1", [known.id, next])).rejects.toMatchObject({ code: "23514" })
      await expect(sql(memberA, "UPDATE public.provider_create_attempts SET generation=$2, stage='creating', revision=revision+1 WHERE id=$1", [early.id, generation])).rejects.toMatchObject({ code: "23514" })
    } finally {
      await pool!.query("UPDATE moc_private.integration_oauth_lifecycles SET generation=$2 WHERE provider='youtube' AND workspace_id=$1", [workspaceId, generation])
    }
  })

  test("acknowledge by another member dismisses the creation and can be repeated", async () => {
    const started = await run<ProviderCreateAttempt>("beginProviderCreateAttempt", beginInput())
    expect(await run("acknowledgeProviderCreateAttempt", { id: started.id, provider: "youtube" }, memberB)).toBeNull()
    expect(await stageOf(started.id)).toBe("reviewed")
    expect(await run("acknowledgeProviderCreateAttempt", { id: started.id, provider: "youtube" }, memberA)).toBeNull()
    expect((await run<ProviderCreateAttempt[]>("listProviderCreateAttempts", {}, memberB)).some((item) => item.id === started.id)).toBe(false)
    await expect(run("acknowledgeProviderCreateAttempt", { id: randomUUID(), provider: "youtube" })).rejects.toMatchObject({ status: 409 })

    const running = await run<ProviderCreateAttempt>("beginProviderCreateAttempt", beginInput())
    await advance(running, "creating", {})
    await expect(run("acknowledgeProviderCreateAttempt", { id: running.id, provider: "youtube" }, memberB)).rejects.toMatchObject({ status: 409 })
    expect(await stageOf(running.id)).toBe("creating")
  })

  test("one member can have several creations open at once", async () => {
    const first = await run<ProviderCreateAttempt>("beginProviderCreateAttempt", beginInput())
    const second = await run<ProviderCreateAttempt>("beginProviderCreateAttempt", beginInput())
    const zoom = await run<ProviderCreateAttempt>("beginProviderCreateAttempt", beginInput({ provider: "zoom", generation: undefined }))
    expect(new Set([first.id, second.id, zoom.id]).size).toBe(3)
    const open = (await run<ProviderCreateAttempt[]>("listProviderCreateAttempts", {}, memberB)).filter((item) => [first.id, second.id, zoom.id].includes(item.id))
    expect(open).toHaveLength(3)
  })

  test("the member who finishes a teammate's creation keeps the chosen destinations, and sync adoption still defers", async () => {
    const destinations = [{ groupChatId: chatId, threadId: null }]
    const started = await run<ProviderCreateAttempt>("beginProviderCreateAttempt", beginInput({ notifyDestinations: destinations }))
    expect(started.notifyDestinations).toEqual(destinations)
    const remote = await advance(await advance(started, "creating", {}), "remote", { broadcastId: "bc-team" })
    const persisting = await advance(remote, "persisting", { broadcastId: "bc-team" }, memberB)

    await run("insertStream", { record: { id: started.localId, youtube_broadcast_id: "bc-team", youtube_stream_id: "ingestion-team", title: "Sunday service", privacy_status: "unlisted", scheduled_start_time: "2099-01-01T12:00:00Z" } }, memberB)
    const streams = await pool!.query<{ created_by: string }>("SELECT created_by FROM public.streams WHERE id=$1", [started.localId])
    expect(streams.rows).toEqual([{ created_by: memberB }])
    const outbox = await pool!.query<{ payload: Record<string, unknown> }>("SELECT payload FROM public.notification_outbox WHERE entity_id=$1 AND event_type='stream.created'", [started.localId])
    expect(outbox.rows).toHaveLength(1)
    expect(outbox.rows[0].payload).toMatchObject({ providerDestinationsBound: true, destinations, title: "Sunday service" })
    expect((await advance(persisting, "complete", { broadcastId: "bc-team" }, memberB)).stage).toBe("complete")

    const pending = await run<ProviderCreateAttempt>("beginProviderCreateAttempt", beginInput({ notifyDestinations: destinations }))
    await advance(await advance(await advance(pending, "creating", {}), "remote", { broadcastId: "bc-sync" }), "persisting", { broadcastId: "bc-sync" })
    await run("upsertStreams", { records: [{ youtube_broadcast_id: "bc-sync", title: "Found by sync", expected_updated_at: null }] }, memberB)
    expect((await pool!.query("SELECT 1 FROM public.streams WHERE workspace_id=$1 AND youtube_broadcast_id='bc-sync'", [workspaceId])).rowCount).toBe(0)
    await run("insertStream", { record: { id: pending.localId, youtube_broadcast_id: "bc-sync", youtube_stream_id: "ingestion-sync", title: "Finished by Bob", privacy_status: "unlisted", scheduled_start_time: "2099-01-01T12:00:00Z" } }, memberB)
    expect((await pool!.query("SELECT 1 FROM public.streams WHERE id=$1", [pending.localId])).rowCount).toBe(1)
  })
})

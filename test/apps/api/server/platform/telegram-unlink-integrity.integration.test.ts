import { Pool } from "pg"
import { afterAll, describe, expect, test } from "vitest"
import { withActor } from "@moc/backend/database"
import { operations } from "../../../../../apps/api/server/platform/users"
import { createMembershipFixture } from "./membership-integrity-fixture"

const databaseUrl = process.env.MOC_TEST_DATABASE_URL
const suite = databaseUrl ? describe : describe.skip
const pool = databaseUrl ? new Pool({ connectionString: databaseUrl }) : null
if (databaseUrl) process.env.DATABASE_URL = databaseUrl

suite("Telegram unlink integrity in disposable PostgreSQL", () => {
  afterAll(async () => { await pool?.end() })

  test("unlink revokes every outstanding token, without revoking another user's token", async () => {
    const { workspaceId, users } = await createMembershipFixture(pool!, 2)
    const tokens = [`first-${users[0]}`, `second-${users[0]}`, `other-${users[1]}`]
    await pool!.query("UPDATE public.users SET telegram_chat_id=$2 WHERE id=$1", [users[0], `old-chat-${users[0]}`])
    await pool!.query("INSERT INTO public.telegram_link_tokens (token,user_id) VALUES ($1,$4),($2,$4),($3,$5)", [...tokens, users[0], users[1]])
    const result = await withActor({ userId: users[0], workspaceId, role: "moc_app" }, db =>
      operations.unlinkTelegram.run({ db, userId: users[0], workspaceId }, null))
    expect(result).toBeNull()
    for (const token of tokens.slice(0, 2)) {
      const consumed = await withActor({ userId: null, workspaceId: null, role: "moc_worker" }, db =>
        db.query<{ result: string }>("SELECT public.consume_telegram_link_token($1,$2) AS result", [token, `new-chat-${users[0]}`]))
      expect(consumed.rows[0].result).toBe("invalid_or_expired")
    }
    expect((await pool!.query("SELECT telegram_chat_id FROM public.users WHERE id=$1", [users[0]])).rows).toEqual([{ telegram_chat_id: null }])
    expect((await pool!.query("SELECT token FROM public.telegram_link_tokens WHERE user_id=$1", [users[1]])).rows).toEqual([{ token: tokens[2] }])
  })

  test("a failed unlink transaction rolls token revocation and chat removal back together", async () => {
    const { workspaceId, users } = await createMembershipFixture(pool!, 1)
    const token = `rollback-${users[0]}`
    const chatId = `keep-chat-${users[0]}`
    await pool!.query("UPDATE public.users SET telegram_chat_id=$2 WHERE id=$1", [users[0], chatId])
    await pool!.query("INSERT INTO public.telegram_link_tokens (token,user_id) VALUES ($1,$2)", [token, users[0]])
    await expect(withActor({ userId: users[0], workspaceId, role: "moc_app" }, async db => {
      await operations.unlinkTelegram.run({ db, userId: users[0], workspaceId }, null)
      throw new Error("rollback unlink")
    })).rejects.toThrow("rollback unlink")
    expect((await pool!.query("SELECT telegram_chat_id FROM public.users WHERE id=$1", [users[0]])).rows).toEqual([{ telegram_chat_id: chatId }])
    expect((await pool!.query("SELECT token FROM public.telegram_link_tokens WHERE user_id=$1", [users[0]])).rows).toEqual([{ token }])
  })
})

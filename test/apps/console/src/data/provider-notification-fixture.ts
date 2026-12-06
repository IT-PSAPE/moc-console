import { randomInt } from 'node:crypto'
import type { Pool } from 'pg'
import { vi } from 'vitest'
import type { NotifyDestination } from '@moc/types/streams'

function groupChatId(): string {
  return '-100' + randomInt(1_000_000_000, 9_999_999_999)
}

export async function registerProviderNotificationRoutes(db: Pool, workspaceId: string, eventType: 'stream.created' | 'meeting.created'): Promise<{ fallback: NotifyDestination; selected: NotifyDestination }> {
  const fallback = { groupChatId: groupChatId(), threadId: null }
  const selected = { groupChatId: groupChatId(), threadId: 17 }
  await db.query(
    "INSERT INTO public.telegram_groups(chat_id,workspace_id,title,type,is_forum,active) VALUES($1,$3,'Default','supergroup',false,true),($2,$3,'Selected','supergroup',true,true)",
    [fallback.groupChatId, selected.groupChatId, workspaceId],
  )
  await db.query("INSERT INTO public.telegram_group_topics(group_chat_id,thread_id,name) VALUES($1,$2,'Selected topic')", [selected.groupChatId, selected.threadId])
  await db.query("DELETE FROM public.notification_routes WHERE workspace_id=$1 AND event_type=$2", [workspaceId, eventType])
  await db.query("INSERT INTO public.notification_routes(workspace_id,event_type,group_chat_id) VALUES($1,$2,$3)", [workspaceId, eventType, fallback.groupChatId])
  return { fallback, selected }
}

export async function withTelegramCapture(run: (deliveries: NotifyDestination[]) => Promise<void>): Promise<void> {
  const fetch = globalThis.fetch
  const deliveries: NotifyDestination[] = []
  vi.stubEnv('TELEGRAM_BOT_TOKEN', 'provider-fixture-token')
  vi.stubEnv('CONSOLE_BASE_URL', 'https://console.example.test')
  globalThis.fetch = async (input, options) => {
    const url = new URL(String(input))
    if (url.origin !== 'https://api.telegram.org') return fetch(input, options)
    if (!url.pathname.endsWith('/sendRichMessage')) return Response.json({ ok: true, result: true })
    const data = JSON.parse(String(options?.body)) as { chat_id: string; message_thread_id?: number }
    deliveries.push({ groupChatId: String(data.chat_id), threadId: data.message_thread_id ?? null })
    return Response.json({ ok: true, result: { message_id: 100 + deliveries.length } })
  }
  try { await run(deliveries) }
  finally {
    globalThis.fetch = fetch
    vi.unstubAllEnvs()
  }
}

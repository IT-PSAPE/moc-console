import type { InlineKeyboardMarkup } from '@moc/notifications'
import { deleteTelegramMessageDetailed, editTelegramRichMessage, type TelegramSendDetailed } from './telegram.js'

type DeleteResult = { ok: boolean; description?: string; errorCode?: number | null; retryAfterSeconds?: number | null }
type RemovalIO = {
  deleteMessage: (chatId: string, messageId: number) => Promise<DeleteResult>
  editMessage: (chatId: string, messageId: number, html: string, keyboard: InlineKeyboardMarkup) => Promise<TelegramSendDetailed>
}
const defaultIO: RemovalIO = { deleteMessage: deleteTelegramMessageDetailed, editMessage: editTelegramRichMessage }

function isMissing(result: DeleteResult): boolean {
  return !result.ok && result.errorCode === 400 && /message.*(not found|already deleted)/i.test(result.description ?? '')
}

/** A transient failure remains retryable; only a confirmed safe result removes an original. */
export async function removeTelegramMessage(chatId: string, messageId: number, fallbackHtml: string, io: RemovalIO = defaultIO): Promise<TelegramSendDetailed> {
  const deleted = await io.deleteMessage(chatId, messageId)
  if (deleted.ok || isMissing(deleted)) return { ok: true, result: null }
  if (deleted.errorCode !== undefined && deleted.errorCode !== 400 && deleted.errorCode !== 403) {
    return { ok: false, errorCode: deleted.errorCode ?? null, description: deleted.description ?? 'Telegram deletion failed', retryAfterSeconds: deleted.retryAfterSeconds ?? null }
  }
  const edited = await io.editMessage(chatId, messageId, fallbackHtml, { inline_keyboard: [] })
  return isMissing(edited) ? { ok: true, result: null } : edited
}

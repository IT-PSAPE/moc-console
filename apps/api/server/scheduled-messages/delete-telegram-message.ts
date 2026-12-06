import { appendAttributionFooter, escapeHtml, renderDeletedOriginal, toRichHtml, type TelegramActor } from '@moc/notifications'
import type { TelegramSendDetailed } from '../telegram.js'
import { removeTelegramMessage } from '../telegram-message-removal.js'

export async function deleteScheduledTelegramMessage(chatId: string,messageId: number,title: string,actor: TelegramActor): Promise<TelegramSendDetailed> {
  const deletedHtml=renderDeletedOriginal(toRichHtml(escapeHtml(title))).replace('<p><b>🗑️ Deleted by requester</b></p>','<p><b>🗑️ Scheduled message deleted</b></p>')
  const attributedHtml=appendAttributionFooter(deletedHtml,{...actor,action:'deleted'})
  return removeTelegramMessage(chatId,messageId,attributedHtml)
}

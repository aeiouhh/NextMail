import { Env, Message } from '../../types'
import { generateId } from '../../utils/crypto'

export async function storeMessage(
  env: Env,
  data: {
    mailbox_id: string
    message_id: string
    from_address: string
    subject?: string
    text_excerpt?: string
    html_content?: string
    extract_code?: string
    extract_status: string
    received_at: number
  }
): Promise<Message | null> {
  const id = generateId('msg')
  const now = Date.now()
  const stableMessageId = data.message_id || `${data.mailbox_id}:${data.from_address}:${data.received_at}:${data.subject || ''}`

  const result = await env.DB.prepare(
    'INSERT OR IGNORE INTO messages (id, mailbox_id, message_id, from_address, subject, text_excerpt, html_content, received_at, extract_code, extract_status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(
    id,
    data.mailbox_id,
    stableMessageId,
    data.from_address,
    data.subject || null,
    data.text_excerpt || null,
    data.html_content || null,
    data.received_at,
    data.extract_code || null,
    data.extract_status,
    now
  ).run()

  if (!result.success) return null
  return { id, ...data, message_id: stableMessageId, created_at: now } as Message
}

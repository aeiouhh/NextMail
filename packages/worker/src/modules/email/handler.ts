import { Env } from '../../types'
import { getMailboxByEmail } from '../mailbox/create'
import { extractCode } from '../code/extractor'
import { extractEmailContent } from './parser'
import { storeMessage } from './store'

export async function handleEmail(message: any, env: Env): Promise<void> {
  const to = message.to
  const from = message.from
  const subject = message.headers.get('subject') || ''
  const messageId = message.headers.get('message-id') || ''

  const mailbox = await getMailboxByEmail(env, to)
  if (!mailbox || mailbox.status !== 'active') {
    message.setReject?.('Mailbox not found')
    return
  }

  try {
    const { text, html } = await extractEmailContent(message)
    const codeResult = extractCode(subject, text)

    await storeMessage(env, {
      mailbox_id: mailbox.id,
      message_id: messageId,
      from_address: from,
      subject,
      text_excerpt: text.slice(0, 500),
      html_content: html || undefined,
      extract_code: codeResult.code || undefined,
      extract_status: codeResult.status,
      received_at: Date.now()
    })
  } catch {
    await storeMessage(env, {
      mailbox_id: mailbox.id,
      message_id: messageId,
      from_address: from,
      subject,
      text_excerpt: '',
      extract_status: 'parse_failed',
      received_at: Date.now()
    })
  }
}

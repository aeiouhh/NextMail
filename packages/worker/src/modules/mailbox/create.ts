import { Env, Mailbox } from '../../types'
import { generateId } from '../../utils/crypto'
import { validateLocalPart } from '../../utils/validation'

export async function createMailbox(
  env: Env,
  localPart: string,
  domain: string
): Promise<Mailbox> {
  if (!validateLocalPart(localPart)) {
    throw new Error('Invalid local part')
  }

  // Check domain is enabled
  const domainRecord = await env.DB.prepare(
    'SELECT * FROM domains WHERE domain = ? AND status = ?'
  ).bind(domain, 'enabled').first()

  if (!domainRecord) {
    throw new Error('Domain not available')
  }

  const fullEmail = `${localPart}@${domain}`

  // Idempotent: return existing mailbox if already exists
  const existing = await getMailboxByEmail(env, fullEmail)
  if (existing) return existing

  const id = generateId('mbx')
  const now = Date.now()

  await env.DB.prepare(
    'INSERT INTO mailboxes (id, local_part, domain, full_email, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).bind(id, localPart, domain, fullEmail, 'active', now, now).run()

  return { id, local_part: localPart, domain, full_email: fullEmail, status: 'active', created_at: now, updated_at: now }
}

export async function getMailboxByEmail(env: Env, email: string): Promise<Mailbox | null> {
  const mailbox = await env.DB.prepare(
    'SELECT * FROM mailboxes WHERE full_email = ?'
  ).bind(email).first()

  return mailbox as Mailbox | null
}

export async function deleteMailbox(env: Env, id: string): Promise<boolean> {
  // Delete associated messages first
  await env.DB.prepare('DELETE FROM messages WHERE mailbox_id = ?').bind(id).run()

  // Delete the mailbox
  const result = await env.DB.prepare('DELETE FROM mailboxes WHERE id = ?').bind(id).run()

  return result.success && (result.meta.changes || 0) > 0
}

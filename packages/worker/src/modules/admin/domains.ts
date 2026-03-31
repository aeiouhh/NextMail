import { Env, Domain } from '../../types'
import { generateId } from '../../utils/crypto'
import { validateDomain } from '../../utils/validation'

export async function listDomains(env: Env): Promise<Domain[]> {
  const result = await env.DB.prepare(
    'SELECT * FROM domains ORDER BY created_at DESC'
  ).all()
  return result.results as unknown as Domain[]
}

export async function createDomain(env: Env, domain: string, remark?: string): Promise<Domain> {
  if (!validateDomain(domain)) {
    throw new Error('Invalid domain format')
  }

  const id = generateId('dom')
  const now = Date.now()

  await env.DB.prepare(
    'INSERT INTO domains (id, domain, status, remark, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).bind(id, domain, 'enabled', remark || null, now, now).run()

  return { id, domain, status: 'enabled', remark, created_at: now, updated_at: now }
}

export async function listEnabledDomains(env: Env): Promise<Array<Pick<Domain, 'id' | 'domain'>>> {
  const result = await env.DB.prepare(
    "SELECT id, domain FROM domains WHERE status = 'enabled' ORDER BY created_at DESC"
  ).all()
  return result.results as unknown as Array<Pick<Domain, 'id' | 'domain'>>
}

export async function updateDomain(env: Env, id: string, status: string): Promise<void> {
  await env.DB.prepare(
    'UPDATE domains SET status = ?, updated_at = ? WHERE id = ?'
  ).bind(status, Date.now(), id).run()
}

export async function deleteDomain(env: Env, id: string): Promise<void> {
  const activeMailbox = await env.DB.prepare(
    "SELECT id FROM mailboxes WHERE domain = (SELECT domain FROM domains WHERE id = ?) LIMIT 1"
  ).bind(id).first()

  if (activeMailbox) {
    throw new Error('Cannot delete domain with existing mailboxes')
  }

  await env.DB.prepare('DELETE FROM domains WHERE id = ?').bind(id).run()
}

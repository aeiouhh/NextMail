import { Env } from './types'
import { matchRoute } from './router'
import { success, error, notFound, jsonResponse } from './utils/response'
import { sha256 } from './utils/crypto'
import { createSession, deleteSession } from './modules/auth/session'
import { verifyAdminSecret } from './modules/auth/middleware'
import { checkRateLimit, incrementRateLimit, getClientIp } from './utils/rate-limit'
import { listDomains, listEnabledDomains, createDomain, updateDomain, deleteDomain } from './modules/admin/domains'
import { createMailbox, getMailboxByEmail, deleteMailbox } from './modules/mailbox/create'
import { handleEmail } from './modules/email/handler'

const RATE_LIMITS: Record<string, { limit: number; ttl: number }> = {
  'admin.login': { limit: 5, ttl: 900 },
  'admin.read': { limit: 60, ttl: 900 },
  'admin.write': { limit: 20, ttl: 900 },
  'public.read': { limit: 120, ttl: 900 },
  'mailbox.create': { limit: 10, ttl: 3600 },
}

function getRateLimitKey(route: string, ip: string): string {
  const group = route.startsWith('admin.') ? 'admin' : route.startsWith('mailboxes.') || route.startsWith('inboxes.') ? 'public' : 'public'
  if (route === 'admin.login') return route
  if (route === 'domains.list' || route === 'domains.publicList' || route === 'mailboxes.get' || route === 'inboxes.messages' || route === 'inboxes.latestCode') {
    return route.startsWith('domains.') && !route.startsWith('domains.public') ? 'admin.read' : 'public.read'
  }
  if (route === 'domains.create' || route === 'domains.update' || route === 'domains.delete' || route === 'admin.logout') {
    return 'admin.write'
  }
  return 'public.read'
}

async function enforceRateLimit(request: Request, env: Env, route: string): Promise<Response | null> {
  const policyName = getRateLimitKey(route, '')
  const policy = RATE_LIMITS[policyName]
  if (!policy) return null

  const ip = getClientIp(request)
  const key = `ratelimit:${policyName}:${ip}`

  if (!(await checkRateLimit(env, key, policy.limit, policy.ttl))) {
    return error('Too many requests', 429)
  }

  await incrementRateLimit(env, key, policy.ttl)
  return null
}

function getSessionToken(request: Request): string | null {
  const cookies = request.headers.get('Cookie') || ''
  const match = cookies.match(/session_token=([^;]+)/)
  return match ? match[1] : null
}

async function requireAdmin(request: Request, env: Env): Promise<Response | null> {
  const token = getSessionToken(request)
  if (!token) return jsonResponse({ success: false, error: 'Unauthorized' }, 401)

  const { validateSession } = await import('./modules/auth/session')
  const valid = await validateSession(env, token)
  if (!valid) return jsonResponse({ success: false, error: 'Unauthorized' }, 401)

  return null
}

async function handleRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)
  const route = matchRoute(request.method, url.pathname)

  // Rate limit check for all routes
  if (route) {
    const rateLimitResponse = await enforceRateLimit(request, env, route)
    if (rateLimitResponse) return rateLimitResponse
  }

  try {
    if (route === 'admin.login') {
      const body = (await request.json()) as { secret?: string }
      if (!body.secret) return error('Missing secret', 400)

      console.log('Admin login attempt')
      const valid = await verifyAdminSecret(env, body.secret)
      console.log('Secret valid:', valid)
      if (!valid) return error('Invalid secret', 401)

      const token = await createSession(env)
      return new Response(JSON.stringify({ success: true, data: { ok: true } }), {
        headers: {
          'Content-Type': 'application/json',
          'Set-Cookie': `session_token=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=43200`
        }
      })
    }

    if (route === 'admin.logout') {
      const token = getSessionToken(request)
      if (token) await deleteSession(env, token)
      return new Response(JSON.stringify({ success: true, data: { ok: true } }), {
        headers: {
          'Content-Type': 'application/json',
          'Set-Cookie': 'session_token=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0'
        }
      })
    }

    if (route === 'domains.publicList') {
      return success(await listEnabledDomains(env))
    }

    if (route === 'domains.list') {
      const auth = await requireAdmin(request, env)
      if (auth) return auth
      return success(await listDomains(env))
    }

    if (route === 'domains.create') {
      const auth = await requireAdmin(request, env)
      if (auth) return auth
      const body = (await request.json()) as { domain?: string; remark?: string }
      if (!body.domain) return error('Missing domain', 400)
      return success(await createDomain(env, body.domain, body.remark))
    }

    if (route === 'domains.update') {
      const auth = await requireAdmin(request, env)
      if (auth) return auth
      const id = url.pathname.split('/').pop()!
      const body = (await request.json()) as { status?: string }
      if (!body.status) return error('Missing status', 400)
      await updateDomain(env, id, body.status)
      return success({ ok: true })
    }

    if (route === 'domains.delete') {
      const auth = await requireAdmin(request, env)
      if (auth) return auth
      const id = url.pathname.split('/').pop()!
      await deleteDomain(env, id)
      return success({ ok: true })
    }

    if (route === 'mailboxes.create') {
      const body = (await request.json()) as { localPart?: string; domain?: string }
      if (!body.localPart || !body.domain) return error('Missing fields', 400)
      return success(await createMailbox(env, body.localPart, body.domain))
    }

    if (route === 'mailboxes.list') {
      const result = await env.DB.prepare(
        'SELECT m.*, COUNT(msg.id) as unread_count FROM mailboxes m LEFT JOIN messages msg ON msg.mailbox_id = m.id GROUP BY m.id ORDER BY m.pinned_at DESC, m.created_at DESC'
      ).all()
      return success(result.results)
    }

    if (route === 'mailboxes.pin') {
      const id = url.pathname.split('/')[3]
      const mailbox = await env.DB.prepare('SELECT pinned_at FROM mailboxes WHERE id = ?').bind(id).first()
      if (!mailbox) return notFound('Mailbox not found')
      const newPinnedAt = mailbox.pinned_at ? null : Date.now()
      await env.DB.prepare('UPDATE mailboxes SET pinned_at = ?, updated_at = ? WHERE id = ?').bind(newPinnedAt, Date.now(), id).run()
      return success({ pinned: !!newPinnedAt })
    }

    if (route === 'mailboxes.update') {
      const id = url.pathname.split('/').pop()!
      const body = (await request.json()) as { tags?: string }
      if (body.tags === undefined) return error('Missing tags', 400)
      await env.DB.prepare('UPDATE mailboxes SET tags = ?, updated_at = ? WHERE id = ?').bind(body.tags, Date.now(), id).run()
      return success({ ok: true })
    }

    if (route === 'mailboxes.delete') {
      const id = url.pathname.split('/').pop()!
      const deleted = await deleteMailbox(env, id)
      if (!deleted) return notFound('Mailbox not found')
      return success({ ok: true })
    }

    if (route === 'mailboxes.get') {
      const id = url.pathname.split('/').pop()!
      const mailbox = await env.DB.prepare('SELECT * FROM mailboxes WHERE id = ?').bind(id).first()
      if (!mailbox) return notFound('Mailbox not found')
      return success(mailbox)
    }

    if (route === 'inboxes.messages') {
      const email = decodeURIComponent(url.pathname.replace('/api/inboxes/', ''))
      const page = Number(url.searchParams.get('page') || '1')
      const pageSize = Math.min(Number(url.searchParams.get('pageSize') || '20'), 50)
      const offset = (page - 1) * pageSize
      const mailbox = await getMailboxByEmail(env, email)
      if (!mailbox) return notFound('Mailbox not found')
      const result = await env.DB.prepare(
        'SELECT id, mailbox_id, message_id, from_address, subject, text_excerpt, html_content, extract_code, received_at FROM messages WHERE mailbox_id = ? ORDER BY received_at DESC LIMIT ? OFFSET ?'
      ).bind(mailbox.id, pageSize, offset).all()
      return success(result.results)
    }

    if (route === 'messages.get') {
      const id = url.pathname.split('/').pop()!
      const message = await env.DB.prepare('SELECT * FROM messages WHERE id = ?').bind(id).first()
      if (!message) return notFound('Message not found')
      return success(message)
    }

    if (route === 'inboxes.latestCode') {
      const email = decodeURIComponent(url.pathname.replace('/api/inboxes/', '').replace('/latest-code', ''))
      const mailbox = await getMailboxByEmail(env, email)
      if (!mailbox) return notFound('Mailbox not found')
      const result = await env.DB.prepare(
        "SELECT extract_code, received_at FROM messages WHERE mailbox_id = ? AND extract_status = 'success' ORDER BY received_at DESC LIMIT 1"
      ).bind(mailbox.id).first()
      return success(result || null)
    }

    return notFound()
  } catch (err) {
    return error(err instanceof Error ? err.message : 'Internal error', 500)
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    try {
      const url = new URL(request.url)
      if (url.pathname.startsWith('/api/')) {
        return await handleRequest(request, env)
      }
      // All non-API paths: try assets first, fallback to index.html for SPA
      const response = await env.ASSETS.fetch(request)
      if (response.status === 404) {
        return env.ASSETS.fetch(new Request(new URL('/index.html', request.url).toString()))
      }
      return response
    } catch (err) {
      console.error('Fetch error:', err)
      return jsonResponse({ success: false, error: err instanceof Error ? err.message : 'Internal error' }, 500)
    }
  },
  async email(message: any, env: Env): Promise<void> {
    await handleEmail(message, env)
  },
  async scheduled(_event: ScheduledEvent, env: Env): Promise<void> {
    const { deleteExpiredMessages, deleteExpiredRateLimits, deleteExpiredSessions } = await import('./modules/email/cleanup')
    const messageCutoff = Date.now() - 7 * 24 * 60 * 60 * 1000
    await Promise.all([
      deleteExpiredMessages(env, messageCutoff),
      deleteExpiredRateLimits(env),
      deleteExpiredSessions(env)
    ])
  }
}

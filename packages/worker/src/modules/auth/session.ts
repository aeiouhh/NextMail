import { Env } from '../../types'
import { generateId, generateToken } from '../../utils/crypto'

const SESSION_DURATION = 12 * 60 * 60 * 1000 // 12 hours

export async function createSession(env: Env): Promise<string> {
  const sessionId = generateId('ses')
  const token = generateToken()
  const now = Date.now()
  const expiresAt = now + SESSION_DURATION

  await env.DB.prepare(
    'INSERT INTO admin_sessions (id, session_token, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).bind(sessionId, token, expiresAt, now).run()

  return token
}

export async function validateSession(env: Env, token: string): Promise<boolean> {
  const session = await env.DB.prepare(
    'SELECT id FROM admin_sessions WHERE session_token = ? AND expires_at > ?'
  ).bind(token, Date.now()).first()

  return session !== null
}

export async function deleteSession(env: Env, token: string): Promise<void> {
  await env.DB.prepare(
    'DELETE FROM admin_sessions WHERE session_token = ?'
  ).bind(token).run()
}

export async function deleteExpiredSessions(env: Env): Promise<void> {
  await env.DB.prepare(
    'DELETE FROM admin_sessions WHERE expires_at < ?'
  ).bind(Date.now()).run()
}

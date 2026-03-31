import { Env } from '../../types'

export async function deleteExpiredMessages(env: Env, cutoff: number): Promise<void> {
  await env.DB.prepare('DELETE FROM messages WHERE received_at < ?').bind(cutoff).run()
}

export async function deleteExpiredRateLimits(env: Env): Promise<void> {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000 // 24 hours
  await env.DB.prepare('DELETE FROM rate_limits WHERE created_at < ?').bind(cutoff).run()
}

export async function deleteExpiredSessions(env: Env): Promise<void> {
  const cutoff = Date.now()
  await env.DB.prepare('DELETE FROM admin_sessions WHERE expires_at < ?').bind(cutoff).run()
}

import { Env } from '../types'

export async function checkRateLimit(
  env: Env,
  key: string,
  limit: number,
  ttlSeconds: number
): Promise<boolean> {
  const cutoff = Date.now() - ttlSeconds * 1000
  const result = await env.DB.prepare(
    'SELECT COUNT(*) as count FROM rate_limits WHERE key = ? AND created_at > ?'
  ).bind(key, cutoff).first<{ count: number }>()
  return (result?.count || 0) < limit
}

export async function incrementRateLimit(
  env: Env,
  key: string,
  ttlSeconds: number
): Promise<void> {
  await env.DB.prepare(
    'INSERT INTO rate_limits (key, created_at) VALUES (?, ?)'
  ).bind(key, Date.now()).run()
}

export function getClientIp(request: Request): string {
  return request.headers.get('CF-Connecting-IP') || 'unknown'
}

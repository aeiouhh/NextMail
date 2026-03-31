import { Env } from '../../types'
import { sha256 } from '../../utils/crypto'
import { validateSession } from './session'

export async function verifyAdminSecret(env: Env, secret: string): Promise<boolean> {
  const hash = await sha256(secret)
  const expectedHash = await sha256(env.ADMIN_SECRET)
  return hash === expectedHash
}

export async function requireAdmin(request: Request, env: Env): Promise<Response | null> {
  const cookie = request.headers.get('Cookie') || ''
  const match = cookie.match(/session_token=([^;]+)/)
  const token = match?.[1]

  if (!token) return new Response(JSON.stringify({ success: false, error: 'Unauthorized' }), { status: 401 })

  const valid = await validateSession(env, token)
  if (!valid) return new Response(JSON.stringify({ success: false, error: 'Unauthorized' }), { status: 401 })

  return null
}

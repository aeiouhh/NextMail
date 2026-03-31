import { ApiResponse } from '../types'

export function jsonResponse<T>(data: ApiResponse<T>, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' }
  })
}

export function success<T>(data: T): Response {
  return jsonResponse({ success: true, data })
}

export function error(message: string, status = 400): Response {
  return jsonResponse({ success: false, error: message }, status)
}

export function unauthorized(message = 'Unauthorized'): Response {
  return error(message, 401)
}

export function notFound(message = 'Not found'): Response {
  return error(message, 404)
}

export interface Env {
  DB: D1Database
  KV: KVNamespace
  ADMIN_SECRET: string
  ASSETS: Fetcher
}

export interface ApiResponse<T = any> {
  success: boolean
  data?: T
  error?: string
}

export interface Domain {
  id: string
  domain: string
  status: 'enabled' | 'disabled'
  remark?: string
  created_at: number
  updated_at: number
}

export interface Mailbox {
  id: string
  local_part: string
  domain: string
  full_email: string
  status: 'active' | 'disabled' | 'expired'
  created_at: number
  updated_at: number
}

export interface Message {
  id: string
  mailbox_id: string
  message_id: string
  from_address: string
  subject?: string
  text_excerpt?: string
  html_content?: string
  received_at: number
  extract_code?: string
  extract_status: 'pending' | 'success' | 'no_code' | 'parse_failed'
  created_at: number
}

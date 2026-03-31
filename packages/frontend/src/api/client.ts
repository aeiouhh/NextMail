const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')

async function request(path: string, init?: RequestInit) {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init
  })

  // Check if response is ok
  if (!response.ok) {
    // Try to get error message from response
    let errorMessage = `HTTP ${response.status}`
    try {
      const contentType = response.headers.get('content-type')
      if (contentType?.includes('application/json')) {
        const data = await response.json()
        errorMessage = data.error || errorMessage
      } else {
        const text = await response.text()
        if (text && text.length < 200) {
          errorMessage = text
        }
      }
    } catch {}
    throw new Error(errorMessage)
  }

  // Check if response is JSON
  const contentType = response.headers.get('content-type')
  if (!contentType?.includes('application/json')) {
    throw new Error('Response is not JSON')
  }

  return response.json()
}

export const api = {
  adminLogin: (secret: string) => request('/api/auth/admin/login', { method: 'POST', body: JSON.stringify({ secret }) }),
  adminLogout: () => request('/api/auth/admin/logout', { method: 'POST' }),
  listDomains: () => request('/api/admin/domains'),
  listPublicDomains: () => request('/api/domains'),
  createDomain: (domain: string, remark?: string) => request('/api/admin/domains', { method: 'POST', body: JSON.stringify({ domain, remark }) }),
  updateDomain: (id: string, status: string) => request(`/api/admin/domains/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ status }) }),
  deleteDomain: (id: string) => request(`/api/admin/domains/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  createMailbox: (localPart: string, domain: string) => request('/api/mailboxes', { method: 'POST', body: JSON.stringify({ localPart, domain }) }),
  listMailboxes: () => request('/api/mailboxes'),
  updateMailboxTags: (id: string, tags: string) => request(`/api/mailboxes/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ tags }) }),
  deleteMailbox: (id: string) => request(`/api/mailboxes/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getMailbox: (id: string) => request(`/api/mailboxes/${encodeURIComponent(id)}`),
  getMessages: (email: string, page = 1, pageSize = 20) => request(`/api/inboxes/${encodeURIComponent(email)}?page=${page}&pageSize=${pageSize}`),
  getMessage: (id: string) => request(`/api/messages/${encodeURIComponent(id)}`),
  getLatestCode: (email: string) => request(`/api/inboxes/${encodeURIComponent(email)}/latest-code`),
  pinMailbox: (id: string) => request(`/api/mailboxes/${encodeURIComponent(id)}/pin`, { method: 'POST' }),
  checkSession: async () => {
    const res = await fetch(`${API_BASE}/api/admin/domains`, { credentials: 'include' })
    return res.ok
  }
}

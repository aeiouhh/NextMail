export function matchRoute(method: string, pathname: string): string | null {
  if (method === 'POST' && pathname === '/api/auth/admin/login') return 'admin.login'
  if (method === 'POST' && pathname === '/api/auth/admin/logout') return 'admin.logout'
  if (method === 'GET' && pathname === '/api/admin/domains') return 'domains.list'
  if (method === 'POST' && pathname === '/api/admin/domains') return 'domains.create'
  if (method === 'PUT' && /^\/api\/admin\/domains\/[^/]+$/.test(pathname)) return 'domains.update'
  if (method === 'DELETE' && /^\/api\/admin\/domains\/[^/]+$/.test(pathname)) return 'domains.delete'
  if (method === 'GET' && pathname === '/api/domains') return 'domains.publicList'
  if (method === 'POST' && pathname === '/api/mailboxes') return 'mailboxes.create'
  if (method === 'GET' && pathname === '/api/mailboxes') return 'mailboxes.list'
  if (method === 'POST' && /^\/api\/mailboxes\/[^/]+\/pin$/.test(pathname)) return 'mailboxes.pin'
  if (method === 'PATCH' && /^\/api\/mailboxes\/[^/]+$/.test(pathname)) return 'mailboxes.update'
  if (method === 'DELETE' && /^\/api\/mailboxes\/[^/]+$/.test(pathname)) return 'mailboxes.delete'
  if (method === 'GET' && /^\/api\/mailboxes\/[^/]+$/.test(pathname)) return 'mailboxes.get'
  if (method === 'GET' && /^\/api\/messages\/[^/]+$/.test(pathname)) return 'messages.get'
  if (method === 'GET' && /^\/api\/inboxes\/.+\/latest-code$/.test(pathname)) return 'inboxes.latestCode'
  if (method === 'GET' && /^\/api\/inboxes\/.+$/.test(pathname)) return 'inboxes.messages'
  return null
}

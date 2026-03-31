# Cloudflare Temporary Email System - Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a temporary email system on Cloudflare infrastructure with admin management, email receiving, and verification code extraction.

**Architecture:** Single Cloudflare Worker with modular routes handling all API endpoints and email ingestion. Vue 3 frontend deployed to Pages. D1 for persistent storage, KV for caching and rate limiting.

**Tech Stack:** Cloudflare Workers, D1, KV, Email Routing, Vue 3, Vite, TypeScript, pnpm

---

## File Structure Overview

### Backend (packages/worker/src/)
```
worker/
├── src/
│   ├── index.ts                    # Worker entry point, request router
│   ├── router.ts                   # Route matching and handler dispatch
│   ├── types.ts                    # TypeScript interfaces
│   ├── modules/
│   │   ├── auth/
│   │   │   ├── session.ts          # Session CRUD operations
│   │   │   └── middleware.ts       # Auth middleware
│   │   ├── mailbox/
│   │   │   ├── create.ts           # Mailbox creation logic
│   │   │   ├── validate.ts         # Input validation
│   │   │   └── query.ts            # Mailbox queries
│   │   ├── email/
│   │   │   ├── handler.ts          # Email Routing webhook
│   │   │   ├── parser.ts           # Email parsing
│   │   │   └── store.ts            # Message storage
│   │   ├── code/
│   │   │   └── extractor.ts        # Code extraction logic
│   │   └── admin/
│   │       └── domains.ts          # Domain CRUD
│   ├── utils/
│   │   ├── response.ts             # API response helpers
│   │   ├── db.ts                   # D1 helpers
│   │   ├── crypto.ts               # Hashing, token generation
│   │   └── validation.ts           # Input validators
│   └── db/
│       └── schema.sql              # D1 schema
├── wrangler.toml                   # Worker configuration
└── package.json
```

### Frontend (packages/frontend/src/)
```
frontend/
├── src/
│   ├── main.ts                     # Vue app entry
│   ├── App.vue                     # Root component
│   ├── router/
│   │   └── index.ts                # Vue Router config
│   ├── views/
│   │   ├── Home.vue                # Mailbox creation
│   │   ├── Mailbox.vue             # Message list
│   │   └── admin/
│   │       ├── Login.vue           # Admin login
│   │       ├── Dashboard.vue       # Admin dashboard
│   │       └── Domains.vue         # Domain management
│   ├── components/
│   │   ├── MessageList.vue         # Message table
│   │   ├── CodeDisplay.vue         # Code display card
│   │   └── DomainTable.vue         # Domain table
│   ├── api/
│   │   └── client.ts               # API client
│   └── styles/
│       └── theme.css               # Dark theme
├── vite.config.ts
└── package.json
```

---

## Task 1: Project Setup

**Goal:** Add monorepo scaffolding inside the existing repository without overwriting unrelated files

**Execution notes:**
- Treat the repository as existing project state.
- Create only the files listed in this plan.
- Stage only touched files for each commit; do not use `git add -A`.
- Commit examples in this document are suggestions, not mandatory shell scripts.

### Step 1.1: Initialize pnpm workspace
- [ ] Create `pnpm-workspace.yaml` at project root
- [ ] Create `package.json` at project root
- [ ] Create `.gitignore`

**Commands:**
```bash
cat > pnpm-workspace.yaml << 'EOF'
packages:
  - 'packages/*'
EOF

cat > package.json << 'EOF'
{
  "name": "cf-email",
  "version": "1.0.0",
  "private": true,
  "scripts": {
    "dev:worker": "pnpm --filter worker dev",
    "dev:frontend": "pnpm --filter frontend dev"
  }
}
EOF

cat > .gitignore << 'EOF'
node_modules/
dist/
.wrangler/
.dev.vars
.env
*.log
EOF

pnpm install
git add pnpm-workspace.yaml package.json .gitignore
git commit -m "Initialize pnpm workspace"
```

### Step 1.2: Create worker package
- [ ] Create worker directory structure
- [ ] Create `packages/worker/package.json`
- [ ] Create `packages/worker/tsconfig.json`

**Commands:**
```bash
mkdir -p packages/worker/src/{modules/{auth,mailbox,email,code,admin},utils,db}

cat > packages/worker/package.json << 'EOF'
{
  "name": "worker",
  "version": "1.0.0",
  "private": true,
  "scripts": {
    "dev": "wrangler dev",
    "deploy": "wrangler deploy"
  },
  "devDependencies": {
    "@cloudflare/workers-types": "^4.20240925.0",
    "wrangler": "^3.78.0",
    "typescript": "^5.6.2"
  }
}
EOF

cat > packages/worker/tsconfig.json << 'EOF'
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ES2022",
    "lib": ["ES2022"],
    "types": ["@cloudflare/workers-types"],
    "moduleResolution": "node",
    "strict": true
  }
}
EOF

pnpm install
git add packages/worker/package.json packages/worker/tsconfig.json
git commit -m "Add worker package"
```

### Step 1.3: Create frontend package
- [ ] Create frontend directory structure
- [ ] Create `packages/frontend/package.json`
- [ ] Create `packages/frontend/tsconfig.json`

**Commands:**
```bash
mkdir -p packages/frontend/src/{views/admin,components,router,api,styles} packages/frontend/public

cat > packages/frontend/package.json << 'EOF'
{
  "name": "frontend",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build"
  },
  "dependencies": {
    "vue": "^3.5.0",
    "vue-router": "^4.4.0"
  },
  "devDependencies": {
    "@vitejs/plugin-vue": "^5.1.0",
    "typescript": "^5.6.2",
    "vite": "^5.4.0"
  }
}
EOF

cat > packages/frontend/tsconfig.json << 'EOF'
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "ESNext",
    "lib": ["ES2020", "DOM"],
    "moduleResolution": "bundler",
    "strict": true,
    "jsx": "preserve"
  }
}
EOF

pnpm install
git add packages/frontend/package.json packages/frontend/tsconfig.json
git commit -m "Add frontend package"
```

---

## Task 2: Database Setup

**Goal:** Create D1 database schema and configure Worker bindings

### Step 2.1: Create D1 schema
- [ ] Create `packages/worker/src/db/schema.sql` with all tables

**File:** `packages/worker/src/db/schema.sql`
```sql
CREATE TABLE domains (
  id TEXT PRIMARY KEY,
  domain TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'enabled',
  remark TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE mailboxes (
  id TEXT PRIMARY KEY,
  local_part TEXT NOT NULL,
  domain TEXT NOT NULL,
  full_email TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (domain) REFERENCES domains(domain)
);

CREATE INDEX idx_mailboxes_full_email ON mailboxes(full_email);
CREATE INDEX idx_mailboxes_status ON mailboxes(status);

CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  mailbox_id TEXT NOT NULL,
  message_id TEXT NOT NULL,
  from_address TEXT NOT NULL,
  subject TEXT,
  text_excerpt TEXT,
  received_at INTEGER NOT NULL,
  extract_code TEXT,
  extract_status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  FOREIGN KEY (mailbox_id) REFERENCES mailboxes(id)
);

CREATE INDEX idx_messages_mailbox_id ON messages(mailbox_id);
CREATE INDEX idx_messages_received_at ON messages(received_at DESC);
CREATE UNIQUE INDEX idx_messages_message_id ON messages(message_id, mailbox_id);

CREATE TABLE admin_sessions (
  id TEXT PRIMARY KEY,
  session_token TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX idx_admin_sessions_token ON admin_sessions(session_token);
CREATE INDEX idx_admin_sessions_expires ON admin_sessions(expires_at);
```

- [ ] Commit: "Add D1 schema"

### Step 2.2: Configure wrangler.toml
- [ ] Create `packages/worker/wrangler.toml` with D1 and KV bindings

**File:** `packages/worker/wrangler.toml`
```toml
name = "cf-email-worker"
main = "src/index.ts"
compatibility_date = "2024-03-25"

[[d1_databases]]
binding = "DB"
database_name = "cf-email-db"
database_id = "YOUR_DATABASE_ID"

[[kv_namespaces]]
binding = "KV"
id = "YOUR_KV_ID"

[triggers]
crons = ["17 3 * * *"]
```

- [ ] Commit: "Add wrangler configuration"

### Step 2.3: Configure secrets safely
- [ ] Generate a SHA-256 hash for the admin secret locally
- [ ] Store the real secret hash in local `.dev.vars` for development
- [ ] Store the deployed value with Wrangler secret/config, not in tracked source files

**Files:**
- Create: `packages/worker/.dev.vars.example`
- Local only: `packages/worker/.dev.vars`

**File:** `packages/worker/.dev.vars.example`
```bash
ADMIN_SECRET_HASH=replace-with-sha256-hash
```

**Command example:**
```bash
node -e "const crypto=require('crypto'); console.log(crypto.createHash('sha256').update(process.argv[1]).digest('hex'))" "your-admin-secret"
```

### Step 2.4: Create D1 database (manual step)
- [ ] Run: `cd packages/worker && wrangler d1 create cf-email-db`
- [ ] Copy database_id to wrangler.toml
- [ ] Run: `wrangler d1 execute cf-email-db --file=src/db/schema.sql`
- [ ] Create KV namespace: `wrangler kv:namespace create KV`
- [ ] Copy KV id to wrangler.toml

---

## Task 3: Worker Core (Types & Utils)

**Goal:** Set up TypeScript types and utility functions

### Step 3.1: Create TypeScript types
- [ ] Create `packages/worker/src/types.ts`

**File:** `packages/worker/src/types.ts`
```typescript
export interface Env {
  DB: D1Database
  KV: KVNamespace
  ADMIN_SECRET_HASH: string
  API_BASE_URL?: string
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
  received_at: number
  extract_code?: string
  extract_status: 'success' | 'no_code' | 'parse_failed'
  created_at: number
}
```

- [ ] Commit: "Add TypeScript types"

### Step 3.2: Create response utilities
- [ ] Create `packages/worker/src/utils/response.ts`

**File:** `packages/worker/src/utils/response.ts`
```typescript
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
```

- [ ] Commit: "Add response utilities"

### Step 3.3: Create crypto utilities
- [ ] Create `packages/worker/src/utils/crypto.ts`

**File:** `packages/worker/src/utils/crypto.ts`
```typescript
export async function sha256(text: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(text)
  const hash = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(hash))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')
}

export function generateId(prefix: string): string {
  const random = crypto.randomUUID().replace(/-/g, '').slice(0, 16)
  return `${prefix}_${random}`
}

export function generateToken(): string {
  return crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '')
}
```

- [ ] Commit: "Add crypto utilities"

### Step 3.4: Create validation utilities
- [ ] Create `packages/worker/src/utils/validation.ts`

**File:** `packages/worker/src/utils/validation.ts`
```typescript
export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

export function validateLocalPart(localPart: string): boolean {
  if (localPart.length < 3 || localPart.length > 32) return false
  if (!/^[a-z0-9._-]+$/.test(localPart)) return false
  if (/^[.-]|[.-]$/.test(localPart)) return false
  if (/[._-]{2,}/.test(localPart)) return false
  return true
}

export function validateDomain(domain: string): boolean {
  return /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/.test(domain)
}
```

- [ ] Commit: "Add validation utilities"

---

## Task 4: Authentication Module

**Goal:** Implement admin authentication with session management

### Step 4.1: Create session management
- [ ] Create `packages/worker/src/modules/auth/session.ts`

**File:** `packages/worker/src/modules/auth/session.ts`
```typescript
import { Env } from '../../types'
import { generateId, generateToken } from '../../utils/crypto'

const SESSION_DURATION = 12 * 60 * 60 * 1000 // 12 hours

export async function createSession(env: Env): Promise<string> {
  const sessionId = generateId('sess')
  const token = generateToken()
  const expiresAt = Date.now() + SESSION_DURATION

  await env.DB.prepare(
    'INSERT INTO admin_sessions (id, session_token, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).bind(sessionId, token, expiresAt, Date.now()).run()

  return token
}

export async function validateSession(env: Env, token: string): Promise<boolean> {
  const session = await env.DB.prepare(
    'SELECT * FROM admin_sessions WHERE session_token = ? AND expires_at > ?'
  ).bind(token, Date.now()).first()

  return !!session
}

export async function deleteSession(env: Env, token: string): Promise<void> {
  await env.DB.prepare(
    'DELETE FROM admin_sessions WHERE session_token = ?'
  ).bind(token).run()
}
```

- [ ] Commit: "Add session management"

### Step 4.2: Create auth middleware
- [ ] Create `packages/worker/src/modules/auth/middleware.ts`

**File:** `packages/worker/src/modules/auth/middleware.ts`
```typescript
import { Env } from '../../types'
import { unauthorized } from '../../utils/response'
import { validateSession } from './session'

export function getCookie(request: Request, name: string): string | null {
  const cookies = request.headers.get('Cookie') || ''
  const match = cookies.match(new RegExp(`${name}=([^;]+)`))
  return match ? match[1] : null
}

export async function requireAdmin(request: Request, env: Env): Promise<Response | null> {
  const token = getCookie(request, 'session_token')
  if (!token) return unauthorized()

  const valid = await validateSession(env, token)
  if (!valid) return unauthorized()

  return null // null means authorized
}

export function getClientIp(request: Request): string {
  return request.headers.get('CF-Connecting-IP') || 'unknown'
}

export async function checkLoginRateLimit(request: Request, env: Env): Promise<boolean> {
  const ip = getClientIp(request)
  const key = `ratelimit:login:${ip}`
  const current = Number((await env.KV.get(key)) || '0')
  return current < 5
}

export async function incrementLoginRateLimit(request: Request, env: Env): Promise<void> {
  const ip = getClientIp(request)
  const key = `ratelimit:login:${ip}`
  const current = Number((await env.KV.get(key)) || '0') + 1
  await env.KV.put(key, String(current), { expirationTtl: 15 * 60 })
}
```

- [ ] Commit: "Add auth middleware and rate limiting helpers"

---

## Task 4A: Public Domain Listing and Abuse Controls

**Goal:** Add the missing public domain endpoint and mailbox creation throttling

### Step 4A.1: Extend domain queries
- [ ] Add `listEnabledDomains(env)` to `packages/worker/src/modules/admin/domains.ts`
- [ ] Return only `status = 'enabled'` domains for public UI use

### Step 4A.2: Add mailbox creation rate limiting
- [ ] Add IP-based KV throttling for `POST /api/mailboxes`
- [ ] Use key format `ratelimit:mailbox-create:${ip}`
- [ ] Limit to a small free-tier-safe window, e.g. 10 creations per hour per IP
- [ ] Return 429 when exceeded

### Step 4A.3: Add automatic retention cleanup
- [ ] Create `packages/worker/src/modules/email/cleanup.ts`
- [ ] Implement `deleteExpiredMessages(env, cutoff)` using D1
- [ ] Wire this into Worker `scheduled(event, env)` for automatic 7-day cleanup
- [ ] Add Wrangler cron trigger configuration
- [ ] Verify cleanup SQL only removes expired message rows

**File:** `packages/worker/src/modules/email/cleanup.ts`
```typescript
import { Env } from '../../types'

export async function deleteExpiredMessages(env: Env, cutoff: number): Promise<void> {
  await env.DB.prepare('DELETE FROM messages WHERE received_at < ?').bind(cutoff).run()
}
```

**Cleanup SQL:**
```sql
DELETE FROM messages WHERE received_at < ?
```

Use `Date.now() - 7 * 24 * 60 * 60 * 1000` as the cutoff.

---

## Task 5: Admin Domain Management

**Goal:** Implement domain CRUD operations

### Step 5.1: Create domain operations
- [ ] Create `packages/worker/src/modules/admin/domains.ts`

**File:** `packages/worker/src/modules/admin/domains.ts`
```typescript
import { Env, Domain } from '../../types'
import { generateId } from '../../utils/crypto'
import { validateDomain } from '../../utils/validation'

export async function listDomains(env: Env): Promise<Domain[]> {
  const result = await env.DB.prepare(
    'SELECT * FROM domains ORDER BY created_at DESC'
  ).all()
  return result.results as Domain[]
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
  return result.results as Array<Pick<Domain, 'id' | 'domain'>>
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
```

- [ ] Commit: "Add domain management"

---

## Task 6: Mailbox Module

**Goal:** Implement mailbox creation and query operations

### Step 6.1: Create mailbox operations
- [ ] Create `packages/worker/src/modules/mailbox/create.ts`

**File:** `packages/worker/src/modules/mailbox/create.ts`
```typescript
import { Env, Mailbox } from '../../types'
import { generateId } from '../../utils/crypto'
import { validateLocalPart } from '../../utils/validation'

export async function createMailbox(
  env: Env,
  localPart: string,
  domain: string
): Promise<Mailbox> {
  if (!validateLocalPart(localPart)) {
    throw new Error('Invalid local part')
  }

  // Check domain is enabled
  const domainRecord = await env.DB.prepare(
    'SELECT * FROM domains WHERE domain = ? AND status = ?'
  ).bind(domain, 'enabled').first()

  if (!domainRecord) {
    throw new Error('Domain not available')
  }

  const fullEmail = `${localPart}@${domain}`
  const id = generateId('mbx')
  const now = Date.now()

  await env.DB.prepare(
    'INSERT INTO mailboxes (id, local_part, domain, full_email, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).bind(id, localPart, domain, fullEmail, 'active', now, now).run()

  return { id, local_part: localPart, domain, full_email: fullEmail, status: 'active', created_at: now, updated_at: now }
}

export async function getMailboxByEmail(env: Env, email: string): Promise<Mailbox | null> {
  const mailbox = await env.DB.prepare(
    'SELECT * FROM mailboxes WHERE full_email = ?'
  ).bind(email).first()

  return mailbox as Mailbox | null
}
```

- [ ] Commit: "Add mailbox operations"

---

## Task 7: Email Ingestion

**Goal:** Handle incoming emails from Cloudflare Email Routing using the Worker `email(message, env)` event

**Important:** Phase 1 uses the Worker `email()` handler as the real ingestion path. Do not implement HTTP `POST /email` as the primary delivery mechanism. If an HTTP debug endpoint is needed later, it should be separate from production ingestion.

### Step 7.1: Create email parser
- [ ] Create `packages/worker/src/modules/email/parser.ts`

**File:** `packages/worker/src/modules/email/parser.ts`
```typescript
export async function extractTextBody(message: any): Promise<string> {
  try {
    const raw = await new Response(message.raw).text()
    const textPlainMatch = raw.match(/Content-Type:\s*text\/plain[\s\S]*?\r?\n\r?\n([\s\S]*?)(?:\r?\n--|$)/i)
    if (textPlainMatch?.[1]) {
      return textPlainMatch[1].trim().slice(0, 1000)
    }

    const htmlMatch = raw.match(/Content-Type:\s*text\/html[\s\S]*?\r?\n\r?\n([\s\S]*?)(?:\r?\n--|$)/i)
    if (htmlMatch?.[1]) {
      return htmlMatch[1]
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 1000)
    }

    return raw.slice(0, 1000)
  } catch {
    return ''
  }
}
```

- [ ] Commit: "Add email parser"

### Step 7.2: Create message storage
- [ ] Create `packages/worker/src/modules/email/store.ts`

**File:** `packages/worker/src/modules/email/store.ts`
```typescript
import { Env, Message } from '../../types'
import { generateId } from '../../utils/crypto'

export async function storeMessage(
  env: Env,
  data: {
    mailbox_id: string
    message_id: string
    from_address: string
    subject?: string
    text_excerpt?: string
    extract_code?: string
    extract_status: string
    received_at: number
  }
): Promise<Message | null> {
  const id = generateId('msg')
  const now = Date.now()
  const stableMessageId = data.message_id || `${data.mailbox_id}:${data.from_address}:${data.received_at}:${data.subject || ''}`

  const result = await env.DB.prepare(
    'INSERT OR IGNORE INTO messages (id, mailbox_id, message_id, from_address, subject, text_excerpt, received_at, extract_code, extract_status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(
    id,
    data.mailbox_id,
    stableMessageId,
    data.from_address,
    data.subject || null,
    data.text_excerpt || null,
    data.received_at,
    data.extract_code || null,
    data.extract_status,
    now
  ).run()

  if (!result.success) return null
  return { id, ...data, message_id: stableMessageId, created_at: now } as Message
}
```

- [ ] Commit: "Add message storage"

### Step 7.3: Create email handler
- [ ] Create `packages/worker/src/modules/email/handler.ts`

**File:** `packages/worker/src/modules/email/handler.ts`
```typescript
import { Env } from '../../types'
import { getMailboxByEmail } from '../mailbox/create'
import { extractCode } from '../code/extractor'
import { extractTextBody } from './parser'
import { storeMessage } from './store'

export async function handleEmail(message: any, env: Env): Promise<void> {
  const to = message.to
  const from = message.from
  const subject = message.headers.get('subject') || ''
  const messageId = message.headers.get('message-id') || ''

  const mailbox = await getMailboxByEmail(env, to)
  if (!mailbox || mailbox.status !== 'active') {
    message.setReject?.('Mailbox not found')
    return
  }

  try {
    const textBody = await extractTextBody(message)
    const codeResult = extractCode(subject, textBody)

    await storeMessage(env, {
      mailbox_id: mailbox.id,
      message_id: messageId,
      from_address: from,
      subject,
      text_excerpt: textBody.slice(0, 500),
      extract_code: codeResult.code || undefined,
      extract_status: codeResult.status,
      received_at: Date.now()
    })
  } catch {
    await storeMessage(env, {
      mailbox_id: mailbox.id,
      message_id: messageId,
      from_address: from,
      subject,
      text_excerpt: '',
      extract_status: 'parse_failed',
      received_at: Date.now()
    })
  }
}
```

- [ ] Commit: "Add email handler"

---

## Task 8: Code Extraction

**Goal:** Extract verification codes from email content

### Step 8.1: Create code extractor
- [ ] Create `packages/worker/src/modules/code/extractor.ts`

**File:** `packages/worker/src/modules/code/extractor.ts`
```typescript
interface CodeResult {
  code: string | null
  status: 'success' | 'no_code' | 'parse_failed'
}

interface Candidate {
  code: string
  position: number
  inSubject: boolean
  nearKeyword: boolean
  priority: number
}

const PATTERNS = [
  { regex: /\b(\d{6})\b/g, priority: 1 },
  { regex: /\b(\d{4})\b/g, priority: 2 },
  { regex: /\b([A-Z0-9]{6})\b/g, priority: 3 },
  { regex: /\b(\d{8})\b/g, priority: 4 }
]

const KEYWORDS = ['code', 'verification', 'verify', '验证码', 'otp', 'pin']

function hasNearbyKeyword(text: string, position: number, keywords: string[], range = 50): boolean {
  const start = Math.max(0, position - range)
  const end = Math.min(text.length, position + range)
  const nearby = text.slice(start, end).toLowerCase()
  return keywords.some(kw => nearby.includes(kw))
}

export function extractCode(subject: string, body: string): CodeResult {
  const text = `${subject} ${body.slice(0, 1000)}`
  const candidates: Candidate[] = []

  for (const { regex, priority } of PATTERNS) {
    const matches = [...text.matchAll(regex)]
    for (const match of matches) {
      const code = match[1]
      const position = match.index!
      const inSubject = position < subject.length
      const nearKeyword = hasNearbyKeyword(text, position, KEYWORDS)

      candidates.push({ code, position, inSubject, nearKeyword, priority })
    }
  }

  if (candidates.length === 0) {
    return { code: null, status: 'no_code' }
  }

  // Rank: subject > near keyword > priority
  const best = candidates.sort((a, b) => {
    if (a.inSubject !== b.inSubject) return a.inSubject ? -1 : 1
    if (a.nearKeyword !== b.nearKeyword) return a.nearKeyword ? -1 : 1
    return a.priority - b.priority
  })[0]

  return { code: best.code, status: 'success' }
}
```

- [ ] Commit: "Add code extraction"

---

## Task 9: Router and API Endpoints

**Goal:** Wire modules into HTTP routes

**Topology decision:** Keep frontend and backend on one public origin using Cloudflare Pages Functions/redirects or a same-host reverse proxy so `/api/*` stays same-origin. This preserves cookie-based admin auth without extra CORS work. If deployment later uses separate origins, revisit auth before implementation.

**Rate-limit rule for Phase 1:** Add lightweight KV-backed rate limiting to all public and admin HTTP endpoints, with stricter limits on mutation endpoints. Reads can use higher per-IP ceilings; writes and auth endpoints should use low ceilings. Return 429 on limit hit.

**Create shared limiter file:** `packages/worker/src/utils/rate-limit.ts`
- Export `checkRateLimit(env, key, limit, ttlSeconds)`
- Export `applyRouteRateLimit(request, env, routeName)`
- Centralize per-route policy so every HTTP route uses the same limiter utility

### Step 9.1: Create router
- [ ] Create `packages/worker/src/router.ts`

**File:** `packages/worker/src/router.ts`
```typescript
export function matchRoute(method: string, pathname: string): string | null {
  if (method === 'POST' && pathname === '/api/auth/admin/login') return 'admin.login'
  if (method === 'POST' && pathname === '/api/auth/admin/logout') return 'admin.logout'
  if (method === 'GET' && pathname === '/api/admin/domains') return 'domains.list'
  if (method === 'POST' && pathname === '/api/admin/domains') return 'domains.create'
  if (method === 'PUT' && /^\/api\/admin\/domains\/[^/]+$/.test(pathname)) return 'domains.update'
  if (method === 'DELETE' && /^\/api\/admin\/domains\/[^/]+$/.test(pathname)) return 'domains.delete'
  if (method === 'GET' && pathname === '/api/domains') return 'domains.publicList'
  if (method === 'POST' && pathname === '/api/mailboxes') return 'mailboxes.create'
  if (method === 'GET' && /^\/api\/mailboxes\/[^/]+$/.test(pathname)) return 'mailboxes.get'
  if (method === 'GET' && /^\/api\/inboxes\/.+\/latest-code$/.test(pathname)) return 'inboxes.latestCode'
  if (method === 'GET' && /^\/api\/inboxes\/.+$/.test(pathname)) return 'inboxes.messages'
  return null
}
```

- [ ] Commit: "Add route matcher"

### Step 9.2: Create worker entrypoint
- [ ] Create `packages/worker/src/index.ts`

**File:** `packages/worker/src/index.ts`
```typescript
import { Env } from './types'
import { matchRoute } from './router'
import { success, error, notFound } from './utils/response'
import { sha256 } from './utils/crypto'
import { createSession, deleteSession } from './modules/auth/session'
import { requireAdmin, getCookie, checkLoginRateLimit, incrementLoginRateLimit, getClientIp } from './modules/auth/middleware'
import { listDomains, listEnabledDomains, createDomain, updateDomain, deleteDomain } from './modules/admin/domains'
import { createMailbox, getMailboxByEmail } from './modules/mailbox/create'
import { handleEmail } from './modules/email/handler'

async function handleRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)
  const route = matchRoute(request.method, url.pathname)

  try {
    if (route === 'admin.login') {
      if (!(await checkLoginRateLimit(request, env))) return error('Too many attempts', 429)
      const body = (await request.json()) as { secret?: string }
      if (!body.secret) return error('Missing secret', 400)
      const hashed = await sha256(body.secret)
      if (hashed !== env.ADMIN_SECRET_HASH) {
        await incrementLoginRateLimit(request, env)
        return error('Invalid secret', 401)
      }

      const token = await createSession(env)
      return new Response(JSON.stringify({ success: true, data: { ok: true } }), {
        headers: {
          'Content-Type': 'application/json',
          'Set-Cookie': `session_token=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=43200`
        }
      })
    }

    if (route === 'domains.publicList') {
      return success(await listEnabledDomains(env))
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

    if (route === 'mailboxes.get') {
      const id = url.pathname.split('/').pop()!
      const mailbox = await env.DB.prepare('SELECT * FROM mailboxes WHERE id = ?').bind(id).first()
      if (!mailbox) return notFound('Mailbox not found')
      return success(mailbox)
    }

    if (route === 'mailboxes.create') {
      const ip = getClientIp(request)
      const key = `ratelimit:mailbox-create:${ip}`
      const current = Number((await env.KV.get(key)) || '0')
      if (current >= 10) return error('Too many mailbox creations', 429)
      await env.KV.put(key, String(current + 1), { expirationTtl: 60 * 60 })
      const body = (await request.json()) as { localPart?: string; domain?: string }
      if (!body.localPart || !body.domain) return error('Missing fields', 400)
      return success(await createMailbox(env, body.localPart, body.domain))
    }

    if (route === 'inboxes.messages') {
      const email = decodeURIComponent(url.pathname.replace('/api/inboxes/', ''))
      const page = Number(url.searchParams.get('page') || '1')
      const pageSize = Math.min(Number(url.searchParams.get('pageSize') || '20'), 50)
      const offset = (page - 1) * pageSize
      const mailbox = await getMailboxByEmail(env, email)
      if (!mailbox) return notFound('Mailbox not found')
      const result = await env.DB.prepare(
        'SELECT * FROM messages WHERE mailbox_id = ? ORDER BY received_at DESC LIMIT ? OFFSET ?'
      ).bind(mailbox.id, pageSize, offset).all()
      return success(result.results)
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

    if (route === 'admin.logout') {
      const token = getCookie(request, 'session_token')
      if (token) await deleteSession(env, token)
      return new Response(JSON.stringify({ success: true, data: { ok: true } }), {
        headers: {
          'Content-Type': 'application/json',
          'Set-Cookie': 'session_token=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0'
        }
      })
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


    return notFound()
  } catch (err) {
    return error(err instanceof Error ? err.message : 'Internal error', 500)
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return handleRequest(request, env)
  },
  async email(message: any, env: Env): Promise<void> {
    await handleEmail(message, env)
  },
  async scheduled(_event: ScheduledEvent, env: Env): Promise<void> {
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000
    const { deleteExpiredMessages } = await import('./modules/email/cleanup')
    await deleteExpiredMessages(env, cutoff)
  }
}
```

- [ ] Add route handling for `GET /api/domains`
- [ ] Add route handling for `PUT /api/admin/domains/:id`
- [ ] Add route handling for `DELETE /api/admin/domains/:id`
- [ ] Add route handling for `GET /api/mailboxes/:id`
- [ ] Add pagination support for `GET /api/inboxes/:email?page=1&pageSize=20`
- [ ] Create `packages/worker/src/utils/rate-limit.ts`
- [ ] Add a reusable KV-backed route rate limiter and apply it to all HTTP endpoints before handler logic runs
- [ ] Explicitly call the limiter in each branch of `handleRequest`, including admin read, admin write, public read, and public write routes
- [ ] Suggested limit tiers:
  - admin login: 5 / 15 min / IP
  - admin read routes: 60 / 15 min / IP
  - admin write routes: 20 / 15 min / IP
  - public read routes: 120 / 15 min / IP
  - mailbox create: 10 / hour / IP
- [ ] Do **not** wire email ingestion through HTTP `POST /email`

- [ ] Commit: "Add worker routes and handlers"

- [ ] Commit: "Add worker routes and handlers"

---

## Task 10: Frontend Shell

**Goal:** Build the Vue app skeleton and routing

### Step 10.1: Create Vite config and app entry
- [ ] Create `packages/frontend/vite.config.ts`
- [ ] Create `packages/frontend/src/main.ts`
- [ ] Create `packages/frontend/src/App.vue`

**File:** `packages/frontend/vite.config.ts`
```typescript
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()]
})
```

**File:** `packages/frontend/src/main.ts`
```typescript
import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import './styles/theme.css'

createApp(App).use(router).mount('#app')
```

**File:** `packages/frontend/src/App.vue`
```vue
<template>
  <div class="app-shell">
    <header class="app-header">
      <router-link to="/">CF Email</router-link>
      <nav>
        <router-link to="/admin/login">Admin</router-link>
      </nav>
    </header>
    <main class="app-main">
      <router-view />
    </main>
  </div>
</template>
```

- [ ] Commit: "Add frontend shell"

### Step 10.2: Create router
- [ ] Create `packages/frontend/src/router/index.ts`

**File:** `packages/frontend/src/router/index.ts`
```typescript
import { createRouter, createWebHistory } from 'vue-router'
import Home from '../views/Home.vue'
import Mailbox from '../views/Mailbox.vue'
import Login from '../views/admin/Login.vue'
import Dashboard from '../views/admin/Dashboard.vue'
import Domains from '../views/admin/Domains.vue'

export default createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: Home },
    { path: '/mailbox/:email', component: Mailbox, props: true },
    { path: '/admin/login', component: Login },
    { path: '/admin/dashboard', component: Dashboard },
    { path: '/admin/domains', component: Domains }
  ]
})
```

- [ ] Commit: "Add frontend router"

---

## Task 11: Frontend API Client and Views

**Goal:** Connect UI to Worker APIs

### Step 11.1: Create API client
- [ ] Create `packages/frontend/src/api/client.ts`

**File:** `packages/frontend/src/api/client.ts`
```typescript
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')

async function request(path: string, init?: RequestInit) {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init
  })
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
  getMailbox: (id: string) => request(`/api/mailboxes/${encodeURIComponent(id)}`),
  getMessages: (email: string, page = 1, pageSize = 20) => request(`/api/inboxes/${encodeURIComponent(email)}?page=${page}&pageSize=${pageSize}`),
  getLatestCode: (email: string) => request(`/api/inboxes/${encodeURIComponent(email)}/latest-code`)
}
```

- [ ] Commit: "Add frontend API client"

### Step 11.2: Create user views
- [ ] Create `packages/frontend/src/views/Home.vue`
- [ ] Create `packages/frontend/src/views/Mailbox.vue`
- [ ] Use `api.listPublicDomains()` on the home page, not the admin endpoint

**File:** `packages/frontend/src/views/Home.vue`
```vue
<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api/client'

const router = useRouter()
const localPart = ref('')
const domain = ref('')
const domains = ref<Array<{ domain: string }>>([])
const error = ref('')

onMounted(async () => {
  const result = await api.listPublicDomains()
  domains.value = result.data || []
  domain.value = domains.value[0]?.domain || ''
})

async function submit() {
  error.value = ''
  const result = await api.createMailbox(localPart.value, domain.value)
  if (!result.success) {
    error.value = result.error || 'Create mailbox failed'
    return
  }
  router.push(`/mailbox/${encodeURIComponent(result.data.full_email)}`)
}
</script>

<template>
  <section class="card">
    <h1>Create temporary mailbox</h1>
    <input v-model="localPart" placeholder="local part" />
    <select v-model="domain">
      <option v-for="item in domains" :key="item.domain" :value="item.domain">{{ item.domain }}</option>
    </select>
    <button @click="submit">Create</button>
    <p v-if="error" class="error">{{ error }}</p>
  </section>
</template>
```

**File:** `packages/frontend/src/views/Mailbox.vue`
```vue
<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '../api/client'

const route = useRoute()
const email = decodeURIComponent(String(route.params.email || ''))
const messages = ref<any[]>([])
const latestCode = ref<string>('')

onMounted(async () => {
  const [messageResult, codeResult] = await Promise.all([
    api.getMessages(email),
    api.getLatestCode(email)
  ])
  messages.value = messageResult.data || []
  latestCode.value = codeResult.data?.extract_code || ''
})
</script>

<template>
  <section class="card">
    <h1>{{ email }}</h1>
    <p v-if="latestCode">Latest code: <strong>{{ latestCode }}</strong></p>
    <ul>
      <li v-for="message in messages" :key="message.id">
        <strong>{{ message.subject || '(no subject)' }}</strong>
        <div>{{ message.from_address }}</div>
        <p>{{ message.text_excerpt }}</p>
      </li>
    </ul>
  </section>
</template>
```

- [ ] Commit: "Add user views"

### Step 11.3: Create admin views
- [ ] Create `packages/frontend/src/views/admin/Login.vue`
- [ ] Create `packages/frontend/src/views/admin/Dashboard.vue`
- [ ] Create `packages/frontend/src/views/admin/Domains.vue`

**Files:**
- `Login.vue`: login form posting secret then redirect to `/admin/domains`
- `Dashboard.vue`: simple placeholder stats page for Phase 1
- `Domains.vue`: list domains, create new domain, change enabled/disabled status, and delete removable domains

- [ ] Commit: "Add admin views"

---

## Task 12: Styling and Build Verification

**Goal:** Add minimal dark theme and verify both apps build

### Step 12.1: Create theme stylesheet
- [ ] Create `packages/frontend/src/styles/theme.css`

**File:** `packages/frontend/src/styles/theme.css`
```css
:root {
  color-scheme: dark;
  --bg: #0b1020;
  --panel: #121933;
  --border: #283252;
  --text: #e5e7eb;
  --muted: #94a3b8;
  --primary: #3b82f6;
  --accent: #8b5cf6;
  --danger: #ef4444;
}

* { box-sizing: border-box; }
body {
  margin: 0;
  background: linear-gradient(180deg, #0b1020 0%, #090d18 100%);
  color: var(--text);
  font-family: Inter, system-ui, sans-serif;
}
.app-shell { min-height: 100vh; }
.app-header {
  display: flex;
  justify-content: space-between;
  padding: 16px 24px;
  border-bottom: 1px solid var(--border);
}
.app-header a { color: var(--text); text-decoration: none; }
.app-main { max-width: 960px; margin: 0 auto; padding: 24px; }
.card {
  background: rgba(18, 25, 51, 0.9);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 20px;
}
input, select, button {
  width: 100%;
  margin-top: 12px;
  padding: 12px;
  border-radius: 10px;
  border: 1px solid var(--border);
}
button {
  background: linear-gradient(90deg, var(--primary), var(--accent));
  color: white;
  cursor: pointer;
}
.error { color: var(--danger); }
```

- [ ] Commit: "Add dark theme styles"

### Step 12.2: Add worker test harness and concrete tests
- [ ] Add `vitest` as a worker dev dependency and add `test` script to `packages/worker/package.json`
- [ ] Create `packages/worker/vitest.config.ts`
- [ ] Create `packages/worker/src/modules/code/extractor.test.ts` for code extraction cases
- [ ] Create `packages/worker/src/modules/auth/middleware.test.ts` for login rate limit helpers
- [ ] Create `packages/worker/src/modules/mailbox/create.test.ts` for mailbox validation rules
- [ ] Create `packages/worker/src/modules/email/store.test.ts` for idempotent insert behavior
- [ ] Create route-level integration tests for public domains, mailbox create, inbox pagination, latest code, and admin domain update/delete

### Step 12.3: Build verification
- [ ] Run `pnpm install`
- [ ] Run `pnpm --filter worker exec tsc --noEmit`
- [ ] Run `pnpm --filter worker test`
- [ ] Run `pnpm --filter frontend build`
- [ ] Fix any build issues
- [ ] Commit: "Fix build and test issues"

### Step 12.4: Manual test checklist
- [ ] Verify admin login sets cookie
- [ ] Verify login rate limit returns 429 after repeated failures
- [ ] Verify public and admin read routes hit their configured 429 thresholds
- [ ] Verify admin write routes hit their configured 429 thresholds
- [ ] Verify public domain list works without auth
- [ ] Verify domain create/update/delete works under admin auth
- [ ] Verify mailbox creation rate limit works
- [ ] Verify mailbox creation works
- [ ] Verify inbox query pagination returns messages
- [ ] Verify latest-code endpoint returns extracted code
- [ ] Verify duplicate email delivery does not create duplicate rows
- [ ] Verify frontend pages load and submit successfully

---

## Task 13: Deployment Checklist

**Goal:** Deploy Worker and Pages to Cloudflare

- [ ] Create D1 database in Cloudflare dashboard or Wrangler
- [ ] Create KV namespace and bind it in `packages/worker/wrangler.toml`
- [ ] Set `ADMIN_SECRET_HASH` secret/value
- [ ] Deploy worker: `pnpm --filter worker deploy`
- [ ] Build frontend: `pnpm --filter frontend build`
- [ ] Deploy frontend to Pages with same-origin `/api/*` forwarding to the worker
- [ ] Set `VITE_API_BASE_URL` only if same-origin forwarding is not used
- [ ] Configure custom domain and Cloudflare Email Routing to invoke the worker email handler
- [ ] Configure automatic scheduled cleanup to delete messages older than 7 days
- [ ] Send a real test email and verify end-to-end flow

---

## Notes for Execution

- Keep commits small and aligned to tasks above.
- Do not add Phase 2 features yet: webhook callbacks, forwarding, fallback delivery, audit logs.
- Prefer minimal implementation that matches the approved spec.
- If Cloudflare EmailMessage typing is awkward, keep the email handler typed narrowly and avoid overengineering.

## Test Commands Summary

```bash
pnpm install
pnpm --filter worker exec tsc --noEmit
pnpm --filter frontend build
pnpm --filter worker dev
pnpm --filter frontend dev
```

## Done Criteria

- Worker compiles and exposes all Phase 1 routes
- Frontend builds and supports mailbox creation + admin domain management
- Emails can be received and stored
- Verification codes can be extracted and queried
- Deployment config is ready for Cloudflare free tier

---

Plan complete.

**Execution options:**

**1. Subagent-Driven (recommended)** - I dispatch a fresh subagent per task, review between tasks.

**2. Inline Execution** - Execute tasks in this session using `superpowers:executing-plans`.

Which approach?

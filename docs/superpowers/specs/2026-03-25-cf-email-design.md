# Cloudflare Temporary Email System - Design Document

**Date:** 2026-03-25
**Phase:** Phase 1 MVP
**Status:** Approved

## 1. Overview

This document describes the technical design for a temporary email system built on Cloudflare infrastructure (Pages + Workers + Email Routing + D1 + KV).

### 1.1 Scope - Phase 1

Phase 1 implements the core foundation:
- Admin authentication with secret key
- Domain management (CRUD)
- Temporary mailbox creation
- Email receiving and parsing
- Verification code extraction
- Query API for inbox messages

### 1.2 Key Constraints

- **Free Tier Only:** Must work within Cloudflare free tier limits (no billing card)
- **Minimal Storage:** Keep data footprint small
- **Simple Architecture:** Single Worker with modular code

### 1.3 Technology Stack

- **Frontend:** Vue 3 + Vite (deployed to Cloudflare Pages)
- **Backend:** Cloudflare Workers (single Worker)
- **Database:** D1 (primary storage)
- **Cache:** KV (sessions, rate limiting)
- **Email:** Cloudflare Email Routing

### 1.4 Architecture Approach

**Single Worker with Modular Routes** - One Cloudflare Worker handles all routes with clean module separation.

---

## 2. Project Structure

```
cf-email/
├── packages/
│   ├── worker/                 # Cloudflare Worker (backend)
│   │   ├── src/
│   │   │   ├── index.ts        # Main entry point
│   │   │   ├── router.ts       # Route handler
│   │   │   ├── modules/
│   │   │   │   ├── auth/       # Authentication logic
│   │   │   │   ├── mailbox/    # Mailbox management
│   │   │   │   ├── email/      # Email receiving & parsing
│   │   │   │   ├── code/       # Code extraction
│   │   │   │   └── admin/      # Admin operations
│   │   │   ├── db/
│   │   │   │   └── schema.sql  # D1 schema
│   │   │   └── utils/          # Shared utilities
│   │   ├── wrangler.toml       # Worker config
│   │   └── package.json
│   │
│   └── frontend/               # Vue 3 + Vite (Cloudflare Pages)
│       ├── src/
│       │   ├── main.ts
│       │   ├── App.vue
│       │   ├── router/
│       │   ├── views/
│       │   │   ├── admin/      # Admin pages
│       │   │   └── user/       # User pages
│       │   ├── components/
│       │   └── api/            # API client
│       ├── public/
│       ├── vite.config.ts
│       └── package.json
│
├── package.json                # Root package.json
├── pnpm-workspace.yaml         # Monorepo config
├── docs/
│   └── superpowers/
│       └── specs/
└── 需求说明文档.md
```

---

## 3. Database Schema (D1)

### 3.1 Tables

**domains** - Stores allowed domains for mailbox creation
```sql
CREATE TABLE domains (
  id TEXT PRIMARY KEY,
  domain TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'enabled',
  remark TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
```

**mailboxes** - Stores temporary mailbox addresses
```sql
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
```

**messages** - Stores received email messages
```sql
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
```

**admin_sessions** - Stores admin authentication sessions
```sql
CREATE TABLE admin_sessions (
  id TEXT PRIMARY KEY,
  session_token TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX idx_admin_sessions_token ON admin_sessions(session_token);
CREATE INDEX idx_admin_sessions_expires ON admin_sessions(expires_at);
```

### 3.2 Design Notes

- Timestamps stored as Unix epoch (INTEGER) for efficiency
- Unique constraints prevent duplicates
- Indexes on frequently queried fields
- Foreign keys maintain referential integrity
- Text excerpt limited to 500 chars to save space

---

## 4. API Routes

### 4.1 Authentication Routes

- `POST /api/auth/admin/login` - Admin login with secret key
- `POST /api/auth/admin/logout` - Admin logout

### 4.2 Admin Routes (require auth)

- `GET /api/admin/domains` - List all domains
- `POST /api/admin/domains` - Add new domain
- `PUT /api/admin/domains/:id` - Update domain status
- `DELETE /api/admin/domains/:id` - Delete domain

### 4.3 Public Routes

- `POST /api/mailboxes` - Create temporary mailbox
- `GET /api/mailboxes/:id` - Get mailbox details
- `GET /api/inboxes/:email` - Get messages for an email
- `GET /api/inboxes/:email/latest-code` - Get latest verification code

### 4.4 Internal Routes

- Worker `email(message, env)` handler - Cloudflare Email Routing ingestion entrypoint
- Optional `POST /email` debug route may be added later for local testing only, but is not the production ingestion path

### 4.5 Response Format

All API responses follow this structure:
```json
{
  "success": true,
  "data": {...},
  "error": "error message"
}
```

### 4.6 Authentication

- Admin routes: Session cookie validation
- Public routes: No auth for Phase 1
- Email ingestion: Trusted Cloudflare Email Routing

---

## 5. Module Organization

### 5.1 Worker Modules

**modules/auth/**
- `session.ts` - Session management (create, validate, destroy)
- `middleware.ts` - Auth middleware for protected routes

**modules/mailbox/**
- `create.ts` - Create mailbox logic
- `validate.ts` - Validate local_part and domain
- `query.ts` - Query mailbox data

**modules/email/**
- `handler.ts` - Email Routing webhook handler
- `parser.ts` - Parse email headers and body
- `store.ts` - Store message in D1

**modules/code/**
- `extractor.ts` - Extract verification codes using regex patterns

**modules/admin/**
- `domains.ts` - Domain CRUD operations

**utils/**
- `response.ts` - Standard API response helpers
- `db.ts` - D1 database helpers
- `crypto.ts` - Hashing and token generation
- `validation.ts` - Input validation helpers

### 5.2 Design Principles

- Each module handles one domain
- Small, focused files (< 200 lines)
- Pure functions where possible
- Shared utilities in utils/

---

## 6. Authentication Flow

### 6.1 Admin Login Process

1. Admin submits secret key via `POST /api/auth/admin/login`
2. Worker hashes input using SHA-256
3. Compare with `ADMIN_SECRET_HASH` environment variable
4. On success: Generate session token, store in D1, set HttpOnly cookie
5. On failure: Increment rate limit counter in KV, return 401

### 6.2 Session Management

- **Session Token:** Random 32-byte hex string
- **Cookie:** `session_token`, HttpOnly, Secure, SameSite=Strict
- **Expiry:** 12 hours from creation
- **Storage:** D1 `admin_sessions` table

### 6.3 Auth Middleware

```typescript
async function requireAdmin(request: Request, env: Env) {
  const token = getCookie(request, 'session_token')
  if (!token) return unauthorized()

  const session = await env.DB.prepare(
    'SELECT * FROM admin_sessions WHERE session_token = ? AND expires_at > ?'
  ).bind(token, Date.now()).first()

  if (!session) return unauthorized()

  return session
}
```

### 6.4 Rate Limiting

- **Key:** `ratelimit:login:${ip}`
- **Limit:** 5 attempts per 15 minutes
- **Storage:** KV with TTL
- **Action:** Return 429 when exceeded

---

## 7. Email Receiving Flow

### 7.1 Process Flow

1. Email arrives at Cloudflare Email Routing
2. Routing triggers the Worker `email(message, env)` handler
3. Worker parses email using EmailMessage API
4. Extract: to, from, subject, text body
5. Validate mailbox exists and is active
6. Store message in D1
7. Trigger code extraction
8. Return 200 to Email Routing

### 7.2 Email Parser

```typescript
async function handleEmail(message: EmailMessage, env: Env) {
  const to = message.to
  const from = message.from
  const subject = message.headers.get('subject') || ''
  const messageId = message.headers.get('message-id') || ''
  const textBody = await extractTextBody(message)

  // Validate mailbox
  const mailbox = await findMailbox(env.DB, to)
  if (!mailbox || mailbox.status !== 'active') {
    return new Response('Mailbox not found', { status: 404 })
  }

  // Extract code
  const codeResult = extractCode(subject, textBody)

  // Store message (idempotent by message_id)
  await storeMessage(env.DB, {
    mailbox_id: mailbox.id,
    message_id: messageId,
    from_address: from,
    subject,
    text_excerpt: textBody.slice(0, 500),
    extract_code: codeResult.code,
    extract_status: codeResult.status,
    received_at: Date.now()
  })

  return new Response('OK', { status: 200 })
}
```

### 7.3 Key Features

- **Idempotent:** Use message-id to prevent duplicates
- **Text-only:** Extract plain text, ignore HTML for Phase 1
- **Truncate:** Store max 500 chars of body
- **Validation:** Reject emails for non-existent mailboxes

---

## 8. Code Extraction Logic

### 8.1 Extraction Strategy

```typescript
function extractCode(subject: string, body: string): CodeResult {
  const text = `${subject} ${body.slice(0, 1000)}`

  // Patterns (priority order)
  const patterns = [
    { regex: /\b(\d{6})\b/g, priority: 1 },      // 6-digit
    { regex: /\b(\d{4})\b/g, priority: 2 },      // 4-digit
    { regex: /\b([A-Z0-9]{6})\b/g, priority: 3 }, // 6-char alphanumeric
    { regex: /\b(\d{8})\b/g, priority: 4 }       // 8-digit
  ]

  // Keywords for context
  const keywords = ['code', 'verification', 'verify', '验证码', 'OTP', 'pin']

  // Find candidates
  const candidates: Candidate[] = []

  for (const { regex, priority } of patterns) {
    const matches = [...text.matchAll(regex)]
    for (const match of matches) {
      const code = match[1]
      const position = match.index!
      const inSubject = position < subject.length
      const nearKeyword = hasNearbyKeyword(text, position, keywords, 50)

      candidates.push({
        code,
        position,
        inSubject,
        nearKeyword,
        priority
      })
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

### 8.2 Status Values

- `success` - Code found with confidence
- `no_code` - No code pattern detected
- `parse_failed` - Email parsing error

### 8.3 Design Notes

- Search first 1000 chars only (performance)
- Prioritize codes in subject line
- Prioritize codes near keywords
- Return single best candidate

---

## 9. Frontend Structure

### 9.1 Page Routes

- `/` - Home page with mailbox creation form
- `/mailbox/:email` - View mailbox messages and codes
- `/admin/login` - Admin login page
- `/admin/dashboard` - Admin dashboard overview
- `/admin/domains` - Domain management page

### 9.2 Component Structure

```
src/
├── views/
│   ├── Home.vue              # Mailbox creation form
│   ├── Mailbox.vue           # Message list + code display
│   └── admin/
│       ├── Login.vue         # Admin login form
│       ├── Dashboard.vue     # Stats overview
│       └── Domains.vue       # Domain CRUD
├── components/
│   ├── MessageList.vue       # Message table component
│   ├── CodeDisplay.vue       # Verification code card
│   └── DomainTable.vue       # Domain management table
├── api/
│   └── client.ts             # API client with fetch wrapper
├── router/
│   └── index.ts              # Vue Router configuration
└── styles/
    └── theme.css             # Dark theme styles
```

### 9.3 API Client

```typescript
class ApiClient {
  private baseUrl: string

  // Mailbox operations
  async createMailbox(localPart: string, domain: string)
  async getMessages(email: string, page?: number)
  async getLatestCode(email: string)

  // Admin operations
  async adminLogin(secret: string)
  async adminLogout()
  async getDomains()
  async createDomain(domain: string, remark?: string)
  async updateDomain(id: string, status: string)
  async deleteDomain(id: string)
}
```

### 9.4 UI Design

**Theme:**
- Dark background (#0a0a0a, #1a1a1a)
- Blue/purple accents (#3b82f6, #8b5cf6)
- Card-based layout with subtle borders
- Minimal, tech-focused aesthetic

**Responsive:**
- Mobile-first design
- Breakpoints: 640px, 768px, 1024px
- Touch-friendly buttons and inputs

---

## 10. Implementation Plan

### 10.1 Phase 1 Implementation Steps

**Step 1: Project Setup**
- Initialize git repository
- Set up monorepo with pnpm workspaces
- Create worker and frontend packages
- Configure wrangler.toml and vite.config.ts

**Step 2: Database Setup**
- Create D1 database
- Run schema.sql to create tables
- Set up KV namespace for caching

**Step 3: Worker Core**
- Implement router and basic request handling
- Add utils (response, db, crypto, validation)
- Set up environment bindings

**Step 4: Authentication Module**
- Implement admin login/logout
- Session management
- Auth middleware
- Rate limiting

**Step 5: Domain Management**
- Domain CRUD operations
- Domain validation
- Admin API endpoints

**Step 6: Mailbox Module**
- Mailbox creation logic
- Validation rules
- Public API endpoints

**Step 7: Email Ingestion**
- Email Routing webhook handler
- Email parser
- Message storage

**Step 8: Code Extraction**
- Regex-based extraction
- Ranking algorithm
- Integration with email handler

**Step 9: Query API**
- Get messages endpoint
- Get latest code endpoint
- Pagination support

**Step 10: Frontend**
- Vue 3 + Vite setup
- API client
- User pages (Home, Mailbox)
- Admin pages (Login, Dashboard, Domains)
- Dark theme styling

**Step 11: Deployment**
- Deploy Worker to Cloudflare
- Deploy frontend to Cloudflare Pages
- Configure Email Routing
- Set environment variables

### 10.2 Testing Strategy

- Unit tests for code extraction
- Integration tests for API endpoints
- Manual testing for email receiving
- Admin flow testing

### 10.3 Success Criteria

- ✅ Admin can login and manage domains
- ✅ Users can create temporary mailboxes
- ✅ System receives and stores emails
- ✅ Verification codes are extracted correctly
- ✅ Query API returns messages and codes
- ✅ All operations work within free tier limits

---

## 11. Free Tier Considerations

### 11.1 Cloudflare Free Tier Limits

- **Workers:** 100,000 requests/day
- **D1:** 5 GB storage, 5M reads/day, 100K writes/day
- **KV:** 100K reads/day, 1K writes/day, 1 GB storage
- **Pages:** Unlimited requests, 500 builds/month

### 11.2 Mitigation Strategies

- Aggressive KV-backed rate limiting on all HTTP endpoints, with stricter limits on auth and write operations
- Auto-cleanup: Delete messages older than 7 days via scheduled worker cleanup
- Cache frequently accessed data in KV
- Limit mailbox creation per IP
- Monitor quota usage

---

**End of Design Document**

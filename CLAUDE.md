# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

CF Email is a temporary email service built on Cloudflare Workers with Vue 3 frontend. It receives emails via Cloudflare Email Routing, extracts verification codes, and displays them in a ChatGPT-style interface.

## Architecture

```
packages/
├── frontend/          # Vue 3 + Vite frontend
│   └── src/
│       ├── api/client.ts    # All API calls (single source of truth)
│       ├── router/index.ts  # Routes + auth guard
│       └── views/           # Page components
│
└── worker/            # Cloudflare Worker backend
    └── src/
        ├── index.ts        # Entry point: fetch handler, email handler, scheduled cleanup
        ├── router.ts       # Route matching (method + pathname patterns)
        ├── types.ts        # Env interface (DB, KV, ADMIN_SECRET, ASSETS)
        ├── db/schema.sql   # D1 database schema
        └── modules/
            ├── auth/       # Session management (KV-based)
            ├── admin/      # Domain CRUD
            ├── mailbox/    # Mailbox creation (idempotent)
            ├── email/      # Email parsing, code extraction, storage
            └── code/       # Verification code extraction logic
```

## Key Bindings (wrangler.toml)

- **D1 Database**: `env.DB` - stores domains, mailboxes, messages, sessions
- **KV Namespace**: `env.KV` - rate limiting, session tokens
- **ASSETS**: Static file serving (frontend build output)
- **Email Routing**: `email()` handler receives incoming emails
- **Scheduled**: Daily cleanup of messages older than 7 days

## Commands

```bash
# Development
pnpm --filter frontend dev     # Vite dev server
pnpm --filter worker dev       # Wrangler dev (local worker)

# Build & Deploy
pnpm --filter frontend build   # Builds to packages/worker/dist/
pnpm --filter worker deploy    # Deploys worker + static assets

# Database
npx wrangler d1 execute cf-email-db --remote --command "SQL"
npx wrangler d1 execute cf-email-db --remote --file=./schema.sql
```

## API Routes

Route matching is in `router.ts`. Handler logic is in `index.ts`:

- `POST /api/auth/admin/login` - Login with secret, sets session cookie
- `GET /api/admin/domains` - List all domains (requires auth)
- `GET /api/domains` - List enabled domains (public)
- `POST /api/mailboxes` - Create mailbox (idempotent)
- `GET /api/mailboxes` - List all mailboxes with unread counts
- `PATCH /api/mailboxes/:id` - Update mailbox tags
- `GET /api/inboxes/:email` - Get messages for mailbox
- `GET /api/inboxes/:email/latest-code` - Get latest verification code

## Auth Flow

1. Frontend router guard (`router/index.ts`) calls `api.checkSession()` on every navigation
2. `checkSession()` calls `GET /api/admin/domains` - returns 401 if not logged in
3. Session token stored in HttpOnly cookie (`session_token`)
4. Login at `/admin/login`, redirect to `/mailbox`

## Email Processing

1. Cloudflare Email Routing sends to Worker's `email()` handler
2. `modules/email/parser.ts` extracts text body (handles Base64, Quoted-Printable)
3. `modules/code/extractor.ts` finds verification codes via regex
4. `modules/email/store.ts` saves to D1

## Frontend Notes

- Uses `createWebHistory()` - requires SPA fallback on server
- API client (`api/client.ts`) uses relative URLs (same-origin)
- Mailbox page polls with exponential backoff (15s → 30s → 60s...)

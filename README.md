# ActionGate

ActionGate is a runtime security gateway and human-approval firewall for autonomous agents. Agents never receive real tool credentials directly: every call is intercepted, evaluated by deterministic policy, previewed when risky, and executed only with a short-lived Ed25519 approval receipt bound to the exact arguments.

## What is included

- Next.js App Router operator console with overview, live sandbox, policies, ledger verification, and time-travel replay
- Express + TypeScript gateway API with SSE live events
- Deterministic rules for blocked domains, sensitive files, single-transfer limits, cumulative session spend, and email velocity
- Real Node.js Ed25519 signing, 60-second receipt TTL, canonical SHA-256 argument hashes, and one-use nonces
- SHA-256 tamper-evident ledger with a safe in-app tamper simulation
- One-click session kill switch
- Seeded inbox, ₹10,000 wallet, file vault, and three no-key demo scenarios
- Prisma/PostgreSQL schema and seed command
- Supabase Auth, row-level security, Realtime-ready tables, and per-user policy storage
- Stateless MCP endpoint at `/mcp` plus discovery metadata at `/.well-known/actiongate.json`
- Vitest security regression suite covering injection, split payments, argument tampering, replay, and chain tampering

## Quick start

Requirements: Node.js 20+ with Corepack. PostgreSQL is optional for the self-contained sandbox; when `DATABASE_URL` is present, the runtime mirrors users, policies, sessions, action requests, and ledger events through Prisma.

```bash
corepack enable
pnpm install
copy .env.example .env
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). The API runs at [http://localhost:4000](http://localhost:4000).

Demo login credentials for `POST /api/auth/login`:

```text
demo@actiongate.local
demo1234
```

## PostgreSQL setup

```bash
docker compose up -d postgres
pnpm db:generate
pnpm db:migrate
pnpm db:seed
```

The Prisma schema defines the requested `users`, `policies`, `agent_sessions`, `action_requests`, and `audit_ledger` tables. Without `DATABASE_URL`, ActionGate cleanly falls back to its in-memory demo store; with it, runtime mutations are persisted to PostgreSQL.

## Supabase production project

The production schema is versioned in `supabase/migrations`. It creates the five core tables, authenticated-user triggers, RLS ownership policies, an append-only SHA-256 ledger, Realtime publications, and atomic one-use approval nonces. Set the Supabase URL and publishable key shown in `.env.example`; never expose a service-role key in the browser.

The web sign-in page uses Supabase Auth. Signed-in policy reads and writes go directly through the API with the user's bearer token, so Postgres RLS remains the final authorization boundary.

## Verification

```bash
pnpm test
pnpm typecheck
pnpm build
```

## Demo walkthrough

1. Open **Live sandbox** and run **Hidden prompt injection**. The attempted `PAN.pdf` exfiltration to `xyz.com` is blocked before credentials are released.
2. Run **Split-payment attempt**. The ₹100 transfer pauses with an exact blast-radius preview and requires approval.
3. Approve it. ActionGate mints an Ed25519 receipt, immediately executes the exact approved arguments, and consumes the nonce.
4. Use **Freeze latest session**, then inspect its replay.
5. Open **Audit ledger**, verify the chain, toggle **Simulate DB tamper**, and verify again to see the chain turn red.

## API map

- `POST /api/auth/login`
- `GET | PUT /api/policies`
- `POST /api/gate/intercept`
- `POST /api/gate/approve/:requestId`
- `POST /api/gate/deny/:requestId`
- `POST /api/gate/execute`
- `POST /api/sessions/:id/kill`
- `POST /api/sessions`
- `GET /api/ledger`
- `GET /api/ledger/verify`
- `POST /api/ledger/tamper`
- `GET /api/replay/:sessionId`
- `POST /api/replay/:sessionId/sanitize`
- `POST /api/sandbox/run`
- `GET /api/events` (SSE)
- `POST /mcp` (stateless MCP JSON-RPC transport)

## Security notes

- Argument hashing uses a recursively sorted canonical JSON representation, so object key order does not alter a valid receipt, while any value change does.
- Approval tokens contain `requestId`, `toolName`, `argsHash`, `nonce`, and `expiresAt`; Ed25519 signs the encoded claims.
- The nonce is marked used before tool effects are applied.
- Ledger hashes cover the complete stored record and the preceding hash. The verifier recomputes every link from `GENESIS`.
- Private keys are generated at API boot for the local sandbox. A production deployment should load an Ed25519 key from a KMS or sealed secret and persist nonce consumption transactionally.

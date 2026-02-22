# POS Platform

A production-grade multi-tenant SaaS Point-of-Sale platform built with Node.js microservices.

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    API Gateway :3000                     │
│          (Auth verify, Rate limit, Proxy)                │
└────────────────────────┬────────────────────────────────┘
                         │
    ┌────────────────────┼────────────────────────┐
    │                    │                        │
┌───▼──────┐  ┌──────────▼───┐  ┌────────────────▼──┐
│  Auth    │  │ Tenant       │  │ Sales Service     │
│ :3001    │  │ :3002        │  │ :3003             │
└──────────┘  └──────────────┘  └───────────────────┘
                                         │ RabbitMQ
┌───────────┐  ┌──────────────┐  ┌───────▼───────────┐
│ Billing   │  │ Analytics    │  │ Inventory         │
│ :3005     │  │ :3006        │  │ :3004             │
└───────────┘  └──────────────┘  └───────────────────┘

┌───────────────────┐  ┌──────────────────────────────┐
│ Notification      │  │ AI Orchestrator              │
│ :3007             │  │ :3010 (Claude claude-sonnet-4-6)       │
└───────────────────┘  └──────────────────────────────┘

┌───────────────────┐
│ Offline Sync      │
│ :3008             │
└───────────────────┘
```

### Infrastructure
- **MongoDB**: separate database per service (`pos_auth`, `pos_tenants`, `pos_sales`, etc.)
- **Redis**: BullMQ job queues + session cache
- **RabbitMQ**: domain events via topic exchanges (`pos.sales`, `pos.inventory`, `pos.billing`, `pos.sync`)
- **BullMQ**: async job processing (outbox publisher, reorder jobs, sync replay)

## Quick Start

### Prerequisites
- Node.js 20+
- pnpm 9+
- Docker + Docker Compose

### 1. Install dependencies
```bash
pnpm install
```

### 2. Configure environment
```bash
cp .env.example .env
# Edit .env — set JWT_SECRET, ANTHROPIC_API_KEY, etc.
```

### 3. Start infrastructure
```bash
docker-compose up -d mongo redis rabbitmq
```

### 4. Seed database
```bash
pnpm run seed
```

### 5. Start all services (development)
```bash
pnpm dev
```

Or start services individually:
```bash
pnpm --filter @pos/auth-service dev
pnpm --filter @pos/api-gateway dev
pnpm --filter @pos/sales-service dev
```

### 6. Run tests
```bash
pnpm test                    # all tests
pnpm test:unit               # unit tests only
pnpm test:integration        # integration tests (requires running services)
pnpm test:coverage           # with coverage report
```

## Services

| Service | Port | Database | Description |
|---------|------|----------|-------------|
| api-gateway | 3000 | — | Auth verify, rate limiting, reverse proxy |
| auth-service | 3001 | pos_auth | JWT auth, user management, device sessions |
| tenant-service | 3002 | pos_tenants | Tenants, branches, registers |
| sales-service | 3003 | pos_sales | Orders, payments, shifts, refunds |
| inventory-service | 3004 | pos_inventory | Products, stock balances, movements |
| billing-service | 3005 | pos_billing | Subscription plans, invoices |
| analytics-service | 3006 | pos_analytics | Sales aggregates, dashboard reports |
| notification-service | 3007 | — | Telegram/email notifications |
| offline-sync-service | 3008 | pos_sync | Bootstrap, push, pull for offline POS |
| ai-orchestrator-service | 3010 | pos_ai | Claude AI chat, jobs, audit |

## Admin UIs (Docker)
- **RabbitMQ Management**: http://localhost:15672 (pos/pos_secret)
- **BullMQ Board**: http://localhost:4000

## Key Features

### Multi-tenancy
Every request flows through the API gateway which verifies the JWT and injects `x-tenant-id`, `x-user-id`, `x-user-role` headers. All downstream services read these headers and filter all data by `tenantId`.

### Idempotency
All state-mutating operations (order creation, refunds, payments) require an `Idempotency-Key` header. Duplicate requests with the same key return the same response without side effects.

### Outbox Pattern
Domain events (order.paid, stock.updated) are written to an `outboxEvents` collection in the same MongoDB transaction as the business entity. A BullMQ worker reads and publishes to RabbitMQ, ensuring at-least-once delivery.

### Offline Sync
The offline-sync-service allows POS terminals to work offline and push queued events when reconnected:
1. `POST /sync/bootstrap` — get initial product/stock snapshot
2. `POST /sync/push` — push offline events (idempotent)
3. `GET /sync/pull` — pull server-side events since last sync

### AI Integration
The ai-orchestrator-service uses Claude claude-sonnet-4-6 with a strict tool-calling pattern:
- Claude never accesses the database directly
- All tool calls are validated against a Zod schema whitelist
- Tenant isolation: all context and tool results are scoped by `tenantId`
- PII is redacted before any data is sent to Claude
- Monthly budget caps enforced per tenant

## API Examples

### Login
```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@demo-shop.com","password":"admin123!"}'
```

### Create an order
```bash
curl -X POST http://localhost:3000/sales/orders \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <token>" \
  -H "Idempotency-Key: order-$(uuidgen)" \
  -d '{
    "branchId": "<branch-id>",
    "items": [{"productId": "<product-id>", "qty": 2, "discount": 0}],
    "paymentMethod": "cash",
    "idempotencyKey": "order-$(uuidgen)"
  }'
```

### AI Chat
```bash
curl -X POST http://localhost:3000/ai/chat \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <token>" \
  -d '{
    "message": "What were our top 5 products last week?",
    "mode": "analytics",
    "contextScopes": ["sales"]
  }'
```

### Dashboard overview
```bash
curl http://localhost:3000/analytics/reports/dashboard/overview \
  -H "Authorization: Bearer <token>"
```

## Project Structure

```
pos/
├── apps/
│   ├── api-gateway/
│   ├── auth-service/
│   ├── tenant-service/
│   ├── sales-service/
│   ├── inventory-service/
│   ├── billing-service/
│   ├── analytics-service/
│   ├── notification-service/
│   ├── offline-sync-service/
│   └── ai-orchestrator-service/
├── packages/
│   ├── shared/          # Types, schemas, RBAC, utils
│   ├── observability/   # pino logger + OTel
│   ├── event-bus/       # RabbitMQ wrapper + outbox
│   └── http-client/     # Typed inter-service client
├── seeds/               # Database seed scripts
├── tests/
│   ├── unit/
│   ├── integration/
│   └── sync/
└── docker/
    └── Dockerfile.service
```

## Development Commands

```bash
pnpm build          # Build all packages and apps
pnpm typecheck      # TypeScript type check all
pnpm lint           # ESLint all
pnpm format         # Prettier format all
pnpm test           # Run all tests
pnpm run seed       # Seed demo data
```

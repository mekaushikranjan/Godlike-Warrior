# GodLike Warriors

**GodLike Warriors** is an esports tournament, campus community, and talent-pathway platform built with a **separated Next.js frontend and Express + Prisma backend**, powered by a dynamic tournament engine, transactional outbox, real-time WebSockets, and signed outgoing webhooks.

---

## Architecture & Tech Stack

### Frontend (`/frontend`)
- **Framework:** Next.js 15 (App Router, TypeScript, React 19) with ISR (`revalidate = 30`) and route/component skeleton loaders
- **Styling & UI:** Tailwind CSS v4, Lucide Icons, `next-themes` (Light & Dark modes), `@tanstack/react-table`
- **Authentication:** Firebase Authentication (Email/Password with email verification + Google Sign-In) synced with backend JWT sessions
- **Realtime:** Singleton `socket.io-client` manager & React hooks (`useSocketStatus`, `useTournamentRealtime`, `useNotificationsRealtime`) with event-ID deduplication

### Backend (`/backend`)
- **Runtime & API:** Node.js, Express 5, TypeScript, Zod validation
- **Database & ORM:** PostgreSQL (Neon) + Prisma ORM (`@prisma/client`)
- **Cache, Queues & Scaling:**
  - Upstash Redis (`ioredis`) for public endpoint caching (`cacheGetOrSet` + `cacheDelPrefix`), BullMQ background queues (`notifications`, `webhooks`), and `@socket.io/redis-adapter` for multi-instance Socket.IO Pub/Sub
  - Transactional Outbox (`OutboxEvent`) with `FOR UPDATE SKIP LOCKED` atomic claiming and automatic recovery polling
- **Realtime & Integrations:**
  - Socket.IO server with JWT handshake authentication, server-side room authorization (`tournament:{id}`, `match:{id}`, `user:{id}`, `team:{id}`, `college:{id}`, `admin:college:{id}`, `admin:super`), and join rate limiting
  - Outgoing Webhooks with AES-256-GCM encrypted secrets, HMAC-SHA256 signing (`v1=<hex>`), SSRF protection (blocking loopback, private IPs, metadata endpoints, and DNS rebinding), exponential backoff retries, and Discord rich-embed announcements
- **Storage & Security:**
  - Cloudflare R2 (`@aws-sdk/client-s3`) for public media assets (game logos/banners, tournament posters, college logos, About page & team portraits)
  - AES-256-GCM encrypted document storage for sensitive identity proofs & college authorisation letters
  - Mandatory TOTP Two-Factor Authentication (`otpauth` + `qrcode`) for Super Admin operations
  - Four-eyes audit trail (`AuditLog`) for sensitive score/governance actions
  - Legal PDF generation (`pdfkit`) for institutional authorisation forms

---

## Repository Structure

```text
.
├── backend/                  # Express API, Prisma schema, event engine & workers
│   ├── prisma/               # PostgreSQL schema & seed scripts
│   ├── scripts/              # Utility scripts (e.g. R2 media sync)
│   ├── src/
│   │   ├── events/           # Domain event registry, transactional outbox & processor
│   │   ├── realtime/         # Socket.IO auth, room authorization, Redis adapter & publisher
│   │   ├── webhooks/         # HMAC signing, SSRF security, BullMQ worker, Discord & routes
│   │   ├── services/         # Tournament engine, bracket engine, R2 storage, notifications
│   │   ├── routes/           # REST API routes (public, auth, colleges, tournaments, admin)
│   │   └── lib/              # Prisma, Redis cache, crypto, audit, realtime helpers
│   ├── .env.example
│   └── package.json
├── frontend/                 # Next.js App Router web application
│   ├── public/               # Static fallback images & brand assets
│   ├── src/
│   │   ├── app/              # Public, Player, Campus Admin, Docs & Super Admin routes + loading.tsx
│   │   ├── components/       # UI primitives, Skeleton loaders, KnockoutBracket, Admin Console
│   │   └── lib/              # API client, Firebase client, realtime socket manager & hooks
│   ├── .env.example
│   └── package.json
├── .gitignore
└── README.md
```

---

## Key Features

- **Public Circuit & Tournament Pages:**
  - Landing page (`/`), About & Core Team (`/about`), Official Games directory (`/games`, `/games/[slug]`), Participating Colleges (`/colleges`), Sponsors (`/sponsors`, `/sponsors/apply`), and Rules/Privacy/FAQ (`/rules`, `/privacy`, `/faq`).
  - **Live Tournament Detail (`/tournaments/[id]`):** Dynamic tabs (`Overview`, `Groups`, `Standings`, `Brackets`, `Teams`, `Matches`, `Results`, `Sponsors`), interactive group switcher, points tables, visual Winners/Losers/Finals brackets, and live Socket.IO updates.
- **Dynamic Game-Driven Tournament Engine:**
  - Supports 1v1, 2v2, 4v4, and 5v5 teams plus Multi-Team Battle Royale lobbies (`MatchParticipant`) without hardcoding game team sizes.
  - Formats: `SINGLE_ELIMINATION`, `DOUBLE_ELIMINATION` (Winners + Losers + Grand Final), `GROUP_STAGE_FINALS`, and `ROUND_ROBIN`.
  - Group allocation (`RANDOM`, `MANUAL`, `SEEDED`, `SNAKE`), automatic single/double round-robin fixture generation, configurable win/draw/loss scoring & tie-breakers, and automatic qualification into knockout brackets.
- **Player Account & Verification:**
  - Firebase Email/Password + Google OAuth login and registration (`/login`, `/signup`).
  - Player profile, personal & college details, AES-256 encrypted identity proof uploads, game UID/role profiles, and team management (`/dashboard`, `/profile`).
- **Campus Admin Workflow:**
  - Authorised institutional application with college logo upload, dynamically generated PDF authorisation letters, and signed document upload (`/apply-campus-admin`).
- **Super Admin Console (`/super-admin`):**
  - Protected by TOTP 2FA: Overview, Colleges & Docs, Players & Teams, Tournaments (3-step game-driven builder + Group/Qualification/Bracket controls), Disputes & Four-Eyes, Games & Seasons, Sponsors, Content & Broadcasts, Users & Staff, Settings & Audit, and **Webhooks & Integrations** (`/super-admin/webhooks`).
- **Developer Webhook Documentation (`/docs/webhooks`):**
  - Covers `X-GodLike-Signature` HMAC-SHA256 verification, payload schema, idempotency, retries, and SSRF rules.

---

## Getting Started

### 1. Prerequisites
- Node.js 20+
- PostgreSQL database (e.g., Neon)
- Redis instance (e.g., Upstash Redis `rediss://...` for cache, Socket.IO adapter & BullMQ)
- Cloudflare R2 bucket & API credentials
- Firebase project (for Email/Password & Google Auth)

### 2. Environment Setup
Both `backend/` and `frontend/` have separate environment files. Copy the templates and fill in your credentials:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

Key backend variables for realtime & webhooks:
- `REDIS_URL` — Upstash/Redis TLS URL
- `ENABLE_BULLMQ` — `"true"` on long-running worker/API hosts (`"false"` on serverless)
- `WEBHOOK_WORKER_CONCURRENCY` — Worker concurrency (default `"5"`)
- `DOCUMENT_ENCRYPTION_KEY` — 64-char hex key for AES-256-GCM encryption of docs & webhook secrets

Key frontend variables:
- `NEXT_PUBLIC_API_URL` / `BACKEND_API_URL` — Backend REST API base URL
- `BACKEND_WS_URL` — Persistent Socket.IO server URL

### 3. Run the Backend
```bash
cd backend
npm install
npx prisma db push
npm run dev
```
The API + Socket.IO server runs by default on `http://localhost:4000`.

### 4. Run the Frontend
```bash
cd frontend
npm install
npm run dev
```
The Next.js application runs on `http://localhost:3000`.

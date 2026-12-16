# GodLike Warriors

**GodLike Warriors** is an esports tournament, campus community, and talent-pathway platform built with a **separated Next.js frontend and Express + Prisma backend**.

---

## Architecture & Tech Stack

### Frontend (`/frontend`)
- **Framework:** Next.js 15 (App Router, TypeScript, React 19)
- **Styling & UI:** Tailwind CSS v4, Lucide Icons, `next-themes` (Light & Dark modes), `@tanstack/react-table`
- **Authentication:** Firebase Authentication (Email/Password with email verification + Google Sign-In) synced with backend JWT sessions
- **Realtime:** `socket.io-client` for live tournament/bracket updates

### Backend (`/backend`)
- **Runtime & API:** Node.js, Express 5, TypeScript, Zod validation
- **Database & ORM:** PostgreSQL (Neon) + Prisma ORM (`@prisma/client`)
- **Storage & Security:**
  - Cloudflare R2 (`@aws-sdk/client-s3`) for public media assets (game logos, game banners, tournament posters, About page & team portraits)
  - AES-256 encrypted document storage for sensitive identity proofs & college authorisation letters
  - Mandatory TOTP Two-Factor Authentication (`otpauth` + `qrcode`) for Super Admin operations
  - Four-eyes audit trail (`AuditLog`) for sensitive score/governance actions
  - Legal PDF generation (`pdfkit`) for institutional authorisation forms

---

## Repository Structure

```text
.
├── backend/                  # Express API, Prisma schema, R2 media & auth services
│   ├── prisma/               # PostgreSQL schema & seed scripts
│   ├── scripts/              # Utility scripts (e.g. R2 media sync)
│   ├── src/                  # Routes, middleware, auth, storage, and services
│   ├── .env.example
│   └── package.json
├── frontend/                 # Next.js App Router web application
│   ├── public/               # Static fallback images & brand assets
│   ├── src/
│   │   ├── app/              # Public, Player, Campus Admin, and Super Admin routes
│   │   ├── components/       # UI components, navbar, dashboards, admin console
│   │   └── lib/              # API client, Firebase client, formatting utilities
│   ├── .env.example
│   └── package.json
├── .gitignore
└── README.md
```

---

## Key Features

- **Public Circuit Pages:**
  - Landing page (`/`), About & Core Team (`/about`), Official Games directory & per-game season/tournament history (`/games`, `/games/[slug]`), and Tournaments (`/tournaments`).
- **Player Account & Verification:**
  - Firebase Email/Password + Google OAuth login and registration (`/login`, `/register`).
  - Player profile, personal & college details, AES-256 encrypted identity proof uploads, game UID/role profiles, and team management (`/dashboard`, `/profile`).
- **Campus Admin Workflow:**
  - Authorised institutional application with dynamically generated, uniquely referenced PDF authorisation letters and signed document upload (`/campus-admin/apply`).
- **Super Admin Console (`/super-admin`):**
  - 10-section operations console protected by TOTP 2FA: Overview, Colleges & Docs, Players & Teams, Tournaments, Disputes & Four-Eyes, Games & Seasons (including R2 logo & banner uploads), Sponsors, Content & Broadcasts (including R2 About page image manager), Users & Staff, and Settings & Audit.

---

## Getting Started

### 1. Prerequisites
- Node.js 20+
- PostgreSQL database (e.g., Neon)
- Cloudflare R2 bucket & API credentials
- Firebase project (for Email/Password & Google Auth)

### 2. Environment Setup
Both `backend/` and `frontend/` have separate environment files. Copy the templates and fill in your credentials:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

### 3. Run the Backend
```bash
cd backend
npm install
npx prisma db push
npm run dev
```
The API server runs by default on `http://localhost:4000`.

### 4. Run the Frontend
```bash
cd frontend
npm install
npm run dev
```
The Next.js application runs on `http://localhost:3000`.

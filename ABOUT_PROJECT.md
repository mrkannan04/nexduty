# NexDuty — AI-Powered Workforce Hiring & Dispatch Platform

NexDuty is a full-stack monorepo web application connecting **Skilled Workers (`ready2work`)** and **Employers (`give2work`)**, backed by an **Admin Operations Console**, real-time live location dispatch, in-app chat + NexAI assistant, and cash/UPI work ticket settlement.

---

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Tech Stack](#tech-stack)
- [Core Roles & Features](#core-roles--features)
  - [1. Authentication & Role Management](#1-authentication--role-management)
  - [2. Worker Portal (`ready2work`)](#2-worker-portal-ready2work)
  - [3. Employer Portal (`give2work`)](#3-employer-portal-give2work)
  - [4. Real-Time Tracking & Post-Job Payment Settlement](#4-real-time-tracking--post-job-payment-settlement)
  - [5. Messaging, Notifications & NexAI Support](#5-messaging-notifications--nexai-support)
  - [6. Admin Console & Suspended Account Help Center](#6-admin-console--suspended-account-help-center)
- [Project Structure](#project-structure)
- [API Route Modules](#api-route-modules)
- [Local Development Setup](#local-development-setup)
- [Vercel Multi-Service Deployment](#vercel-multi-service-deployment)

---

## Architecture Overview

NexDuty is organized as two decoupled services under one repository root, configured via [vercel.json](./vercel.json) to deploy together under a single domain using Vercel Services:

| Service | Root | Framework | Public Routes |
| --- | --- | --- | --- |
| `client` | `client/` | React + Vite (SPA) | `/(.*)` |
| `server` | `server/` | Node.js + Express v5 | `/api/(.*)`, `/health`, `/socket.io/(.*)` |

- **Primary Database**: PostgreSQL via Prisma ORM ([`server/prisma/schema.prisma`](./server/prisma/schema.prisma)).
- **Resilient Local Fallback**: When PostgreSQL is unreachable locally, the backend falls back to `MemoryStore` persisted to disk (`server/.data/store.json`). On Vercel serverless deployments, a hosted PostgreSQL `DATABASE_URL` (e.g., Neon) is required for durable persistence across requests.

---

## Tech Stack

### Frontend (`client/`)
- **React 19** + **Vite 8** + **Tailwind CSS v4**
- **React Router 8** (lazy-loaded route modules with role guards)
- **Redux Toolkit** (`auth` and `ui` state) + **Axios** (per-tab `sessionStorage` tokens + automatic refresh queue)
- **Socket.IO Client** (live GPS coordinates, inbound job alerts, real-time chat, payment updates)
- **Leaflet** (interactive map search and live worker-to-job route tracking)
- **Framer Motion**, **Lucide React**, **Recharts**, **Sonner**, **jsPDF / jspdf-autotable**

### Backend (`server/`)
- **Node.js (ES Modules)** + **Express 5**
- **Prisma (`@prisma/client`)** with PostgreSQL
- **Socket.IO** (`socketAuth` + user-room dispatch handlers)
- **Authentication & Security**: JWT access + refresh tokens, `helmet`, `cors`, `express-rate-limit`, custom Express 5 input sanitization
- **Integrations**: Razorpay, Cloudinary, AWS S3 SDK, Twilio, Nodemailer

---

## Core Roles & Features

### 1. Authentication & Role Management
- **Role-First Phone OTP Login** (`/auth/login`, `/auth/otp`): Auto-detects existing registered users vs. new onboarding users.
- **Dual-Role Switching**: A single account can hold both `ready2work` and `give2work` roles and switch active workspaces seamlessly.
- **Per-Tab Session Isolation**: Uses per-tab `sessionStorage` tokens (`nexduty_token`, `nexduty_refresh_token`) so you can run a Worker tab and an Employer tab side-by-side in the same browser.
- **Admin Direct Sign-In** (`/admin/login`): Username/password login without OTP for platform administrators.

### 2. Worker Portal (`ready2work`)
- **Multi-Step Onboarding**: Personal details (including age, nature of work, location), primary & secondary skills, hourly/daily rates, and KYC document uploads.
- **Auto Live GPS Sync**: Automatically broadcasts worker GPS coordinates on login and during active work tickets for accurate distance matching.
- **Rapido-Style Inbound Job Alerts**: Skill-matched open job broadcasts ring an interactive overlay (`InboundJobAlert`) with sound chime and 1-tap accept/decline.
- **Verified Worker Badge**: Admin-verified workers receive the `Verified Worker` badge displayed across their Dashboard, Profile, Public Profile, Nearby Search cards, and Hired Team.
- **Earnings, Wallet & Badges**: View job payouts, transactions, XP/level progress, and earned badges (`/worker/earnings`, `/worker/wallet`, `/worker/badges`).
- **Responsive Mobile Drawer**: Mobile top-bar menu drawer and bottom nav provide direct access to Settings, Logout, Messages, Notifications, Jobs, and Earnings.

### 3. Employer Portal (`give2work`)
- **Nearby Worker Search (List + Map View)**: Filter workers by skill, category, radius, rating, rate, and sort order, inspect full [PublicWorkerProfile](./client/src/pages/Shared/PublicWorkerProfile.jsx), save workers, message, or hire directly.
- **Quick `+` Post Job & Broadcast** (`/employer/jobs/new`, `/employer/hire`): Create targeted hires or skill-matched open job broadcasts to nearby available workers; also supports deleting/cancelling posted jobs.
- **Hired Team Tracker** (`/employer/team`): Lists previously hired workers along with actual hired dates, latest job status, chat shortcut, profile link, and 1-click rehire.
- **Work Tickets & Wallet** (`/employer/work-tickets`, `/employer/wallet`): Manage ticket lifecycles, Razorpay top-ups, and payment receipts.

### 4. Real-Time Tracking & Post-Job Payment Settlement
- **Live Map Tracking** (`/worker/jobs/active/:id` & `/employer/jobs/track/:id`): Displays live worker coordinates, job site pin, ETA/distance calculation, 4-digit Start PIN check-in, and before/after photo attachment.
- **Cash / UPI Payment Acknowledgement** ([PaymentSettlementCard](./client/src/components/common/PaymentSettlementCard.jsx)):
  1. When the worker completes the ticket (`PATCH /api/v1/jobs/:id/complete`), status becomes `completed` and payment enters `awaiting_acknowledgement` with a 5% platform fee / 95% net worker payout breakdown.
  2. Either Employer or Worker selects **By Cash** or **By UPI** (with optional UPI UTR/reference note) and clicks **Acknowledge Payment** (`PATCH /api/v1/jobs/:id/acknowledge-payment`).
  3. The backend marks `paymentAcknowledged: true`, sets `paymentStatus: "paid"`, idempotently credits the worker's wallet once (`payoutCredited`), sends notifications, and updates both parties live via Socket.IO.

### 5. Messaging, Notifications & NexAI Support
- **Employer ↔ Worker Real-Time Chat** (`/worker/chat`, `/employer/chat`): Sends persistent notifications and Socket.IO toast alerts when counterpart messages arrive.
- **NexAI Assistant**: Built-in AI chat support (`POST /api/v1/chat/ai`) tailored for both workers and employers, plus suspended-user Help Center support.

### 6. Admin Console & Suspended Account Help Center
- **Operations Console** (`/admin/dashboard`, `/admin/verifications`, `/admin/users`, `/admin/complaints`, `/admin/insights`): Verify or reject workers, monitor jobs, inspect analytics, ban/unban users with reasons, and resolve disputes.
- **Suspended User Lockout Experience** (`/account-suspended`): When an admin bans a worker or employer, normal API routes return `403` and the UI locks to a dedicated suspended banner displaying the exact **Ban Reason** and **only two top-level options**:
  - **Help Center** — Appeal Ban form (`POST /api/v1/auth/appeal`), Direct Admin Contact (Call/Email/WhatsApp), and NexAI Support.
  - **Log Out**.
- **Ban Appeal Unbanning**: Submitted appeals appear in Admin Complaints tagged `Ban Appeal`, where admins can click **Resolve & Unban User** to restore access immediately.

---

## Project Structure

```text
nex/
├── vercel.json                  # Vercel multi-service config (client + server)
├── package.json                 # Root dev scripts (concurrently)
├── ABOUT_PROJECT.md             # Full project documentation
├── client/
│   ├── vercel.json              # SPA deep-link rewrite -> /index.html
│   ├── vite.config.js           # Vite plugins & dev proxy (/api, /socket.io)
│   └── src/
│       ├── api/                 # Axios client & API endpoint wrappers
│       ├── components/          # Shared UI, layouts (Worker/Employer/Admin), alerts
│       ├── hooks/               # Socket.IO client hook (useSocket)
│       ├── pages/               # Landing, Auth, Worker, Employer, Shared, Chat, Admin
│       ├── redux/               # authSlice & uiSlice
│       └── routes/              # AppRoutes & Protected/Role/Guest route guards
└── server/
    ├── prisma/schema.prisma     # PostgreSQL schema (User, Profiles, Job, Wallet, etc.)
    └── src/
        ├── app.js               # Express app, security middleware, CORS, routes, /health
        ├── server.js            # HTTP + Socket.IO server & Vercel serverless export
        ├── config/              # Prisma db.js, cloudinary.js, twilio.js
        ├── controllers/         # Business logic for auth, jobs, wallet, admin, etc.
        ├── middlewares/         # JWT auth + ban enforcement, multer uploads, errors
        ├── routes/              # Express v5 routers (/api/v1/*)
        ├── socket/              # Socket.IO auth and room handlers
        └── utils/               # memoryStore fallback, token helpers, ApiError/ApiResponse
```

---

## API Route Modules

All API endpoints are mounted under `/api/v1`:

- `/api/v1/auth` — OTP login, role setup/switching, `/admin-login`, `/me`, `/refresh-token`, `/appeal`, `/logout`
- `/api/v1/worker` — Worker profile, photo, skills, KYC documents, live GPS `/location`, availability
- `/api/v1/employer` — Employer profile, photo, saved workers
- `/api/v1/search` — Nearby & skill-filtered worker search (`/workers`, `/skills`)
- `/api/v1/jobs` — Create/broadcast jobs, list/detail, `accept`, `reject`, `negotiate`, `start`, `complete`, `acknowledge-payment`, `cancel`, `delete`
- `/api/v1/wallet` — Balance, transactions, Razorpay order/verify, bank/UPI details, withdrawals
- `/api/v1/reviews` — Post-job ratings & worker review history
- `/api/v1/chat` — Conversations, direct messages, NexAI assistant (`/ai`)
- `/api/v1/notifications` — Unread notifications & mark-read
- `/api/v1/admin` — Platform stats, worker verification, user ban/unban, job monitoring, complaints/appeals resolution
- `/api/v1/insights` — Platform analytics & AI operational insights

---

## Local Development Setup

### Prerequisites
- Node.js 18+
- npm
- Optional: PostgreSQL database (if unavailable locally, server automatically uses `server/.data/store.json`)

### Install Dependencies
```powershell
npm run install-all
```

### Environment Configuration
Copy the example environment files and configure your values:
- [`server/.env.example`](./server/.env.example) → `server/.env`
- [`client/.env.example`](./client/.env.example) → `client/.env`

### Run Both Client & Server Locally
```powershell
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API & Socket.IO: `http://localhost:5000` (Vite proxies `/api` and `/socket.io` automatically)

### Production Client Build Check
```powershell
npm --prefix client run build
```

---

## Vercel Multi-Service Deployment

1. Import the repository root (`./`) into Vercel using the **Services** preset (do **not** import `client` and `server` as separate standalone projects).
2. Add Environment Variables in Vercel Project Settings:
   - `NODE_ENV=production`
   - `DATABASE_URL` *(Neon / PostgreSQL connection string — required for persistent storage on Vercel)*
   - `JWT_SECRET` & `REFRESH_TOKEN_SECRET`
   - `VITE_API_URL=/api/v1` *(optional; defaults to `/api/v1`)*
   - Any Cloudinary / Firebase / Razorpay / Twilio / SMTP keys required by your environment.
3. Deploy — during the `server` service build, `npx prisma generate` and `npx prisma db push --accept-data-loss` run automatically when `DATABASE_URL` is set, and [client/vercel.json](./client/vercel.json) prevents 404 errors on SPA deep-link refreshes.
4. Verify database connectivity at `https://<your-domain>/api/v1/health` (`"dbConnected": true`).

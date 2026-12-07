# NexDuty — Complete A-to-Z Project Documentation

> Also available as a formatted Microsoft Word report in [NexDuty_Project_Report.docx](./NexDuty_Project_Report.docx).

## Table of Contents

- 1. INTRODUCTION
  - 1.1 ORGANIZATION OF PROFILE
  - 1.2 SYSTEM SPECIFICATION
    - 1.2.1 HARDWARE CONFIGURATION
    - 1.2.2 SOFTWARE CONFIGURATION
- 2. SYSTEM STUDY
  - 2.1 EXISTING SYSTEM
    - 2.1.1 DESCRIPTION
    - 2.1.2 DRAWBACKS
  - 2.2 PROPOSED SYSTEM
    - 2.2.1 DESCRIPTION
    - 2.2.2 FEATURES
- 3. SYSTEM DESIGN AND DEVELOPMENT
  - 3.1 FILE DESIGN
  - 3.2 INPUT DESIGN
  - 3.3 OUTPUT DESIGN
  - 3.4 DATABASE DESIGN
  - 3.5 SYSTEM DEVELOPMENT
    - 3.5.1 DESCRIPTION OF MODULE
      - 3.5.1.1 USER MANAGEMENT MODULE
      - 3.5.1.2 PRODUCT MANAGEMENT MODULE (WORKER & SKILL CATALOGUE)
      - 3.5.1.3 ORDER / RESERVATION MODULE (JOB BOOKING & DISPATCH)
      - 3.5.1.4 COMMUNITY SERVICES MODULE (CHAT, NEXAI & REVIEWS)
      - 3.5.1.5 ADMIN MODULE
- 4. TESTING & IMPLEMENTATION
  - 4.1 SYSTEM TESTING
  - 4.2 SYSTEM IMPLEMENTATION
- 5. CONCLUSION & FUTURE ENHANCEMENT
- BIBLIOGRAPHY
- APPENDICES
  - A. ARCHITECTURAL DIAGRAM
  - B. DATA FLOW DIAGRAM
  - C. SAMPLE CODING
  - D. SAMPLE INPUT / OUTPUT

---

## 1. INTRODUCTION

**NexDuty** is an AI-powered, real-time on-demand workforce hiring and dispatch platform connecting verified skilled workers (`ready2work`) and employers (`give2work`) backed by an Admin Operations Console (`admin`). Deployed as a Vercel Multi-Service monorepo (`https://nex-duty.vercel.app`), it features phone OTP auth, strict logged-in & online worker search, a 3-mode site location picker, 100-meter geofenced work check-in, Cash/UPI payout settlement, NexAI assistant, live employer ratings, and persistent Dark Mode.

### 1.1 ORGANIZATION OF PROFILE

| Profile Role | Identifier | Key Responsibilities |
| --- | --- | --- |
| Worker | `ready2work` | 3-step onboarding, live GPS + 45s heartbeat, accept inbound alerts, <=100m check-in, track earnings/reviews |
| Employer | `give2work` | Company onboarding, search logged-in online workers, 3-mode location hiring, live tracking, Cash/UPI settle & rate |
| Admin | `admin` | Worker KYC verify/reject (`Verified Worker` badge), user ban/unban, Ban Appeal resolution, analytics |

### 1.2 SYSTEM SPECIFICATION

#### 1.2.1 HARDWARE CONFIGURATION
- **Development**: 64-bit multi-core CPU, 8 GB RAM (16 GB recommended), 2 GB free storage, internet + device GPS/location.
- **Production (Vercel Cloud)**: Serverless Node.js 24.x runtime, managed Neon PostgreSQL, Cloudinary/AWS S3 media hosting, Global Edge CDN.

#### 1.2.2 SOFTWARE CONFIGURATION
- **Frontend (`client/`)**: React 19.2.7, Vite 8.1.0, Tailwind CSS 4.3.2, React Router 8.1.0, Redux Toolkit 2.12.0, TanStack Query 5.101.2, Axios 1.18.1, Leaflet 1.9.4, Recharts 3.9.0, Framer Motion 12.42.0, Lucide React 1.22.0, Sonner 2.0.7.
- **Backend (`server/`)**: Node.js (ES Modules), Express 5.2.1, Prisma ORM 6.19.3 (`@prisma/client`), Socket.IO 4.8.3, JWT 9.0.3, Helmet 8.2.0, Razorpay 2.9.6, Twilio 6.0.2, Cloudinary 2.10.0, AWS S3 SDK 3.1076.0.

---

## 2. SYSTEM STUDY

### 2.1 EXISTING SYSTEM
#### 2.1.1 DESCRIPTION
Traditional hiring relies on informal phone referrals, static directories, and manual cash logs without real-time availability, GPS proximity proof, or verified identity checks.

#### 2.1.2 DRAWBACKS
1. Displays inactive, offline, or logged-out workers in search results.
2. Lacks physical arrival checks, allowing remote fake start-of-work logs.
3. Device GPS failures leave users stuck without fallback coordinates.
4. No per-tab dual-role isolation or transparent 95%/5% payout & employer spend ledgers.

### 2.2 PROPOSED SYSTEM
#### 2.2.1 DESCRIPTION
NexDuty deploys decoupled React SPA and Express API services via `vercel.json` with PostgreSQL/Prisma persistence and resilient `MemoryStore` fallback.

#### 2.2.2 FEATURES
- Strict **Logged-In + Online (<5m) + Available** worker filtering (`PATCH /api/v1/worker/heartbeat`, automatic offline on logout).
- **3-Mode Hire Location Picker**: Current GPS (+ Vercel Edge/IP fallback via `GET /api/v1/search/geo`), Interactive Leaflet Map Pin, and Manual Address + Lat/Lng.
- **50–100m Geofenced Start Work** (`PATCH /api/v1/jobs/:id/start`) with green 100m map zone circle.
- **Universal Photo Link Support** (Unsplash, Google Drive, direct image URLs via `resolveProfileImageUrl`).
- **Idempotent Settlement & Employer Spend Tracking** (`totalJobsPosted`, `totalJobsCompleted`, `totalSpent`, wallet ledger).
- **Live Employer Ratings** rendered directly on Worker Dashboard, Worker Profile & notifications.
- **Complete Tailwind v4 Dark Mode** persisted via `localStorage` and backend user preferences.

---

## 3. SYSTEM DESIGN AND DEVELOPMENT

### 3.1 FILE DESIGN
- Root: `vercel.json`, `package.json`, `ABOUT_PROJECT.md`, `PROJECT_DOCUMENTATION.md`, `NexDuty_Project_Report.docx`
- Client (`client/src/`): `styles/index.css`, `redux/slices/`, `api/axios.js`, `components/layout/`, `components/common/LocationPickerMap.jsx`, `utils/geolocation.js`, `utils/imageUrl.js`, `pages/{Auth,Landing,Worker,Employer,Chat,Shared,Admin}/`
- Server (`server/`): `prisma/schema.prisma`, `src/app.js`, `src/middlewares/auth.js`, `src/controllers/*`, `src/routes/*`, `src/socket/*`, `src/utils/memoryStore.js`

### 3.2 INPUT DESIGN & 3.3 OUTPUT DESIGN
- Validated OTP auth, >=10-digit phone updates, positive job budgets, 3-mode site coordinates, <=100m check-in GPS coordinates, Cash/UPI payment references, and 1–5 star ratings.
- Outputs include live Dashboards, List/Map Worker Search, active route maps with 100m circle, Wallet transaction ledgers, Admin moderation tables, and PDF work tickets/invoices.

### 3.4 DATABASE DESIGN
15 Prisma models in `server/prisma/schema.prisma`: `User`, `WorkerProfile`, `EmployerProfile`, `SavedWorker`, `Skill`, `WorkerSecondarySkill`, `Job`, `JobRequiredSkill`, `Wallet`, `Transaction`, `Conversation`, `ConversationParticipant`, `Message`, `Notification`, `Complaint`, `Review`, `Document`, `AuditLog`.

### 3.5 SYSTEM DEVELOPMENT
- **3.5.1.1 User Management Module**: OTP login, dual-role per-tab tokens, logout cleanup, dark mode sync.
- **3.5.1.2 Product Management Module (Worker & Skill Catalogue)**: Skill categories, rates, photo link resolver, online search & Edge geo.
- **3.5.1.3 Order / Reservation Module (Job Booking & Dispatch)**: Broadcast alerts, 3-mode location picker, 100m geofence check-in, Cash/UPI settlement & spend tracking.
- **3.5.1.4 Community Services Module**: Socket.IO/polling chat, NexAI assistant, Notifications, Employer ratings/reviews.
- **3.5.1.5 Admin Module**: KYC verification badge issuance, user ban/unban, Ban Appeal resolution, AI insights.

---

## 4. TESTING & IMPLEMENTATION
- **4.1 System Testing**: Vite production build + oxlint (`0` errors), `e2e_security_check.mjs` (4/4 pass), `e2e_verify_v2.mjs` (5/5 pass), `e2e_verify.mjs` (5/5 pass), plus verified dual-role accept (`200`), online/logout search filtering, 500m vs 44m geofence (`400` vs `200`), employer ratings synced to worker (`avgRating: 5`), and dark mode persistence (`prefersDarkMode: true`).
- **4.2 System Implementation**: Deployed via Vercel Services preset (`vercel.json`) with Neon PostgreSQL (`prisma db push`) and Vite SPA fallback rewrites.

## 5. CONCLUSION & FUTURE ENHANCEMENT
NexDuty delivers a production-ready, mobile-friendly workforce hiring ecosystem. Future roadmap includes a dedicated WebSocket sidecar server, automated RazorpayX instant bank payouts, regional voice interfaces, DigiLocker e-KYC, and crew shift scheduling.

## BIBLIOGRAPHY
- React (`https://react.dev/`), Vite (`https://vite.dev/`), Express (`https://expressjs.com/`), Prisma (`https://www.prisma.io/docs`), Vercel Services (`https://vercel.com/docs/services`), Tailwind CSS (`https://tailwindcss.com/docs`), Leaflet (`https://leafletjs.com/`).

## APPENDICES
See **NexDuty_Project_Report.docx** for rendered **Appendix A (Architectural Diagram)**, **Appendix B (Level 0 & Level 1 Data Flow Diagrams)**, **Appendix C (Sample Coding)**, and **Appendix D (Sample Input / Output)**.

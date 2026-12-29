# ShareCycle — Peer-to-Peer Student Resource Sharing API

> **Why Buy When You Can Borrow?**  
> Full-stack student resource-sharing platform powered by **Node.js, Express.js, MongoDB (Mongoose), SQLite, JWT + RBAC, Multer + magic-byte validation, Node.js `fs`/Streams, automated overdue/reminder scanning, and dual audit file logging.**

---

## Architecture Overview (Polyglot Persistence)

ShareCycle intentionally pairs two databases based on data shape and integrity requirements:

| Database | Purpose | Why It Fits |
| --- | --- | --- |
| **MongoDB (Mongoose — 8 models)** | Core domain data: `User`, `Item`, `BorrowRequest`, `Transaction`, `Review`, `Dispute`, `Notification`, `AuditLog` | Flexible nested documents (status histories, image metadata, trust score breakdowns), text search, aggregation pipelines, and atomic reservations. |
| **SQLite (`sqlite3` — 3 tables)** | Institutional & verification registry: `institutions`, `departments`, `student_verifications` | Normalized, hierarchical reference tables with `PRAGMA foreign_keys = ON` cascading deletes, `CHECK`/`UNIQUE` constraints, and strictly parameterized `?` queries. |

> **Storage note (local disk):** Uploaded item/dispute images (`backend/uploads/`) and the SQLite database file (`backend/data/sharecycle_institutions.sqlite`) are stored on local disk. In production deployments (e.g., containers or ephemeral hosts), mount persistent storage volumes or migrate file uploads to object/cloud storage (such as S3/GCS/Cloudinary) and consider a managed relational database if scaling horizontally.

---

## Active Modules & Mounted Routes

All **11 routers** are mounted in `backend/src/routes/index.js`, exposing **54 total HTTP endpoints** (**1** root `GET /` + **53** under `/api`), plus a zero-build static demo UI served at `/app` (`backend/public/`).

All **8 Mongoose models** are exported from `backend/src/models/index.js`: `User`, `Item`, `BorrowRequest`, `Transaction`, `Review`, `Dispute`, `Notification`, and `AuditLog`.

1. **Auth & RBAC (`src/routes/authRoutes.js`, `src/services/authService.js`, `src/middleware/auth.js`)** — Registration (blocks client-supplied `role`/`accountStatus`, verifies institution/email against SQLite), `bcryptjs` password hashing, HS256 JWT with `tokenVersion` revocation on logout or suspension, RBAC (`STUDENT` / `ADMIN`), and ownership/participant checks.
2. **Users (`src/routes/userRoutes.js`, `src/controllers/userController.js`, `src/services/userService.js`)** — Authenticated own profile with activity counters, safe profile updates, and public profiles with active listings and recent reviews.
3. **SQLite Institutional Registry (`src/routes/institutionRoutes.js`, `src/database/sqlite.js`, `src/services/institutionService.js`)** — Public verified institution listing plus admin CRUD for institutions, departments, and student verifications (auto-seeds `AURORA` and `NIAT` on connect and removes legacy `DEMO_ENG`/`NIT_DEMO` rows).
4. **Items (`src/routes/itemRoutes.js`, `src/services/itemService.js`)** — CRUD, ReDoS-safe regex search, category/condition/status/institution filters, whitelisted sorting, pagination, soft delete, and up to 5 image uploads per item.
5. **Borrow Requests & Transactions (`src/routes/borrowRoutes.js`, `src/routes/transactionRoutes.js`, `src/services/borrowService.js`)** — Overlap prevention, atomic booking (MongoDB replica-set transaction or per-item atomic lock fallback), privacy-gated `ownerContactPhone` (shown only while approved/active), state machine (`APPROVED → BORROWED → RETURN_REQUESTED → RETURNED`, `OVERDUE`, `DISPUTED`, `CANCELLED`), and O(1)-memory streamed CSV exports.
6. **Reviews & Trust Score (`src/routes/reviewRoutes.js`, `src/services/reviewService.js`, `src/services/trustService.js`)** — Post-return 1–5 star ratings (one per reviewer per transaction) and deterministic 0–100 trust score recalculation.
7. **Disputes (`src/routes/disputeRoutes.js`, `src/services/disputeService.js`)** — Participant-submitted disputes with up to 4 private evidence images, admin resolution workflow, transaction status reconciliation, and trust score updates.
8. **Notifications (`src/routes/notificationRoutes.js`, `src/services/notificationService.js`)** — In-app notification feed with unread counts, single mark-as-read, and mark-all-as-read.
9. **Overdue & Reminder Job (`src/jobs/overdueJob.js`, `src/services/overdueService.js`)** — Automatic background scanner (runs on startup + configurable interval) that flags overdue `BORROWED` transactions, sends upcoming-return reminders (`REMINDER_HOURS_BEFORE_DUE`), logs audit entries, and recalculates trust scores.
10. **Files & Streams (`src/routes/fileRoutes.js`, `src/config/upload.js`, `src/middleware/uploadGuard.js`, `src/utils/csvStream.js`, `src/services/reportService.js`)** — MIME/extension allowlist + magic-byte content checks, path-traversal-safe streaming downloads (public for item images, participant/admin-only for dispute evidence), and formula-injection-safe streamed CSV exports.
11. **Security, Error & Audit Logging (`src/middleware/security.js`, `src/middleware/errorHandler.js`, `src/config/logger.js`, `src/services/auditService.js`)** — Helmet, strict CORS allowlist, rate limiters, NoSQL/prototype/null-byte sanitizer, request correlation IDs, centralized error handler, `backend/logs/error.log`, and dual audit logging (MongoDB `AuditLog` + `backend/logs/audit.log` with secret redaction).

---

## Quick Start

### 1. Backend Setup & Run
```powershell
cd backend
npm install
Copy-Item .env.example .env
```
Edit `backend/.env`:
- Set `MONGODB_URI` (local MongoDB `mongodb://127.0.0.1:27017/sharecycle` or Atlas URI)
- Generate a 32+ character `JWT_SECRET`:
  ```powershell
  node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
  ```

Seed demo data and start the server:
```powershell
npm run seed
npm run dev
```
- **API Root:** http://localhost:5000 (`GET /`)
- **Health Check:** http://localhost:5000/api/health
- **Built-in Static Demo UI (zero build):** http://localhost:5000/app

> **Note:** Configure seed credentials via `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, and `SEED_DEMO_PASSWORD` in `backend/.env`. Note that `backend/src/database/sqlite.js` seeds `AURORA` (`aurora.edu.in`) and `NIAT` (`niat.ac.in`), while `backend/src/database/seed.js` currently inserts MongoDB demo users with `institutionCode: 'DEMO_ENG'`.

### 2. Optional React + Vite Frontend
```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```
Open http://localhost:5173 (Vite proxies `/api` to port `5000`). The active frontend entry is `frontend/src/main.jsx` → `frontend/src/App.jsx`.

> **Note on Windows policy / Rollup blockers:** If `npm run dev` in `frontend/` fails due to Windows AppLocker / Smart App Control blocking native Rollup binaries, use the built-in static demo UI at **http://localhost:5000/app** directly from Express.

### 3. Tests & Postman
```powershell
cd backend
npm run test:unit    # No MongoDB required (state machine, CSV stream, magic bytes, SQLite FKs/SQLi)
npm run test:api     # Core API suite (uses mongodb-memory-server or TEST_MONGO_URI)
npm test             # Run both core suites
```
For manual testing, import `backend/postman/ShareCycle.postman_collection.json` into Postman.

> **Testing note:** `tests/unit.test.js` and `tests/api.integration.test.js` are legacy broader-feature suites not included in the default `npm test` script.

---

## API Endpoints Summary (54 Total: 1 Root + 53 `/api`)

See [API_DOCUMENTATION.md](API_DOCUMENTATION.md) for the complete reference.

| Group | Count | Base / Routes | Access |
| --- | :---: | --- | --- |
| Root | 1 | `GET /` (plus static `/app`) | Public |
| Health | 1 | `GET /api/health` | Public |
| Auth | 4 | `/api/auth`: `POST /register`, `POST /login`, `GET /me`, `POST /logout` | Public / JWT |
| Users | 3 | `/api/users`: `GET /profile`, `PATCH /profile`, `GET /:id` | JWT |
| Institutions (SQLite) | 10 | `/api/institutions`: `GET /` (public); `GET /all`, `GET /:id`, `POST /`, `PATCH /:id`, `DELETE /:id`, `POST /:institutionId/departments`, `GET/POST/PATCH /verifications` | Public / Admin |
| Items | 6 | `/api/items`: `GET /`, `GET /my-items`, `GET /:id`, `POST /`, `PATCH /:id`, `DELETE /:id` | Public / JWT / Owner/Admin |
| Borrow Requests | 6 | `/api/borrow-requests`: `POST /`, `GET /sent`, `GET /received`, `PATCH /:id/approve`, `PATCH /:id/reject`, `PATCH /:id/cancel` | JWT / Owner / Borrower/Admin |
| Transactions | 7 | `/api/transactions`: `GET /`, `GET /export/csv`, `GET /:id`, `PATCH /:id/hand-over`, `PATCH /:id/request-return`, `PATCH /:id/confirm-return`, `PATCH /:id/cancel` | JWT / Participant / Owner / Borrower / Admin |
| Reviews | 2 | `/api/reviews`: `POST /`, `GET /:userId` | Participant / Public |
| Disputes | 3 | `/api/disputes`: `POST /`, `GET /`, `PATCH /:id/resolve` | Participant / Admin |
| Notifications | 3 | `/api/notifications`: `GET /`, `PATCH /read-all`, `PATCH /:id/read` | JWT |
| Files | 2 | `/api/files`: `GET /items/:filename`, `GET /disputes/:filename` | Public / Participant/Admin |
| Admin | 6 | `/api/admin`: `GET /dashboard`, `GET /users`, `PATCH /users/:id/status`, `GET /transactions`, `GET /audit-logs`, `GET /reports/transactions.csv` | Admin only |

---

## Log Files
- `backend/logs/error.log` — JSON lines of unexpected 5xx errors (redacted)
- `backend/logs/audit.log` — Append-only audit trail mirroring MongoDB `AuditLog` (redacted)

# ShareCycle — Lean Backend Engineering Edition

> **Why Buy When You Can Borrow?**  
> Focused student resource-sharing platform built around our core backend syllabus: **Node.js, Express.js, SQLite, MongoDB, JWT + RBAC, Middleware, Centralized Error/Audit File Logging, `fs`/Streams, and CRUD/Search/Filter/Sort.**

---

## Core Modules Kept

1. **Auth & RBAC (`src/services/authService.js`, `src/middleware/auth.js`)**  
   Register (blocks client-supplied `role`), Login (`bcryptjs`), HS256 JWT with `tokenVersion` revocation on logout/suspension, role-based access control, and ownership/participant checks.
2. **SQLite Relational Registry (`src/database/sqlite.js`, `src/services/institutionService.js`)**  
   Normalized `institutions`, `departments`, and `student_verifications` tables with `PRAGMA foreign_keys = ON`, `CHECK`/`UNIQUE` constraints, and strictly parameterized `?` queries.
3. **MongoDB Core Domain (`src/models/`, `src/services/itemService.js`, `src/services/borrowService.js`)**  
   `User`, `Item` (regex-safe search, category/condition/status filters, whitelisted sorting, pagination, soft delete), `BorrowRequest`, `Transaction` (overlap prevention, atomic booking via replica-set transaction or per-item lock fallback, state machine `APPROVED → BORROWED → RETURN_REQUESTED → RETURNED` / `CANCELLED`), and `AuditLog`.
4. **Files & Node.js Streams (`src/config/upload.js`, `src/middleware/uploadGuard.js`, `src/utils/csvStream.js`, `src/services/reportService.js`)**  
   Multer item image uploads with MIME/extension allowlist + magic-byte verification, path-traversal-safe streaming downloads (`/api/files/items/:filename`), and real O(1)-memory streamed CSV exports (`cursor → CsvTransformStream → HTTP res`, formula-injection safe).
5. **Security, Error & Audit File Logging (`src/middleware/security.js`, `src/middleware/errorHandler.js`, `src/config/logger.js`, `src/services/auditService.js`)**  
   Helmet, CORS allowlist, rate limiters, NoSQL/prototype/null-byte sanitizer, request correlation IDs, centralized error handler, `backend/logs/error.log` for errors, and dual audit logging (MongoDB `AuditLog` + `backend/logs/audit.log` with secret redaction).

Removed out-of-scope modules: disputes, reviews, trust-score engines, notifications, background cron jobs, NDJSON exports, separate controller layer, and extra UI pages.

### Active vs. planned modules

The active Express router (`backend/src/routes/index.js`) mounts auth, institutions, items,
borrow requests, transactions, files, and admin. Review, dispute, notification, trust-score,
overdue-job, and NDJSON modules that exist in source areas are **unmounted/planned** unless
their routers are explicitly mounted; they should not be presented as live API features.
The active model barrel (`backend/src/models/index.js`) exports `User`, `Item`,
`BorrowRequest`, `Transaction`, and `AuditLog` only. See `API_DOCUMENTATION.md` for the
current active-route boundary.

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
- Generate a 32+ char `JWT_SECRET`:
  ```powershell
  node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
  ```

Seed demo data (1 admin, 3 students, 6 items) and start the server:
```powershell
npm run seed
npm run dev
```
- **API Root:** http://localhost:5000
- **Health Check:** http://localhost:5000/api/health
- **Built-in Static Demo UI (zero build — works even if Vite/Rollup is blocked by Windows policy):** http://localhost:5000/app

Seeded demo credentials:
- Student: `ananya.aiml@campus.edu` / `ChangeMe@Student123`
- Admin: `admin@campus.edu` / `ChangeMe@Admin123`

### 2. Optional React + Vite Frontend
```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```
Open http://localhost:5173 (proxies `/api` to port `5000`).

> **Note on Windows policy / Rollup blockers:** If `npm run dev` in `frontend/` fails due to Windows AppLocker / Smart App Control blocking native Rollup binaries, use the built-in static demo UI at **http://localhost:5000/app** directly from Express — no bundler or native binaries required, and OS security settings do not need to be changed.

### 3. Tests & Postman
```powershell
cd backend
npm run test:unit    # No MongoDB required (state machine, CSV stream, magic bytes, SQLite FKs/SQLi)
npm run test:api     # Full core API suite (uses mongodb-memory-server or TEST_MONGO_URI)
npm test             # Run both suites
```
For manual testing, import `backend/postman/ShareCycle.postman_collection.json` into Postman (variables are pre-configured inside the collection).

### Demo readiness and environment gaps

- Core unit tests pass without MongoDB.
- Core API tests use `TEST_MONGO_URI` when set; otherwise `mongodb-memory-server` downloads
  or uses a cached MongoDB binary.
- A local MongoDB installation/service is required for normal `npm run dev` startup unless
  MongoDB Memory Server is started separately or `MONGODB_URI` points to another reachable
  deployment.
- MongoDB Memory Server's first download requires network/cache availability. In restricted
  or offline environments, set `TEST_MONGO_URI` or `MONGODB_URI` to a reachable MongoDB
  instance.
- The React/Vite frontend can be blocked on Windows if Application Control blocks the
  Rollup native binary. `/app` is the no-bundler fallback and is served by Express alongside
  the React/Vite setup; it does not replace or require the Vite dev server.
- Optional review/dispute/notification/trust-score/NDJSON flows need route/model integration
  and API tests before being claimed in demonstrations.
- `tests/unit.test.js` and `tests/api.integration.test.js` are legacy broader-feature suites.
  They are not the default `npm test` target and currently reference optional/constants/routes
  that are not part of the aligned lean core; they need reconciliation or removal before being
  reported as a passing full-suite gate.

---

## Core API Endpoints Summary

| Group | Method & Path | Access |
| --- | --- | --- |
| Health | `GET /api/health` | Public |
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout` | Public / JWT |
| SQLite Registry | `GET /api/institutions` (public); `GET /all`, `CRUD /:id`, `POST /:institutionId/departments`, `GET/POST/PATCH /verifications` | Public / Admin |
| Items | `GET /api/items`, `GET /api/items/my-items`, `GET /api/items/:id`, `POST /api/items`, `PATCH /api/items/:id`, `DELETE /api/items/:id` | Public / Owner/Admin |
| Borrow Requests | `POST /api/borrow-requests`, `GET /sent`, `GET /received`, `PATCH /:id/approve`, `PATCH /:id/reject`, `PATCH /:id/cancel` | JWT / Owner / Borrower |
| Transactions | `GET /api/transactions`, `GET /export/csv`, `GET /:id`, `PATCH /:id/hand-over`, `PATCH /:id/request-return`, `PATCH /:id/confirm-return`, `PATCH /:id/cancel` | Participant / Admin |
| Files | `GET /api/files/items/:filename` | Public (safe stream) |
| Admin | `GET /dashboard`, `GET /users`, `PATCH /users/:id/status`, `GET /transactions`, `GET /audit-logs`, `GET /reports/transactions.csv` | Admin only |

---

## Log Files
- `backend/logs/error.log` — JSON lines of unexpected 5xx errors (redacted)
- `backend/logs/audit.log` — Append-only audit trail mirroring MongoDB `AuditLog` (redacted)

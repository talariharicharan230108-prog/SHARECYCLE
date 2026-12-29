# ShareCycle Project Summary

> **Scope & Exclusions:** Generated from source code in this repository, excluding `node_modules/`, `dist/`, `logs/`, `uploads/`, and `.env` secrets. No API keys, JWT secrets, or passwords are included in this document.

## Overview

ShareCycle is a peer-to-peer student resource sharing platform ("Why Buy When You Can Borrow?") using a **polyglot persistence** architecture:

- **Backend (`backend/`):** Node.js (>=18) + Express 4.21.2 REST API (`package.json` v2.0.0) backed by **MongoDB (Mongoose 8.9.5)** for core domain data and **SQLite (`sqlite3` 5.1.7)** for normalized institutional/student verification registries. Also serves a zero-build static fallback UI at `/app` (`backend/public/`).
- **Frontend (`frontend/`):** React 18.3.1 + Vite 6.0.6 + Tailwind CSS 3.4.17 (`package.json` v2.0.0), currently wired to a single-page `src/App.jsx` client (proxying `/api` to `http://localhost:5000` in Vite dev mode). A separate set of legacy multi-page components (`src/pages/`, `src/components/`, `src/context/AuthContext.jsx`) remains on disk but is unmounted and depends on removed packages/exports.
- **API Base:** `http://localhost:5000/api` (configurable via `PORT` and `API_PREFIX`).

---

## 1. Exact Folder Trees

### `backend/src/`

```text
backend/src/
├── config/
│   ├── cors.js
│   ├── env.js
│   ├── logger.js
│   └── upload.js
├── constants/
│   ├── index.js
│   └── transitions.js
├── controllers/
│   ├── adminController.js
│   ├── authController.js
│   ├── borrowController.js
│   ├── disputeController.js
│   ├── fileController.js
│   ├── institutionController.js
│   ├── itemController.js
│   ├── notificationController.js
│   ├── reviewController.js
│   ├── transactionController.js
│   └── userController.js
├── database/
│   ├── mongo.js
│   ├── seed.js
│   └── sqlite.js
├── jobs/
│   └── overdueJob.js
├── middleware/
│   ├── auth.js
│   ├── errorHandler.js
│   ├── ownership.js
│   ├── rateLimiter.js
│   ├── requestLogger.js
│   ├── sanitize.js
│   ├── security.js
│   ├── uploadGuard.js
│   └── validate.js
├── models/
│   ├── AuditLog.js
│   ├── BorrowRequest.js
│   ├── Dispute.js
│   ├── index.js
│   ├── Item.js
│   ├── Notification.js
│   ├── Review.js
│   ├── Transaction.js
│   └── User.js
├── routes/
│   ├── adminRoutes.js
│   ├── authRoutes.js
│   ├── borrowRoutes.js
│   ├── disputeRoutes.js
│   ├── fileRoutes.js
│   ├── index.js
│   ├── institutionRoutes.js
│   ├── itemRoutes.js
│   ├── notificationRoutes.js
│   ├── reviewRoutes.js
│   ├── transactionRoutes.js
│   └── userRoutes.js
├── services/
│   ├── adminService.js
│   ├── auditService.js
│   ├── authService.js
│   ├── borrowService.js
│   ├── disputeService.js
│   ├── institutionService.js
│   ├── itemService.js
│   ├── notificationService.js
│   ├── overdueService.js
│   ├── reportService.js
│   ├── reviewService.js
│   ├── transactionService.js
│   ├── trustService.js
│   └── userService.js
├── utils/
│   ├── ApiError.js
│   ├── ApiResponse.js
│   ├── asyncHandler.js
│   ├── csvStream.js
│   ├── dateUtils.js
│   ├── fileUtils.js
│   ├── helpers.js
│   ├── jwt.js
│   └── queryUtils.js
├── validators/
│   ├── authValidator.js
│   ├── borrowValidator.js
│   ├── common.js
│   ├── disputeValidator.js
│   ├── index.js
│   ├── institutionValidator.js
│   ├── itemValidator.js
│   ├── reviewValidator.js
│   ├── transactionValidator.js
│   └── userValidator.js
├── app.js
└── server.js
```

### `frontend/src/`

```text
frontend/src/
├── api/
│   ├── axios.js
│   └── endpoints.js
├── components/
│   ├── AdminRoute.jsx
│   ├── EmptyState.jsx
│   ├── ErrorBanner.jsx
│   ├── Footer.jsx
│   ├── ItemCard.jsx
│   ├── Layout.jsx
│   ├── LoadingSpinner.jsx
│   ├── Navbar.jsx
│   ├── ProtectedRoute.jsx
│   ├── StarRating.jsx
│   ├── StatusBadge.jsx
│   └── TrustScoreBadge.jsx
├── context/
│   └── AuthContext.jsx
├── pages/
│   ├── AddItemPage.jsx
│   ├── AdminDashboard.jsx
│   ├── BorrowRequestsPage.jsx
│   ├── BrowseItemsPage.jsx
│   ├── ItemDetailsPage.jsx
│   ├── LandingPage.jsx
│   ├── LoginPage.jsx
│   ├── MyItemsPage.jsx
│   ├── NotificationsPage.jsx
│   ├── ProfilePage.jsx
│   ├── RegisterPage.jsx
│   ├── StudentDashboard.jsx
│   └── TransactionsPage.jsx
├── App.jsx
├── index.css
└── main.jsx
```

---

## 2. API Endpoints

All routes under `/api` are mounted by `backend/src/routes/index.js`, protected by global `apiLimiter` (300 req / 15 min default), Helmet, strict CORS allowlist, `express.json({ limit: '1mb' })`, `sanitizeRequest`, and centralized error handling.

**Totals:** 1 root info route + 53 `/api` endpoints (54 total HTTP endpoints), plus static serving of `backend/public/` at `/app`.

### Root & Health

| Method | Route | Auth | What It Does |
| --- | --- | --- | --- |
| `GET` | `/` | Public | Returns API metadata (`name`, `tagline`, `version`, `apiBase`, `health`, `demoUi`). |
| `GET` | `/app` | Public | Serves zero-build static fallback UI (`backend/public/`). |
| `GET` | `/api/health` | Public | Reports MongoDB connection + transaction support and SQLite status (`200` if both connected, `503` otherwise). |

### Authentication (`/api/auth` — `authRoutes.js`)

| Method | Route | Auth | What It Does |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public (`authLimiter`) | Registers a `STUDENT` account (blocks client-supplied `role`/`accountStatus`), verifies institution/email against SQLite, hashes password with `bcryptjs`, returns JWT + user + `verificationSource`. Logs `AUTH_REGISTER`. |
| `POST` | `/api/auth/login` | Public (`authLimiter`) | Validates email/password, checks `accountStatus === ACTIVE`, updates `lastLoginAt`, issues HS256 JWT. Logs `AUTH_LOGIN_SUCCESS` / `AUTH_LOGIN_FAILURE`. |
| `GET` | `/api/auth/me` | JWT | Returns the authenticated user document (`toJSON()` strips `passwordHash` and `tokenVersion`). |
| `POST` | `/api/auth/logout` | JWT | Increments `user.tokenVersion` to immediately revoke all existing JWTs for that user. Logs `AUTH_LOGOUT`. |

### Users (`/api/users` — `userRoutes.js` → `userController.js`)

| Method | Route | Auth | What It Does |
| --- | --- | --- | --- |
| `GET` | `/api/users/profile` | JWT | Returns own profile plus counts: `listedItems`, `activeBorrowings`, `pendingRequestsReceived`, `pendingRequestsSent`, `completedTransactions`. |
| `PATCH` | `/api/users/profile` | JWT | Updates allowed fields (`fullName`, `phone`, `bio`, `yearOfStudy`, `departmentCode`, `studentRollNumber`). Blocks `role`, `trustScore`, `trustBreakdown`, `accountStatus`, `isInstitutionVerified`. Logs `USER_PROFILE_UPDATED`. |
| `GET` | `/api/users/:id` | JWT | Returns another user's public profile (`toPublicProfile()`), up to 12 active items, and up to 10 recent reviews. |

### Institutions & Verification Registry (`/api/institutions` — `institutionRoutes.js`, SQLite)

| Method | Route | Auth | What It Does |
| --- | --- | --- | --- |
| `GET` | `/api/institutions` | Public | Lists verified institutions (`is_verified = 1`) with nested `departments`. |
| `GET` | `/api/institutions/all` | JWT + `ADMIN` | Lists all institutions (verified and unverified) with nested `departments`. |
| `GET` | `/api/institutions/verifications` | JWT + `ADMIN` | Lists `student_verifications` joined with institution/department names. Supports `?institutionId=` and `?status=`. |
| `POST` | `/api/institutions/verifications` | JWT + `ADMIN` | Creates a SQLite student verification record (validates department belongs to institution). Logs `VERIFICATION_CREATED`. |
| `PATCH` | `/api/institutions/verifications/:id` | JWT + `ADMIN` | Updates `verification_status` (`VERIFIED`/`PENDING`/`REVOKED`) and `notes`; sets/clears `verified_at`. Logs `VERIFICATION_UPDATED`. |
| `GET` | `/api/institutions/:id` | JWT + `ADMIN` | Returns a single institution with its departments. |
| `POST` | `/api/institutions` | JWT + `ADMIN` | Creates a new institution in SQLite. Logs `INSTITUTION_CREATED`. |
| `PATCH` | `/api/institutions/:id` | JWT + `ADMIN` | Updates institution metadata / `isVerified`. Logs `INSTITUTION_UPDATED`. |
| `DELETE` | `/api/institutions/:id` | JWT + `ADMIN` | Deletes an institution (cascades departments and student verifications). Logs `INSTITUTION_DELETED`. |
| `POST` | `/api/institutions/:institutionId/departments` | JWT + `ADMIN` | Adds a department under an institution. Logs `DEPARTMENT_CREATED`. |

### Items (`/api/items` — `itemRoutes.js`)

| Method | Route | Auth | What It Does |
| --- | --- | --- | --- |
| `GET` | `/api/items` | Public | Lists non-deleted items with ReDoS-safe regex search, filters (`category`, `condition`, `status`, `available`, `institutionCode`), whitelisted sorting (`newest`, `oldest`, `popular`, `title_asc`, `title_desc`), and pagination. Sets `X-Total-Count` header. |
| `GET` | `/api/items/my-items` | JWT | Lists the authenticated user's non-deleted items (supports optional `?status=` and pagination). |
| `GET` | `/api/items/:id` | Public | Returns item details plus `bookedRanges` derived from active reservation transactions. |
| `POST` | `/api/items` | JWT (`uploadLimiter`) | Creates an item with up to 5 uploaded images (`images` field, MIME/ext + magic-byte verified). Blocks client-supplied `owner`. Logs `ITEM_CREATED`. |
| `PATCH` | `/api/items/:id` | JWT + Owner/Admin (`uploadLimiter`) | Updates allowed item fields, tags, `isAvailable` (blocked if active transaction exists), and appends images (max 5 total). Cleans up uploaded files on failure. Logs `ITEM_UPDATED`. |
| `DELETE` | `/api/items/:id` | JWT + Owner/Admin | Soft-deletes item (`deletedAt`, `status = ARCHIVED`), auto-cancels pending borrow requests, unlinks item image files from disk. Blocked if active transaction exists. Logs `ITEM_DELETED`. |

### Borrow Requests (`/api/borrow-requests` — `borrowRoutes.js`)

| Method | Route | Auth | What It Does |
| --- | --- | --- | --- |
| `POST` | `/api/borrow-requests` | JWT | Creates a `PENDING` request after validating future start date, range <= `maxBorrowDays`, non-self-borrow, item availability, no duplicate pending request, and no overlapping active transaction. Logs `BORROW_REQUEST_CREATED`. |
| `GET` | `/api/borrow-requests/sent` | JWT | Lists paginated requests sent by the current user as borrower. Reveals `ownerContactPhone` **only** when `status === APPROVED`. |
| `GET` | `/api/borrow-requests/received` | JWT | Lists paginated requests received by the current user as owner. Reveals `ownerContactPhone` **only** when `status === APPROVED`. |
| `PATCH` | `/api/borrow-requests/:id/approve` | JWT + Owner | Approves a `PENDING` request (requires valid 10–15 digit `ownerPhone`), atomically creates a `Transaction` (`APPROVED`), auto-rejects overlapping `PENDING` requests, and syncs item status (`RESERVED`). Uses MongoDB multi-doc transaction on replica sets or per-item lock fallback on standalone MongoDB. Logs `BORROW_REQUEST_APPROVED`. |
| `PATCH` | `/api/borrow-requests/:id/reject` | JWT + Owner | Transitions a `PENDING` request to `REJECTED` with optional `decisionNote`. Logs `BORROW_REQUEST_REJECTED`. |
| `PATCH` | `/api/borrow-requests/:id/cancel` | JWT + Borrower/Admin | Transitions a `PENDING` request to `CANCELLED`. Logs `BORROW_REQUEST_CANCELLED`. |

### Transactions (`/api/transactions` — `transactionRoutes.js`)

| Method | Route | Auth | What It Does |
| --- | --- | --- | --- |
| `GET` | `/api/transactions` | JWT | Lists transactions for current user (`?role=borrower\|owner` optional, `?status=` optional). Masks `ownerContactPhone` unless status is active. |
| `GET` | `/api/transactions/export/csv` | JWT | Streams current user's transactions as RFC-4180 CSV (`my-sharecycle-transactions.csv`) with formula-injection protection and O(1) memory (`cursor → CsvTransformStream → res`). Logs `REPORT_EXPORTED`. |
| `GET` | `/api/transactions/:id` | JWT + Participant/Admin | Returns full transaction with populated item, users, request, and `history`. Masks `ownerContactPhone` if inactive. |
| `PATCH` | `/api/transactions/:id/hand-over` | JWT + Owner | Transitions `APPROVED → BORROWED`, records `handedOverAt`, `conditionAtHandover`, `handoverNotes`, and syncs item status. Logs `TRANSACTION_HANDOVER`. |
| `PATCH` | `/api/transactions/:id/request-return` | JWT + Borrower | Transitions `BORROWED` / `OVERDUE` → `RETURN_REQUESTED`, records `returnRequestedAt` and `returnNotes`. Logs `TRANSACTION_RETURN_REQUESTED`. |
| `PATCH` | `/api/transactions/:id/confirm-return` | JWT + Owner/Admin | Transitions `BORROWED` / `OVERDUE` / `RETURN_REQUESTED` → `RETURNED`, computes `isLateReturn`, updates item `borrowCount` & `condition`, syncs availability. Logs `TRANSACTION_RETURN_CONFIRMED`. |
| `PATCH` | `/api/transactions/:id/cancel` | JWT + Borrower/Owner/Admin | Transitions `APPROVED → CANCELLED` (or `DISPUTED → CANCELLED` for Admin), syncs item availability. Logs `TRANSACTION_CANCELLED`. |

### Reviews (`/api/reviews` — `reviewRoutes.js` → `reviewController.js`)

| Method | Route | Auth | What It Does |
| --- | --- | --- | --- |
| `POST` | `/api/reviews` | JWT + Transaction Participant | Creates a 1–5 integer rating review on a `RETURNED` transaction (one review per reviewer per transaction). Recalculates reviewee's trust score, sends `REVIEW_RECEIVED` notification, logs `REVIEW_CREATED`. |
| `GET` | `/api/reviews/:userId` | Public | Returns paginated reviews received by `userId` with reviewer and item summaries. |

### Disputes (`/api/disputes` — `disputeRoutes.js` → `disputeController.js`)

| Method | Route | Auth | What It Does |
| --- | --- | --- | --- |
| `POST` | `/api/disputes` | JWT + Participant/Admin (`uploadLimiter`) | Opens a dispute on a `BORROWED`/`OVERDUE`/`RETURN_REQUESTED`/`RETURNED` transaction with up to 4 `evidenceImages` (magic-byte checked). Prevents duplicate active disputes, transitions non-returned transaction to `DISPUTED`, notifies respondent, logs `DISPUTE_CREATED`. |
| `GET` | `/api/disputes` | JWT | Lists disputes (all for `ADMIN`; reporter/respondent only for `STUDENT`), supports `?status=` and pagination. |
| `PATCH` | `/api/disputes/:id/resolve` | JWT + `ADMIN` | Moves dispute to `UNDER_REVIEW`, `RESOLVED`, or `DISMISSED`. Sets `faultUser` on upheld outcomes, transitions `DISPUTED` transaction to target `transactionStatus`, syncs item availability, recalculates trust score(s), notifies both parties, logs `DISPUTE_STATUS_UPDATED` / `DISPUTE_RESOLVED`. |

### Notifications (`/api/notifications` — `notificationRoutes.js` → `notificationController.js`)

| Method | Route | Auth | What It Does |
| --- | --- | --- | --- |
| `GET` | `/api/notifications` | JWT | Lists current user's notifications plus `unreadCount`. Supports `?unreadOnly=true` / `?isRead=true\|false` and pagination. |
| `PATCH` | `/api/notifications/read-all` | JWT | Marks all unread notifications for the current user as read. |
| `PATCH` | `/api/notifications/:id/read` | JWT | Marks a single notification owned by the current user as read. |

### Files (`/api/files` — `fileRoutes.js`)

| Method | Route | Auth | What It Does |
| --- | --- | --- | --- |
| `GET` | `/api/files/items/:filename` | Public | Streams uploaded item image from `uploads/items/` with path-traversal protection, `X-Content-Type-Options: nosniff`, and `Cache-Control: private, max-age=3600`. |
| `GET` | `/api/files/disputes/:filename` | JWT + Reporter/Respondent/Admin | Looks up owning `Dispute` in MongoDB, verifies participant/admin authorization, streams image from `uploads/disputes/` with `Cache-Control: private, no-store`. |

### Admin (`/api/admin` — `adminRoutes.js`)

| Method | Route | Auth | What It Does |
| --- | --- | --- | --- |
| `GET` | `/api/admin/dashboard` | JWT + `ADMIN` | Returns aggregate counts for MongoDB users, items, pending requests, transactions (by status), and SQLite registry counts. |
| `GET` | `/api/admin/users` | JWT + `ADMIN` | Lists paginated users with filters (`role`, `accountStatus`, regex `search`). |
| `PATCH` | `/api/admin/users/:id/status` | JWT + `ADMIN` | Updates user `accountStatus` (`ACTIVE`/`SUSPENDED`/`DEACTIVATED`); increments `tokenVersion` on non-active status. Calls `authService.updateAccountStatus`. |
| `GET` | `/api/admin/transactions` | JWT + `ADMIN` | Lists all transactions across the platform with pagination and `?status=`. |
| `GET` | `/api/admin/audit-logs` | JWT + `ADMIN` | Lists paginated `AuditLog` entries with populated actor and filters (`action`, `resourceType`). |
| `GET` | `/api/admin/reports/transactions.csv` | JWT + `ADMIN` | Streams all transactions (optional `?status=`) as RFC-4180 CSV (`sharecycle-all-transactions.csv`). |

---

## 3. Database Models & Schemas

### A. MongoDB (Mongoose — all 8 exported in `backend/src/models/index.js`)

All schemas use `versionKey: false`.

#### 1. `User` (`models/User.js`)
- **Fields:**
  - `fullName` (String, required, 2–80, trim)
  - `email` (String, required, unique, lowercase, trim, max 120, email regex)
  - `passwordHash` (String, required, `select: false`)
  - `role` (`STUDENT` | `ADMIN`, default `STUDENT`, **immutable**)
  - `accountStatus` (`ACTIVE` | `SUSPENDED` | `DEACTIVATED`, default `ACTIVE`, indexed)
  - `institutionCode` (String, uppercase, max 30, default `null`, indexed) — SQLite key
  - `departmentCode` (String, uppercase, max 20, default `null`) — SQLite key
  - `studentRollNumber` (String, uppercase, max 40, default `null`) — SQLite key
  - `isInstitutionVerified` (Boolean, default `false`)
  - `phone` (String, max 20, default `null`)
  - `bio` (String, max 400, default `""`)
  - `yearOfStudy` (Number, 1–6, default `null`)
  - `trustScore` (Number, 0–100, default `50`)
  - `trustBreakdown` (`completedReturns`, `onTimeReturns`, `overdueCount`, `verifiedDisputesAgainst`, `averageRating`, `reviewCount`, `lastCalculatedAt`)
  - `tokenVersion` (Number, min 0, default `0`, `select: false`)
  - `lastLoginAt` (Date, default `null`)
  - `createdAt`, `updatedAt` (timestamps)
- **Indexes:** `{ email: 1 }` (unique), `{ accountStatus: 1 }`, `{ institutionCode: 1 }`, `{ institutionCode: 1, departmentCode: 1 }`, `{ role: 1, accountStatus: 1 }`.
- **Methods/Transforms:** `toJSON()` deletes `passwordHash` and `tokenVersion`; `toPublicProfile()` exposes safe public subset; `User.hashPassword()`; `comparePassword()`.

#### 2. `Item` (`models/Item.js`)
- **Fields:**
  - `owner` (ObjectId → `User`, required, indexed)
  - `title` (String, required, 3–100), `description` (String, required, 10–1500)
  - `category` (enum: `Books`, `Electronics`, `Academic Equipment`, `Sports Equipment`, `Accessories`, `Other`, indexed)
  - `condition` (enum: `NEW`, `LIKE_NEW`, `GOOD`, `FAIR`, `WORN`, indexed)
  - `images` (`[{ filename, originalName, mimeType, sizeBytes, url }]`, max 5, `_id: false`)
  - `pickupLocation` (String, max 150, default `'Campus Library / Mutual Point'`)
  - `tags` (`[String]`, max 10)
  - `maxBorrowDays` (Number, 1–60, default `14`)
  - `isAvailable` (Boolean, default `true`, indexed)
  - `status` (enum: `AVAILABLE`, `RESERVED`, `BORROWED`, `UNAVAILABLE`, `ARCHIVED`, default `AVAILABLE`, indexed)
  - `institutionCode` (String, uppercase, default `null`, indexed)
  - `borrowCount` (Number, min 0, default `0`)
  - `isBookingLocked` (Boolean, default `false`, `select: false`) — standalone MongoDB lock fallback
  - `bookingLockedAt` (Date, default `null`, `select: false`)
  - `deletedAt` (Date, default `null`, indexed) — soft delete
  - `createdAt`, `updatedAt`
- **Indexes:** `{ deletedAt: 1, status: 1, category: 1, createdAt: -1 }`, `{ owner: 1, deletedAt: 1, createdAt: -1 }`, text index `{ title: 'text', description: 'text', tags: 'text' }`, plus single-field indexes above.

#### 3. `BorrowRequest` (`models/BorrowRequest.js`)
- **Fields:**
  - `item` (ObjectId → `Item`, required, indexed), `owner` (ObjectId → `User`, required, indexed), `borrower` (ObjectId → `User`, required, indexed)
  - `startDate` (Date, required), `endDate` (Date, required, validator: `endDate > startDate`)
  - `message` (String, max 500, default `""`)
  - `status` (enum: `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`, default `PENDING`, indexed)
  - `decisionNote` (String, max 400), `decidedAt` (Date), `decidedBy` (ObjectId → `User`)
  - `ownerContactPhone` (String, max 20, `select: false`) — exposed only while `APPROVED`
  - `transaction` (ObjectId → `Transaction`, default `null`)
  - `createdAt`, `updatedAt`
- **Indexes:** `{ item: 1, status: 1, startDate: 1, endDate: 1 }`, `{ borrower: 1, item: 1, status: 1 }`, `{ owner: 1, status: 1, createdAt: -1 }`, `{ borrower: 1, createdAt: -1 }`.

#### 4. `Transaction` (`models/Transaction.js`)
- **Fields:**
  - `borrowRequest` (ObjectId → `BorrowRequest`, required, **unique**)
  - `item` (ObjectId → `Item`, indexed), `owner` (ObjectId → `User`, indexed), `borrower` (ObjectId → `User`, indexed)
  - `startDate` (Date, required), `expectedReturnDate` (Date, required, validator: `> startDate`)
  - `handedOverAt`, `returnRequestedAt`, `actualReturnDate` (Date, default `null`)
  - `isLateReturn` (Boolean, default `false`), `wasOverdue` (Boolean, default `false`)
  - `overdueDetectedAt`, `reminderSentAt` (Date, default `null`)
  - `status` (enum: `APPROVED`, `BORROWED`, `RETURN_REQUESTED`, `OVERDUE`, `DISPUTED`, `RETURNED`, `REJECTED`, `CANCELLED`, default `APPROVED`, indexed)
  - `conditionAtHandover`, `conditionAtReturn` (`ITEM_CONDITIONS` or `null`)
  - `handoverNotes`, `returnNotes` (String, max 400)
  - `ownerContactPhone` (String, max 20, `select: false`) — exposed only while status is in `ACTIVE_RESERVATION_STATUSES`
  - `history` (`[{ status, changedBy, actorRole, note, changedAt }]`, `_id: false`)
  - `createdAt`, `updatedAt`
- **Indexes:** `{ borrowRequest: 1 }` (unique), `{ item: 1, status: 1, startDate: 1, expectedReturnDate: 1 }`, `{ borrower: 1, status: 1, createdAt: -1 }`, `{ owner: 1, status: 1, createdAt: -1 }`.

#### 5. `Review` (`models/Review.js`)
- **Fields:** `transaction` (→ `Transaction`, indexed), `item` (→ `Item`), `reviewer` (→ `User`, indexed), `reviewee` (→ `User`, indexed), `reviewerRole` (`OWNER` | `BORROWER`), `rating` (integer 1–5), `comment` (max 600), timestamps.
- **Indexes:** `{ transaction: 1, reviewer: 1 }` (**unique**), `{ reviewee: 1, createdAt: -1 }`.

#### 6. `Dispute` (`models/Dispute.js`)
- **Fields:** `transaction` (→ `Transaction`, indexed), `item` (→ `Item`), `reporter` (→ `User`, indexed), `respondent` (→ `User`, indexed), `reason` (`DAMAGED_ITEM`, `LATE_RETURN`, `MISSING_PARTS`, `NOT_AS_DESCRIBED`, `NO_SHOW`, `MISCONDUCT`, `OTHER`), `description` (10–1500), `evidenceImages` (max 4, `{ filename, originalName, mimeType, sizeBytes, url }`), `status` (`OPEN`, `UNDER_REVIEW`, `RESOLVED`, `DISMISSED`, indexed), `outcome` (`NONE`, `UPHELD_AGAINST_BORROWER`, `UPHELD_AGAINST_OWNER`, `MUTUAL_RESOLUTION`, `DISMISSED_NO_FAULT`), `faultUser` (→ `User`, indexed), `resolutionNotes` (max 1000), `resolvedBy` (→ `User`), `resolvedAt`, `previousTransactionStatus`, `resolutionHistory` (`[{ status, outcome, note, actor, timestamp }]`), timestamps.
- **Indexes:** `{ status: 1, createdAt: -1 }`, `{ faultUser: 1, status: 1, outcome: 1 }`.

#### 7. `Notification` (`models/Notification.js`)
- **Fields:** `recipient` (→ `User`, indexed), `type` (14 enum values from `NOTIFICATION_TYPES`), `title` (max 120), `message` (max 500), `resourceType` (`ITEM`, `BORROW_REQUEST`, `TRANSACTION`, `REVIEW`, `DISPUTE`, `USER`, or `null`), `resourceId` (ObjectId), `isRead` (Boolean, default `false`, indexed), `readAt` (Date), timestamps.
- **Indexes:** `{ recipient: 1, isRead: 1, createdAt: -1 }`.

#### 8. `AuditLog` (`models/AuditLog.js`)
- **Fields:** `actor` (→ `User`, nullable, indexed), `actorRole` (`STUDENT`, `ADMIN`, `SYSTEM`, `ANONYMOUS`), `action` (max 80, indexed), `resourceType` (max 50, indexed), `resourceId` (String, max 80), `metadata` (`Mixed`), `ipAddress` (max 64), `userAgent` (max 300), `requestId` (max 64), `createdAt` only (`updatedAt: false`).
- **Immutability guard:** `pre('updateOne')` hook throws an error to prevent accidental updates.
- **Indexes:** `{ createdAt: -1 }`, `{ resourceType: 1, resourceId: 1, createdAt: -1 }`, `{ action: 1, createdAt: -1 }`.

### B. SQLite (`backend/data/sharecycle_institutions.sqlite`, via `database/sqlite.js`)

Enforces `PRAGMA foreign_keys = ON;` and `PRAGMA journal_mode = WAL;`. All queries use parameterized `?` placeholders.

#### 1. `institutions`
- Columns: `id` (INTEGER PK AUTOINCREMENT), `code` (TEXT NOT NULL UNIQUE), `name` (TEXT NOT NULL), `email_domain` (TEXT NOT NULL UNIQUE), `city` (TEXT NOT NULL), `state` (TEXT NOT NULL), `is_verified` (INTEGER NOT NULL DEFAULT 1, `CHECK (IN (0, 1))`), `created_at`, `updated_at`.

#### 2. `departments`
- Columns: `id` (INTEGER PK AUTOINCREMENT), `institution_id` (INTEGER NOT NULL → `institutions(id) ON DELETE CASCADE`), `code` (TEXT NOT NULL), `name` (TEXT NOT NULL), `created_at`.
- Constraints: `UNIQUE (institution_id, code)`.
- Index: `idx_departments_institution (institution_id)`.

#### 3. `student_verifications`
- Columns: `id` (INTEGER PK AUTOINCREMENT), `institution_id` (INTEGER NOT NULL → `institutions(id) ON DELETE CASCADE`), `department_id` (INTEGER → `departments(id) ON DELETE SET NULL`), `student_roll_number` (TEXT NOT NULL), `institutional_email` (TEXT NOT NULL UNIQUE), `verification_status` (`CHECK IN ('VERIFIED', 'PENDING', 'REVOKED')`, default `'PENDING'`), `verified_at`, `notes`, `created_at`, `updated_at`.
- Constraints: `UNIQUE (institution_id, student_roll_number)`.
- Indexes: `idx_verifications_email (institutional_email)`, `idx_verifications_inst_roll (institution_id, student_roll_number)`.

**Default SQLite Seed (`sqlite.js`):** On connect, deletes legacy `DEMO_ENG` and `NIT_DEMO` rows and inserts `AURORA` (`aurora.edu.in`) and `NIAT` (`niat.ac.in`) with departments and 3 pre-verified student/admin records.

---

## 4. How Authentication, File Uploads, and Overdue Reminders Work

### Authentication & Authorization
1. **Registration (`authService.registerStudent`):**
   - `registerValidator` enforces strong password policy (8–72 chars, upper/lower/digit/symbol) and explicitly rejects client-supplied `role` or `accountStatus`.
   - Calls `institutionService.verifyStudentAgainstRegistry()` against SQLite: first checks an exact `student_verifications` row by email (`REGISTRY_RECORD`), otherwise falls back to institution code/email-domain match (`EMAIL_DOMAIN_MATCH`) or `UNVERIFIED`.
   - Always forces `role: 'STUDENT'` server-side and hashes passwords via `bcryptjs` (salt rounds clamped 8–14, default 10).
2. **JWT Issuance & Verification (`utils/helpers.js`, `middleware/auth.js`):**
   - Signs HS256 JWTs with `sub` (user ID), `role`, `tv` (`tokenVersion`), `jti` (UUID), `iss`, `aud`, and `exp` (default `24h`).
   - Note: `config/env.js` throws at startup in `production` if `JWT_SECRET` is missing or <32 characters; outside production it warns and falls back to an insecure dev string.
   - `authenticate` middleware extracts Bearer token, verifies signature/claims/issuer/audience, loads the user with `+tokenVersion`, confirms `decoded.tv === user.tokenVersion`, and verifies `accountStatus === 'ACTIVE'`.
3. **Revocation without Redis:**
   - Logout (`POST /api/auth/logout`) and Admin suspension/deactivation increment `user.tokenVersion`, immediately invalidating all previously issued JWTs.
4. **RBAC & Ownership:**
   - `authorizeRoles('ADMIN')` gates admin/institution routes.
   - `getActorRoles`, `assertOwnerOrAdmin`, and `assertParticipantOrAdmin` enforce resource-level access control combined with the transition state machine.
5. **Dual Audit Trail (`auditService.js`, `config/logger.js`):**
   - Writes redacted JSON lines to `backend/logs/audit.log` and inserts immutable records into MongoDB `AuditLog`. Sensitive keys (`password`, `token`, `secret`, `authorization`, `cookie`, `jwt`, `api-key`, `credential`) are automatically redacted.

### File Uploads & Streaming Downloads
1. **Multer Storage (`config/upload.js`):**
   - Separate disk destinations: `uploads/items/` (max `MAX_ITEM_IMAGES`, default 5) and `uploads/disputes/` (max `MAX_DISPUTE_IMAGES`, default 4). Both obey `MAX_FILE_SIZE_MB` (default 5 MB).
   - Generates random filenames (`item-<timestamp>-<uuid>.<ext>` / `dispute-<timestamp>-<uuid>.<ext>`), normalizing `.jpeg` → `.jpg`.
   - `imageFileFilter` enforces allowlists for both MIME type and extension (`image/jpeg`, `image/png`, `image/webp` / `.jpg`, `.jpeg`, `.png`, `.webp`).
2. **Magic-Byte Content Verification (`middleware/uploadGuard.js`, `utils/helpers.js`):**
   - Wraps `multer.array(fieldName, maxCount)` to translate Multer errors into 400 `ApiError`s.
   - Reads the first 12 bytes of every uploaded file to verify real JPEG (`FF D8 FF`), PNG (`89 50 4E 47 0D 0A 1A 0A`), or WebP (`RIFF....WEBP`) signatures.
   - On any validation failure (or downstream controller error in `itemService` / `disputeService`), deletes uploaded files immediately via `safeUnlinkMany`.
3. **Protected Streaming Downloads (`routes/fileRoutes.js`):**
   - `resolveSafeFilePath()` rejects traversal attempts (`path.basename` check, null bytes, leading dots, directory boundary prefix check).
   - Streams via `pipeline(fs.createReadStream(safePath), res)` with `X-Content-Type-Options: nosniff`.
   - Item images (`/api/files/items/:filename`) are public with `Cache-Control: private, max-age=3600`.
   - Dispute evidence images (`/api/files/disputes/:filename`) require JWT auth and verify the caller is the dispute's `reporter`, `respondent`, or `ADMIN` (`Cache-Control: private, no-store`).

### Overdue Detection & Upcoming Return Reminders
1. **Scheduler (`jobs/overdueJob.js`):**
   - Started automatically in `server.js` bootstrap when `OVERDUE_JOB_ENABLED` is `true` (default).
   - Runs an initial scan 5 seconds after boot, then repeats every `OVERDUE_CHECK_INTERVAL_MINUTES` (default 15 minutes). Uses an `isRunning` guard to prevent overlapping runs and `.unref()` so timers do not block graceful shutdown.
   - Note: `server.js` calls `stopOverdueJob()` on `SIGINT`/`SIGTERM`.
2. **Idempotent Scanner (`services/overdueService.js` → `runOverdueScan`):**
   - **Step 1 — Overdue detection:** Queries `Transaction` where `status === 'BORROWED'` and `expectedReturnDate < now`. For each candidate, executes an atomic `findOneAndUpdate({ _id, status: 'BORROWED' }, ...)` to set `status = 'OVERDUE'`, `wasOverdue = true`, `overdueDetectedAt = now`, and push a `SYSTEM` history entry. Sends `ITEM_OVERDUE` notifications to both borrower and owner, logs `TRANSACTION_MARKED_OVERDUE` audit entry, and recalculates the borrower's trust score via `trustService.recalculateTrustScore()`.
   - **Step 2 — Upcoming reminders:** Queries `Transaction` where `status === 'BORROWED'`, `expectedReturnDate` is within `[now, now + REMINDER_HOURS_BEFORE_DUE hours]` (default 24h), and `reminderSentAt === null`. Atomically sets `reminderSentAt = now` so reminders fire only once per transaction, then sends a `BORROW_REMINDER` notification to the borrower.
3. **Trust Score Formula (`services/trustService.js`):**
   - Clamped `[0, 100]` from authoritative MongoDB records: `50 + min(completedReturns × 4, 24) + min(onTimeReturns × 3, 18) + max(overdueCount × -6, -30) + max(verifiedDisputesAgainst × -12, -36) + clamp((avgRating - 3) × 5 × min(reviewCount / 5, 1), -10, +10)`.

---

## 5. Key Frontend Pages, Components & Backend Calls

### Active Frontend (`main.jsx` → `App.jsx`)

`frontend/src/main.jsx` mounts **`App.jsx`** directly—there is **no** React Router or `AuthProvider` active.

| File | Role | Backend Calls Made |
| --- | --- | --- |
| `src/api/axios.js` | Axios instance (`baseURL: import.meta.env.VITE_API_BASE_URL \|\| '/api'`, 20s timeout). Attaches `Authorization: Bearer <sharecycle_token>`. Clears token on `401` with `code === 'TOKEN_REVOKED'`. Exports `extractErrorMessage()`. | All API requests |
| `src/api/endpoints.js` | Exports **only**: `healthApi`, `authApi`, `institutionsApi`, `itemsApi`, `borrowApi`, `transactionsApi`, `adminApi`. | See below |
| `src/App.jsx` | Single-file tabbed UI (Login/Register, `1. Browse & Add Items`, `2. Requests & Transactions` with Approve-with-Phone modal, `3. Admin & CSV Export`). | `healthApi()`, `institutionsApi.listPublic()`, `authApi.{login,register,me,logout}`, `itemsApi.{list,create,remove}`, `borrowApi.{received,sent,create,approve,reject,cancel}`, `transactionsApi.{list,handOver,requestReturn,confirmReturn,cancel,exportCsv}`, `adminApi.{dashboard,auditLogs,exportTransactionsCsv}`, `institutionsApi.listAll()` |
| `backend/public/app.js` (+ `index.html`, `styles.css`) | Zero-build vanilla JS fallback UI served directly by Express at `http://localhost:5000/app` (uses `localStorage` key `sc_token`). | Same core endpoints via `fetch('/api/...')` |

### Inactive / Legacy Frontend Files (Not Imported by `main.jsx` or `App.jsx`)

All of the files below are leftover from an earlier multi-page edition and **cannot compile** with the current `frontend/package.json` and `src/api/endpoints.js`:

- **`src/context/AuthContext.jsx`**: Would manage session/unread badge; imports missing `notificationsApi` from `endpoints.js` and listens for `sharecycle:unauthorized` (which `axios.js` never dispatches).
- **`src/pages/`**:
  - `LandingPage.jsx`, `LoginPage.jsx`, `RegisterPage.jsx` — require `react-router-dom` & `lucide-react`.
  - `BrowseItemsPage.jsx` — `itemsApi.list` (requires `react-router-dom`, `lucide-react`).
  - `ItemDetailsPage.jsx` — `borrowApi.create` (requires `react-router-dom`, `lucide-react`).
  - `AddItemPage.jsx` — `itemsApi.create` (requires `react-router-dom`, `lucide-react`).
  - `MyItemsPage.jsx` — `itemsApi.{myItems,update,remove}` (`myItems` & `update` missing from `endpoints.js`).
  - `BorrowRequestsPage.jsx` — `borrowApi.{received,sent,approve,reject,cancel}` (requires `lucide-react`).
  - `TransactionsPage.jsx` — `transactionsApi.{list,exportCsv,handOver,requestReturn,confirmReturn,cancel}`, plus missing `reviewsApi.create` and `disputesApi.create`.
  - `NotificationsPage.jsx` — missing `notificationsApi.{list,markRead,markAllRead}`.
  - `ProfilePage.jsx` — missing `reviewsApi.getForUser` and `usersApi.updateProfile`.
  - `StudentDashboard.jsx` — `transactionsApi.list`, plus missing `usersApi.getProfile`.
  - `AdminDashboard.jsx` — `adminApi.{dashboard,auditLogs,exportTransactionsCsv}` plus missing `adminApi.{users,transactions,disputes,triggerOverdueScan,updateUserStatus,exportAuditLogsCsv}` and `disputesApi.resolve`.
- **`src/components/`**: `AdminRoute.jsx`, `EmptyState.jsx`, `ErrorBanner.jsx`, `Footer.jsx`, `ItemCard.jsx`, `Layout.jsx`, `LoadingSpinner.jsx`, `Navbar.jsx`, `ProtectedRoute.jsx`, `StarRating.jsx`, `StatusBadge.jsx`, `TrustScoreBadge.jsx` — most import missing `react-router-dom` and/or `lucide-react`.

---

## 6. Known Bugs, Warnings & Mismatches

### Package & Lockfile Mismatches
1. **`backend/package.json` vs `backend/package-lock.json`:** `package.json` is version `2.0.0`, while `package-lock.json` (root and `packages[""]`) is still `1.0.0`. Dependency specifiers match.
2. **`frontend/package.json` vs `frontend/package-lock.json`:** `package.json` is version `2.0.0`, while `package-lock.json` is still `1.0.0`. **`lucide-react` (`^0.469.0`, resolved `0.469.0`) and `react-router-dom` (`^6.28.1`, resolved `6.30.6`) are missing from `package.json` but still present as top-level entries in `package-lock.json`**. Running `npm ci` will fail or complain about out-of-sync lockfile.

### Docs vs. Actual Runtime Code
3. **Stale documentation claims (`README.md`, `API_DOCUMENTATION.md`, `DATABASE_DESIGN.md`):** All three claim that `/users`, `/reviews`, `/disputes`, and `/notifications` are unmounted and that `models/index.js` only exports 5 models. **In reality**, `backend/src/routes/index.js` mounts **all 11 routers**, and `backend/src/models/index.js` exports **all 8 models** (including `Review`, `Dispute`, and `Notification`).
4. **Database index mismatches (`DATABASE_DESIGN.md` vs Mongoose schemas):** Docs list `{ trustScore: 1 }` on `User`, `{ deletedAt: 1, isAvailable: 1, condition: 1 }` on `Item`, and `{ status: 1, expectedReturnDate: 1 }` on `Transaction`—none of those three indexes actually exist in the schema files. (Adding `{ status: 1, expectedReturnDate: 1 }` on `Transaction` would directly accelerate `overdueService.runOverdueScan()`.) Docs also omit `ownerContactPhone` (`BorrowRequest`, `Transaction`) and `isLateReturn` (`Transaction`).
5. **API version mismatch:** `GET /` in `backend/src/app.js` returns `version: '1.0.0'`, whereas both `package.json` files declare `2.0.0`.
6. **`.env.example` vs `src/config/env.js`:**
   - Used in `env.js` but **missing** from `backend/.env.example`: `MAX_DISPUTE_IMAGES`, `OVERDUE_JOB_ENABLED`, `OVERDUE_CHECK_INTERVAL_MINUTES`, `REMINDER_HOURS_BEFORE_DUE`.
   - Present in `backend/.env.example` but only read by `seed.js` (not `env.js`): `SEED_ADMIN_NAME`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_DEMO_PASSWORD`.

### Functional Bugs & Inconsistencies
7. **Seed mismatch (`sqlite.js` vs `seed.js` vs `App.jsx`):**
   - `sqlite.js` **deletes** `DEMO_ENG` and `NIT_DEMO` on startup and seeds `AURORA` (`aurora.edu.in`) and `NIAT` (`niat.ac.in`).
   - `seed.js` still inserts MongoDB demo users and items with `institutionCode: 'DEMO_ENG'` and `@campus.edu` emails, and `App.jsx`'s login hint references those `@campus.edu` accounts (and displays default placeholder credentials in UI text).
8. **State machine divergence (`constants/index.js` vs `constants/transitions.js`):**
   - `constants/index.js` allows `BORROWED → RETURNED` directly (by `OWNER` or `ADMIN`).
   - `constants/transitions.js` omits `BORROWED → RETURNED`.
   - `borrowService.js` imports from `constants/index.js`, while `disputeService.js` imports from `constants/transitions.js`.
9. **Missing notifications on borrow & admin status workflows:**
   - `borrowService.js` never imports or calls `notificationService` (so no `BORROW_REQUEST_*`, `TRANSACTION_HANDOVER`, `TRANSACTION_RETURN_*` notifications are created).
   - `adminRoutes.js` calls `authService.updateAccountStatus()` instead of `userService.updateAccountStatus()`—so changing a user's account status does **not** send an `ACCOUNT_STATUS_CHANGED` notification (duplicate implementations exist).
10. **Admin dashboard omits `OVERDUE` and `DISPUTED` counts:** `GET /api/admin/dashboard` aggregates transactions by status but only maps `approved`, `borrowed`, `returnRequested`, `returned`, and `cancelled` in the response payload.
11. **Missing endpoints referenced by legacy `AdminDashboard.jsx`:** No `POST /api/admin/overdue/scan`, `GET /api/admin/disputes`, or `GET /api/admin/reports/audit-logs.csv` routes exist in `adminRoutes.js`.
12. **Minor route/middleware inconsistencies:**
    - `disputeRoutes.js` imports `uploadLimiter` from `middleware/rateLimiter.js`, while `app.js`, `authRoutes.js`, and `itemRoutes.js` import limiters from `middleware/security.js` (duplicated rate limiter definitions).
    - `GET /api/items/my-items` skips `validatePaginationQuery`.
    - `PATCH /api/transactions/:id/cancel` runs `validate` middleware with no validator rules before it.
    - `frontend/src/App.jsx` renders item images using relative `/api/files/items/...` URLs (relies on Vite proxy or same-origin hosting; breaks if `VITE_API_BASE_URL` points to another origin).
    - `frontend/src/App.jsx` hardcodes `departmentCode: 'AIML'` as a free-text input in the registration form instead of populating departments from the selected institution returned by `/api/institutions`.
    - `frontend/src/App.jsx` never calls `axios.js` handler event `'sharecycle:unauthorized'` (unused listener in `AuthContext.jsx`).
    - `backend/src/config/env.js` includes an insecure hardcoded fallback secret when `NODE_ENV !== 'production'` and `JWT_SECRET` is unset. `backend/src/database/seed.js` and `frontend/src/App.jsx` also contain default demo placeholder passwords.
13. **Legacy / unreachable code:**
    - **Backend (19 files unreachable from `server.js` / `seed.js`):** `src/config/cors.js`, `src/controllers/{admin,auth,borrow,file,institution,item,transaction}Controller.js`, `src/middleware/{requestLogger,sanitize}.js`, `src/services/{admin,transaction}Service.js`, `src/utils/{dateUtils,jwt}.js`, `src/validators/{auth,borrow,institution,item,transaction}Validator.js`.
    - **Tests:** `npm test` only runs `tests/core.unit.test.js` and `tests/core.api.test.js`; `tests/unit.test.js` and `tests/api.integration.test.js` are legacy suites not wired into `package.json`.
    - **Frontend:** `src/context/AuthContext.jsx`, all 13 files in `src/pages/`, and all 12 files in `src/components/` are unreachable from `src/main.jsx`.
